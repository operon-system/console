<script lang="ts" setup>
import type { Component } from 'vue';

import type { BrowserProfileRecord, StealthAuditResult } from '../api/browsers';
import type {
  BulkEditOpenOptions,
  DriverFailureBannerPayload,
} from '../composables/use-browser-actions';

import {
  computed,
  defineAsyncComponent,
  inject,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { routeLocationKey } from 'vue-router';

import {
  OperonVxeTableSkeleton,
  Page,
  SecondarySidebarPortal,
  useAsyncAction,
} from '@operon/common-ui';
import { useDaemonHeartbeat, useSecondarySidebar } from '@operon/kernel';

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { Cpu, Globe, History, Server, Trash2 } from '@lucide/vue';

import BrowserFormSheet from '../components/browsers/browser-form-sheet.vue';
import CommandCenterHud from '../components/browsers/command-center-hud.vue';
import ProfilesPanel from '../components/browsers/profiles-panel.vue';
import SseMissionPanel from '../components/browsers/sse-mission-panel.vue';
import { useBrowserActions } from '../composables/use-browser-actions';
import { $t } from '../locales';
import { useBrowserActivityStore } from '../stores/browser-activity';
import { useBrowserDriversStore } from '../stores/browser-drivers';
import { useBrowserEventsStore } from '../stores/browser-events';
import { useBrowserTrashStore } from '../stores/browser-trash';
import { useBrowsersStore } from '../stores/browsers';
import { useProxiesStore } from '../stores/proxies';

defineOptions({ name: 'BrowsersView' });

function createAsyncPanel(loader: () => Promise<any>) {
  return defineAsyncComponent({
    delay: 120,
    loader,
    loadingComponent: OperonVxeTableSkeleton,
  });
}

const ActivityPanel = createAsyncPanel(
  () => import('../components/browsers/activity-panel.vue'),
);
const DriversPanel = createAsyncPanel(
  () => import('../components/drivers/drivers-panel.vue'),
);
const ProxiesPanel = createAsyncPanel(
  () => import('../components/proxies/proxies-panel.vue'),
);
const TrashPanel = createAsyncPanel(
  () => import('../components/browsers/trash-panel.vue'),
);
const BatchCreateDialog = defineAsyncComponent(
  () => import('../components/browsers/batch-create-dialog.vue'),
);
const BatchNavigateDialog = defineAsyncComponent(
  () => import('../components/browsers/batch-navigate-dialog.vue'),
);
const BrowserBulkEditSheet = defineAsyncComponent(
  () => import('../components/browsers/browser-bulk-edit-sheet.vue'),
);
const BrowserDeleteDialog = defineAsyncComponent(
  () => import('../components/browsers/browser-delete-dialog.vue'),
);
const BrowserImportCsvDialog = defineAsyncComponent(
  () => import('../components/browsers/browser-import-csv-dialog.vue'),
);
const BrowserSettingsSheet = defineAsyncComponent(
  () => import('../components/browsers/browser-settings-sheet.vue'),
);
const CliCommandDialog = defineAsyncComponent(
  () => import('../components/browsers/cli-command-dialog.vue'),
);
const CopySpecsDialog = defineAsyncComponent(
  () => import('../components/browsers/copy-specs-dialog.vue'),
);
const CookiesDialog = defineAsyncComponent(
  () => import('../components/browsers/cookies-dialog.vue'),
);
const LiveSnapshotDialog = defineAsyncComponent(
  () => import('../components/browsers/live-snapshot-dialog.vue'),
);
const ProfileBundleImportDialog = defineAsyncComponent(
  () => import('../components/browsers/profile-bundle-import-dialog.vue'),
);
const StealthAuditDialog = defineAsyncComponent(
  () => import('../components/browsers/stealth-audit-dialog.vue'),
);

type CenterPanel = 'activity' | 'drivers' | 'profiles' | 'proxies' | 'trash';

interface CenterTabDefinition {
  icon: Component;
  id: CenterPanel;
  label: () => string;
  onActivate?: () => void;
  onRefresh?: () => Promise<unknown>;
}

const store = useBrowsersStore();
const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();
const trashStore = useBrowserTrashStore();
const activityStore = useBrowserActivityStore();
const eventsStore = useBrowserEventsStore();

const daemon = useDaemonHeartbeat({ intervalMs: 5000 });
const { execute: executeDelete, isLoading: deleteLoading } = useAsyncAction();
const maybeRoute = inject(routeLocationKey, null);
const secondarySidebar = useSecondarySidebar();

const centerTabs: readonly CenterTabDefinition[] = [
  {
    icon: Globe,
    id: 'profiles',
    label: () => $t('browsers.cmd_tab_profiles'),
    onRefresh: async () => {
      await store.fetchBrowsers(store.hasResolved);
      await driversStore.fetchDrivers().catch(() => {});
    },
  },
  {
    icon: Server,
    id: 'proxies',
    label: () => $t('browsers.cmd_tab_proxies'),
    onActivate: () => void proxiesStore.fetchProxies().catch(() => {}),
    onRefresh: () => proxiesStore.fetchProxies(),
  },
  {
    icon: Cpu,
    id: 'drivers',
    label: () => $t('browsers.drivers_btn'),
    onRefresh: () => driversStore.fetchDrivers(),
  },
  {
    icon: Trash2,
    id: 'trash',
    label: () => $t('browsers.cmd_tab_trash'),
    onActivate: () =>
      void trashStore.fetchTrash(store.scopeMode).catch(() => {}),
    onRefresh: () => trashStore.fetchTrash(store.scopeMode),
  },
  {
    icon: History,
    id: 'activity',
    label: () => $t('browsers.cmd_tab_activity'),
    onActivate: () =>
      void activityStore.fetchWorkspaceActivity().catch(() => {}),
    onRefresh: () => activityStore.fetchWorkspaceActivity(),
  },
];

const validPanelIds = new Set<string>(centerTabs.map((t) => t.id));

function getQueryPanel(): string {
  return (
    (typeof maybeRoute?.query?.panel === 'string'
      ? maybeRoute.query.panel
      : new URLSearchParams(window.location.search).get('panel')) || ''
  );
}

function resolveInitialPanel(): CenterPanel {
  const queryPanel = getQueryPanel();
  return validPanelIds.has(queryPanel)
    ? (queryPanel as CenterPanel)
    : 'profiles';
}

const activePanel = ref<CenterPanel>(resolveInitialPanel());
const profileSheetOpen = ref(false);
const profileSheetSection = ref<
  'activity' | 'fingerprint' | 'network' | 'overview'
>('overview');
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
const mountedDialogs = reactive({
  batch: false,
  batchNav: false,
  bulkEdit: false,
  cli: false,
  cookies: false,
  copySpecs: false,
  del: false,
  imp: false,
  impZip: false,
  settings: false,
  snapshot: false,
  stealth: false,
});

watch(
  [
    batchOpen,
    batchNavOpen,
    bulkEditOpen,
    cliOpen,
    cookiesOpen,
    copySpecsOpen,
    deleteOpen,
    importOpen,
    importZipOpen,
    settingsOpen,
    snapshotOpen,
    stealthOpen,
  ],
  ([
    batch,
    batchNav,
    bulkEdit,
    cli,
    cookies,
    copySpecs,
    del,
    imp,
    impZip,
    settings,
    snapshot,
    stealth,
  ]) => {
    if (batch) mountedDialogs.batch = true;
    if (batchNav) mountedDialogs.batchNav = true;
    if (bulkEdit) mountedDialogs.bulkEdit = true;
    if (cli) mountedDialogs.cli = true;
    if (cookies) mountedDialogs.cookies = true;
    if (copySpecs) mountedDialogs.copySpecs = true;
    if (del) mountedDialogs.del = true;
    if (imp) mountedDialogs.imp = true;
    if (impZip) mountedDialogs.impZip = true;
    if (settings) mountedDialogs.settings = true;
    if (snapshot) mountedDialogs.snapshot = true;
    if (stealth) mountedDialogs.stealth = true;
  },
);
const deleteTargets = ref<BrowserProfileRecord[]>([]);
const launchFailureBanner = ref<DriverFailureBannerPayload | null>(null);
let clearSelectionFn: (() => void) | null = null;

const isDocumentVisible = ref(
  typeof document === 'undefined'
    ? true
    : document.visibilityState !== 'hidden',
);

function handleVisibilityChange() {
  isDocumentVisible.value = document.visibilityState !== 'hidden';
}

const runningProfiles = computed(() =>
  secondarySidebar.isOpen.value
    ? store.items.filter((item) => item.isRunning)
    : [],
);
const scopedLiveEvents = computed(() =>
  secondarySidebar.isOpen.value
    ? eventsStore.filterScopedEvents(store.scopeMode, store.activeWorkspaceId)
    : [],
);

let activityPollTimer: null | ReturnType<typeof setInterval> = null;

function syncActivityPolling() {
  if (activityPollTimer) {
    clearInterval(activityPollTimer);
    activityPollTimer = null;
  }
  if (
    activePanel.value === 'profiles' &&
    daemon.isHealthy.value &&
    store.stats.running > 0 &&
    isDocumentVisible.value
  ) {
    const intervalMs = eventsStore.sseStatus === 'open' ? 15_000 : 4000;
    activityPollTimer = setInterval(() => {
      void store.fetchBrowsers(true).catch(() => {});
    }, intervalMs);
  }
}

watch(
  [
    activePanel,
    () => daemon.isHealthy.value,
    () => store.stats.running > 0,
    isDocumentVisible,
    () => eventsStore.sseStatus,
  ],
  syncActivityPolling,
  { immediate: true },
);

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (getQueryPanel() === 'live') {
    secondarySidebar.open();
  }
  eventsStore.subscribeEvents();
  void store.fetchBrowsers(store.hasResolved).catch(() => {});
  void driversStore.fetchDrivers().catch(() => {});
  void proxiesStore.fetchProxies().catch(() => {});
  if (activePanel.value !== 'profiles') {
    centerTabs.find((tab) => tab.id === activePanel.value)?.onActivate?.();
  }
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }
  if (activityPollTimer) {
    clearInterval(activityPollTimer);
    activityPollTimer = null;
  }
  store.clearPendingRefresh();
  eventsStore.unsubscribeEvents();
});

