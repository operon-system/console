<script lang="ts" setup>
import type { SpeechDiagnosticsSnapshot } from '../utils/speech';

import { ref, watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@operon-core/shadcn-ui';

import {
  Copy,
  ExternalLink,
  Globe,
  Monitor,
  RefreshCw,
  Smartphone,
  Volume2,
} from '@lucide/vue';

import { $t } from '../locales';
import { formatSpeechDiagnostics, getSpeechDiagnostics } from '../utils/speech';

defineOptions({ name: 'QuizVoiceGuideDialog' });

const open = defineModel<boolean>('open', { default: false });

const isWindows =
  globalThis.navigator !== undefined &&
  /windows/i.test(globalThis.navigator.userAgent);

const diagnostics = ref<null | SpeechDiagnosticsSnapshot>(null);

function refreshDiagnostics() {
  diagnostics.value = getSpeechDiagnostics();
}

watch(
  open,
  (isOpen) => {
    if (isOpen) refreshDiagnostics();
  },
  { immediate: true },
);

const items = [
  {
    descKey: 'quiz.voiceGuideEdgeDesc',
    icon: Globe,
    key: 'edge',
    titleKey: 'quiz.voiceGuideEdgeTitle',
  },
  {
    descKey: 'quiz.voiceGuideZhEdgeDesc',
    icon: Globe,
    key: 'zh',
    titleKey: 'quiz.voiceGuideZhTitle',
  },
  {
    descKey: 'quiz.voiceGuideWindowsDesc',
    icon: Monitor,
    key: 'windows',
    titleKey: 'quiz.voiceGuideWindowsTitle',
  },
  {
    descKey: 'quiz.voiceGuideAndroidDesc',
    icon: Smartphone,
    key: 'android',
    titleKey: 'quiz.voiceGuideAndroidTitle',
  },
  {
    descKey: 'quiz.voiceGuideIosDesc',
    icon: Smartphone,
    key: 'ios',
    titleKey: 'quiz.voiceGuideIosTitle',
  },
] as const;

async function copyLink() {
  try {
    await globalThis.navigator.clipboard?.writeText(globalThis.location.href);
    toast.success($t('quiz.installLinkCopied'));
  } catch {
    toast.info(globalThis.location.href);
  }
}

async function copyDiagnostics() {
  const payload = formatSpeechDiagnostics();
  try {
    await globalThis.navigator.clipboard?.writeText(payload);
    toast.success($t('quiz.voiceDiagCopied'));
  } catch {
    toast.info(payload);
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="max-h-[85dvh] gap-4 overflow-y-auto p-5 sm:max-w-md sm:p-6"
    >
      <DialogHeader class="gap-1.5 pr-8 text-left">
        <DialogTitle
          class="flex items-center gap-2 text-lg leading-snug font-semibold"
        >
          <Volume2 class="size-5 shrink-0 text-primary" />
          <span>{{ $t('quiz.voiceGuideTitle') }}</span>
        </DialogTitle>
        <DialogDescription class="text-sm text-muted-foreground">
          {{ $t('quiz.voiceGuideDesc') }}
        </DialogDescription>
      </DialogHeader>

      <ul class="flex flex-col gap-2.5">
        <li
          v-for="item in items"
          :key="item.titleKey"
          class="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/30 p-3"
        >
          <div
            class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <component :is="item.icon" class="size-4" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <div class="text-sm leading-snug font-medium">
              {{ $t(item.titleKey) }}
            </div>
            <p class="text-xs leading-relaxed text-muted-foreground">
              {{ $t(item.descKey) }}
            </p>
            <div v-if="item.key === 'windows' && isWindows" class="pt-1.5">
              <Button
                as-child
                variant="outline"
                size="sm"
                class="h-7 gap-1.5 px-2.5 text-xs"
              >
                <a href="ms-settings:speech">
                  <span>{{ $t('quiz.voiceGuideOpenWindowsSettings') }}</span>
                  <ExternalLink data-icon="inline-end" class="size-3" />
                </a>
              </Button>
            </div>
          </div>
        </li>
      </ul>

      <div
        v-if="diagnostics"
        class="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/40 p-3 text-xs"
        data-testid="quiz-voice-diagnostics"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-foreground">{{
            $t('quiz.voiceDiagTitle')
          }}</span>
          <div class="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              class="size-7"
              :aria-label="$t('quiz.refresh')"
              :title="$t('quiz.refresh')"
              @click="refreshDiagnostics"
            >
              <RefreshCw class="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-7 gap-1 px-2 text-xs"
              @click="copyDiagnostics"
            >
              <Copy class="size-3" />
              <span>{{ $t('quiz.voiceDiagCopyBtn') }}</span>
            </Button>
          </div>
        </div>
        <div
          class="font-mono text-[11px] leading-relaxed text-muted-foreground"
        >
          <div>
            {{
              $t('quiz.voiceDiagVoices', {
                total: diagnostics.voicesCount,
                viCount: diagnostics.viVoiceCount,
              })
            }}
          </div>
          <div class="truncate">
            {{
              $t('quiz.voiceDiagMatched', {
                voice: diagnostics.matchedViVoice ?? $t('quiz.voiceDiagNone'),
              })
            }}
          </div>
          <div>
            {{
              $t('quiz.voiceDiagZhVoices', {
                zhCount: diagnostics.zhVoiceCount,
              })
            }}
          </div>
          <div class="truncate">
            {{
              $t('quiz.voiceDiagZhMatched', {
                voice: diagnostics.matchedZhVoice ?? $t('quiz.voiceDiagNone'),
              })
            }}
          </div>
        </div>
        <div
          v-if="diagnostics.logs.length > 0"
          class="max-h-28 overflow-y-auto rounded border border-border/60 bg-background/70 p-2 font-mono text-[11px] leading-snug text-muted-foreground"
        >
          <div
            v-for="(entry, idx) in diagnostics.logs.slice(-6).reverse()"
            :key="`${entry.at}-${idx}`"
            class="break-all"
          >
            [{{ entry.at.slice(11, 19) }}] {{ entry.level }} {{ entry.event }}
            <span v-if="entry.detail">
              {{ JSON.stringify(entry.detail) }}
            </span>
          </div>
        </div>
        <div v-else class="text-[11px] text-muted-foreground">
          {{ $t('quiz.voiceDiagEmpty') }}
        </div>
      </div>

      <DialogFooter class="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          class="min-h-10 sm:min-h-9"
          @click="copyLink"
        >
          <Copy data-icon="inline-start" />
          <span>{{ $t('quiz.voiceGuideCopyLink') }}</span>
        </Button>
        <Button type="button" class="min-h-10 sm:min-h-9" @click="open = false">
          {{ $t('quiz.installDone') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
