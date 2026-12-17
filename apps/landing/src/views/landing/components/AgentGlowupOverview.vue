<script setup lang="ts">
import { computed, ref } from 'vue';

import {
  Badge,
  Bubble,
  BubbleContent,
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Message,
  MessageAvatar,
  MessageContent,
  MessageGroup,
  Progress,
  ToggleGroup,
  ToggleGroupItem,
  Trace,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@operon-core/shadcn-ui';

import { Bot, Sparkles, User } from '@lucide/vue';

import { $t } from '#/locales';

const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "operon": {
      "command": "opn",
      "args": ["mcp"]
    }
  }
}`;

type AgentScenario = 'adapt' | 'recall';

const scenario = ref<AgentScenario>('adapt');

const scenarioContent = computed(() =>
  scenario.value === 'adapt'
    ? {
        badge: $t('landing.agentStep2Badge'),
        progress: 72,
        reply: $t('landing.agentReply1'),
        trace: $t('landing.agentStep2Title'),
        userPrompt: $t('landing.agentUserPrompt1'),
      }
    : {
        badge: $t('landing.agentStep1Badge'),
        progress: 48,
        reply: $t('landing.agentReply2'),
        trace: $t('landing.agentStep1Title'),
        userPrompt: $t('landing.agentUserPrompt2'),
      },
);

function handleScenarioChange(value: unknown) {
  if (value === 'adapt' || value === 'recall') {
    scenario.value = value;
  }
}
</script>

<template>
  <div
    class="grid h-full grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-none"
  >
    <div class="flex flex-col justify-between gap-4 p-4 sm:p-6 lg:col-span-7">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          :model-value="scenario"
          @update:model-value="handleScenarioChange"
        >
          <ToggleGroupItem value="adapt">
            {{ $t('landing.agentStep2Title') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="recall">
            {{ $t('landing.agentStep1Title') }}
          </ToggleGroupItem>
        </ToggleGroup>

        <Badge variant="secondary">
          {{ scenarioContent.badge }}
        </Badge>
      </div>

      <MessageGroup class="flex flex-col gap-3">
        <Message align="end">
          <MessageAvatar>
            <User class="size-4 text-muted-foreground" />
          </MessageAvatar>
          <MessageContent>
            <Bubble align="end" variant="default">
              <BubbleContent class="text-xs">
                {{ scenarioContent.userPrompt }}
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>

        <Message align="start">
          <MessageAvatar>
            <Bot class="size-4 text-primary" />
          </MessageAvatar>
          <MessageContent>
            <Trace>
              <TraceLine status="running">
                <TraceIcon>
                  <Sparkles />
                </TraceIcon>
                <TraceTitle class="shimmer text-xs">
                  {{ scenarioContent.trace }}
                </TraceTitle>
              </TraceLine>
            </Trace>
            <Bubble align="start" variant="tinted">
              <BubbleContent class="text-xs">
                {{ scenarioContent.reply }}
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>
      </MessageGroup>

      <div class="flex flex-col gap-1.5 rounded-lg bg-muted/40 p-3">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium text-foreground">
            {{ $t('landing.agentMemoryTitle') }}
          </span>
          <span class="font-mono text-muted-foreground">
            {{ scenarioContent.progress }}%
          </span>
        </div>
        <Progress :model-value="scenarioContent.progress" />
      </div>
    </div>

    <div
      class="flex flex-col justify-between gap-4 border-t border-border/60 bg-muted/20 p-4 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
    >
      <div class="flex flex-col gap-3">
        <CodeBlock variant="default" size="sm">
          <CodeBlockHeader>
            <CodeBlockTitle>
              {{ $t('landing.previewMcpSnippetLabel') }}
            </CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton
                :aria-label="$t('landing.previewMcpCopyAria')"
                :value="MCP_CONFIG_SNIPPET"
              />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent class="text-xs">
            {{ MCP_CONFIG_SNIPPET }}
          </CodeBlockContent>
        </CodeBlock>

        <p class="text-xs leading-relaxed text-muted-foreground">
          {{ $t('landing.agentMcpDesc') }}
        </p>
      </div>

      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="text-muted-foreground">
          {{ $t('landing.agentLoopTitle') }}
        </span>
        <Badge variant="outline">{{ $t('landing.agentLoopBadge') }}</Badge>
      </div>
    </div>
  </div>
</template>
