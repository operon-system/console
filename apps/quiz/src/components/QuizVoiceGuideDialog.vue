<script lang="ts" setup>
import type { SpeechDiagnosticsSnapshot } from '../utils/speech';

import { computed, ref, watch } from 'vue';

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
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Monitor,
  Smartphone,
  Volume2,
} from '@lucide/vue';

import { $t } from '../locales';
import {
  formatSpeechDiagnostics,
  getSpeechDiagnostics,
  speakText,
} from '../utils/speech';

defineOptions({ name: 'QuizVoiceGuideDialog' });

const open = defineModel<boolean>('open', { default: false });

const diagnostics = ref<null | SpeechDiagnosticsSnapshot>(null);

type DeviceTarget =
  | 'android'
  | 'ios'
  | 'other'
  | 'windows-edge'
  | 'windows-other';

function detectDeviceTarget(): DeviceTarget {
  const ua = globalThis.navigator?.userAgent ?? '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows/i.test(ua)) {
    return /Edg\//i.test(ua) ? 'windows-edge' : 'windows-other';
  }
  return 'other';
}

const deviceTarget = computed<DeviceTarget>(() => detectDeviceTarget());

const activeGuide = computed(() => {
  switch (deviceTarget.value) {
    case 'android': {
      return {
        descKey: 'quiz.voiceGuideAndroidDesc',
        icon: Smartphone,
        titleKey: 'quiz.voiceGuideAndroidTitle',
      };
    }
    case 'ios': {
      return {
        descKey: 'quiz.voiceGuideIosDesc',
        icon: Smartphone,
        titleKey: 'quiz.voiceGuideIosTitle',
      };
    }
    case 'windows-other': {
      return {
        descKey: 'quiz.voiceGuideWindowsDesc',
        icon: Monitor,
        titleKey: 'quiz.voiceGuideWindowsTitle',
      };
    }
    default: {
      return {
        descKey: 'quiz.voiceGuideEdgeDesc',
        icon: Globe,
        titleKey: 'quiz.voiceGuideEdgeTitle',
      };
    }
  }
});

const hasViVoice = computed(() => (diagnostics.value?.viVoiceCount ?? 0) > 0);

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

function openWindowsSpeechSettings() {
  globalThis.window?.open('ms-settings:speech', '_self');
}

function testVoice() {
  refreshDiagnostics();
  speakText($t('quiz.voiceGuideTestSample'), 'vi-VN', () => {
    refreshDiagnostics();
  });
}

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

      <div
        class="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/30 p-3.5"
        :data-device="deviceTarget"
        data-testid="quiz-voice-guide-card"
      >
        <div
          class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <component :is="activeGuide.icon" class="size-4" />
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <div class="text-sm leading-snug font-medium">
            {{ $t(activeGuide.titleKey) }}
          </div>
          <p class="text-xs leading-relaxed text-muted-foreground">
            {{ $t(activeGuide.descKey) }}
          </p>
          <div
            v-if="deviceTarget === 'windows-other'"
            class="flex flex-wrap gap-2 pt-1"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-8 gap-1.5 text-xs"
              data-testid="quiz-open-win-speech"
              @click="openWindowsSpeechSettings"
            >
              <ExternalLink class="size-3.5" />
              <span>{{ $t('quiz.voiceGuideOpenWinSettings') }}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-8 gap-1.5 text-xs"
              @click="copyLink"
            >
              <Copy class="size-3.5" />
              <span>{{ $t('quiz.voiceGuideCopyLink') }}</span>
            </Button>
          </div>
        </div>
      </div>

      <div
        v-if="diagnostics"
        class="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs"
        data-testid="quiz-voice-diagnostics"
      >
        <div class="flex min-w-0 items-center gap-2">
          <CheckCircle2
            v-if="hasViVoice"
            class="size-4 shrink-0 text-success"
          />
          <span
            :class="hasViVoice ? 'text-foreground' : 'text-muted-foreground'"
          >
            {{
              hasViVoice
                ? $t('quiz.voiceGuideStatusReady', {
                    viCount: diagnostics.viVoiceCount,
                    zhCount: diagnostics.zhVoiceCount,
                  })
                : $t('quiz.voiceGuideStatusMissing')
            }}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="h-7 shrink-0 px-2 text-xs text-muted-foreground"
          @click="copyDiagnostics"
        >
          {{ $t('quiz.voiceDiagCopyBtn') }}
        </Button>
      </div>

      <DialogFooter class="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          class="min-h-10 gap-1.5 sm:min-h-9"
          data-testid="quiz-voice-test-btn"
          @click="testVoice"
        >
          <Volume2 class="size-4" />
          <span>{{ $t('quiz.voiceGuideTestBtn') }}</span>
        </Button>
        <Button type="button" class="min-h-10 sm:min-h-9" @click="open = false">
          {{ $t('quiz.installDone') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
