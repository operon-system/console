<script setup lang="ts">
import { computed, ref } from 'vue';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  Separator,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import {
  Ban,
  CheckCircle2,
  FolderLock,
  Globe,
  Layers,
  ShieldAlert,
} from '@lucide/vue';

import { $t } from '#/locales';

type IsolationMode = 'operon' | 'standard';

const mode = ref<IsolationMode>('operon');
const selectedId = ref('storefront-us');

const fleetProfiles = computed(() => [
  {
    badgeVariant: 'secondary' as const,
    folder: '~/profiles/storefront-us',
    icon: Globe,
    id: 'storefront-us',
    meta: $t('landing.previewProfile1Meta'),
    name: $t('landing.previewProfile1Title'),
    paused: false,
    status: $t('landing.browserStatusRunning'),
  },
  {
    badgeVariant: 'outline' as const,
    folder: '~/profiles/campaign-eu',
    icon: Layers,
    id: 'campaign-eu',
    meta: $t('landing.previewProfile2Meta'),
    name: $t('landing.previewProfile2Title'),
    paused: false,
    status: $t('landing.browserStatusSynced'),
  },
  {
    badgeVariant: 'destructive' as const,
    folder: '~/profiles/qa-monitor-04',
    icon: ShieldAlert,
    id: 'qa-monitor-04',
    meta: $t('landing.previewProfile3Meta'),
    name: $t('landing.previewProfile3Title'),
    paused: true,
    status: $t('landing.browserStatusBlocked'),
  },
]);

const activeProfile = computed(
  () =>
    fleetProfiles.value.find((item) => item.id === selectedId.value) ??
    fleetProfiles.value[0],
);

function handleModeChange(value: unknown) {
  if (value === 'operon' || value === 'standard') {
    mode.value = value;
  }
}
</script>

<template>
  <div
    class="grid h-full grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-none"
  >
    <div class="flex flex-col gap-4 p-4 sm:p-6 lg:col-span-7">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          :model-value="mode"
          @update:model-value="handleModeChange"
        >
          <ToggleGroupItem value="operon">
            {{ $t('landing.browserCompareOpnTitle') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="standard">
            {{ $t('landing.browserCompareStdTitle') }}
          </ToggleGroupItem>
        </ToggleGroup>

        <Badge :variant="mode === 'operon' ? 'default' : 'destructive'">
          {{
            mode === 'operon'
              ? $t('landing.browserCompareOpnBadge')
              : $t('landing.browserCompareStdBadge')
          }}
        </Badge>
      </div>

      <Alert :variant="mode === 'standard' ? 'destructive' : 'default'">
        <Ban v-if="mode === 'standard'" />
        <CheckCircle2 v-else />
        <AlertTitle>
          {{
            mode === 'standard'
              ? $t('landing.browserCompareStdPoint1')
              : $t('landing.browserCompareOpnPoint1')
          }}
        </AlertTitle>
        <AlertDescription>
          {{
            mode === 'standard'
              ? $t('landing.browserCompareStdPoint2')
              : $t('landing.browserCompareOpnPoint2')
          }}
        </AlertDescription>
      </Alert>

      <ItemGroup>
        <template v-for="(profile, index) in fleetProfiles" :key="profile.id">
          <ItemSeparator v-if="index > 0" />
          <Item
            as="button"
            type="button"
            size="sm"
            :data-active="profile.id === activeProfile?.id || undefined"
            class="landing-interactive-row w-full text-left data-active:bg-muted/70"
            @click="selectedId = profile.id"
          >
            <ItemMedia variant="icon">
              <component :is="profile.icon" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle class="text-xs font-medium">
                {{ profile.name }}
              </ItemTitle>
              <ItemDescription class="text-xs">
                {{ profile.meta }}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Badge :variant="profile.badgeVariant">
                {{ profile.status }}
              </Badge>
            </ItemActions>
          </Item>
        </template>
      </ItemGroup>
    </div>

    <div
      v-if="activeProfile"
      class="flex flex-col gap-4 border-t border-border/60 bg-muted/20 p-4 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
    >
      <div class="flex items-center justify-between gap-2">
        <div
          class="flex items-center gap-2 text-sm font-medium text-foreground"
        >
          <FolderLock class="size-4 text-primary" />
          <span>{{ activeProfile.name }}</span>
        </div>
        <Badge :variant="activeProfile.badgeVariant">
          {{ activeProfile.status }}
        </Badge>
      </div>

      <Separator />

      <div class="flex flex-col gap-3 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.browserFieldDir') }}
          </span>
          <span class="truncate font-mono text-foreground">
            {{ mode === 'operon' ? activeProfile.folder : '~/Chrome/Default' }}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.browserFieldCookies') }}
          </span>
          <Badge :variant="mode === 'operon' ? 'secondary' : 'destructive'">
            {{
              mode === 'operon'
                ? $t('landing.browserIsolatedValue')
                : $t('landing.browserLeakValue')
            }}
          </Badge>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.browserFieldProxy') }}
          </span>
          <span class="text-right font-medium text-foreground">
            {{
              activeProfile.paused
                ? $t('landing.browserProxyPaused')
                : $t('landing.browserProxyReady')
            }}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.browserFieldDevice') }}
          </span>
          <span class="text-right font-medium text-foreground">
            {{
              mode === 'operon'
                ? $t('landing.browserDeviceMatched')
                : $t('landing.browserDeviceExposed')
            }}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.browserFieldBot') }}
          </span>
          <Badge :variant="mode === 'operon' ? 'secondary' : 'destructive'">
            {{
              mode === 'operon'
                ? $t('landing.browserBotClean')
                : $t('landing.browserBotDetected')
            }}
          </Badge>
        </div>
      </div>
    </div>
  </div>
</template>
