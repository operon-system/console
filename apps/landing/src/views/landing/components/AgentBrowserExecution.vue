<script setup lang="ts">
import { computed, ref } from 'vue';

import {
  Badge,
  Button,
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  Progress,
  Separator,
  Trace,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@operon-core/shadcn-ui';

import {
  ArrowRight,
  BookCheck,
  GitBranch,
  Globe,
  MousePointerClick,
  Terminal,
} from '@lucide/vue';

import { $t } from '#/locales';

const activeIndex = ref(0);

const steps = computed(() => [
  {
    badge: $t('landing.execStep1Badge'),
    description: $t('landing.execStep1Desc'),
    icon: Globe,
    payload: `{
  "tool": "open_profile",
  "profile": "Storefront-US",
  "proxy": "verified"
}`,
    title: $t('landing.execStep1Title'),
  },
  {
    badge: $t('landing.execStep2Badge'),
    description: $t('landing.execStep2Desc'),
    icon: MousePointerClick,
    payload: `{
  "tool": "devtools_mcp_capture",
  "target": "form[data-flow='invoice_sync']",
  "params": ["account_id", "period"]
}`,
    title: $t('landing.execStep2Title'),
  },
  {
    badge: $t('landing.execStep3Badge'),
    description: $t('landing.execStep3Desc'),
    icon: GitBranch,
    payload: `{
  "node": "n8n_branch",
  "on_ui_change": "auto_repair",
  "next": "export_csv"
}`,
    title: $t('landing.execStep3Title'),
  },
  {
    badge: $t('landing.execStep4Badge'),
    description: $t('landing.execStep4Desc'),
    icon: BookCheck,
    payload: `{
  "playbook": "portal_invoice_v2",
  "targets": 6,
  "mode": "local_only"
}`,
    title: $t('landing.execStep4Title'),
  },
]);

const currentStep = computed(
  () => steps.value[activeIndex.value] ?? steps.value[0],
);
const progressValue = computed(
  () => ((activeIndex.value + 1) / steps.value.length) * 100,
);

function nextStep() {
  activeIndex.value = (activeIndex.value + 1) % steps.value.length;
}
</script>

<template>
  <div
    class="grid h-full grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-none"
  >
    <div class="flex flex-col gap-4 p-4 sm:p-6 lg:col-span-7">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Badge variant="secondary">{{ $t('landing.execBadge') }}</Badge>
          <span class="text-sm font-medium text-foreground">
            {{ $t('landing.execTraceTitle') }}
          </span>
        </div>
        <Button size="sm" variant="outline" @click="nextStep">
          <span>{{ $t('landing.execNextStep') }}</span>
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>

      <div class="flex items-center gap-3">
        <Progress :model-value="progressValue" class="flex-1" />
        <span class="shrink-0 font-mono text-xs text-muted-foreground">
          {{ activeIndex + 1 }} / {{ steps.length }}
        </span>
      </div>

      <ItemGroup>
        <template v-for="(step, idx) in steps" :key="step.title">
          <ItemSeparator v-if="idx > 0" />
          <Item
            as="button"
            type="button"
            size="sm"
            :data-active="idx === activeIndex || undefined"
            class="landing-interactive-row w-full text-left data-active:bg-muted/70"
            @click="activeIndex = idx"
          >
            <ItemMedia variant="icon">
              <component :is="step.icon" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle class="text-xs font-medium">
                {{ step.title }}
              </ItemTitle>
              <ItemDescription class="text-xs">
                {{ step.description }}
              </ItemDescription>
            </ItemContent>
            <ItemActions class="hidden sm:flex">
              <Badge :variant="idx === activeIndex ? 'default' : 'outline'">
                {{ step.badge }}
              </Badge>
            </ItemActions>
          </Item>
        </template>
      </ItemGroup>
    </div>

    <div
      v-if="currentStep"
      class="flex flex-col justify-between gap-4 border-t border-border/60 bg-muted/20 p-4 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
    >
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">
            {{ $t('landing.execInspectorLabel') }}
          </span>
          <Badge variant="outline">
            {{ currentStep.badge }}
          </Badge>
        </div>

        <Trace>
          <TraceLine :status="activeIndex < 3 ? 'running' : undefined">
            <TraceIcon>
              <component :is="currentStep.icon" />
            </TraceIcon>
            <TraceTitle
              class="font-medium text-foreground"
              :class="{ shimmer: activeIndex < 3 }"
            >
              {{ currentStep.title }}
            </TraceTitle>
          </TraceLine>
          <TraceDescription class="pl-6 text-xs">
            {{ currentStep.description }}
          </TraceDescription>
        </Trace>

        <Separator />

        <CodeBlock variant="default" size="sm">
          <CodeBlockHeader>
            <CodeBlockTitle class="flex items-center gap-1.5">
              <Terminal class="size-3.5" />
              <span>{{ $t('landing.execBadge') }}</span>
            </CodeBlockTitle>
          </CodeBlockHeader>
          <CodeBlockContent class="text-xs">
            {{ currentStep.payload }}
          </CodeBlockContent>
        </CodeBlock>
      </div>

      <p class="text-xs text-muted-foreground">
        {{
          $t('landing.execStepLabel', {
            current: activeIndex + 1,
            total: steps.length,
          })
        }}
      </p>
    </div>
  </div>
</template>
