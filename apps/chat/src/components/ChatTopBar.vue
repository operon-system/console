<script setup lang="ts">
import type { ChatModelOption, EngineSettings } from '../types';

import { computed, ref } from 'vue';

import {
  Badge,
  Button,
  Context,
  ContextContent,
  ContextContentBody,
  ContextContentFooter,
  ContextContentHeader,
  ContextTrigger,
  ContextUsageRow,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  Shimmer,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';

import { BookmarkPlus, PanelLeft, Plus, Settings2 } from '@lucide/vue';

import { $t } from '../locales';

const props = defineProps<{
  canSaveCheckpoint: boolean;
  daemonChecking: boolean;
  daemonHealthy: boolean;
  inputTokens: number;
  maxTokens: number;
  model: ChatModelOption;
  outputTokens: number;
  reasoningTokens: number;
  settings: EngineSettings;
  threadTitle: string;
  usedTokens: number;
}>();

const emit = defineEmits<{
  newChat: [];
  saveCheckpoint: [];
  toggleSidebar: [];
  updateSettings: [next: Partial<EngineSettings>];
}>();

const configOpen = ref(false);
const draftBaseUrl = ref(props.settings.baseUrl);
const draftModel = ref(props.settings.customModel);
const draftApiKey = ref(props.settings.apiKey);
const draftSseUrl = ref(props.settings.sseUrl);

function openSettings() {
  draftBaseUrl.value = props.settings.baseUrl;
  draftModel.value = props.settings.customModel;
  draftApiKey.value = props.settings.apiKey;
  draftSseUrl.value = props.settings.sseUrl;
  configOpen.value = true;
}

function saveSettings() {
  emit('updateSettings', {
    apiKey: draftApiKey.value,
    baseUrl: draftBaseUrl.value,
    customModel: draftModel.value,
    sseUrl: draftSseUrl.value,
  });
  configOpen.value = false;
}

const daemonLabel = computed(() => {
  if (props.daemonChecking) return $t('chat.daemonChecking');
  return props.daemonHealthy
    ? $t('chat.daemonOnline')
    : $t('chat.daemonOffline');
});
</script>

<template>
  <header
    class="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-card/40 px-3 py-2 sm:px-4"
  >
    <div class="flex min-w-0 items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        :title="$t('chat.toggleThreads')"
        @click="emit('toggleSidebar')"
      >
        <PanelLeft />
        <span class="sr-only">{{ $t('chat.toggleThreads') }}</span>
      </Button>

      <h1 class="truncate text-sm font-medium text-foreground">
        {{ threadTitle }}
      </h1>

      <Badge
        variant="outline"
        class="hidden shrink-0 gap-1.5 rounded-full sm:inline-flex"
      >
        <span
          class="size-1.5 rounded-full"
          :class="
            daemonChecking
              ? 'bg-muted-foreground animate-pulse'
              : daemonHealthy
                ? 'bg-success'
                : 'bg-warning'
          "
        ></span>
        <Shimmer v-if="daemonChecking" as="span" :duration="1.5">
          {{ daemonLabel }}
        </Shimmer>
        <span v-else>{{ daemonLabel }}</span>
      </Badge>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <Context
        :max-tokens="maxTokens"
        :model-id="model.id"
        :usage="{
          inputTokens,
          outputTokens,
          reasoningTokens,
          totalTokens: usedTokens,
        }"
        :used-tokens="usedTokens"
      >
        <ContextTrigger />
        <ContextContent>
          <ContextContentHeader />
          <ContextContentBody>
            <ContextUsageRow kind="input" />
            <ContextUsageRow kind="output" />
            <ContextUsageRow kind="reasoning" />
          </ContextContentBody>
          <ContextContentFooter>
            <span class="text-muted-foreground">{{ model.name }}</span>
          </ContextContentFooter>
        </ContextContent>
      </Context>

      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              :disabled="!canSaveCheckpoint"
              @click="emit('saveCheckpoint')"
            >
              <BookmarkPlus />
              <span class="sr-only">{{ $t('chat.saveCheckpoint') }}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{{ $t('chat.saveCheckpoint') }}</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Dialog v-model:open="configOpen">
        <DialogTrigger as-child>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            :title="$t('chat.engineSettings')"
            @click="openSettings"
          >
            <Settings2 />
            <span class="sr-only">{{ $t('chat.engineSettings') }}</span>
          </Button>
        </DialogTrigger>
        <DialogContent class="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{{ $t('chat.engineSettings') }}</DialogTitle>
            <DialogDescription>
              {{ $t('chat.engineSettingsDesc') }}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel for="chat-base-url">
                {{ $t('chat.baseUrlLabel') }}
              </FieldLabel>
              <Input
                id="chat-base-url"
                v-model="draftBaseUrl"
                placeholder="http://127.0.0.1:11434/v1"
              />
              <FieldDescription>
                {{ $t('chat.baseUrlHint') }}
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel for="chat-model-name">
                {{ $t('chat.modelNameLabel') }}
              </FieldLabel>
              <Input
                id="chat-model-name"
                v-model="draftModel"
                placeholder="qwen3:8b / gpt-4o-mini"
              />
            </Field>

            <Field>
              <FieldLabel for="chat-api-key">
                {{ $t('chat.apiKeyLabel') }}
              </FieldLabel>
              <Input
                id="chat-api-key"
                v-model="draftApiKey"
                type="password"
                placeholder="sk-..."
              />
            </Field>

            <Field>
              <FieldLabel for="chat-sse-url">
                {{ $t('chat.sseUrlLabel') }}
              </FieldLabel>
              <Input
                id="chat-sse-url"
                v-model="draftSseUrl"
                placeholder="/api/v1/chat"
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" @click="configOpen = false">
              {{ $t('chat.cancel') }}
            </Button>
            <Button type="button" @click="saveSettings">
              {{ $t('chat.save') }}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Button
        type="button"
        size="sm"
        variant="outline"
        @click="emit('newChat')"
      >
        <Plus data-icon="inline-start" />
        <span class="hidden sm:inline">{{ $t('chat.newChat') }}</span>
      </Button>
    </div>
  </header>
</template>
