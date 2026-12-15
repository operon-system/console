<script setup lang="ts">
import { computed } from 'vue';

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { Bot, Globe, LockKeyhole, Terminal } from '@lucide/vue';

import { $t } from '#/locales';
import { handleSpotlightMove } from '#/utils/spotlight';

import AgentBrowserExecution from './AgentBrowserExecution.vue';
import AgentGlowupOverview from './AgentGlowupOverview.vue';
import BrowserIsolationOverview from './BrowserIsolationOverview.vue';
import VaultPrivacyOverview from './VaultPrivacyOverview.vue';

export type PreviewTabKey = 'agent' | 'agent-browser' | 'profiles' | 'vault';

const activePreviewTab = defineModel<PreviewTabKey>('activeTab', {
  default: 'agent-browser',
});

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
    class="flex scroll-mt-20 flex-col gap-6"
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

    <Card
      class="landing-spotlight-card gap-0 overflow-hidden py-0"
      @mousemove="handleSpotlightMove"
    >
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

        <CardContent class="p-0">
          <TabsContent value="agent-browser" class="mt-0 landing-tab-panel">
            <AgentBrowserExecution />
          </TabsContent>

          <TabsContent value="profiles" class="mt-0 landing-tab-panel">
            <BrowserIsolationOverview />
          </TabsContent>

          <TabsContent value="agent" class="mt-0 landing-tab-panel">
            <AgentGlowupOverview />
          </TabsContent>

          <TabsContent value="vault" class="mt-0 landing-tab-panel">
            <VaultPrivacyOverview />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  </section>
</template>
