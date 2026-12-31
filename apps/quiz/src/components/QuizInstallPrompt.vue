<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { Button, Card, CardContent, toast } from '@operon-core/shadcn-ui';

import { Copy, ExternalLink, Share, SquarePlus, X } from '@lucide/vue';

import { $t } from '../locales';
import {
  dismissInstallPrompt,
  isInAppBrowser,
  isInstallDismissed,
  isIosDevice,
  isIosSafari,
  isStandaloneDisplayMode,
} from '../utils/pwa-install';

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

const iosMode = ref(false);
const iosOtherMode = ref(false);
const inAppMode = ref(false);
const installed = ref(false);
const dismissed = ref(false);
const manualOpen = ref(false);

const eligible = computed(
  () =>
    !installed.value &&
    (iosMode.value || iosOtherMode.value || inAppMode.value),
);

const promptTitle = computed(() => {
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

function handleAppInstalled() {
  installed.value = true;
  manualOpen.value = false;
  emit('accepted');
}

function dismiss() {
  manualOpen.value = false;
  dismissed.value = true;
  dismissInstallPrompt();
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
  globalThis.window.addEventListener('appinstalled', handleAppInstalled);
});

onBeforeUnmount(() => {
  globalThis.window.removeEventListener('appinstalled', handleAppInstalled);
});
</script>

<template>
  <Card
    v-if="visible"
    role="region"
    :aria-label="promptTitle"
    data-testid="quiz-install-prompt"
    class="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-30 mx-auto max-w-sm border-border bg-popover py-0 shadow-xl"
  >
    <CardContent class="p-3.5">
      <div class="flex items-start gap-3">
        <img
          :src="APP_ICON_SRC"
          alt="Quiz"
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
              size="icon-sm"
              class="-mt-1 -mr-1 shrink-0"
              :aria-label="$t('quiz.installDone')"
              data-testid="quiz-install-close"
              @click="dismiss"
            >
              <X />
            </Button>
          </div>

          <template v-if="inAppMode">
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
              class="rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-2 text-xs leading-relaxed text-foreground"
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
    </CardContent>
  </Card>
</template>
