<script setup lang="ts">
import { computed } from 'vue';

import {
  Badge,
  CardContent,
  CardHeader,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { Bot, Globe, LockKeyhole, Terminal } from '@lucide/vue';

import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

import AgentBrowserExecution from './AgentBrowserExecution.vue';
import AgentGlowupOverview from './AgentGlowupOverview.vue';
import BrowserIsolationOverview from './BrowserIsolationOverview.vue';
import VaultPrivacyOverview from './VaultPrivacyOverview.vue';

export type PreviewTabKey = 'agent' | 'agent-browser' | 'profiles' | 'vault';

const activePreviewTab = defineModel<PreviewTabKey>('activeTab', {
  default: 'agent-browser',
});

const PREVIEW_COMPONENTS = {
  agent: AgentGlowupOverview,
  'agent-browser': AgentBrowserExecution,
  profiles: BrowserIsolationOverview,
  vault: VaultPrivacyOverview,
} as const;

const showcaseTabs = computed(() => [
  {
    icon: Terminal,
    title: $t('landing.previewTab0'),
    value: 'agent-browser' as const,
  },
  {
    icon: Globe,
    title: $t('landing.previewTab1'),
    value: 'profiles' as const,
  },
  {
    icon: Bot,
    title: $t('landing.previewTab2'),
    value: 'agent' as const,
  },
  {
    icon: LockKeyhole,
    title: $t('landing.previewTab3'),
    value: 'vault' as const,
  },
]);
</script>

<template>
  <section
    id="showcase"
    data-section="showcase"
    class="w-full scroll-mt-20 bg-background py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:px-10"
    >
      <div class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          {{ $t('landing.previewBadge') }}
        </Badge>
        <h2
          class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {{ $t('landing.previewTitle') }}
        </h2>
      </div>

      <SpotlightCard class="gap-0 overflow-hidden py-0" glow-color="primary">
        <Tabs v-model="activePreviewTab" class="flex flex-col gap-0">
          <CardHeader
            class="flex flex-col gap-3 bg-muted/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
          >
            <Badge variant="outline" class="w-fit font-mono text-xs">
              {{ $t('landing.previewVaultRow3Scope') }}
            </Badge>

            <TabsList
              class="grid h-auto w-full grid-cols-2 sm:w-auto sm:grid-cols-4"
            >
              <TabsTrigger
                v-for="tab in showcaseTabs"
                :key="tab.value"
                :value="tab.value"
                class="flex items-center justify-center gap-1.5"
              >
                <component :is="tab.icon" />
                <span class="truncate">{{ tab.title }}</span>
              </TabsTrigger>
            </TabsList>
          </CardHeader>

          <Separator />

          <CardContent class="grid p-0">
            <TabsContent
              v-for="tab in showcaseTabs"
              :key="tab.value"
              :value="tab.value"
              force-mount
              :inert="activePreviewTab !== tab.value || undefined"
              class="landing-tab-stack landing-tab-panel col-start-1 row-start-1 mt-0 h-full transition-opacity duration-200 data-[state=active]:z-10 data-[state=active]:opacity-100 data-[state=inactive]:pointer-events-none data-[state=inactive]:invisible data-[state=inactive]:opacity-0"
            >
              <component :is="PREVIEW_COMPONENTS[tab.value]" />
            </TabsContent>
          </CardContent>
        </Tabs>
      </SpotlightCard>
    </div>
  </section>
</template>
