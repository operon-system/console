<script lang="ts" setup>
import type { Component } from 'vue';

import type { BrowserProfileRecord } from '../api/browsers';

import { computed, defineAsyncComponent, inject, ref, watch } from 'vue';
import { routeLocationKey } from 'vue-router';

import {
  OperonVxeTableSkeleton,
  Page,
  SecondarySidebarPortal,
} from '@operon/common-ui';
import {
  useGatewayHeartbeat,
  useIsStandalone,
  useSecondarySidebar,
} from '@operon/kernel';
import { StandaloneBrand, StandaloneHeaderControls } from '@operon/layouts';

import {
  DropdownMenuItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  Cpu,
  Globe,
  History,
  Layers,
  Server,
  Settings2,
  ShieldCheck,
  Trash2,
} from '@lucide/vue';

import BrowserNotificationBell from '../components/BrowserNotificationBell.vue';
import BrowserFormSheet from '../components/browsers/browser-form-sheet.vue';
import CommandCenterHud from '../components/browsers/command-center-hud.vue';
import ProfilesPanel from '../components/browsers/profiles-panel.vue';
import SseMissionPanel from '../components/browsers/sse-mission-panel.vue';
import GatewayNodeSwitcher from '../components/GatewayNodeSwitcher.vue';
import { useBrowserActions } from '../composables/use-browser-actions';
import { useBrowserDialogs } from '../composables/use-browser-dialogs';
import { useBrowserLiveSync } from '../composables/use-browser-live-sync';
import { $t } from '../locales';
import { useBrowserActivityStore } from '../stores/browser-activity';
import { useBrowserDriversStore } from '../stores/browser-drivers';
import { useBrowserEventsStore } from '../stores/browser-events';
import { useBrowserSessionsStore } from '../stores/browser-sessions';
import { useBrowserTrashStore } from '../stores/browser-trash';
import { useBrowsersStore } from '../stores/browsers';
import { useBrowserNotificationStore } from '../stores/notification';
import { useProxiesStore } from '../stores/proxies';

defineOptions({ name: 'BrowsersView' });