watch(
  () => daemon.isHealthy.value,
  (healthy, wasHealthy) => {
    if (healthy && wasHealthy === false) {
      eventsStore.subscribeEvents();
      void store.fetchBrowsers().catch(() => {});
      void driversStore.fetchDrivers().catch(() => {});
      void proxiesStore.fetchProxies().catch(() => {});
      centerTabs.find((tab) => tab.id === activePanel.value)?.onActivate?.();
    }
  },
);

watch(
  () => maybeRoute?.query?.panel,
  (panel) => {
    if (panel === 'live') {
      secondarySidebar.open();
      return;
    }
    if (typeof panel === 'string' && validPanelIds.has(panel)) {
      activePanel.value = panel as CenterPanel;
    }
  },
);

watch(activePanel, (panel) => {
  centerTabs.find((tab) => tab.id === panel)?.onActivate?.();
});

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
    if (activePanel.value === 'trash') {
      void trashStore.fetchTrash(store.scopeMode).catch(() => {});
    }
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

function handleBundleImported(
  profileName: string,
  importedCookies: number,
  warnings: string[],
) {
  pushBellNotification(
    warnings.length > 0 ? 'warning' : 'success',
    $t('browsers.import_zip_done', {
      cookies: importedCookies,
      name: profileName,
    }),
  );
}

