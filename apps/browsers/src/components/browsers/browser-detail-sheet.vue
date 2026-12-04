<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  useId,
  watch,
} from 'vue';

import { useAsyncAction } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  ScrollArea,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import {
  Activity,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cookie,
  Copy,
  CopyPlus,
  Globe,
  HardDrive,
  History,
  Monitor,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  X,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';
import { formatBrowserTimestamp, formatProxyDisplay } from './columns';

defineOptions({ name: 'BrowserDetailSheet' });

const props = defineProps<{
  profile: BrowserProfileRecord | null;
}>();

const emit = defineEmits<{
  cookies: [profile: BrowserProfileRecord];
  delete: [profile: BrowserProfileRecord];
  edit: [profile: BrowserProfileRecord];
}>();

const open = defineModel<boolean>('open', { default: false });

const isSmallScreen = ref(false);
let mediaQuery: MediaQueryList | null = null;
const sheetId = useId();
provide('DISMISSABLE_DRAWER_ID', sheetId);

function updateViewport(event?: MediaQueryList | MediaQueryListEvent) {
  isSmallScreen.value = Boolean(event?.matches);
}

const kernel = useKernel();
const store = useBrowsersStore();

const activeTab = ref('overview');
const copiedKey = ref<null | string>(null);
const rawConfigOpen = ref(false);
const moveWorkspaceId = ref('');
const draftExtensions = ref<string[]>([]);
const newExtensionInput = ref('');
const activityFilter = ref<'all' | 'sessions' | 'visits'>('all');

const { execute: executeAction } = useAsyncAction();
const { execute: executeMove, isLoading: moving } = useAsyncAction();
const { execute: executeSaveExts, isLoading: savingExts } = useAsyncAction();
const { execute: executeClearActivity, isLoading: clearingActivity } =
  useAsyncAction();

let copyTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    mediaQuery = window.matchMedia('(max-width: 639px)');
    updateViewport(mediaQuery);
    mediaQuery.addEventListener('change', updateViewport);
  }
});

onBeforeUnmount(() => {
  clearTimeout(copyTimer);
  mediaQuery?.removeEventListener('change', updateViewport);
  mediaQuery = null;
});

watch(
  () => [open.value, props.profile?.id] as const,
  ([isOpen, profileId], prev) => {
    if (!isOpen) return;
    const openedNow = !prev || !prev[0];
    if (openedNow) {
      activeTab.value = 'overview';
      rawConfigOpen.value = false;
      activityFilter.value = 'all';
    }
    if (profileId) {
      void store.fetchBrowserActivity(profileId);
    }
  },
  { immediate: true },
);

watch(
  () => props.profile,
  (profile) => {
    moveWorkspaceId.value = profile?.workspaceId ?? '';
    draftExtensions.value = [...(profile?.extensions ?? [])];
    newExtensionInput.value = '';
  },
  { immediate: true },
);

const isMutating = computed(() =>
  Boolean(props.profile && store.isMutating(props.profile.id)),
);

const workspaceOptions = computed(() => kernel.workspace.items ?? []);

const isExtensionsDirty = computed(() => {
  if (!props.profile) return false;
  return (
    JSON.stringify(draftExtensions.value) !==
    JSON.stringify(props.profile.extensions ?? [])
  );
});

const proxySummary = computed(() => {
  const formatted = formatProxyDisplay(props.profile?.proxy);
  return formatted || $t('browsers.direct_badge');
});

const diskSizeFormatted = computed(() => {
  const bytes = props.profile?.diskSizeBytes;
  if (typeof bytes !== 'number' || Number.isNaN(bytes)) return '—';
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
});

const lastActiveFormatted = computed(() => {
  const raw = props.profile?.lastActivityAt;
  return raw ? formatBrowserTimestamp(raw) : $t('browsers.detail_never');
});

const fingerprintJson = computed(() =>
  JSON.stringify(props.profile?.fingerprintConfig ?? {}, null, 2),
);

const filteredActivityLogs = computed(() => {
  const logs = store.activityLogs;
  if (activityFilter.value === 'visits') {
    return logs.filter((item) => item.eventType === 'page_visit');
  }
  if (activityFilter.value === 'sessions') {
    return logs.filter((item) => item.eventType !== 'page_visit');
  }
  return logs;
});

