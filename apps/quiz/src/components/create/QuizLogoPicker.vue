<script lang="ts" setup>
import type { QuizLogoGroup } from '../table/quiz-filter-helpers';

import { computed, ref } from 'vue';

import { isSafeLogo, MAX_LOGO_CHARS } from '@operon/quiz-core';

import { Button, Field, FieldLabel } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ImagePlus, Wand2 } from '@lucide/vue';

import { $t } from '../../locales';
import {
  QUIZ_LOGO_PRESETS,
  resolvePackLogo,
} from '../table/quiz-filter-helpers';

defineOptions({ name: 'QuizLogoPicker' });

const props = withDefaults(
  defineProps<{
    category?: string;
    idPrefix: string;
  }>(),
  {
    category: '',
  },
);

const logo = defineModel<string>({ default: '' });

type FilterTab = 'all' | QuizLogoGroup;

const GROUP_TABS: readonly { key: FilterTab; labelKey: string }[] = [
  { key: 'all', labelKey: 'quiz.logoGroupAll' },
  { key: 'school', labelKey: 'quiz.logoGroupSchool' },
  { key: 'language', labelKey: 'quiz.logoGroupLanguage' },
  { key: 'tech', labelKey: 'quiz.logoGroupTech' },
  { key: 'life', labelKey: 'quiz.logoGroupLife' },
];

const activeGroup = ref<FilterTab>('all');
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadErr = ref<null | string>(null);

const visiblePresets = computed(() =>
  activeGroup.value === 'all'
    ? QUIZ_LOGO_PRESETS
    : QUIZ_LOGO_PRESETS.filter((preset) => preset.group === activeGroup.value),
);

const isPreset = computed(() =>
  QUIZ_LOGO_PRESETS.some((preset) => preset.src === logo.value),
);

const hasCustomLogo = computed(
  () => Boolean(logo.value) && !isPreset.value && isSafeLogo(logo.value),
);

const effectivePreview = computed(() =>
  resolvePackLogo({
    category: props.category,
    logo: logo.value || undefined,
  }),
);

const selectedLabel = computed(() => {
  if (!logo.value) return $t('quiz.logoAuto');
  const match = QUIZ_LOGO_PRESETS.find((p) => p.src === logo.value);
  return match ? $t(match.labelKey) : $t('quiz.logoCustom');
});

function selectLogo(next: string) {
  uploadErr.value = null;
  logo.value = next;
}

function rasterToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.addEventListener('load', () => {
      try {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const scale = Math.min(size / img.width, size / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(
          img,
          (size - drawW) / 2,
          (size - drawH) / 2,
          drawW,
          drawH,
        );
        const webp = canvas.toDataURL('image/webp', 0.85);
        resolve(
          webp.startsWith('data:image/webp')
            ? webp
            : canvas.toDataURL('image/png'),
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    });
    img.addEventListener('error', () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image'));
    });
    img.src = objectUrl;
  });
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  uploadErr.value = null;
  try {
    let dataUrl = '';
    if (
      file.type === 'image/svg+xml' ||
      file.name.toLowerCase().endsWith('.svg')
    ) {
      const svgText = await file.text();
      dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgText)}`;
    } else if (file.type === 'image/png' || file.type === 'image/webp') {
      dataUrl = await rasterToDataUrl(file);
    } else {
      uploadErr.value = $t('quiz.logoErrInvalid');
      return;
    }

    if (dataUrl.length > MAX_LOGO_CHARS) {
      uploadErr.value = $t('quiz.logoErrTooLarge');
      return;
    }
    if (!isSafeLogo(dataUrl)) {
      uploadErr.value = $t('quiz.logoErrInvalid');
      return;
    }
    logo.value = dataUrl;
  } catch {
    uploadErr.value = $t('quiz.logoErrInvalid');
  }
}
</script>

<template>
  <Field class="gap-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <FieldLabel :for="`${idPrefix}-logo-auto`">
          {{ $t('quiz.logoLabel') }}
        </FieldLabel>
        <span class="flex items-center gap-1.5 text-xs text-muted-foreground">
          <img
            v-if="effectivePreview"
            :src="effectivePreview"
            alt=""
            aria-hidden="true"
            class="size-5 rounded object-contain"
          />
          <span>{{ selectedLabel }}</span>
        </span>
      </div>

      <div class="flex items-center gap-1">
        <Button
          :id="`${idPrefix}-logo-auto`"
          type="button"
          variant="outline"
          size="sm"
          :title="$t('quiz.logoAuto')"
          :aria-pressed="!logo"
          :class="
            cn(
              'h-7 gap-1 px-2 text-xs',
              !logo && 'border-foreground bg-accent font-medium',
            )
          "
          @click="selectLogo('')"
        >
          <Wand2 class="size-3.5" />
          <span>{{ $t('quiz.logoAutoShort') }}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          :title="$t('quiz.logoUpload')"
          class="h-7 gap-1 border-dashed px-2 text-xs text-muted-foreground hover:text-foreground"
          @click="fileInputRef?.click()"
        >
          <ImagePlus class="size-3.5" />
          <span>{{ $t('quiz.logoUploadShort') }}</span>
        </Button>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/png,image/webp,image/svg+xml"
          class="hidden"
          @change="handleFileChange"
        />
      </div>
    </div>

    <div
      role="tablist"
      :aria-label="$t('quiz.logoLabel')"
      class="flex flex-wrap items-center gap-1"
    >
      <Button
        v-for="tab in GROUP_TABS"
        :key="tab.key"
        type="button"
        role="tab"
        size="sm"
        :variant="activeGroup === tab.key ? 'secondary' : 'ghost'"
        :aria-selected="activeGroup === tab.key"
        class="h-7 px-2.5 text-xs font-medium"
        @click="activeGroup = tab.key"
      >
        {{ $t(tab.labelKey) }}
        <span
          v-if="tab.key === 'all'"
          class="ml-1 text-[10px] text-muted-foreground tabular-nums"
        >
          {{ QUIZ_LOGO_PRESETS.length }}
        </span>
      </Button>
    </div>

    <div
      role="group"
      :aria-label="$t('quiz.logoLabel')"
      class="flex max-h-48 flex-wrap items-center gap-1.5 overflow-y-auto rounded-lg border border-border/70 bg-muted/20 p-2"
    >
      <Button
        v-if="hasCustomLogo"
        type="button"
        variant="outline"
        size="icon"
        :title="$t('quiz.logoCustom')"
        :aria-label="$t('quiz.logoCustom')"
        aria-pressed="true"
        class="size-10 overflow-hidden rounded-lg border border-foreground bg-accent p-1 ring-1 ring-foreground"
        @click="selectLogo(logo)"
      >
        <img
          :src="logo"
          alt=""
          aria-hidden="true"
          class="size-full rounded-md object-contain"
        />
      </Button>

      <Button
        v-for="preset in visiblePresets"
        :key="preset.src"
        type="button"
        variant="outline"
        size="icon"
        :title="$t(preset.labelKey)"
        :aria-label="$t(preset.labelKey)"
        :aria-pressed="logo === preset.src"
        :data-logo-src="preset.src"
        :class="
          cn(
            'size-10 overflow-hidden rounded-lg border p-1 transition-colors',
            logo === preset.src
              ? 'border-foreground bg-accent ring-1 ring-foreground'
              : 'border-border/80 bg-background hover:bg-muted/60',
          )
        "
        @click="selectLogo(preset.src)"
      >
        <img
          :src="preset.src"
          alt=""
          aria-hidden="true"
          loading="lazy"
          class="size-full rounded-md object-contain"
        />
      </Button>
    </div>

    <p v-if="uploadErr" role="alert" class="text-xs text-destructive">
      {{ uploadErr }}
    </p>
  </Field>
</template>
