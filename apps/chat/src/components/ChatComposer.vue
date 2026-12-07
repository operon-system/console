<script setup lang="ts">
import type {
  AttachmentDraft,
  ChatInteractionMode,
  ChatModelOption,
  SlashCommandDef,
} from '../types';

import { computed, ref } from 'vue';

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentTitle,
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
  Kbd,
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorName,
  ModelSelectorTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { ArrowUp, Check, Paperclip, Slash, Square, X } from '@lucide/vue';

import { CHAT_MODELS, SLASH_COMMANDS } from '../ai/catalog';
import { $t } from '../locales';

const props = defineProps<{
  disabled?: boolean;
  drafts: AttachmentDraft[];
  isLoading: boolean;
  mode: ChatInteractionMode;
  selectedModel: ChatModelOption;
}>();

const emit = defineEmits<{
  addAttachment: [draft: AttachmentDraft];
  removeAttachment: [id: string];
  selectModel: [modelId: string];
  stop: [];
  submit: [text: string];
  'update:mode': [mode: ChatInteractionMode];
}>();

const inputText = ref('');
const slashOpen = ref(false);
const modelDialogOpen = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const canSubmit = computed(
  () =>
    !props.disabled &&
    !props.isLoading &&
    (inputText.value.trim().length > 0 || props.drafts.length > 0),
);

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    handleSubmit();
    return;
  }
  if (event.key === '/' && inputText.value === '') {
    slashOpen.value = true;
  }
}

function handleSubmit() {
  if (!canSubmit.value) return;
  const payload = inputText.value;
  inputText.value = '';
  slashOpen.value = false;
  emit('submit', payload);
}