const isStandalone = useIsStandalone();
const notificationStore = isStandalone ? useBrowserNotificationStore() : null;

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
const SessionsPanel = createAsyncPanel(
  () => import('../components/browsers/sessions-panel.vue'),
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
const LiveCheckDialog = defineAsyncComponent(
  () => import('../components/browsers/live-check-dialog.vue'),
);
const ProfileBundleImportDialog = defineAsyncComponent(
  () => import('../components/browsers/profile-bundle-import-dialog.vue'),
);
const StealthAuditDialog = defineAsyncComponent(
  () => import('../components/browsers/stealth-audit-dialog.vue'),
);

type CenterPanel =
  | 'activity'
  | 'drivers'
  | 'profiles'
  | 'proxies'
  | 'sessions'
  | 'trash';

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
const sessionsStore = useBrowserSessionsStore();
const eventsStore = useBrowserEventsStore();

const gateway = useGatewayHeartbeat({ intervalMs: 5000 });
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
    icon: ShieldCheck,
    id: 'sessions',
    label: () => $t('browsers.cmd_tab_sessions'),
    onActivate: () => void sessionsStore.fetchSessions().catch(() => {}),
    onRefresh: () => sessionsStore.fetchSessions(),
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

const {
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
} = useBrowserDialogs({
  onWorkspaceReset: () => {
    if (activePanel.value === 'trash') {
      void trashStore.fetchTrash(store.scopeMode).catch(() => {});
    }
  },
});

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

useBrowserLiveSync({
  activePanel,
  isGatewayHealthy: gateway.isHealthy,
  onMountActivate: () => {
    if (getQueryPanel() === 'live') {
      secondarySidebar.open();
    }
    if (activePanel.value !== 'profiles') {
      centerTabs.find((tab) => tab.id === activePanel.value)?.onActivate?.();
    }
  },
  onReconnectActivate: () => {
    centerTabs.find((tab) => tab.id === activePanel.value)?.onActivate?.();
  },
});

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

watch(
  () => [maybeRoute?.query?.inspect, maybeRoute?.query?.section] as const,
  ([profileId, section]) => {
    if (typeof profileId !== 'string' || !profileId) return;
    const validSection =
      section === 'activity' ||
      section === 'fingerprint' ||
      section === 'network' ||
      section === 'overview'
        ? section
        : 'network';
    activePanel.value = 'profiles';
    const target = store.items.find((item) => item.id === profileId);
    if (target) {
      void openInspectSheet(target, validSection);
    }
  },
);

watch(activePanel, (panel) => {
  centerTabs.find((tab) => tab.id === panel)?.onActivate?.();
});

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

const browserActions = useBrowserActions(actionsHooks);

async function handleRecheckStealth(browserId: string) {
  await recheckStealth(browserId, browserActions.inspectStealth);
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

function openSingleDelete(profile: BrowserProfileRecord) {
  browserActions.requestDelete([profile]);
}

async function handleConfirmDelete(force: boolean) {
  await confirmDelete(force, pushBellNotification);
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
    <Page
      header-class="flex-nowrap min-h-13"
      content-class="flex min-h-0 flex-1 flex-col gap-3.5"
    >
      <template #header-left>
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
          <StandaloneBrand
            v-if="isStandalone"
            app-id="browser"
            label="Browser"
          />
          <TabsList
            class="scrollbar-none flex h-9 min-w-0 flex-nowrap items-center justify-start overflow-x-auto sm:inline-flex sm:w-fit"
          >
            <template v-for="tab in centerTabs" :key="tab.id">
              <span
                v-if="tab.id === 'trash'"
                aria-hidden="true"
                class="bg-border mx-1 h-4 w-px shrink-0"
              ></span>
              <TabsTrigger
                :value="tab.id"
                class="text-ui-label h-7 shrink-0 whitespace-nowrap"
              >
                <component
                  :is="tab.icon"
                  :class="
                    isStandalone
                      ? 'hidden size-3.5 shrink-0 sm:block'
                      : undefined
                  "
                />
                <span>{{ tab.label() }}</span>
              </TabsTrigger>
            </template>
          </TabsList>
        </div>
      </template>

      <template #header-right>
        <CommandCenterHud
          :compact-mobile="isStandalone"
          :killing-all="store.killingAll"
          :queued-count="store.queuedIds.length"
          :running-count="store.stats.running"
          @cancel-queue="store.cancelLaunchQueue()"
          @kill-all="handleKillAll"
          @new-profile="openCreateModal"
          @open-batch="batchOpen = true"
          @open-settings="settingsOpen = true"
        />

        <div v-if="isStandalone" class="hidden shrink-0 sm:inline-flex">
          <GatewayNodeSwitcher />
        </div>

        <StandaloneHeaderControls v-if="isStandalone" current-app-id="browser">
          <template #notification>
            <BrowserNotificationBell />
          </template>
          <template #mobile-actions>
            <DropdownMenuItem
              @select="notificationStore?.openGatewayDialog('nodes')"
            >
              <Server />
              <span>{{ $t('browsers.nodes_manage_menu') }}</span>
            </DropdownMenuItem>
            <DropdownMenuItem @select="batchOpen = true">
              <Layers />
              <span>{{ $t('browsers.batch_btn') }}</span>
            </DropdownMenuItem>
            <DropdownMenuItem @select="settingsOpen = true">
              <Settings2 />
              <span>{{ $t('browsers.settings_btn') }}</span>
            </DropdownMenuItem>
          </template>
        </StandaloneHeaderControls>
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
              :on-refresh="handleRefreshActive"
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

          <TabsContent
            value="sessions"
            class="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <SessionsPanel
              @launch-profile="
                (id: string) => {
                  const target = store.items.find((b) => b.id === id);
                  if (target) void browserActions.toggleRun(target);
                }
              "
            />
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
        v-if="mountedDialogs.formSheet"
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
      <LiveCheckDialog
        v-if="mountedDialogs.liveCheck"
        v-model:open="liveCheckOpen"
        :targets="liveCheckTargets"
      />
    </Page>
  </Tabs>
</template>
