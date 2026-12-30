import type { HubPackState } from '../components/hub/columns';
import type { PackRow } from '../db';
import type { HubPackInput, HubPackSummary } from '../quiz-repo';
import type { QuizToastOptions } from '../types/toast';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { resolveHubPackState } from '../components/hub/columns';
import {
  fetchHubCatalog,
  fetchHubPack,
  isHubConfigured,
  readCachedHubCatalog,
  recordHubPackDownload,
} from '../hub-client';
import { $t } from '../locales';
import { useQuizStore } from '../stores/quiz';
import { resetDocumentSeo, setDocumentSeo } from '../utils/seo';
import { buildHubPackShareUrl } from '../utils/share-link';

function isAbortError(error_: unknown): boolean {
  return error_ instanceof DOMException
    ? error_.name === 'AbortError'
    : error_ instanceof Error && error_.name === 'AbortError';
}

export function useHubCatalog(options: {
  onBrowseLibrary: () => void;
  onDataUpdated: () => Promise<void>;
  onNotify: (
    severity: 'error' | 'info' | 'success',
    title: string,
    opts?: QuizToastOptions,
  ) => void;
}) {
  const route = useRoute();
  const router = useRouter();
  const store = useQuizStore();

  const configured = isHubConfigured();
  const initialLoading = ref(true);
  const loading = ref(false);
  const installingIds = ref<Set<string>>(new Set());
  const startingIds = ref<Set<string>>(new Set());
  const error = ref<null | string>(null);
  const packs = ref<HubPackSummary[]>([]);
  const installed = ref<Record<string, PackRow>>({});
  const previewOpen = ref(false);
  const previewLoading = ref(false);
  const previewError = ref<null | string>(null);
  const previewSummary = ref<HubPackSummary | null>(null);
  const previewDetail = ref<HubPackInput | null>(null);
  const shareOpen = ref(false);
  const shareTarget = ref<{ title: string; url: string }>({
    title: '',
    url: '',
  });

  let loadAbortController: AbortController | null = null;
  let loadSeq = 0;
  let previewAbortController: AbortController | null = null;
  let previewSeq = 0;
  let lastSyncedInstalled: Record<string, PackRow> = installed.value;

  const stateMap = computed(() => {
    const map = new Map<string, HubPackState>();
    for (const pack of packs.value) {
      map.set(pack.id, resolveHubPackState(pack, installed.value));
    }
    return map;
  });

  function abortLoadRequest() {
    loadSeq += 1;
    loadAbortController?.abort();
    loadAbortController = null;
  }

  function abortPreviewRequest() {
    previewSeq += 1;
    previewAbortController?.abort();
    previewAbortController = null;
  }

  function isInstalling(id: string): boolean {
    return installingIds.value.has(id);
  }

  function isStarting(id: string): boolean {
    return startingIds.value.has(id);
  }

  function packState(item: HubPackSummary): HubPackState {
    return (
      stateMap.value.get(item.id) ?? resolveHubPackState(item, installed.value)
    );
  }

  function actionLabel(item: HubPackSummary): string {
    const st = packState(item);
    if (st === 'available') return $t('quiz.hubInstall');
    if (st === 'update') return $t('quiz.hubUpdate');
    return $t('quiz.hubInstalled');
  }

  function applyLocalDownloadUpdate(
    packId: string,
    updater: (
      current: NonNullable<HubPackSummary['downloads']>,
    ) => NonNullable<HubPackSummary['downloads']>,
  ) {
    let updated: HubPackSummary | null = null;
    packs.value = packs.value.map((pack) => {
      if (pack.id !== packId) return pack;
      const base = pack.downloads ?? {
        day: 0,
        month: 0,
        total: 0,
        week: 0,
        year: 0,
      };
      updated = { ...pack, downloads: updater(base) };
      return updated;
    });
    if (updated && previewSummary.value?.id === packId) {
      previewSummary.value = updated;
    }
  }

  function openShareDialog(item: HubPackSummary) {
    shareTarget.value = { title: item.title, url: buildHubPackShareUrl(item) };
    shareOpen.value = true;
  }

  function playInstalled(item: HubPackSummary) {
    const row = installed.value[item.id];
    if (!row) return;
    void router.push({ name: 'QuizPlay', params: { id: row.quizId } });
  }

  async function openPreview(item: HubPackSummary) {
    abortPreviewRequest();
    const seq = previewSeq;
    const controller = new AbortController();
    previewAbortController = controller;

    previewSummary.value = item;
    previewDetail.value = null;
    previewError.value = null;
    previewOpen.value = true;
    previewLoading.value = true;
    setDocumentSeo({
      description: item.description,
      title: `${item.title} — Quiz`,
      url: buildHubPackShareUrl(item),
    });
    try {
      const detail = await fetchHubPack(item.id, controller.signal);
      if (seq !== previewSeq || !previewOpen.value) return;
      previewDetail.value = detail;
    } catch (error_) {
      if (seq !== previewSeq || isAbortError(error_)) return;
      previewError.value =
        error_ instanceof Error ? error_.message : $t('quiz.previewFailed');
    } finally {
      if (seq === previewSeq) {
        previewAbortController = null;
        previewLoading.value = false;
      }
    }
  }

  async function install(
    item: HubPackSummary,
    opts?: { silent?: boolean },
  ): Promise<boolean> {
    if (isInstalling(item.id)) return false;
    const wasAvailable = packState(item) === 'available';
    const nextStart = new Set(installingIds.value);
    nextStart.add(item.id);
    installingIds.value = nextStart;
    error.value = null;
    try {
      const pack = await fetchHubPack(item.id);
      const result = await store.installPack(pack);
      if (wasAvailable) {
        void recordHubPackDownload(item.id).then((serverTotal) => {
          if (serverTotal === null) return;
          applyLocalDownloadUpdate(item.id, (d) => ({
            day: d.day + 1,
            month: d.month + 1,
            total: Math.max(d.total + 1, serverTotal),
            week: d.week + 1,
            year: d.year + 1,
          }));
          void options.onDataUpdated();
        });
      }
      installed.value = {
        ...installed.value,
        [item.id]: {
          id: item.id,
          installedAt: new Date().toISOString(),
          quizId: result.quizId,
          version: result.version,
        },
      };
      if (!opts?.silent) {
        options.onNotify(
          'success',
          $t('quiz.hubInstalledMsg', { title: item.title }),
          {
            action: {
              label: $t('quiz.startNow'),
              onClick: () => {
                void router.push({
                  name: 'QuizPlay',
                  params: { id: result.quizId },
                });
              },
            },
            description: $t('quiz.hubInstalledHint'),
            duration: 6000,
          },
        );
      }
      return true;
    } catch (error_) {
      error.value = error_ instanceof Error ? error_.message : String(error_);
      return false;
    } finally {
      const nextEnd = new Set(installingIds.value);
      nextEnd.delete(item.id);
      installingIds.value = nextEnd;
    }
  }

  async function installAndPlay(
    item: HubPackSummary,
    targetRoute: 'QuizLearn' | 'QuizPlay' = 'QuizPlay',
  ): Promise<boolean> {
    const existing = installed.value[item.id];
    if (existing) {
      void router.push({ name: targetRoute, params: { id: existing.quizId } });
      return true;
    }
    if (isInstalling(item.id)) return false;
    const nextStart = new Set(startingIds.value);
    nextStart.add(item.id);
    startingIds.value = nextStart;
    try {
      const ok = await install(item, { silent: true });
      if (!ok) return false;
      const saved = installed.value[item.id];
      if (!saved) return false;
      void router.push({ name: targetRoute, params: { id: saved.quizId } });
      return true;
    } finally {
      const nextEnd = new Set(startingIds.value);
      nextEnd.delete(item.id);
      startingIds.value = nextEnd;
    }
  }

  async function installMany(downloadable: HubPackSummary[]) {
    const results = await Promise.allSettled(
      downloadable.map((p) => install(p, { silent: true })),
    );
    let succeeded = 0;
    const failedNames: string[] = [];
    for (const [idx, result] of results.entries()) {
      if (result.status === 'fulfilled' && result.value) {
        succeeded += 1;
      } else {
        const pack = downloadable[idx];
        if (pack) failedNames.push(pack.title);
      }
    }
    if (succeeded > 0) {
      options.onNotify(
        'success',
        $t('quiz.bulkInstalledMsg', { count: succeeded }),
        {
          action: {
            label: $t('quiz.viewMyQuizzes'),
            onClick: () => options.onBrowseLibrary(),
          },
          duration: 6000,
        },
      );
    }
    if (failedNames.length > 0) {
      const previewNames = failedNames.slice(0, 3).join(', ');
      const suffix =
        failedNames.length > 3 ? ` (+${failedNames.length - 3})` : '';
      options.onNotify('error', $t('quiz.hubErrorTitle'), {
        description: `${failedNames.length}: ${previewNames}${suffix}`,
        duration: 6000,
      });
    }
  }

  function maybeOpenSharedPreview(catalog: readonly HubPackSummary[]) {
    let sharedKey = '';
    if (typeof route.params.slug === 'string') {
      sharedKey = route.params.slug.trim();
    } else if (typeof route.query.pack === 'string') {
      sharedKey = route.query.pack.trim();
    }
    if (sharedKey && !previewOpen.value) {
      const keyLower = sharedKey.toLowerCase();
      const target = catalog.find(
        (p) =>
          (p.slug ?? '').toLowerCase() === keyLower ||
          p.id.toLowerCase() === keyLower,
      );
      if (target) void openPreview(target);
    }
  }

  async function load(opts?: { force?: boolean }) {
    if (!configured) {
      initialLoading.value = false;
      return;
    }
    const force = opts?.force === true;
    abortLoadRequest();
    const seq = loadSeq;
    const controller = new AbortController();
    loadAbortController = controller;

    loading.value = true;
    error.value = null;
    let hasVisibleCache = packs.value.length > 0;
    try {
      const [cached, installedRows] = await Promise.all([
        force ? Promise.resolve(null) : readCachedHubCatalog(),
        store.loadInstalledPacks(),
      ]);
      if (seq !== loadSeq) return;
      installed.value = Object.fromEntries(
        installedRows.map((row) => [row.id, row]),
      );
      lastSyncedInstalled = installed.value;

      if (cached && cached.items.length > 0) {
        packs.value = cached.items;
        hasVisibleCache = true;
        await options.onDataUpdated();
        if (seq !== loadSeq) return;
        initialLoading.value = false;
        maybeOpenSharedPreview(cached.items);
        if (!cached.isStale) return;
      }

      const catalog = await fetchHubCatalog(controller.signal, { force });
      if (seq !== loadSeq) return;
      packs.value = catalog;
      await options.onDataUpdated();
      if (seq !== loadSeq) return;
      maybeOpenSharedPreview(catalog);
    } catch (error_) {
      if (seq !== loadSeq || isAbortError(error_)) return;
      const msg = error_ instanceof Error ? error_.message : String(error_);
      if (hasVisibleCache) {
        options.onNotify('error', $t('quiz.hubErrorTitle'), {
          description: msg,
        });
      } else {
        error.value = msg;
      }
    } finally {
      if (seq === loadSeq) {
        loadAbortController = null;
        loading.value = false;
        initialLoading.value = false;
      }
    }
  }

  watch(installed, (nextInstalled) => {
    if (nextInstalled === lastSyncedInstalled) return;
    lastSyncedInstalled = nextInstalled;
    void options.onDataUpdated();
  });

  watch(previewOpen, (open) => {
    if (!open) {
      abortPreviewRequest();
      resetDocumentSeo();
    }
  });

  watch(
    () => route.params.slug,
    () => {
      if (packs.value.length > 0) maybeOpenSharedPreview(packs.value);
    },
  );

  onMounted(() => {
    void load();
  });

  onBeforeUnmount(() => {
    abortLoadRequest();
    abortPreviewRequest();
    if (previewOpen.value) resetDocumentSeo();
  });

  return {
    actionLabel,
    configured,
    error,
    handleRefresh: () => void load({ force: true }),
    initialLoading,
    install,
    installAndPlay,
    installed,
    installMany,
    isInstalling,
    isStarting,
    loading,
    openPreview,
    openShareDialog,
    packs,
    packState,
    playInstalled,
    previewDetail,
    previewError,
    previewLoading,
    previewOpen,
    previewSummary,
    shareOpen,
    shareTarget,
  };
}