function pickCommand(cmd: SlashCommandDef) {
  slashOpen.value = false;
  inputText.value = cmd.prompt;
  if (cmd.autoSubmit !== false) {
    emit('submit', cmd.prompt);
    inputText.value = '';
  }
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (!files) return;

  for (const file of [...files]) {
    const preview = await file
      .slice(0, 4096)
      .text()
      .catch(() => '[binary attachment]');
    emit('addAttachment', {
      id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size: file.size,
      textPreview: preview.slice(0, 1200),
      type: file.type || 'text/plain',
    });
  }
  input.value = '';
}
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-4xl flex-col gap-2 px-3 pt-2 pb-3 sm:px-6 sm:pb-5"
  >
    <input
      ref="fileInputRef"
      class="hidden"
      multiple
      type="file"
      @change="handleFileSelect"
    />

    <InputGroup class="rounded-2xl border-border bg-card shadow-xs">
      <InputGroupAddon
        v-if="drafts.length > 0"
        align="block-start"
        class="border-b border-border px-3 py-2"
      >
        <AttachmentGroup class="w-full">
          <Attachment v-for="item in drafts" :key="item.id" size="sm">
            <AttachmentContent>
              <AttachmentTitle>{{ item.name }}</AttachmentTitle>
              <AttachmentDescription>
                {{ Math.max(1, Math.round(item.size / 1024)) }} KB
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions>
              <AttachmentAction
                :title="$t('chat.removeAttachment')"
                @click="emit('removeAttachment', item.id)"
              >
                <X />
              </AttachmentAction>
            </AttachmentActions>
          </Attachment>
        </AttachmentGroup>
      </InputGroupAddon>

      <InputGroupTextarea
        v-model="inputText"
        class="min-h-12 max-h-40 px-4 py-3 text-sm"
        :placeholder="$t('chat.inputPlaceholder')"
        @keydown="handleKeydown"
      />

      <InputGroupAddon
        align="block-end"
        class="justify-between gap-2 px-2.5 pb-2.5 pt-1"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <InputGroupButton
            size="icon-sm"
            variant="ghost"
            :title="$t('chat.attachFile')"
            @click="fileInputRef?.click()"
          >
            <Paperclip />
            <span class="sr-only">{{ $t('chat.attachFile') }}</span>
          </InputGroupButton>

          <Popover v-model:open="slashOpen">
            <PopoverTrigger as-child>
              <InputGroupButton
                size="sm"
                variant="ghost"
                :title="$t('chat.commandsBtn')"
              >
                <Slash data-icon="inline-start" />
                <span>{{ $t('chat.commandsBtn') }}</span>
              </InputGroupButton>
            </PopoverTrigger>
            <PopoverContent align="start" class="w-80 p-0">
              <Command>
                <CommandInput :placeholder="$t('chat.searchCommands')" />
                <CommandList>
                  <CommandEmpty>{{ $t('chat.noCommandFound') }}</CommandEmpty>
                  <CommandGroup :heading="$t('chat.commandsGroup')">
                    <CommandItem
                      v-for="cmd in SLASH_COMMANDS"
                      :key="cmd.command"
                      :value="cmd.command"
                      @select="pickCommand(cmd)"
                    >
                      <span class="font-mono text-xs font-medium">
                        {{ cmd.command }}
                      </span>
                      <span class="truncate text-xs text-muted-foreground">
                        {{ $t(cmd.descriptionKey) }}
                      </span>
                      <CommandShortcut v-if="cmd.hint">
                        {{ cmd.hint }}
                      </CommandShortcut>
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          <ModelSelector v-model:open="modelDialogOpen">
            <ModelSelectorTrigger as-child>
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="h-8 rounded-full px-2.5 text-xs"
              >
                <ModelSelectorLogo
                  data-icon="inline-start"
                  :provider="selectedModel.providerLogo"
                />
                <span class="max-w-32 truncate">{{ selectedModel.name }}</span>
              </Button>
            </ModelSelectorTrigger>

            <ModelSelectorContent :title="$t('chat.selectEngine')">
              <ModelSelectorInput :placeholder="$t('chat.searchEngine')" />
              <ModelSelectorList>
                <ModelSelectorEmpty>
                  {{ $t('chat.noEngineFound') }}
                </ModelSelectorEmpty>
                <ModelSelectorGroup :heading="$t('chat.enginesHeading')">
                  <ModelSelectorItem
                    v-for="m in CHAT_MODELS"
                    :key="m.id"
                    :value="m.id"
                    @select="
                      emit('selectModel', m.id);
                      modelDialogOpen = false;
                    "
                  >
                    <ModelSelectorLogo :provider="m.providerLogo" />
                    <div class="flex min-w-0 flex-1 flex-col">
                      <ModelSelectorName>{{ m.name }}</ModelSelectorName>
                      <span class="truncate text-xs text-muted-foreground">
                        {{ m.description }}
                      </span>
                    </div>
                    <Check
                      v-if="m.id === selectedModel.id"
                      class="size-4 shrink-0 text-primary"
                    />
                  </ModelSelectorItem>
                </ModelSelectorGroup>
              </ModelSelectorList>
            </ModelSelectorContent>
          </ModelSelector>

          <ToggleGroup
            :model-value="mode"
            size="sm"
            type="single"
            variant="outline"
            class="hidden sm:inline-flex"
            @update:model-value="
              (val) => {
                if (typeof val === 'string') {
                  emit('update:mode', val as ChatInteractionMode);
                }
              }
            "
          >
            <ToggleGroupItem value="auto">
              {{ $t('chat.modeAuto') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="ops">
              {{ $t('chat.modeOps') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="ask">
              {{ $t('chat.modeAsk') }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div class="flex items-center gap-2">
          <Kbd class="hidden sm:inline-flex">Enter</Kbd>

          <InputGroupButton
            v-if="isLoading"
            size="icon-sm"
            variant="destructive"
            :title="$t('chat.stop')"
            @click="emit('stop')"
          >
            <Spinner class="size-3.5" />
            <Square class="sr-only" />
          </InputGroupButton>

          <InputGroupButton
            v-else
            size="icon-sm"
            variant="default"
            :disabled="!canSubmit"
            :title="$t('chat.send')"
            @click="handleSubmit"
          >
            <ArrowUp />
            <span class="sr-only">{{ $t('chat.send') }}</span>
          </InputGroupButton>
        </div>
      </InputGroupAddon>
    </InputGroup>
  </div>
</template>
