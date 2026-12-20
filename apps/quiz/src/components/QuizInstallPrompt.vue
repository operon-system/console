<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { Button, Card } from '@operon-core/shadcn-ui';

import { Download, Share, SquarePlus, X } from '@lucide/vue';

import { $t } from '../locales';
import {
  dismissInstallPrompt,
  isInstallDismissed,
  isIosSafari,
  isStandaloneDisplayMode,
} from '../utils/pwa-install';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

defineOptions({ name: 'QuizInstallPrompt' });

const props = withDefaults(
  defineProps<{
    blockedByDialog?: boolean;
  }>(),
  {
    blockedByDialog: false,
  },
);

const emit = defineEmits<{
  accepted: [];
  eligibleChange: [eligible: boolean];
}>();

const APP_ICON_SRC = '/pwa-192x192.png';

const deferredPrompt = ref<BeforeInstallPromptEvent | null>(null);
const iosMode = ref(false);
const installed = ref(false);
const dismissed = ref(false);
const manualOpen = ref(false);

const eligible = computed(
  () => !installed.value && (deferredPrompt.value !== null || iosMode.value),
);

const visible = computed(() => {
  if (!eligible.value) return false;
  if (props.blockedByDialog) return false;
  if (manualOpen.value) return true;
  return !dismissed.value;
});

watch(
  eligible,
  (value) => {
    emit('eligibleChange', value);
  },
  { immediate: true },
);

function handleBeforeInstallPrompt(event: Event) {
  event.preventDefault();
  deferredPrompt.value = event as BeforeInstallPromptEvent;
}

function handleAppInstalled() {
  installed.value = true;
  deferredPrompt.value = null;
  manualOpen.value = false;
  emit('accepted');
}

function dismiss() {
  manualOpen.value = false;
  dismissed.value = true;
  dismissInstallPrompt();
}

async function installNow() {
  const promptEvent = deferredPrompt.value;
  if (!promptEvent) return;
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    deferredPrompt.value = null;
    manualOpen.value = false;
    if (outcome === 'accepted') {
      installed.value = true;
      emit('accepted');
    } else {
      dismiss();
    }
  } catch {
    dismiss();
  }
}

function reopen() {
  if (!eligible.value) return;
  manualOpen.value = true;
}

defineExpose({ reopen });

onMounted(() => {
  installed.value = isStandaloneDisplayMode();
  if (installed.value) return;

  iosMode.value = isIosSafari();
  dismissed.value = isInstallDismissed();
  globalThis.window.addEventListener(
    'beforeinstallprompt',
    handleBeforeInstallPrompt,
  );
  globalThis.window.addEventListener('appinstalled', handleAppInstalled);
});

onBeforeUnmount(() => {
  globalThis.window.removeEventListener(
    'beforeinstallprompt',
    handleBeforeInstallPrompt,
  );
  globalThis.window.removeEventListener('appinstalled', handleAppInstalled);
});
</script>

<template>
  <Card
    v-if="visible"
    role="region"
    :aria-label="
      deferredPrompt ? $t('quiz.installTitle') : $t('quiz.installIosTitle')
    "
    data-testid="quiz-install-prompt"
    class="fixed right-3 bottom-24 left-3 z-30 mx-auto max-w-sm border-border bg-popover p-3.5 shadow-xl"
    :class="{ 'lg:hidden': !manualOpen }"
  >
    <div class="flex items-start gap-3">
      <img
        :src="APP_ICON_SRC"
        alt="Operon Quiz"
        width="40"
        height="40"
        class="size-10 shrink-0 rounded-xl border border-border/60"
      />
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm leading-snug font-semibold text-foreground">
            {{
              deferredPrompt
                ? $t('quiz.installTitle')
                : $t('quiz.installIosTitle')
            }}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="-mt-1 -mr-1 size-7 shrink-0"
            :aria-label="
              deferredPrompt ? $t('quiz.installLater') : $t('quiz.installDone')
            "
            data-testid="quiz-install-close"
            @click="dismiss"
          >
            <X class="size-4" />
          </Button>
        </div>

        <template v-if="deferredPrompt">
          <p class="text-xs leading-relaxed text-muted-foreground">
            {{ $t('quiz.installDesc') }}
          </p>
          <div class="flex items-center gap-2 pt-1.5">
            <Button
              type="button"
              size="sm"
              class="min-h-9 flex-1"
              data-testid="quiz-install-cta"
              @click="installNow"
            >
              <Download data-icon="inline-start" />
              <span>{{ $t('quiz.installBtn') }}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-9"
              data-testid="quiz-install-later"
              @click="dismiss"
            >
              {{ $t('quiz.installLater') }}
            </Button>
          </div>
        </template>

        <template v-else>
          <p class="text-xs leading-relaxed text-muted-foreground">
            <Share
              class="mr-1 inline size-3.5 align-text-bottom text-primary"
            />
            <span>{{ $t('quiz.installIosSteps') }}</span>
            <SquarePlus
              class="ml-1 inline size-3.5 align-text-bottom text-primary"
            />
          </p>
          <div class="flex justify-end pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              class="min-h-9"
              data-testid="quiz-install-done"
              @click="dismiss"
            >
              {{ $t('quiz.installDone') }}
            </Button>
          </div>
        </template>
      </div>
    </div>
  </Card>
</template>
