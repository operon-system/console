<script setup lang="ts">
import type { ToolCallPart, ToolResultPart, UIMessage } from '@tanstack/ai';

import type { AiToolApproval, AiToolState } from '@operon-core/shadcn-ui';

import type { ChatCheckpointEntry } from '../types';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  Avatar,
  AvatarFallback,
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
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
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

import { Bot, Check, Copy, RotateCcw, User } from '@lucide/vue';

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
  retryDaemon: [];
}>();

const copied = ref(false);
const isUser = computed(() => props.message.role === 'user');

const toolResultsByCallId = computed(() => {
  const map = new Map<string, ToolResultPart>();
  for (const part of props.message.parts) {
    if (part.type === 'tool-result') {
      map.set(part.toolCallId, part);
    }
  }
  return map;
});

function resolveToolState(call: ToolCallPart): AiToolState {
  const res = toolResultsByCallId.value.get(call.id);
  if (res) {
    if (res.outcome === 'denied') return 'output-denied';
    return res.state === 'error' ? 'output-error' : 'output-available';
  }
  return call.state as AiToolState;
}

function resolveApproval(call: ToolCallPart): AiToolApproval | undefined {
  if (call.approval) {
    return {
      approved: call.approval.approved,
      id: call.approval.id,
      needsApproval: call.approval.needsApproval,
    };
  }
  if (call.state === 'approval-requested') {
    return { id: call.id, needsApproval: true };
  }
  return undefined;
}

function parseToolArgs(call: ToolCallPart): unknown {
  if (call.input !== undefined) return call.input;
  if (!call.arguments) return {};
  try {
    return JSON.parse(call.arguments);
  } catch {
    return call.arguments;
  }
}

function resolveResultRaw(call: ToolCallPart): string {
  const res = toolResultsByCallId.value.get(call.id);
  if (!res) {
    return call.output === undefined ? '' : JSON.stringify(call.output);
  }
  return typeof res.content === 'string'
    ? res.content
    : JSON.stringify(res.content);
}

function resolveResultParsed(call: ToolCallPart): unknown {
  const raw = resolveResultRaw(call);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function resolveResultError(call: ToolCallPart): string | undefined {
  return toolResultsByCallId.value.get(call.id)?.error;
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
    <Message
      :align="isUser ? 'end' : 'start'"
      class="[content-visibility:auto] [contain-intrinsic-size:auto_88px]"
    >
      <MessageAvatar>
        <Avatar class="size-7">
          <AvatarFallback
            :class="
              isUser
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-foreground'
            "
          >
            <User v-if="isUser" class="size-3.5" />
            <Bot v-else class="size-3.5" />
          </AvatarFallback>
        </Avatar>
      </MessageAvatar>

      <MessageContent>
        <MessageHeader>
          <span>{{
            isUser ? $t('chat.roleUser') : $t('chat.roleAssistant')
          }}</span>
        </MessageHeader>

        <Bubble
          :align="isUser ? 'end' : 'start'"
          :variant="isUser ? 'tinted' : 'ghost'"
          class="w-full"
        >
          <BubbleContent class="flex w-full flex-col gap-3">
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

            <template v-for="(part, idx) in message.parts" :key="idx">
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
                  v-if="resolveApproval(part)"
                  :approval="resolveApproval(part)"
                  :state="resolveToolState(part)"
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
                    :state="resolveToolState(part)"
                    :type="part.name"
                  />
                  <ToolContent>
                    <ToolInput :input="parseToolArgs(part)" />
                    <ToolOutput
                      :error-text="resolveResultError(part)"
                      :output="resolveResultParsed(part)"
                    />
                  </ToolContent>
                </Tool>

                <ChatToolRichView
                  v-if="
                    resolveToolState(part) === 'output-available' ||
                    resolveToolState(part) === 'output-error'
                  "
                  :error="resolveResultError(part)"
                  :raw-content="resolveResultRaw(part)"
                  :tool-name="part.name"
                  @launch-browser="emit('launchBrowser', $event)"
                  @retry-daemon="emit('retryDaemon')"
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
