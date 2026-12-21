<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { Button, Card, toast } from '@operon-core/shadcn-ui';

import {
  Copy,
  Download,
  ExternalLink,
  Share,
  SquarePlus,
  X,
} from '@lucide/vue';

import { $t } from '../locales';
import {
  dismissInstallPrompt,
  isInAppBrowser,
  isInstallDismissed,
  isIosDevice,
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
const iosOtherMode = ref(false);
const inAppMode = ref(false);
const installed = ref(false);
const dismissed = ref(false);
const manualOpen = ref(false);

const eligible = computed(
  () =>
    !installed.value &&
    (deferredPrompt.value !== null ||
      iosMode.value ||
      iosOtherMode.value ||
      inAppMode.value),
);

const promptTitle = computed(() => {
  if (deferredPrompt.value) return $t('quiz.installTitle');
  if (inAppMode.value) return $t('quiz.installInAppTitle');
  if (iosOtherMode.value) return $t('quiz.installIosOtherTitle');
  return $t('quiz.installIosTitle');
});

async function copyCurrentUrl() {
  try {
    await globalThis.navigator.clipboard?.writeText(globalThis.location.href);
    toast.success($t('quiz.installLinkCopied'));
  } catch {
    toast.info(globalThis.location.href);
  }
}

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

  inAppMode.value = isInAppBrowser();
  iosMode.value = isIosSafari();
  iosOtherMode.value = !iosMode.value && !inAppMode.value && isIosDevice();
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
    :aria-label="promptTitle"
    data-testid="quiz-install-prompt"
    class="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-30 mx-auto max-w-sm border-border bg-popover p-3.5 shadow-xl"
  >
    <div class="flex items-start gap-3">
      <img
        :src="APP_ICON_SRC"
        alt="Operon Quiz"
        width="40"
        height="40"
        class="size-10 shrink-0 rounded-xl border border-border/60"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm leading-snug font-semibold text-foreground">
            {{ promptTitle }}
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

        <template v-else-if="inAppMode">
          <p class="text-xs leading-relaxed text-muted-foreground">
            <ExternalLink
              class="mr-1 inline size-3.5 align-text-bottom text-primary"
            />
            <span>{{ $t('quiz.installInAppSteps') }}</span>
          </p>
          <div class="flex items-center gap-2 pt-1.5">
            <Button
              type="button"
              size="sm"
              class="min-h-9 flex-1"
              data-testid="quiz-install-copy-link"
              @click="copyCurrentUrl"
            >
              <Copy data-icon="inline-start" />
              <span>{{ $t('quiz.importCopyLink') }}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-9"
              data-testid="quiz-install-done"
              @click="dismiss"
            >
              {{ $t('quiz.installDone') }}
            </Button>
          </div>
        </template>

        <template v-else>
          <p
            v-if="iosOtherMode"
            class="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs leading-relaxed text-foreground"
          >
            {{ $t('quiz.installIosOtherHint') }}
          </p>
          <ol
            class="flex flex-col gap-1.5 pt-0.5 text-xs leading-relaxed text-foreground"
          >
            <li class="flex items-start gap-1.5">
              <span
                class="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary"
                >1</span
              >
              <span>
                <Share
                  class="mr-1 inline size-3.5 align-text-bottom text-primary"
                />
                {{ $t('quiz.installIosStepShare') }}
              </span>
            </li>
            <li class="flex items-start gap-1.5">
              <span
                class="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary"
                >2</span
              >
              <span>
                <SquarePlus
                  class="mr-1 inline size-3.5 align-text-bottom text-primary"
                />
                {{ $t('quiz.installIosStepAdd') }}
              </span>
            </li>
            <li class="flex items-start gap-1.5">
              <span
                class="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary"
                >3</span
              >
              <span>{{ $t('quiz.installIosStepConfirm') }}</span>
            </li>
          </ol>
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
