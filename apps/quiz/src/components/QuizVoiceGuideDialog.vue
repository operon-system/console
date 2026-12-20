<script lang="ts" setup>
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

import { Copy, Globe, Monitor, Smartphone, Volume2 } from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'QuizVoiceGuideDialog' });

const open = defineModel<boolean>('open', { default: false });

const items = [
  {
    descKey: 'quiz.voiceGuideEdgeDesc',
    icon: Globe,
    titleKey: 'quiz.voiceGuideEdgeTitle',
  },
  {
    descKey: 'quiz.voiceGuideWindowsDesc',
    icon: Monitor,
    titleKey: 'quiz.voiceGuideWindowsTitle',
  },
  {
    descKey: 'quiz.voiceGuideAndroidDesc',
    icon: Smartphone,
    titleKey: 'quiz.voiceGuideAndroidTitle',
  },
  {
    descKey: 'quiz.voiceGuideIosDesc',
    icon: Smartphone,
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
          </div>
        </li>
      </ul>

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
