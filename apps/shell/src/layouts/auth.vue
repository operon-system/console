<script lang="ts" setup>
import type { HairlineLoader } from '#/components/hairline';

import { computed } from 'vue';

import { AuthPageLayout } from '@operon/layouts';
import { preferences } from '@operon/preferences';

import {
  HairlineFigure,
  hub,
  keyboard,
  padlock,
  phone,
  settle,
  vault,
} from '#/components/hairline';

const AUTH_FIGURES: readonly HairlineLoader[] = [
  settle,
  keyboard,
  vault,
  padlock,
  hub,
  phone,
];

const activeLoader: HairlineLoader =
  AUTH_FIGURES[Math.floor(Math.random() * AUTH_FIGURES.length)] ?? settle;

const appName = computed(() => preferences.app.name);
const logo = computed(() => preferences.logo.source);
const logoDark = computed(() => preferences.logo.sourceDark);
</script>

<template>
  <AuthPageLayout :app-name="appName" :logo="logo" :logo-dark="logoDark">
    <template #slogan>
      <div class="relative flex size-full items-center justify-center px-8">
        <HairlineFigure
          :load="activeLoader"
          class="max-w-[680px] xl:max-w-[780px]"
        />
      </div>
    </template>
  </AuthPageLayout>
</template>
