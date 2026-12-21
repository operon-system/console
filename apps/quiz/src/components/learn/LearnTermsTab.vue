<script lang="ts" setup>
import type { QuizTermCard } from '@operon/quiz-core';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  Button,
  Progress,
} from '@operon-core/shadcn-ui';

import { Volume2 } from '@lucide/vue';

import { $t } from '../../locales';
import {
  extractHanziText,
  isSpeechSupported,
  speakText,
  stopSpeech,
} from '../../utils/speech';
import { readStorageJson, writeStorageJson } from '../../utils/storage';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'LearnTermsTab' });

const props = defineProps<{
  terms: LearnTermEntry[];
}>();

interface LearnTermEntry {
  key: string;
  term: QuizTermCard;
}

const termOrder = defineModel<string[]>('termOrder', { default: () => [] });
const termIndex = defineModel<number>('termIndex', { default: 0 });

const KNOWN_STORAGE_KEY = 'operon-quiz-learn-known-v1';

function isKnownKeysShape(
  value: Record<string, unknown>,
): value is { keys: string[] } {
  return (
    Array.isArray(value.keys) && value.keys.every((v) => typeof v === 'string')
  );
}

function loadKnownKeys(): Set<string> {
  const parsed = readStorageJson(KNOWN_STORAGE_KEY, isKnownKeysShape);
  return new Set(parsed?.keys);
}

function saveKnownKeys(keys: Set<string>) {
  writeStorageJson(KNOWN_STORAGE_KEY, { keys: [...keys] });
}

const termFlipped = ref(false);
const knownSet = ref<Set<string>>(loadKnownKeys());

const orderedTerms = computed(() => {
  if (termOrder.value.length === 0) return props.terms;
  const byKey = new Map(props.terms.map((entry) => [entry.key, entry]));
  const seen = new Set<string>();
  const ordered: LearnTermEntry[] = [];
  for (const key of termOrder.value) {
    const match = byKey.get(key);
    if (match) {
      ordered.push(match);
      seen.add(key);
    }
  }
  for (const entry of props.terms) {
    if (!seen.has(entry.key)) ordered.push(entry);
  }
  return ordered;
});

watch(
  () => orderedTerms.value.length,
  (len) => {
    const maxIdx = Math.max(0, len - 1);
    if (termIndex.value > maxIdx) termIndex.value = maxIdx;
  },
);

const currentTermEntry = computed(
  () => orderedTerms.value[termIndex.value] ?? null,
);
const speechAvailable = isSpeechSupported();
const speakingTerm = ref(false);

function speakCurrentTerm(event: Event) {
  event.stopPropagation();
  const term = currentTermEntry.value?.term.term ?? '';
  if (!term) return;
  if (speakingTerm.value) {
    stopSpeech();
    speakingTerm.value = false;
    return;
  }
  const hanzi = extractHanziText(term);
  const textToRead = hanzi || term;
  speakingTerm.value = speakText(
    textToRead,
    hanzi ? 'zh-CN' : 'vi-VN',
    () => {
      speakingTerm.value = false;
    },
    { rate: hanzi ? 0.8 : 0.95 },
  );
}

onBeforeUnmount(() => {
  stopSpeech();
});
const currentTerm = computed(() => currentTermEntry.value?.term ?? null);
const knownCount = computed(
  () => orderedTerms.value.filter((t) => knownSet.value.has(t.key)).length,
);

function prevTerm() {
  const total = orderedTerms.value.length;
  if (total === 0) return;
  termIndex.value = (termIndex.value - 1 + total) % total;
  termFlipped.value = false;
}

function nextTerm() {
  const total = orderedTerms.value.length;
  if (total === 0) return;
  termIndex.value = (termIndex.value + 1) % total;
  termFlipped.value = false;
}

function shuffleTerms() {
  if (props.terms.length <= 1) return;
  const keys = props.terms.map((t) => t.key);
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j] ?? '', keys[i] ?? ''];
  }
  termOrder.value = keys;
  termIndex.value = 0;
  termFlipped.value = false;
}

function gotoTerm(idx: number) {
  termIndex.value = idx;
  termFlipped.value = false;
}

