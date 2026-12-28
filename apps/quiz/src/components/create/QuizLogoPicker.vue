<script lang="ts" setup>
import type { QuizLogoGroup } from '../table/quiz-filter-helpers';

import { computed, ref, watch } from 'vue';

import { isSafeLogo, MAX_LOGO_CHARS } from '@operon/quiz-core';

import {
  Alert,
  AlertDescription,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  Field,
  FieldLabel,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ImagePlus, Link2, Search, Wand2, X, XCircle } from '@lucide/vue';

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

const popoverOpen = ref(false);
const activeGroup = ref<FilterTab>('all');
const searchQuery = ref('');
const urlInput = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadErr = ref<null | string>(null);

watch(popoverOpen, (isOpen) => {
  if (isOpen) {
    searchQuery.value = '';
    urlInput.value = logo.value.startsWith('https://') ? logo.value : '';
    uploadErr.value = null;
  }
});

function applyLogoUrl() {
  const trimmed = urlInput.value.trim();
  uploadErr.value = null;
  if (!trimmed) return;
  if (!isSafeLogo(trimmed)) {
    uploadErr.value = $t('quiz.logoErrUrl');
    return;
  }
  logo.value = trimmed;
  popoverOpen.value = false;
}

const visiblePresets = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return QUIZ_LOGO_PRESETS.filter((preset) => {
    if (
      !query &&
      activeGroup.value !== 'all' &&
      preset.group !== activeGroup.value
    ) {
      return false;
    }
    if (!query) return true;
    const label = $t(preset.labelKey).toLowerCase();
    return label.includes(query) || preset.src.toLowerCase().includes(query);
  });
});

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

function handleGroupChange(val: number | string) {
  if (
    val === 'all' ||
    val === 'school' ||
    val === 'language' ||
    val === 'tech' ||
    val === 'life'
  ) {
    activeGroup.value = val;
  }
}

function selectLogo(next: string) {
  uploadErr.value = null;
  logo.value = next;
  popoverOpen.value = false;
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
    popoverOpen.value = false;
  } catch {
    uploadErr.value = $t('quiz.logoErrInvalid');
  }
}
</script>

<template>
  <Field class="w-auto shrink-0">
    <FieldLabel :for="`${idPrefix}-logo-trigger`">
      {{ $t('quiz.logoLabel') }}
    </FieldLabel>

    <Popover v-model:open="popoverOpen">
      <PopoverTrigger as-child>
        <Button
          :id="`${idPrefix}-logo-trigger`"
          type="button"
          variant="outline"
          size="icon"
          class="size-10 p-1"
          :title="`${$t('quiz.logoLabel')}: ${selectedLabel}`"
          :aria-label="`${$t('quiz.logoLabel')}: ${selectedLabel}`"
          :aria-expanded="popoverOpen"
        >
          <img
            v-if="effectivePreview"
            :src="effectivePreview"
            alt=""
            aria-hidden="true"
            referrerpolicy="no-referrer"
            class="size-full rounded-sm object-contain"
          />
          <Wand2 v-else />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        :collision-padding="16"
        class="flex w-88 max-w-[calc(100vw-2rem)] flex-col gap-2.5 p-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-1.5">
            <img
              v-if="effectivePreview"
              :src="effectivePreview"
              alt=""
              aria-hidden="true"
              referrerpolicy="no-referrer"
              class="size-5 shrink-0 rounded-sm object-contain"
            />
            <span class="truncate text-xs font-medium text-foreground">
              {{ selectedLabel }}
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="sm"
              :variant="!logo ? 'secondary' : 'outline'"
              :aria-pressed="!logo"
              :title="$t('quiz.logoAuto')"
              class="h-7 px-2 text-xs"
              @click="selectLogo('')"
            >
              <Wand2 data-icon="inline-start" />
              <span>{{ $t('quiz.logoAutoShort') }}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              :title="$t('quiz.logoUpload')"
              class="h-7 px-2 text-xs"
              @click="fileInputRef?.click()"
            >
              <ImagePlus data-icon="inline-start" />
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

        <InputGroup>
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            v-model="searchQuery"
            :aria-label="$t('quiz.logoSearchPlaceholder')"
            :placeholder="$t('quiz.logoSearchPlaceholder')"
          />
          <InputGroupAddon v-if="searchQuery" align="inline-end">
            <InputGroupButton
              size="icon-xs"
              :aria-label="$t('common.clear')"
              @click="searchQuery = ''"
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        <Tabs
          v-if="!searchQuery.trim()"
          :model-value="activeGroup"
          @update:model-value="handleGroupChange"
        >
          <TabsList
            class="flex h-auto w-full flex-wrap justify-start gap-0.5 p-0.5"
          >
            <TabsTrigger
              v-for="tab in GROUP_TABS"
              :key="tab.key"
              :value="tab.key"
              class="h-7 flex-1 px-1.5 text-[11px]"
            >
              {{ $t(tab.labelKey) }}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <ScrollArea class="h-48">
          <div
            v-if="hasCustomLogo || visiblePresets.length > 0"
            role="group"
            :aria-label="$t('quiz.logoLabel')"
            class="grid grid-cols-7 gap-1.5 pr-2"
          >
            <Button
              v-if="hasCustomLogo"
              type="button"
              variant="outline"
              size="icon"
              :title="$t('quiz.logoCustom')"
              :aria-label="$t('quiz.logoCustom')"
              aria-pressed="true"
              class="size-10 border-foreground bg-accent p-1 ring-1 ring-foreground"
              @click="selectLogo(logo)"
            >
              <img
                :src="logo"
                alt=""
                aria-hidden="true"
                referrerpolicy="no-referrer"
                class="size-full rounded-sm object-contain"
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
                  'size-10 p-1',
                  logo === preset.src &&
                    'border-foreground bg-accent ring-1 ring-foreground',
                )
              "
              @click="selectLogo(preset.src)"
            >
              <img
                :src="preset.src"
                alt=""
                aria-hidden="true"
                loading="lazy"
                class="size-full rounded-sm object-contain"
              />
            </Button>
          </div>

          <Empty v-else class="py-6">
            <EmptyHeader>
              <EmptyDescription>
                {{ $t('quiz.logoSearchEmpty') }}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </ScrollArea>

        <InputGroup>
          <InputGroupAddon>
            <Link2 />
          </InputGroupAddon>
          <InputGroupInput
            v-model="urlInput"
            type="url"
            :aria-label="$t('quiz.logoUrlPlaceholder')"
            :placeholder="$t('quiz.logoUrlPlaceholder')"
            @keydown.enter.prevent="applyLogoUrl"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="xs"
              :disabled="!urlInput.trim()"
              @click="applyLogoUrl"
            >
              {{ $t('quiz.logoUrlApply') }}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        <Alert v-if="uploadErr" variant="destructive" aria-live="polite">
          <XCircle />
          <AlertDescription>{{ uploadErr }}</AlertDescription>
        </Alert>
      </PopoverContent>
    </Popover>
  </Field>
</template>
