<script setup lang="ts">
import type { ToolCallPart, ToolResultPart, UIMessage } from '@tanstack/ai';

import type { AiToolApproval, AiToolState } from '@operon-core/shadcn-ui';

import type { ChatCheckpointEntry } from '../types';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  Bubble,
  BubbleContent,
  Button,
  ButtonGroup,
  Checkpoint,
  CheckpointIcon,
  CheckpointTrigger,
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
  Message,
  MessageContent,
  MessageFooter,
  MessageMarkdown,
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
  Shimmer,
  Subagent,
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from '@operon-core/shadcn-ui';

import { Check, Copy, RotateCcw } from '@lucide/vue';

import { $t } from '../locales';
import ChatToolRichView from './ChatToolRichView.vue';

const props = defineProps<{
  checkpointsAfterTurn?: ChatCheckpointEntry[];
  isLast: boolean;
  isStreaming: boolean;
  message: UIMessage;
}>();

const emit = defineEmits<{
  approveInterrupt: [approved: boolean];
  launchBrowser: [profileId: string];
  reload: [];
  restoreCheckpoint: [checkpointId: string];
  retryGateway: [];
}>();

const copied = ref(false);
const isUser = computed(() => props.message.role === 'user');

interface ResolvedToolMeta {
  approval: AiToolApproval | undefined;
  error: string | undefined;
  input: unknown;
  output: unknown;
  rawContent: string;
  state: AiToolState;
}

function parseJsonSafe(raw: string): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function parseToolArgs(call: ToolCallPart): unknown {
  if (call.input !== undefined) return call.input;
  if (!call.arguments) return {};
  return parseJsonSafe(call.arguments);
}

const parsedToolCache = new Map<
  string,
  { argsRaw: string; input: unknown; outRaw: string; output: unknown }
>();

const toolMetaByCallId = computed(() => {
  const resultsByCallId = new Map<string, ToolResultPart>();
  for (const part of props.message.parts) {
    if (part.type === 'tool-result') {
      resultsByCallId.set(part.toolCallId, part);
    }
  }

  const meta = new Map<string, ResolvedToolMeta>();
  for (const part of props.message.parts) {
    if (part.type !== 'tool-call') continue;
    const res = resultsByCallId.get(part.id);
    let state: AiToolState = part.state as AiToolState;
    if (res) {
      if (res.outcome === 'denied') {
        state = 'output-denied';
      } else {
        state = res.state === 'error' ? 'output-error' : 'output-available';
      }
    }

    let approval: AiToolApproval | undefined;
    if (part.approval) {
      approval = {
        approved: part.approval.approved,
        id: part.approval.id,
        needsApproval: part.approval.needsApproval,
      };
    } else if (part.state === 'approval-requested') {
      approval = { id: part.id, needsApproval: true };
    }

    let rawContent = '';
    if (res) {
      rawContent =
        typeof res.content === 'string'
          ? res.content
          : JSON.stringify(res.content);
    } else if (part.output !== undefined) {
      rawContent = JSON.stringify(part.output);
    }

    const argsRaw = part.arguments ?? '';
    const prev = parsedToolCache.get(part.id);
    let input: unknown;
    if (part.input !== undefined) {
      input = part.input;
    } else if (prev && prev.argsRaw === argsRaw) {
      input = prev.input;
    } else {
      input = parseToolArgs(part);
    }
    const output =
      prev && prev.outRaw === rawContent
        ? prev.output
        : parseJsonSafe(rawContent);
    parsedToolCache.set(part.id, {
      argsRaw,
      input,
      outRaw: rawContent,
      output,
    });

    meta.set(part.id, {
      approval,
      error: res?.error,
      input,
      output,
      rawContent,
      state,
    });
  }
  return meta;
});

function getToolMeta(call: ToolCallPart): ResolvedToolMeta {
  return (
    toolMetaByCallId.value.get(call.id) ?? {
      approval: undefined,
      error: undefined,
      input: {},
      output: undefined,
      rawContent: '',
      state: call.state as AiToolState,
    }
  );
}

function partKey(part: UIMessage['parts'][number], idx: number): string {
  if (part.type === 'tool-call') return `tc-${part.id}`;
  if (part.type === 'tool-result') return `tr-${part.toolCallId}`;
  return `${part.type}-${idx}`;
}

function formatSubagentText(
  subagent: Extract<
    UIMessage['parts'][number],
    { type: 'subagent' }
  >['subagent'],
): string {
  return subagent.messages
    .flatMap((m) =>
      m.parts.filter((p) => p.type === 'text').map((p) => p.content),
    )
    .join('\n');
}

const fullPlainText = computed(() =>
  props.message.parts
    .filter((p) => p.type === 'text')
    .map((p) => p.content)
    .join('\n\n'),
);

let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  clearTimeout(copyResetTimer);
  parsedToolCache.clear();
});