function handleBulkEditApplied() {
  clearSelectionFn?.();
  clearSelectionFn = null;
}

const browserActions = useBrowserActions({
  onBatchNavigate: (targets) => {
    batchNavLaunchTarget.value = null;
    batchNavTargets.value = [...targets];
    batchNavOpen.value = true;
  },
  onBulkEdit: (targets, options, clearSel) => {
    clearSelectionFn = clearSel ?? null;
    bulkEditTargets.value = [...targets];
    bulkEditOptions.value = options ?? { mode: 'full' };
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
    launchFailureBanner.value = banner;
  },
  onLaunchWithUrl: (profile) => {
    batchNavLaunchTarget.value = profile;
    batchNavTargets.value = [];
    batchNavOpen.value = true;
  },
  onSnapshot: (targets) => {
    snapshotTargets.value = [...targets];
    snapshotOpen.value = true;
  },
  onStealthAudit: (report) => {
    stealthReport.value = report;
    stealthOpen.value = true;
  },
});

async function handleRecheckStealth(browserId: string) {
  const profile = store.items.find((item) => item.id === browserId);
  if (!profile) return;
  stealthRerunning.value = true;
  try {
    await browserActions.inspectStealth(profile);
  } finally {
    stealthRerunning.value = false;
  }
}

const { pushBellNotification, runWithToast } = browserActions;

