<script lang="ts" setup>
import type { Figure, HairlineOptions } from '@lucasmarkes/hairline';

import type { HairlineLoader } from './index';

import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from 'vue';

import { usePreferences } from '@operon/preferences';

defineOptions({ name: 'HairlineFigure' });

const props = withDefaults(
  defineProps<{
    intensity?: number;
    label?: string;
    load: HairlineLoader;
    play?: boolean;
    theme?: HairlineOptions['theme'];
  }>(),
  {
    intensity: 0.5,
    label: undefined,
    play: true,
    theme: 'auto',
  },
);

const { isDark } = usePreferences();
const stageRef = ref<HTMLDivElement | null>(null);
let figure: Figure | null = null;
let mountSeq = 0;

const resolvedTheme = computed<'dark' | 'light'>(() => {
  if (props.theme === 'dark' || props.theme === 'light') {
    return props.theme;
  }
  return isDark.value ? 'dark' : 'light';
});

function currentOptions(playOverride?: boolean): HairlineOptions {
  return {
    intensity: props.intensity,
    label: props.label,
    play: playOverride ?? props.play,
    theme: resolvedTheme.value,
  };
}

async function mountCurrentFigure() {
  if (typeof window === 'undefined' || !stageRef.value) return;
  const seq = ++mountSeq;
  figure?.destroy();
  figure = null;

  const factory = await props.load();
  if (seq !== mountSeq || !stageRef.value) return;

  figure = factory(stageRef.value, currentOptions());
}

onMounted(() => {
  void mountCurrentFigure();
});

watch(
  () => props.load,
  () => {
    void mountCurrentFigure();
  },
);

watch(
  [resolvedTheme, () => props.play, () => props.intensity, () => props.label],
  () => {
    figure?.update(currentOptions());
  },
);

onDeactivated(() => {
  figure?.update({ play: false });
});

onActivated(() => {
  figure?.update(currentOptions());
});

onBeforeUnmount(() => {
  mountSeq++;
  figure?.destroy();
  figure = null;
});
</script>

<template>
  <div ref="stageRef" class="w-full cursor-pointer select-none"></div>
</template>