async function copyText(key: string, value?: null | string) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    copiedKey.value = key;
    toast.success($t('common.copied'));
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedKey.value = null;
    }, 1500);
  } catch {
    toast.error($t('common.copyFailedLabel', { label: value }));
  }
}

async function handleToggleRun() {
  const profile = props.profile;
  if (!profile) return;
  await (profile.isOnline
    ? executeAction(() => store.stopProfile(profile.id), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.browser_stopped_profile', { name: profile.name }),
        tracking: { action: 'stopProfile', view: 'BrowserDetailSheet' },
      })
    : executeAction(() => store.launchProfile(profile.id), {
        errorFallback: $t('browsers.browser_action_failed'),
        success: $t('browsers.browser_started_profile', { name: profile.name }),
        tracking: { action: 'launchProfile', view: 'BrowserDetailSheet' },
      }));
}

async function handleSetDefault() {
  const profile = props.profile;
  if (!profile || profile.isDefault) return;
  await executeAction(() => store.makeDefaultProfile(profile.id), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: $t('browsers.default_set_success', { name: profile.name }),
    tracking: { action: 'setDefault', view: 'BrowserDetailSheet' },
  });
}

async function handleClone() {
  const profile = props.profile;
  if (!profile) return;
  await executeAction(() => store.cloneProfile(profile.id), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: (cloned) => $t('browsers.cloned_success', { name: cloned.name }),
    tracking: { action: 'cloneProfile', view: 'BrowserDetailSheet' },
  });
}

async function handleMoveWorkspace() {
  const profile = props.profile;
  const targetId = moveWorkspaceId.value;
  if (!profile || !targetId || targetId === profile.workspaceId) return;
  await executeMove(() => store.moveProfileToWorkspace(profile.id, targetId), {
    errorFallback: $t('browsers.browser_action_failed'),
    success: $t('browsers.moved_success'),
    tracking: { action: 'moveWorkspace', view: 'BrowserDetailSheet' },
  });
}

function addExtension() {
  const entries = newExtensionInput.value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (entries.length === 0) return;
  const next = [...draftExtensions.value];
  for (const entry of entries) {
    if (!next.includes(entry)) {
      next.push(entry);
    }
  }
  draftExtensions.value = next;
  newExtensionInput.value = '';
}

function removeExtension(target: string) {
  draftExtensions.value = draftExtensions.value.filter(
    (item) => item !== target,
  );
}

function resetExtensions() {
  draftExtensions.value = [...(props.profile?.extensions ?? [])];
  newExtensionInput.value = '';
}

async function handleSaveExtensions() {
  const profile = props.profile;
  if (!profile || !isExtensionsDirty.value) return;
  await executeSaveExts(
    () => store.updateExtensions(profile.id, draftExtensions.value),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: $t('browsers.updated_success', { name: profile.name }),
      tracking: { action: 'updateExtensions', view: 'BrowserDetailSheet' },
    },
  );
}

async function handleClearActivity() {
  const profileId = props.profile?.id;
  if (!profileId) return;
  await executeClearActivity(() => store.clearBrowserActivity(profileId), {
    errorFallback: $t('browsers.browser_action_failed'),
    tracking: { action: 'clearBrowserActivity', view: 'BrowserDetailSheet' },
  });
}

function handleActivityFilterChange(value: unknown) {
  if (value === 'all' || value === 'visits' || value === 'sessions') {
    activityFilter.value = value;
  }
}

function eventTypeLabel(eventType: string): string {
  switch (eventType) {
    case 'page_visit': {
      return $t('browsers.activity_event_page_visit');
    }
    case 'session_start': {
      return $t('browsers.activity_event_session_start');
    }
    case 'session_stop': {
      return $t('browsers.activity_event_session_stop');
    }
    case 'stealth_check': {
      return $t('browsers.activity_event_stealth_check');
    }
    default: {
      return eventType;
    }
  }
}

function eventTypeIcon(eventType: string) {
  switch (eventType) {
    case 'session_start': {
      return Play;
    }
    case 'session_stop': {
      return Square;
    }
    case 'stealth_check': {
      return ShieldCheck;
    }
    default: {
      return Globe;
    }
  }
}