function handleBatchSaved(
  created: BrowserProfileRecord[],
  launchAfterCreate: boolean,
) {
  if (created.length > 0) {
    pushBellNotification(
      'success',
      $t('browsers.batch_created', { count: created.length }),
    );
    if (launchAfterCreate) {
      void browserActions.batchLaunch(created);
    }
  }
}

async function openInspectSheet(
  profile: BrowserProfileRecord,
  section: 'activity' | 'fingerprint' | 'network' | 'overview' = 'overview',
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

function openSingleDelete(profile: BrowserProfileRecord) {
  browserActions.requestDelete([profile]);
}

async function handleConfirmDelete(force: boolean) {
  if (deleteTargets.value.length === 0) return;
  const targets = deleteTargets.value;
  const result = await executeDelete(
    async () => {
      if (targets.length === 1 && targets[0]) {
        await store.removeProfile(targets[0].id, force);
        pushBellNotification(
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
      if (res.deleted.length > 0) {
        pushBellNotification('success', msg);
      } else {
        pushBellNotification('warning', msg);
      }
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

function handleFormSaved(mode: 'create' | 'restart' | 'update', name: string) {
  const key =
    mode === 'create' ? 'browsers.created_success' : 'browsers.updated_success';
  pushBellNotification('success', $t(key, { name }));
}

async function handleKillAll() {
  await runWithToast(async () => {
    const res = await store.killAllSessions();
    return res.message || $t('browsers.cmd_stop_all_done');
  });
}

async function handleRefreshActive() {
  await runWithToast(async () => {
    const activeTab = centerTabs.find((tab) => tab.id === activePanel.value);
    if (activeTab?.onRefresh) {
      await activeTab.onRefresh();
    }
    return '';
  });
}
</script>

<template>
  <Tabs
    v-model="activePanel"
    :unmount-on-hide="true"
    class="flex h-full min-h-0 flex-col"
  >
    <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5">
      <template #header-left>
        <TabsList
          class="scrollbar-none flex w-full max-w-full flex-nowrap items-center justify-start overflow-x-auto sm:inline-flex sm:w-fit"
        >
          <TabsTrigger
            v-for="tab in centerTabs"
            :key="tab.id"
            :value="tab.id"
            class="text-ui-label shrink-0 whitespace-nowrap"
          >
            <component :is="tab.icon" />
            <span>{{ tab.label() }}</span>
          </TabsTrigger>
        </TabsList>
      </template>

      <template #header-right>
        <CommandCenterHud
          :killing-all="store.killingAll"
          :queued-count="store.queuedIds.length"
          :running-count="store.stats.running"
          @cancel-queue="store.cancelLaunchQueue()"
          @kill-all="handleKillAll"
          @new-profile="openCreateModal"
          @open-batch="batchOpen = true"
          @open-settings="settingsOpen = true"
        />
      </template>

      <div
        class="grid min-h-0 flex-1 grid-cols-1 gap-4 transition-all duration-200"
      >
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <TabsContent
            value="profiles"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ProfilesPanel
              :actions="browserActions"
              :failure-banner="launchFailureBanner"
              :on-refresh="handleRefreshActive"
              @clear-failure-banner="launchFailureBanner = null"
              @inspect-profile="openInspectSheet"
              @open-drivers="activePanel = 'drivers'"
              @open-import="importOpen = true"
              @open-import-zip="importZipOpen = true"
            />
          </TabsContent>

          <TabsContent
            value="drivers"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DriversPanel embedded />
          </TabsContent>

          <TabsContent
            value="proxies"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ProxiesPanel />
          </TabsContent>

          <TabsContent
            value="trash"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <TrashPanel />
          </TabsContent>

          <TabsContent
            value="activity"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ActivityPanel @open-profile="openInspectById" />
          </TabsContent>
        </div>
      </div>

      <SecondarySidebarPortal
        :open="secondarySidebar.isOpen.value"
        :title="$t('browsers.cmd_telemetry_btn')"
        @update:open="
          (val) => (val ? secondarySidebar.open() : secondarySidebar.close())
        "
      >
        <SseMissionPanel
          :events="scopedLiveEvents"
          :is-mutating="store.isMutating"
          :last-event-at="eventsStore.lastEventAt"
          :running-profiles="runningProfiles"
          :sse-status="eventsStore.sseStatus"
          @clear-events="eventsStore.clearLiveEvents()"
          @focus-profile="browserActions.focusProfile"
          @inspect-profile="openInspectSheet"
          @inspect-target-id="openInspectById"
          @stop-profile="browserActions.toggleRun"
        />
      </SecondarySidebarPortal>

      <BrowserFormSheet
        v-model:open="profileSheetOpen"
        :initial-section="profileSheetSection"
        :target="store.detailTarget"
        @cli-command="
          (profile) => {
            profileSheetOpen = false;
            openCliModal([profile]);
          }
        "
        @cookies="
          (profile) => {
            profileSheetOpen = false;
            openCookiesModal(profile);
          }
        "
        @delete="
          (profile) => {
            profileSheetOpen = false;
            openSingleDelete(profile);
          }
        "
        @saved="handleFormSaved"
      />
      <BrowserImportCsvDialog
        v-if="mountedDialogs.imp"
        v-model:open="importOpen"
      />
      <ProfileBundleImportDialog
        v-if="mountedDialogs.impZip"
        v-model:open="importZipOpen"
        @imported="handleBundleImported"
      />
      <BatchCreateDialog
        v-if="mountedDialogs.batch"
        v-model:open="batchOpen"
        :presets="store.presets"
        @saved="handleBatchSaved"
      />
      <BatchNavigateDialog
        v-if="mountedDialogs.batchNav"
        v-model:open="batchNavOpen"
        :launch-target="batchNavLaunchTarget"
        :targets="batchNavTargets"
        @batch-submit="(payload) => void browserActions.batchNavigate(payload)"
        @launch-submit="
          (profile, url) =>
            void browserActions.toggleRun(profile, { startUrl: url })
        "
      />
      <BrowserSettingsSheet
        v-if="mountedDialogs.settings"
        v-model:open="settingsOpen"
        @saved="pushBellNotification('success', $t('browsers.settings_saved'))"
      />
      <CookiesDialog
        v-if="mountedDialogs.cookies"
        v-model:open="cookiesOpen"
        :profile="cookiesTarget"
      />
      <CliCommandDialog
        v-if="mountedDialogs.cli"
        v-model:open="cliOpen"
        :targets="cliTargets"
      />
      <CopySpecsDialog
        v-if="mountedDialogs.copySpecs"
        v-model:open="copySpecsOpen"
        :targets="copySpecsTargets"
      />
      <BrowserDeleteDialog
        v-if="mountedDialogs.del"
        v-model:open="deleteOpen"
        :targets="deleteTargets"
        :loading="deleteLoading"
        @confirm="handleConfirmDelete"
      />
      <BrowserBulkEditSheet
        v-if="mountedDialogs.bulkEdit"
        v-model:open="bulkEditOpen"
        :mode="bulkEditOptions.mode"
        :preset-values="bulkEditOptions.presetValues"
        :targets="bulkEditTargets"
        :visible-fields="bulkEditOptions.visibleFields"
        @applied="handleBulkEditApplied"
      />
      <StealthAuditDialog
        v-if="mountedDialogs.stealth"
        v-model:open="stealthOpen"
        :loading="stealthRerunning"
        :report="stealthReport"
        @recheck="handleRecheckStealth"
      />
      <LiveSnapshotDialog
        v-if="mountedDialogs.snapshot"
        v-model:open="snapshotOpen"
        :targets="snapshotTargets"
        @focus-profile="(profile) => void browserActions.focusProfile(profile)"
      />
    </Page>
  </Tabs>
</template>