function markKnown() {
  const entry = orderedTerms.value[termIndex.value];
  if (!entry) return;
  const next = new Set([...knownSet.value, entry.key]);
  knownSet.value = next;
  saveKnownKeys(next);
  if (knownCount.value >= orderedTerms.value.length) return;
  nextTerm();
}
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="learn-terms">
    <template v-if="orderedTerms.length > 0">
      <div
        class="flex items-center justify-between text-xs text-muted-foreground"
      >
        <span>{{
          $t('quiz.learnCards', {
            done: knownCount,
            total: orderedTerms.length,
          })
        }}</span>
        <Button
          size="sm"
          variant="ghost"
          class="h-7 px-2 text-xs"
          data-testid="learn-shuffle"
          @click="shuffleTerms"
        >
          {{ $t('quiz.learnShuffle') }}
        </Button>
      </div>

      <button
        v-if="currentTerm && currentTermEntry"
        type="button"
        class="relative flex min-h-60 w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-6 pt-14 text-center transition-colors touch-manipulation active:scale-[0.99] sm:p-8 sm:pt-14"
        data-testid="learn-term-card"
        :aria-pressed="termFlipped"
        @click="termFlipped = !termFlipped"
      >
        <Button
          v-if="speechAvailable"
          type="button"
          variant="outline"
          size="sm"
          class="absolute top-3 right-3 h-8 gap-1.5 rounded-full px-2.5 text-xs"
          data-testid="learn-term-speak"
          :aria-label="$t('quiz.learnListen')"
          @click="speakCurrentTerm"
        >
          <Volume2 class="size-3.5" />
          <span>{{ $t('quiz.learnListen') }}</span>
        </Button>
        <template v-if="!termFlipped">
          <div
            class="max-w-[32ch] text-2xl font-semibold tracking-tight break-words sm:text-3xl"
          >
            {{ currentTerm.term }}
          </div>
          <div class="text-xs text-muted-foreground">
            {{ $t('quiz.learnFlip') }}
          </div>
        </template>
        <template v-else>
          <span class="sr-only">{{ $t('quiz.explanationHeading') }}</span>
          <div class="text-base font-semibold">
            {{ currentTerm.term }}
          </div>
          <p class="max-w-[65ch] text-sm leading-relaxed">
            <InlineCodeText :text="currentTerm.definition" />
          </p>
          <Alert
            v-if="currentTerm.analogy"
            class="max-w-[65ch] border-dashed border-primary/40 bg-primary/5 py-2 text-left"
          >
            <AlertDescription class="text-sm leading-relaxed text-foreground">
              <span class="font-semibold">
                {{ $t('quiz.learnAnalogyLabel') }}:
              </span>
              <span>{{ currentTerm.analogy }}</span>
            </AlertDescription>
          </Alert>
          <div
            v-if="currentTerm.confuseWith"
            class="max-w-[65ch] text-left text-xs text-muted-foreground"
          >
            <span class="font-semibold">
              {{ $t('quiz.learnConfuseLabel') }}:
            </span>
            <span>{{ currentTerm.confuseWith }}</span>
          </div>
          <code
            v-if="currentTerm.example"
            class="max-w-full rounded bg-muted px-2.5 py-1.5 text-left font-mono text-xs whitespace-pre-wrap break-words"
            >{{ currentTerm.example }}</code
          >
          <div class="mt-1 text-xs text-muted-foreground">
            {{ $t('quiz.learnFlip') }}
          </div>
        </template>
      </button>

      <div class="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          class="min-h-11 flex-1 touch-manipulation"
          data-testid="learn-prev"
          @click="prevTerm"
        >
          {{ $t('quiz.learnPrevTerm') }}
        </Button>
        <Button
          size="sm"
          class="min-h-11 flex-1 touch-manipulation"
          data-testid="learn-known"
          @click="markKnown"
        >
          {{ $t('quiz.learnKnown') }}
        </Button>
        <Button
          size="sm"
          variant="outline"
          class="min-h-11 flex-1 touch-manipulation"
          data-testid="learn-next"
          @click="nextTerm"
        >
          {{ $t('quiz.learnNextTerm') }}
        </Button>
      </div>

      <div
        v-if="orderedTerms.length > 10"
        class="flex items-center gap-3 px-1 pt-0.5"
      >
        <Progress
          :model-value="((termIndex + 1) / orderedTerms.length) * 100"
          class="h-1.5 flex-1"
        />
        <span
          class="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
        >
          {{ termIndex + 1 }} / {{ orderedTerms.length }}
        </span>
      </div>
      <div
        v-else-if="termIndex > 0 || orderedTerms.length > 1"
        class="flex flex-wrap justify-center gap-1"
      >
        <button
          v-for="(entry, idx) in orderedTerms"
          :key="entry.key"
          type="button"
          class="flex min-h-9 min-w-8 items-center justify-center rounded-full touch-manipulation focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          :aria-current="idx === termIndex ? 'true' : undefined"
          :aria-label="entry.term.term"
          @click="gotoTerm(idx)"
        >
          <span
            aria-hidden="true"
            class="size-2.5 rounded-full transition-colors"
            :class="[
              idx === termIndex ? 'bg-primary' : 'bg-muted-foreground/30',
              knownSet.has(entry.key) && idx !== termIndex
                ? 'bg-emerald-500'
                : '',
            ]"
          ></span>
        </button>
      </div>
    </template>
  </div>
</template>