async function copyMessage() {
  if (!fullPlainText.value || typeof navigator === 'undefined') return;
  try {
    await navigator.clipboard.writeText(fullPlainText.value);
    copied.value = true;
    clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copied.value = false;
    }, 1500);
  } catch {
    // ignore clipboard failures
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <Message :align="isUser ? 'end' : 'start'">
      <MessageContent>
        <Bubble
          :align="isUser ? 'end' : 'start'"
          :variant="isUser ? 'tinted' : 'ghost'"
          :class="!isUser ? 'w-full' : undefined"
        >
          <BubbleContent
            class="flex flex-col gap-3"
            :class="!isUser ? 'w-full' : undefined"
          >
            <Shimmer
              v-if="
                !isUser && isLast && isStreaming && message.parts.length === 0
              "
              as="span"
              :duration="1.5"
              class="text-xs text-muted-foreground"
            >
              {{ $t('chat.thinkingLabel') }}
            </Shimmer>

            <template
              v-for="(part, idx) in message.parts"
              :key="partKey(part, idx)"
            >
              <Reasoning
                v-if="part.type === 'thinking'"
                :is-streaming="isLast && isStreaming"
              >
                <ReasoningTrigger
                  :label="
                    isLast && isStreaming ? $t('chat.thinkingLabel') : undefined
                  "
                />
                <ReasoningContent>
                  <MessageMarkdown
                    :content="part.content"
                    :streaming="isLast && isStreaming"
                    class="text-xs text-muted-foreground"
                  />
                </ReasoningContent>
              </Reasoning>

              <Subagent
                v-else-if="part.type === 'subagent'"
                :default-open="part.subagent.status === 'running'"
                :name="part.subagent.name"
                :status="part.subagent.status"
                :summary="part.subagent.description"
              >
                <p v-if="part.subagent.error" class="text-xs text-destructive">
                  {{ part.subagent.error.message }}
                </p>
                <MessageMarkdown
                  v-else
                  :content="
                    formatSubagentText(part.subagent) ||
                    part.subagent.description ||
                    ''
                  "
                  class="text-xs"
                />
              </Subagent>

              <div
                v-else-if="part.type === 'tool-call'"
                class="flex flex-col gap-2.5"
              >
                <Confirmation
                  v-if="getToolMeta(part).approval"
                  :approval="getToolMeta(part).approval"
                  :state="getToolMeta(part).state"
                >
                  <ConfirmationTitle>
                    <ConfirmationRequest>
                      {{ $t('chat.confirmActionPrompt', { tool: part.name }) }}
                    </ConfirmationRequest>
                    <ConfirmationAccepted>
                      {{ $t('chat.confirmApproved', { tool: part.name }) }}
                    </ConfirmationAccepted>
                    <ConfirmationRejected>
                      {{ $t('chat.confirmDenied', { tool: part.name }) }}
                    </ConfirmationRejected>
                  </ConfirmationTitle>
                  <ConfirmationActions>
                    <ConfirmationAction
                      variant="outline"
                      @click="emit('approveInterrupt', false)"
                    >
                      {{ $t('chat.deny') }}
                    </ConfirmationAction>
                    <ConfirmationAction
                      variant="destructive"
                      @click="emit('approveInterrupt', true)"
                    >
                      {{ $t('chat.approve') }}
                    </ConfirmationAction>
                  </ConfirmationActions>
                </Confirmation>

                <Tool>
                  <ToolHeader
                    :state="getToolMeta(part).state"
                    :type="part.name"
                  />
                  <ToolContent>
                    <ToolInput :input="getToolMeta(part).input" />
                    <ToolOutput
                      :error-text="getToolMeta(part).error"
                      :output="getToolMeta(part).output"
                    />
                  </ToolContent>
                </Tool>

                <ChatToolRichView
                  v-if="
                    getToolMeta(part).state === 'output-available' ||
                    getToolMeta(part).state === 'output-error'
                  "
                  :error="getToolMeta(part).error"
                  :parsed-output="getToolMeta(part).output"
                  :raw-content="getToolMeta(part).rawContent"
                  :tool-name="part.name"
                  @launch-browser="emit('launchBrowser', $event)"
                  @retry-gateway="emit('retryGateway')"
                />
              </div>

              <MessageMarkdown
                v-else-if="part.type === 'text'"
                :content="part.content"
                :streaming="isLast && isStreaming"
              />
            </template>
          </BubbleContent>
        </Bubble>

        <MessageFooter v-if="!isUser && (!isLast || !isStreaming)">
          <ButtonGroup>
            <Button
              v-if="fullPlainText"
              type="button"
              size="xs"
              variant="ghost"
              @click="copyMessage"
            >
              <Check v-if="copied" data-icon="inline-start" />
              <Copy v-else data-icon="inline-start" />
              <span>{{ copied ? $t('chat.copied') : $t('chat.copy') }}</span>
            </Button>
            <Button
              v-if="isLast"
              type="button"
              size="xs"
              variant="ghost"
              @click="emit('reload')"
            >
              <RotateCcw data-icon="inline-start" />
              <span>{{ $t('chat.regenerate') }}</span>
            </Button>
          </ButtonGroup>
        </MessageFooter>
      </MessageContent>
    </Message>

    <Checkpoint
      v-for="ckpt in checkpointsAfterTurn ?? []"
      :key="ckpt.id"
      class="px-4"
    >
      <CheckpointIcon />
      <CheckpointTrigger
        :tooltip="$t('chat.restoreCheckpointTooltip')"
        @click="emit('restoreCheckpoint', ckpt.id)"
      >
        <span>{{ ckpt.label }}</span>
      </CheckpointTrigger>
    </Checkpoint>
  </div>
</template>
