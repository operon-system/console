<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import {
  computeElapsedSeconds,
  formatLiveSeconds,
} from '../utils/ci-log-parser';

defineOptions({ name: 'LiveElapsedText' });

const props = withDefaults(
  defineProps<{
    fallback?: string;
    running: boolean;
    seconds: null | number;
    startedAt?: null | string;
  }>(),
  {
    fallback: '—',
    startedAt: null,
  },
);

const nowMs = ref(Date.now());
let timer: null | ReturnType<typeof setInterval> = null;

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

watch(
  () => props.running && props.seconds === null,
  (active) => {
    stopTimer();
    if (active) {
      nowMs.value = Date.now();
      timer = setInterval(() => {
        nowMs.value = Date.now();
      }, 1000);
    }
  },
  { immediate: true },
);

onBeforeUnmount(stopTimer);

const display = computed(() => {
  if (props.seconds !== null) {
    return `${props.seconds.toFixed(1)}s`;
  }
  if (props.running) {
    const elapsed = computeElapsedSeconds(props.startedAt, nowMs.value);
    if (elapsed !== null) {
      return formatLiveSeconds(elapsed);
    }
  }
  return props.fallback;
});
</script>

<template>{{ display }}</template>