function eventBadgeVariant(
  eventType: string,
): 'default' | 'outline' | 'secondary' {
  switch (eventType) {
    case 'page_visit': {
      return 'secondary';
    }
    case 'session_start': {
      return 'default';
    }
    default: {
      return 'outline';
    }
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      :open="open"
      modal
      :show-close-button="false"
      :side="isSmallScreen ? 'bottom' : 'right'"
      :class="
        cn(
          'flex w-full flex-col gap-0 overflow-hidden p-0',
          isSmallScreen
            ? 'max-h-[90dvh] rounded-t-xl'
            : 'h-dvh max-h-dvh sm:max-w-[580px]',
        )
      "
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        class="text-muted-foreground hover:text-foreground absolute top-3.5 right-3.5 z-10"
        :aria-label="$t('common.close')"
        :title="$t('common.close')"
        @click="open = false"
      >
        <X />
      </Button>
      <div
        v-if="isSmallScreen"
        aria-hidden="true"
        class="bg-muted-foreground/30 mx-auto mt-2.5 mb-0.5 h-1 w-9 shrink-0 rounded-full"
      ></div>

      <template v-if="profile">
        <SheetHeader
          class="border-border shrink-0 gap-3 border-b px-6 pt-5 pb-4 pr-12"
        >
          <div class="flex items-start gap-3">
            <div
              class="bg-muted/60 border-border relative flex size-10 shrink-0 items-center justify-center rounded-lg border"
            >
              <Monitor class="text-muted-foreground size-5" />
              <span
                :class="
                  cn(
                    'border-background absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2',
                    profile.isOnline ? 'bg-success' : 'bg-muted-foreground/40',
                  )
                "
                aria-hidden="true"
              ></span>
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-1.5">
              <SheetTitle
                class="truncate text-base leading-tight font-semibold"
              >
                {{ profile.name }}
              </SheetTitle>
              <SheetDescription class="sr-only">
                {{ profile.id }}
              </SheetDescription>

              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="border-border bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs transition-colors"
                  :title="$t('browsers.detail_copy_id')"
                  @click="copyText('id', profile.id)"
                >
                  <span>{{ profile.id }}</span>
                  <Check
                    v-if="copiedKey === 'id'"
                    class="text-success size-3"
                  />
                  <Copy v-else class="size-3 opacity-70" />
                </button>

                <Badge
                  v-if="profile.isOnline"
                  variant="outline"
                  class="border-success/30 bg-success/10 text-success"
                >
                  {{ $t('browsers.running_badge') }}
                </Badge>
                <Badge v-else variant="outline">
                  {{ $t('common.offline') }}
                </Badge>

                <Badge v-if="profile.isDefault" variant="secondary">
                  {{ $t('browsers.default_badge') }}
                </Badge>

                <Badge variant="outline" class="capitalize">
                  {{ profile.source }}
                </Badge>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                :variant="profile.isOnline ? 'destructive' : 'default'"
                :disabled="isMutating"
                @click="handleToggleRun"
              >
                <Spinner v-if="isMutating" data-icon="inline-start" />
                <Square v-else-if="profile.isOnline" data-icon="inline-start" />
                <Play v-else data-icon="inline-start" />
                <span>{{
                  profile.isOnline
                    ? $t('browsers.action_stop')
                    : $t('browsers.action_run')
                }}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                @click="emit('edit', profile)"
              >
                <Pencil data-icon="inline-start" />
                <span>{{ $t('common.edit') }}</span>
              </Button>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  :aria-label="$t('common.more')"
                  :title="$t('common.more')"
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-48">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    v-if="!profile.isDefault"
                    :disabled="isMutating"
                    @select="handleSetDefault"
                  >
                    <Star />
                    <span>{{ $t('browsers.action_set_default') }}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    :disabled="isMutating"
                    @select="handleClone"
                  >
                    <CopyPlus />
                    <span>{{ $t('browsers.action_duplicate') }}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem @select="emit('cookies', profile)">
                    <Cookie />
                    <span>{{ $t('browsers.action_cookies') }}</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  @select="emit('delete', profile)"
                >
                  <Trash2 />
                  <span>{{ $t('common.delete') }}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </SheetHeader>

        <Tabs
          v-model="activeTab"
          :unmount-on-hide="false"
          class="flex min-h-0 flex-1 flex-col gap-0"
        >
          <div class="border-border shrink-0 border-b px-6 py-2.5">
            <TabsList class="grid w-full grid-cols-4">
              <TabsTrigger value="overview">
                {{ $t('browsers.detail_overview') }}
              </TabsTrigger>
              <TabsTrigger value="fingerprint">
                {{ $t('browsers.detail_fingerprint') }}
              </TabsTrigger>
              <TabsTrigger value="extensions" class="gap-1.5">
                <span>{{ $t('browsers.detail_extensions') }}</span>
                <Badge
                  v-if="(profile.extensions?.length ?? 0) > 0"
                  variant="secondary"
                  class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
                >
                  {{ profile.extensions?.length }}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="activity" class="gap-1.5">
                <span>{{ $t('browsers.detail_activity') }}</span>
                <Badge
                  v-if="store.activityLogs.length > 0"
                  variant="secondary"
                  class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
                >
                  {{ store.activityLogs.length }}
                </Badge>
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea
            class="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]]:max-h-[inherit]"
          >
            <div class="px-6 py-5">
              <!-- Overview Tab -->
              <TabsContent value="overview" class="mt-0 flex flex-col gap-4">
                <div class="grid grid-cols-3 gap-2.5">
                  <Card class="gap-1 py-3 px-3.5 shadow-none">
                    <div
                      class="text-muted-foreground flex items-center gap-1.5 text-xs"
                    >
                      <Globe class="size-3.5 shrink-0" />
                      <span class="truncate">{{
                        $t('browsers.col_proxy')
                      }}</span>
                    </div>
                    <div
                      class="truncate text-sm font-medium"
                      :title="proxySummary"
                    >
                      {{ proxySummary }}
                    </div>
                  </Card>

                  <Card class="gap-1 py-3 px-3.5 shadow-none">
                    <div
                      class="text-muted-foreground flex items-center gap-1.5 text-xs"
                    >
                      <HardDrive class="size-3.5 shrink-0" />
                      <span class="truncate">{{
                        $t('browsers.detail_disk_size')
                      }}</span>
                    </div>
                    <Skeleton
                      v-if="
                        store.detailLoading &&
                        profile.diskSizeBytes === undefined
                      "
                      class="mt-0.5 h-5 w-16"
                    />
                    <div
                      v-else
                      class="truncate text-sm font-medium tabular-nums"
                    >
                      {{ diskSizeFormatted }}
                    </div>
                  </Card>

                  <Card class="gap-1 py-3 px-3.5 shadow-none">
                    <div
                      class="text-muted-foreground flex items-center gap-1.5 text-xs"
                    >
                      <Clock class="size-3.5 shrink-0" />
                      <span class="truncate">{{
                        $t('browsers.detail_last_active')
                      }}</span>
                    </div>
                    <div
                      class="truncate text-sm font-medium tabular-nums"
                      :title="lastActiveFormatted"
                    >
                      {{ lastActiveFormatted }}
                    </div>
                  </Card>
                </div>

                <Card
                  v-if="profile.isOnline"
                  class="border-success/30 bg-success/5 gap-2.5 py-3.5 shadow-none"
                >
                  <CardHeader
                    class="flex flex-row items-center justify-between gap-2 px-4 py-0"
                  >
                    <div class="flex items-center gap-2">
                      <span
                        class="bg-success size-2 rounded-full"
                        aria-hidden="true"
                      ></span>
                      <CardTitle class="text-sm font-medium">
                        {{ $t('browsers.detail_live_session') }}
                      </CardTitle>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <Badge
                        v-if="profile.pid"
                        variant="outline"
                        class="font-mono text-xs tabular-nums"
                      >
                        {{ profile.pid }} · :{{ profile.debuggingPort }}
                      </Badge>
                      <Badge
                        v-if="profile.tabCount && profile.tabCount > 0"
                        variant="secondary"
                        class="tabular-nums"
                      >
                        {{
                          $t('browsers.activity_tabs_count', {
                            count: profile.tabCount,
                          })
                        }}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent class="flex flex-col gap-2 px-4">
                    <div
                      v-if="profile.activeTitle || profile.activeUrl"
                      class="flex flex-col gap-0.5 text-xs"
                    >
                      <span
                        v-if="profile.activeTitle"
                        class="text-foreground truncate font-medium"
                      >
                        {{ profile.activeTitle }}
                      </span>
                      <span
                        v-if="profile.activeUrl"
                        class="text-muted-foreground truncate font-mono"
                      >
                        {{ profile.activeUrl }}
                      </span>
                    </div>

                    <div
                      v-if="profile.wsUrl"
                      class="bg-background/80 border-border flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5"
                    >
                      <span
                        :title="profile.wsUrl"
                        class="text-muted-foreground min-w-0 flex-1 truncate font-mono text-xs"
                      >
                        {{ profile.wsUrl }}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        :aria-label="$t('browsers.detail_cdp_ws')"
                        :title="$t('common.copy')"
                        @click="copyText('ws', profile.wsUrl)"
                      >
                        <Check v-if="copiedKey === 'ws'" class="text-success" />
                        <Copy v-else />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card class="gap-0 overflow-hidden py-0 shadow-none">
                  <div class="border-border border-b px-4 py-2.5">
                    <span class="text-sm font-medium">
                      {{ $t('browsers.detail_config_section') }}
                    </span>
                  </div>

                  <ItemGroup>
                    <Item size="sm">
                      <ItemContent>
                        <ItemTitle class="text-muted-foreground font-normal">
                          {{ $t('browsers.field_group') }}
                        </ItemTitle>
                      </ItemContent>
                      <ItemActions>
                        <Badge variant="secondary" class="font-mono">
                          {{ profile.groupName || 'default' }}
                        </Badge>
                      </ItemActions>
                    </Item>

                    <template v-if="(profile.tags?.length ?? 0) > 0">
                      <ItemSeparator />
                      <Item size="sm">
                        <ItemContent>
                          <ItemTitle class="text-muted-foreground font-normal">
                            {{ $t('browsers.detail_tags') }}
                          </ItemTitle>
                        </ItemContent>
                        <ItemActions class="flex-wrap justify-end">
                          <Badge
                            v-for="tag in profile.tags"
                            :key="tag"
                            variant="outline"
                          >
                            #{{ tag }}
                          </Badge>
                        </ItemActions>
                      </Item>
                    </template>

                    <template v-if="profile.userAgent">
                      <ItemSeparator />
                      <Item size="sm">
                        <ItemContent>
                          <ItemTitle class="text-muted-foreground font-normal">
                            {{ $t('browsers.field_ua') }}
                          </ItemTitle>
                          <ItemDescription class="font-mono text-xs break-all">
                            {{ profile.userAgent }}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            :aria-label="$t('common.copy')"
                            @click="copyText('ua', profile.userAgent)"
                          >
                            <Check
                              v-if="copiedKey === 'ua'"
                              class="text-success"
                            />
                            <Copy v-else />
                          </Button>
                        </ItemActions>
                      </Item>
                    </template>

                    <template v-if="(profile.startupUrls?.length ?? 0) > 0">
                      <ItemSeparator />
                      <Item size="sm">
                        <ItemContent>
                          <ItemTitle class="text-muted-foreground font-normal">
                            {{ $t('browsers.detail_startup_urls') }}
                          </ItemTitle>
                          <div class="flex flex-wrap gap-1.5 pt-1">
                            <Badge
                              v-for="url in profile.startupUrls"
                              :key="url"
                              variant="outline"
                              class="max-w-full truncate font-mono"
                            >
                              {{ url }}
                            </Badge>
                          </div>
                        </ItemContent>
                      </Item>
                    </template>

                    <template v-if="(profile.startupFlags?.length ?? 0) > 0">
                      <ItemSeparator />
                      <Item size="sm">
                        <ItemContent>
                          <ItemTitle class="text-muted-foreground font-normal">
                            {{ $t('browsers.detail_startup_flags') }}
                          </ItemTitle>
                          <div class="flex flex-wrap gap-1.5 pt-1">
                            <Badge
                              v-for="flag in profile.startupFlags"
                              :key="flag"
                              variant="outline"
                              class="max-w-full truncate font-mono"
                            >
                              {{ flag }}
                            </Badge>
                          </div>
                        </ItemContent>
                      </Item>
                    </template>

                    <template v-if="workspaceOptions.length > 1">
                      <ItemSeparator />
                      <Item size="sm" class="flex-nowrap gap-3">
                        <ItemContent>
                          <ItemTitle class="text-muted-foreground font-normal">
                            {{ $t('browsers.action_move_workspace') }}
                          </ItemTitle>
                        </ItemContent>
                        <ItemActions class="w-60 shrink-0 gap-1.5">
                          <Select v-model="moveWorkspaceId">
                            <SelectTrigger class="h-8 flex-1">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem
                                  v-for="ws in workspaceOptions"
                                  :key="ws.id"
                                  :value="ws.id"
                                >
                                  {{ ws.name }} ({{ ws.slug }})
                                </SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            :disabled="
                              moving ||
                              profile.isOnline ||
                              !moveWorkspaceId ||
                              moveWorkspaceId === profile.workspaceId
                            "
                            @click="handleMoveWorkspace"
                          >
                            <Spinner v-if="moving" data-icon="inline-start" />
                            <ArrowRightLeft v-else data-icon="inline-start" />
                            <span>{{ $t('browsers.detail_move_btn') }}</span>
                          </Button>
                        </ItemActions>
                      </Item>
                    </template>

                    <ItemSeparator />
                    <Item size="sm">
                      <ItemContent>
                        <ItemTitle class="text-muted-foreground font-normal">
                          {{ $t('common.updatedAt') }} /
                          {{ $t('common.createdAt') }}
                        </ItemTitle>
                      </ItemContent>
                      <ItemActions
                        class="text-muted-foreground text-xs tabular-nums"
                      >
                        {{ formatBrowserTimestamp(profile.updatedAt) }} ·
                        {{ formatBrowserTimestamp(profile.createdAt) }}
                      </ItemActions>
                    </Item>
                  </ItemGroup>
                </Card>
              </TabsContent>

              <!-- Fingerprint Tab -->
              <TabsContent value="fingerprint" class="mt-0 flex flex-col gap-4">
                <Card class="gap-3 py-4 shadow-none">
                  <CardHeader class="px-4 py-0">
                    <CardTitle class="text-sm font-medium">
                      {{ $t('browsers.detail_hw_section') }}
                    </CardTitle>
                  </CardHeader>
                  <CardContent class="grid grid-cols-2 gap-3 px-4">
                    <div
                      class="bg-muted/30 flex flex-col gap-0.5 rounded-lg border px-3 py-2"
                    >
                      <span class="text-muted-foreground text-xs">
                        {{ $t('browsers.detail_os') }}
                      </span>
                      <span class="text-sm font-medium capitalize">
                        {{ profile.fingerprintConfig?.osPlatform || 'windows' }}
                      </span>
                    </div>

                    <div
                      class="bg-muted/30 flex flex-col gap-0.5 rounded-lg border px-3 py-2"
                    >
                      <span class="text-muted-foreground text-xs">
                        {{ $t('browsers.detail_cpu_ram') }}
                      </span>
                      <span class="text-sm font-medium tabular-nums">
                        {{
                          profile.fingerprintConfig?.hardwareConcurrency || 8
                        }}c /
                        {{ profile.fingerprintConfig?.deviceMemoryGb || 16 }}
                        GB
                      </span>
                    </div>

                    <div
                      class="bg-muted/30 flex flex-col gap-0.5 rounded-lg border px-3 py-2"
                    >
                      <span class="text-muted-foreground text-xs">
                        {{ $t('browsers.detail_viewport') }}
                      </span>
                      <span class="font-mono text-sm font-medium tabular-nums">
                        {{ profile.fingerprintConfig?.screenWidth || 1920 }}x{{
                          profile.fingerprintConfig?.screenHeight || 1080
                        }}
                      </span>
                    </div>

                    <div
                      class="bg-muted/30 flex flex-col gap-0.5 rounded-lg border px-3 py-2"
                    >
                      <span class="text-muted-foreground text-xs">
                        {{ $t('browsers.detail_tz_lang') }}
                      </span>
                      <span
                        class="truncate font-mono text-xs font-medium"
                        :title="`${profile.timezone || $t('browsers.detail_auto')} · ${profile.fingerprintConfig?.lang || 'en-US'}`"
                      >
                        {{ profile.timezone || $t('browsers.detail_auto') }} ·
                        {{ profile.fingerprintConfig?.lang || 'en-US' }}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card class="gap-0 overflow-hidden py-0 shadow-none">
                  <div class="border-border border-b px-4 py-2.5">
                    <span class="text-sm font-medium">
                      {{ $t('browsers.detail_privacy_section') }}
                    </span>
                  </div>
                  <ItemGroup>
                    <Item size="sm">
                      <ItemContent>
                        <ItemTitle class="text-muted-foreground font-normal">
                          {{ $t('browsers.detail_seed') }}
                        </ItemTitle>
                      </ItemContent>
                      <ItemActions class="gap-2">
                        <span
                          class="font-mono text-sm font-medium tabular-nums"
                        >
                          {{
                            profile.fingerprintConfig?.seed ||
                            $t('browsers.detail_auto')
                          }}
                        </span>
                        <Badge
                          v-if="profile.fingerprintConfig?.seed"
                          variant="secondary"
                        >
                          {{ $t('browsers.detail_deterministic') }}
                        </Badge>
                      </ItemActions>
                    </Item>

                    <ItemSeparator />

                    <Item size="sm">
                      <ItemContent>
                        <ItemTitle class="text-muted-foreground font-normal">
                          {{ $t('browsers.detail_webrtc') }}
                        </ItemTitle>
                      </ItemContent>
                      <ItemActions>
                        <Badge variant="outline" class="font-mono">
                          {{
                            profile.fingerprintConfig?.webrtcMode ||
                            'proxy_shielded'
                          }}
                        </Badge>
                      </ItemActions>
                    </Item>
                  </ItemGroup>
                </Card>

                <Collapsible v-model:open="rawConfigOpen">
                  <Card class="gap-0 overflow-hidden py-0 shadow-none">
                    <CollapsibleTrigger as-child>
                      <Button
                        type="button"
                        variant="ghost"
                        class="h-10 w-full justify-between rounded-none px-4"
                      >
                        <span class="text-sm font-medium">
                          {{ $t('browsers.detail_raw_config') }}
                        </span>
                        <ChevronDown
                          :class="
                            cn(
                              'transition-transform duration-150',
                              rawConfigOpen && 'rotate-180',
                            )
                          "
                        />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <Separator />
                      <div class="p-3">
                        <CodeBlock size="sm">
                          <CodeBlockHeader>
                            <CodeBlockTitle>fingerprintConfig</CodeBlockTitle>
                            <CodeBlockActions>
                              <CodeBlockCopyButton :value="fingerprintJson" />
                            </CodeBlockActions>
                          </CodeBlockHeader>
                          <CodeBlockContent wrap>
                            {{ fingerprintJson }}
                          </CodeBlockContent>
                        </CodeBlock>
                      </div>
                    </CollapsibleContent>
                  </Card>
                </Collapsible>
              </TabsContent>

              <!-- Extensions Tab -->
              <TabsContent value="extensions" class="mt-0 flex flex-col gap-4">
                <div class="flex flex-col gap-1.5">
                  <InputGroup>
                    <InputGroupInput
                      v-model="newExtensionInput"
                      placeholder="ublock, /path/to/unpacked"
                      @keydown.enter.prevent="addExtension"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        :disabled="!newExtensionInput.trim()"
                        @click="addExtension"
                      >
                        <Plus data-icon="inline-start" />
                        <span>{{ $t('common.add') }}</span>
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                  <p class="text-muted-foreground text-xs">
                    {{ $t('browsers.detail_extensions_hint') }}
                  </p>
                </div>

                <Card
                  v-if="draftExtensions.length > 0"
                  class="gap-0 overflow-hidden py-0 shadow-none"
                >
                  <ItemGroup>
                    <template
                      v-for="(ext, index) in draftExtensions"
                      :key="ext"
                    >
                      <ItemSeparator v-if="index > 0" />
                      <Item size="sm">
                        <ItemMedia variant="icon">
                          <CheckCircle2 class="text-success" />
                        </ItemMedia>
                        <ItemContent>
                          <ItemTitle class="min-w-0 truncate font-mono text-xs">
                            {{ ext }}
                          </ItemTitle>
                        </ItemContent>
                        <ItemActions>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            :aria-label="$t('common.remove')"
                            :title="$t('common.remove')"
                            @click="removeExtension(ext)"
                          >
                            <X />
                          </Button>
                        </ItemActions>
                      </Item>
                    </template>
                  </ItemGroup>
                </Card>

                <Empty v-else class="border py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Puzzle />
                    </EmptyMedia>
                    <EmptyTitle>
                      {{ $t('browsers.detail_extensions_empty') }}
                    </EmptyTitle>
                    <EmptyDescription>
                      {{ $t('browsers.detail_extensions_empty_desc') }}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>

                <div
                  v-if="isExtensionsDirty"
                  class="flex items-center justify-end gap-2"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    :disabled="savingExts"
                    @click="resetExtensions"
                  >
                    {{ $t('common.reset') }}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    :disabled="savingExts"
                    @click="handleSaveExtensions"
                  >
                    <Spinner v-if="savingExts" data-icon="inline-start" />
                    <span>{{ $t('browsers.detail_save_extensions') }}</span>
                  </Button>
                </div>
              </TabsContent>

              <!-- Activity Tab -->
              <TabsContent value="activity" class="mt-0 flex flex-col gap-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    :model-value="activityFilter"
                    @update:model-value="handleActivityFilterChange"
                  >
                    <ToggleGroupItem value="all">
                      {{ $t('common.all') }}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="visits">
                      {{ $t('browsers.detail_filter_visits') }}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="sessions">
                      {{ $t('browsers.detail_filter_sessions') }}
                    </ToggleGroupItem>
                  </ToggleGroup>

                  <div class="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      :disabled="store.activityLoading"
                      @click="store.fetchBrowserActivity(profile.id)"
                    >
                      <Spinner
                        v-if="store.activityLoading"
                        data-icon="inline-start"
                      />
                      <RefreshCw v-else data-icon="inline-start" />
                      <span>{{ $t('common.refresh') }}</span>
                    </Button>
                    <Button
                      v-if="store.activityLogs.length > 0"
                      type="button"
                      variant="ghost"
                      size="sm"
                      :disabled="clearingActivity"
                      @click="handleClearActivity"
                    >
                      <Trash2 data-icon="inline-start" />
                      <span>{{ $t('browsers.detail_activity_clear') }}</span>
                    </Button>
                  </div>
                </div>

                <div
                  v-if="
                    store.activityLoading && store.activityLogs.length === 0
                  "
                  class="flex items-center justify-center py-10"
                >
                  <Spinner />
                </div>

                <Empty
                  v-else-if="filteredActivityLogs.length === 0"
                  class="border py-10"
                >
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <History />
                    </EmptyMedia>
                    <EmptyTitle>
                      {{ $t('browsers.detail_activity_empty') }}
                    </EmptyTitle>
                    <EmptyDescription>
                      {{ $t('browsers.detail_activity_empty_desc') }}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>

                <div
                  v-else
                  class="border-border relative ml-2.5 flex flex-col gap-4 border-l pl-5"
                >
                  <div
                    v-for="item in filteredActivityLogs"
                    :key="item.id"
                    class="relative flex flex-col gap-1"
                  >
                    <span
                      class="border-border bg-background text-muted-foreground absolute top-0.5 -left-[29px] flex size-4 items-center justify-center rounded-full border"
                      aria-hidden="true"
                    >
                      <Activity class="size-2.5" />
                    </span>

                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-1.5">
                        <Badge
                          :variant="eventBadgeVariant(item.eventType)"
                          class="shrink-0 gap-1"
                        >
                          <component :is="eventTypeIcon(item.eventType)" />
                          <span>{{ eventTypeLabel(item.eventType) }}</span>
                        </Badge>
                        <Badge
                          v-if="item.tabCount && item.tabCount > 1"
                          variant="outline"
                          class="shrink-0 tabular-nums"
                        >
                          {{
                            $t('browsers.activity_tabs_count', {
                              count: item.tabCount,
                            })
                          }}
                        </Badge>
                      </div>
                      <span
                        class="text-muted-foreground shrink-0 text-xs tabular-nums"
                      >
                        {{ formatBrowserTimestamp(item.createdAt) }}
                      </span>
                    </div>

                    <div
                      v-if="item.title"
                      :title="item.title"
                      class="text-foreground truncate text-sm font-medium"
                    >
                      {{ item.title }}
                    </div>

                    <div
                      v-if="item.url"
                      class="flex items-center justify-between gap-1.5"
                    >
                      <span
                        :title="item.url"
                        class="text-muted-foreground min-w-0 truncate font-mono text-xs"
                      >
                        {{ item.url }}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        :aria-label="$t('common.copy')"
                        :title="$t('common.copy')"
                        @click="copyText(`act-${item.id}`, item.url)"
                      >
                        <Check
                          v-if="copiedKey === `act-${item.id}`"
                          class="text-success"
                        />
                        <Copy v-else />
                      </Button>
                    </div>

                    <div
                      v-if="item.detail"
                      class="text-muted-foreground text-xs"
                    >
                      {{ item.detail }}
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </template>
    </SheetContent>
  </Sheet>
</template>
