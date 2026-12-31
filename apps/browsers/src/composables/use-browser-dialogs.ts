import type { BrowserProfileRecord, StealthAuditResult } from '../api/browsers';
import type {
  BulkEditOpenOptions,
  UseBrowserActionsHooks,
} from './use-browser-actions';

import { reactive, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { $t } from '../locales';
import { useBrowsersStore } from '../stores/browsers';

export type ProfileSheetSection =
  | 'activity'
  | 'fingerprint'
  | 'network'
  | 'overview';

export type BrowserNotificationSeverity =
  | 'error'
  | 'info'
  | 'success'
  | 'warning';

/**
 * Owns modal/sheet visibility, lazy-mount flags, target payloads, and workspace-switch resets
 * for BrowsersView so the top-level view stays a declarative layout shell.
 */
export function useBrowserDialogs(options: { onWorkspaceReset?: () => void }) {
  const kernel = useKernel();
  const store = useBrowsersStore();
  const { execute: executeDelete, isLoading: deleteLoading } = useAsyncAction();

  const profileSheetOpen = ref(false);
  const profileSheetSection = ref<ProfileSheetSection>('overview');
  const cookiesOpen = ref(false);
  const cookiesTarget = ref<BrowserProfileRecord | null>(null);
  const cliOpen = ref(false);
  const cliTargets = ref<BrowserProfileRecord[]>([]);
  const copySpecsOpen = ref(false);
  const copySpecsTargets = ref<BrowserProfileRecord[]>([]);
  const importOpen = ref(false);
  const importZipOpen = ref(false);
  const settingsOpen = ref(false);
  const deleteOpen = ref(false);
  const deleteTargets = ref<BrowserProfileRecord[]>([]);
  const batchOpen = ref(false);
  const batchNavOpen = ref(false);
  const batchNavTargets = ref<BrowserProfileRecord[]>([]);
  const batchNavLaunchTarget = ref<BrowserProfileRecord | null>(null);
  const bulkEditOpen = ref(false);
  const bulkEditTargets = ref<BrowserProfileRecord[]>([]);
  const bulkEditOptions = ref<BulkEditOpenOptions>({ mode: 'full' });
  const stealthOpen = ref(false);
  const stealthReport = ref<null | StealthAuditResult>(null);
  const stealthRerunning = ref(false);
  const snapshotOpen = ref(false);
  const snapshotTargets = ref<BrowserProfileRecord[]>([]);
  const liveCheckOpen = ref(false);
  const liveCheckTargets = ref<BrowserProfileRecord[]>([]);

  let clearSelectionFn: (() => void) | null = null;

  const mountedDialogs = reactive({
    batch: false,
    batchNav: false,
    bulkEdit: false,
    cli: false,
    cookies: false,
    copySpecs: false,
    del: false,
    formSheet: false,
    imp: false,
    impZip: false,
    liveCheck: false,
    settings: false,
    snapshot: false,
    stealth: false,
  });

  const lazyDialogRefs = {
    batch: batchOpen,
    batchNav: batchNavOpen,
    bulkEdit: bulkEditOpen,
    cli: cliOpen,
    cookies: cookiesOpen,
    copySpecs: copySpecsOpen,
    del: deleteOpen,
    formSheet: profileSheetOpen,
    imp: importOpen,
    impZip: importZipOpen,
    liveCheck: liveCheckOpen,
    settings: settingsOpen,
    snapshot: snapshotOpen,
    stealth: stealthOpen,
  } as const;

  for (const [key, flag] of Object.entries(lazyDialogRefs) as [
    keyof typeof mountedDialogs,
    (typeof lazyDialogRefs)[keyof typeof mountedDialogs],
  ][]) {
    watch(flag, (isOpen) => {
      if (isOpen) {
        mountedDialogs[key] = true;
      }
    });
  }

  watch(
    () => store.activeWorkspaceId,
    () => {
      profileSheetOpen.value = false;
      store.detailTarget = null;
      cookiesOpen.value = false;
      cookiesTarget.value = null;
      cliOpen.value = false;
      cliTargets.value = [];
      deleteOpen.value = false;
      deleteTargets.value = [];
      bulkEditOpen.value = false;
      bulkEditTargets.value = [];
      clearSelectionFn?.();
      clearSelectionFn = null;
      options.onWorkspaceReset?.();
    },
  );

  function openCreateModal() {
    store.detailTarget = null;
    profileSheetSection.value = 'overview';
    profileSheetOpen.value = true;
  }

  function openCookiesModal(profile: BrowserProfileRecord) {
    cookiesTarget.value = profile;
    cookiesOpen.value = true;
  }

  function openCliModal(targets: BrowserProfileRecord[]) {
    cliTargets.value = [...targets];
    cliOpen.value = true;
  }

  function openCopySpecsModal(targets: BrowserProfileRecord[]) {
    copySpecsTargets.value = [...targets];
    copySpecsOpen.value = true;
  }

  async function openInspectSheet(
    profile: BrowserProfileRecord,
    section: ProfileSheetSection = 'overview',
  ) {
    store.detailTarget = profile;
    profileSheetSection.value = section;
    profileSheetOpen.value = true;
    try {
      await store.inspectBrowser(profile.id);
    } catch {
      // retain table snapshot on detail fetch error
    }
  }

  async function openInspectById(id: string) {
    const existing = store.items.find((b) => b.id === id);
    if (existing) {
      await openInspectSheet(existing);
    }
  }

  function handleBulkEditApplied() {
    clearSelectionFn?.();
    clearSelectionFn = null;
  }

  async function confirmDelete(
    force: boolean,
    notify: (severity: BrowserNotificationSeverity, message: string) => void,
  ) {
    if (deleteTargets.value.length === 0) return;
    const targets = deleteTargets.value;
    const result = await executeDelete(
      async () => {
        if (targets.length === 1 && targets[0]) {
          await store.removeProfile(targets[0].id, force);
          notify(
            'success',
            $t('browsers.deleted_success', { name: targets[0].name }),
          );
          return;
        }
        const res = await store.batchRemoveSelected(
          force,
          targets.map((p) => p.id),
        );
        clearSelectionFn?.();
        clearSelectionFn = null;
        const msg = `${res.deleted.length} deleted, ${res.skipped.length} skipped`;
        notify(res.deleted.length > 0 ? 'success' : 'warning', msg);
      },
      {
        errorFallback: $t('browsers.browser_action_failed'),
        tracking: { action: 'deleteProfiles', view: 'BrowsersView' },
      },
    );
    if (result.ok) {
      deleteOpen.value = false;
    }
  }

  async function recheckStealth(
    browserId: string,
    inspectStealth: (profile: BrowserProfileRecord) => Promise<void>,
  ) {
    const profile = store.items.find((item) => item.id === browserId);
    if (!profile) return;
    stealthRerunning.value = true;
    try {
      await inspectStealth(profile);
    } finally {
      stealthRerunning.value = false;
    }
  }

  const actionsHooks: UseBrowserActionsHooks = {
    onBatchNavigate: (targets) => {
      batchNavLaunchTarget.value = null;
      batchNavTargets.value = [...targets];
      batchNavOpen.value = true;
    },
    onBulkEdit: (targets, editOptions, clearSel) => {
      clearSelectionFn = clearSel ?? null;
      bulkEditTargets.value = [...targets];
      bulkEditOptions.value = editOptions ?? { mode: 'full' };
      bulkEditOpen.value = true;
    },
    onCliCommand: openCliModal,
    onCookies: openCookiesModal,
    onCopySpecs: openCopySpecsModal,
    onDelete: (targets, clearSel) => {
      clearSelectionFn = clearSel ?? null;
      deleteTargets.value = [...targets];
      deleteOpen.value = true;
    },
    onEdit: (profile) => {
      void openInspectSheet(profile, 'overview');
    },
    onLaunchFailure: (banner) => {
      if (!banner) return;
      const isProxyFailure = banner.code === 'PROXY_FAIL_CLOSED';
      const actionLabel = isProxyFailure
        ? $t('browsers.edit_profile_btn')
        : $t('browsers.driver_open_drivers_btn');
      const query: Record<string, string> = isProxyFailure
        ? { inspect: banner.profile.id, section: 'network' }
        : { panel: 'drivers' };
      if (kernel.notifications?.push) {
        void kernel.notifications.push({
          actionLabel,
          body: banner.message,
          channels: ['in-app', 'toast'],
          id: `browser-launch-failure-${banner.profile.id}`,
          link: '/browsers',
          query,
          severity: 'error',
          title: banner.profile.name,
        });
        return;
      }
      kernel.events?.notify(
        'error',
        `${banner.profile.name}: ${banner.message}`,
      );
    },
    onLaunchWithUrl: (profile) => {
      batchNavLaunchTarget.value = profile;
      batchNavTargets.value = [];
      batchNavOpen.value = true;
    },
    onLiveCheck: (targets) => {
      liveCheckTargets.value = [...targets];
      liveCheckOpen.value = true;
    },
    onSnapshot: (targets) => {
      snapshotTargets.value = [...targets];
      snapshotOpen.value = true;
    },
    onStealthAudit: (report) => {
      stealthReport.value = report;
      stealthOpen.value = true;
    },
  };

  return {
    actionsHooks,
    batchNavLaunchTarget,
    batchNavOpen,
    batchNavTargets,
    batchOpen,
    bulkEditOpen,
    bulkEditOptions,
    bulkEditTargets,
    cliOpen,
    cliTargets,
    confirmDelete,
    cookiesOpen,
    cookiesTarget,
    copySpecsOpen,
    copySpecsTargets,
    deleteLoading,
    deleteOpen,
    deleteTargets,
    handleBulkEditApplied,
    importOpen,
    importZipOpen,
    liveCheckOpen,
    liveCheckTargets,
    mountedDialogs,
    openCliModal,
    openCookiesModal,
    openCreateModal,
    openInspectById,
    openInspectSheet,
    profileSheetOpen,
    profileSheetSection,
    recheckStealth,
    settingsOpen,
    snapshotOpen,
    snapshotTargets,
    stealthOpen,
    stealthReport,
    stealthRerunning,
  };
}
