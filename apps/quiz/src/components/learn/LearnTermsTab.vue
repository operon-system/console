<script lang="ts" setup>
import type { QuizTermCard } from '@operon/quiz-core';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Progress,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
const topicFilter = defineModel<string>('topicFilter', { default: 'all' });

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

const topicOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const entry of props.terms) {
    const topic = entry.term.topic?.trim();
    if (!topic) continue;
    counts.set(topic, (counts.get(topic) ?? 0) + 1);
  }
  return [...counts.entries()].map(([value, count]) => ({ count, value }));
});

const orderedTerms = computed(() => {
  const base =
    topicFilter.value === 'all'
      ? props.terms
      : props.terms.filter((entry) => entry.term.topic === topicFilter.value);
  if (termOrder.value.length === 0) return base;
  const byKey = new Map(base.map((entry) => [entry.key, entry]));
  const seen = new Set<string>();
  const ordered: LearnTermEntry[] = [];
  for (const key of termOrder.value) {
    const match = byKey.get(key);
    if (match) {
      ordered.push(match);
      seen.add(key);
    }
  }
  for (const entry of base) {
    if (!seen.has(entry.key)) ordered.push(entry);
  }
  return ordered;
});

watch(
  () => topicFilter.value,
  () => {
    termIndex.value = 0;
    termFlipped.value = false;
  },
);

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
        class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
      >
        <div class="flex flex-wrap items-center gap-2">
          <Select v-if="topicOptions.length >= 2" v-model="topicFilter">
            <SelectTrigger
              class="h-8 min-w-44 bg-card text-xs"
              data-testid="learn-terms-topic-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  {{ $t('quiz.learnAllTopics') }} ({{ terms.length }})
                </SelectItem>
                <SelectItem
                  v-for="opt in topicOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.value }} ({{ opt.count }})
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <span>{{
            $t('quiz.learnCards', {
              done: knownCount,
              total: orderedTerms.length,
            })
          }}</span>
        </div>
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
        class="relative flex min-h-60 w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-6 pt-14 text-center transition-colors hover:border-primary/50 touch-manipulation active:scale-[0.99] sm:p-8 sm:pt-14"
        data-testid="learn-term-card"
        :aria-pressed="termFlipped"
        @click="termFlipped = !termFlipped"
      >
        <Badge
          v-if="currentTerm.topic"
          variant="secondary"
          class="absolute top-3 left-3 font-mono text-[11px] font-normal"
        >
          {{ currentTerm.topic }}
        </Badge>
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
            <AlertDescription
              class="text-xs leading-relaxed text-foreground sm:text-sm"
            >
              <span class="font-semibold">
                {{ $t('quiz.learnAnalogyLabel') }}:
              </span>
              <InlineCodeText :text="currentTerm.analogy" />
            </AlertDescription>
          </Alert>
          <Alert
            v-if="currentTerm.confuseWith"
            class="max-w-[65ch] border-amber-500/50 bg-amber-500/10 py-2 text-left"
            data-testid="learn-term-confuse"
          >
            <AlertDescription class="text-xs leading-relaxed text-foreground">
              <span class="font-semibold text-amber-700 dark:text-amber-300">
                {{ $t('quiz.learnConfuseLabel') }}:
              </span>
              <InlineCodeText :text="currentTerm.confuseWith" />
            </AlertDescription>
          </Alert>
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
        v-if="orderedTerms.length > 1"
        class="flex flex-wrap gap-1.5 rounded-xl border border-border/70 bg-card p-3"
        data-testid="learn-term-chips"
      >
        <Button
          v-for="(entry, idx) in orderedTerms"
          :key="entry.key"
          type="button"
          size="sm"
          :variant="idx === termIndex ? 'secondary' : 'outline'"
          class="h-7 px-2 text-xs font-normal"
          :class="[
            idx === termIndex && 'border-primary text-foreground font-medium',
            knownSet.has(entry.key) &&
              idx !== termIndex &&
              'border-emerald-500/50 text-emerald-700 dark:text-emerald-300',
          ]"
          :aria-current="idx === termIndex ? 'true' : undefined"
          @click="gotoTerm(idx)"
        >
          {{ entry.term.term }}
        </Button>
      </div>
    </template>
  </div>
</template>
