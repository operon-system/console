<script lang="ts" setup>
import { watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@operon-core/shadcn-ui';

import {
  BookOpenCheck,
  CloudDownload,
  Download,
  Info,
  Play,
  Upload,
} from '@lucide/vue';

import { $t } from '../locales';
import { markOnboardingSeen } from '../utils/onboarding';

defineOptions({ name: 'QuizOnboardingDialog' });

withDefaults(
  defineProps<{
    canInstall?: boolean;
  }>(),
  {
    canInstall: false,
  },
);

const emit = defineEmits<{
  browseHub: [];
  import: [];
  installApp: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const steps = [
  {
    descKey: 'quiz.guideStep1Desc',
    icon: CloudDownload,
    num: 1,
    titleKey: 'quiz.guideStep1Title',
  },
  {
    descKey: 'quiz.guideStep2Desc',
    icon: BookOpenCheck,
    num: 2,
    titleKey: 'quiz.guideStep2Title',
  },
  {
    descKey: 'quiz.guideStep3Desc',
    icon: Play,
    num: 3,
    titleKey: 'quiz.guideStep3Title',
  },
] as const;

watch(open, (isOpen, wasOpen) => {
  if (wasOpen && !isOpen) {
    markOnboardingSeen();
  }
});

function handleBrowseHub() {
  markOnboardingSeen();
  open.value = false;
  emit('browseHub');
}

function handleImport() {
  markOnboardingSeen();
  open.value = false;
  emit('import');
}

function handleInstallApp() {
  markOnboardingSeen();
  open.value = false;
  emit('installApp');
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="gap-5 p-5 sm:max-w-md sm:p-6">
      <DialogHeader class="gap-1.5 pr-8 text-left">
        <DialogTitle class="text-lg font-semibold leading-snug">
          {{ $t('quiz.guideTitle') }}
        </DialogTitle>
        <DialogDescription class="text-sm text-muted-foreground">
          {{ $t('quiz.guideDesc') }}
        </DialogDescription>
      </DialogHeader>

      <ol class="flex flex-col gap-3">
        <li
          v-for="step in steps"
          :key="step.num"
          class="flex items-start gap-3 rounded-lg border border-border/70 bg-muted/30 p-3"
        >
          <div
            class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <component :is="step.icon" class="size-4" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <div class="text-sm font-medium leading-snug">
              {{ step.num }}. {{ $t(step.titleKey) }}
            </div>
            <p class="text-xs leading-relaxed text-muted-foreground">
              {{ $t(step.descKey) }}
            </p>
          </div>
        </li>
      </ol>

      <div
        class="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
      >
        <Info class="mt-0.5 size-3.5 shrink-0" />
        <span class="flex-1">{{ $t('quiz.guideOfflineNote') }}</span>
        <button
          v-if="canInstall"
          type="button"
          class="inline-flex shrink-0 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          data-testid="quiz-guide-install-btn"
          @click="handleInstallApp"
        >
          <Download class="size-3.5" />
          <span>{{ $t('quiz.installReopenBtn') }}</span>
        </button>
      </div>

      <DialogFooter class="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          class="min-h-10 sm:min-h-9"
          @click="handleImport"
        >
          <Upload data-icon="inline-start" />
          <span>{{ $t('quiz.guideImportCta') }}</span>
        </Button>
        <Button
          type="button"
          class="min-h-10 sm:min-h-9"
          @click="handleBrowseHub"
        >
          <CloudDownload data-icon="inline-start" />
          <span>{{ $t('quiz.guideBrowseCta') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
