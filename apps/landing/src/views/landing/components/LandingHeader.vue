<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import type { PreviewTabKey } from './ConsolePreview.vue';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  Separator,
} from '@operon-core/shadcn-ui';

import { Download, ExternalLink, Globe, Menu, Moon, Sun } from '@lucide/vue';

import { $t } from '#/locales';

import ReleaseStatusMenu from './ReleaseStatusMenu.vue';

defineOptions({ name: 'LandingHeader' });

const props = defineProps<{
  currentLocale: SupportedLanguagesType;
  isDark: boolean;
  logoSrc: string;
}>();

const emit = defineEmits<{
  changeLocale: [value: unknown];
  navigate: [targetId: string, previewTab?: PreviewTabKey];
  openExternal: [url: 'docs' | 'github' | 'releases'];
  toggleTheme: [];
}>();
</script>

<template>
  <header
    class="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md"
  >
    <div
      class="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-8 lg:px-10"
    >
      <div class="flex shrink-0 items-center gap-2.5">
        <a
          href="#"
          class="flex shrink-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
        >
          <img
            :src="props.logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span>Operon</span>
        </a>
        <ReleaseStatusMenu :current-locale="props.currentLocale" />
      </div>

      <nav
        aria-label="Primary navigation"
        class="hidden items-center gap-1 md:flex"
      >
        <Button size="sm" variant="ghost" @click="emit('navigate', 'features')">
          {{ $t('landing.navArchitecture') }}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          @click="emit('navigate', 'showcase', 'vault')"
        >
          {{ $t('landing.navSecurity') }}
        </Button>
        <Button size="sm" variant="ghost" @click="emit('navigate', 'faq')">
          {{ $t('landing.navFaq') }}
        </Button>
        <Button size="sm" variant="ghost" @click="emit('openExternal', 'docs')">
          <span>{{ $t('landing.navDocs') }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
      </nav>

      <div class="flex items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          :aria-label="$t('landing.themeToggleAria')"
          @click="emit('toggleTheme')"
        >
          <Sun v-if="props.isDark" />
          <Moon v-else />
        </Button>

        <Select
          :model-value="props.currentLocale"
          @update:model-value="emit('changeLocale', $event)"
        >
          <SelectTrigger
            :aria-label="$t('landing.localeLabel')"
            class="h-8 w-[76px] gap-1.5 text-xs font-medium"
          >
            <Globe class="size-3.5 shrink-0 text-muted-foreground" />
            <span>{{
              props.currentLocale === 'vi-VN'
                ? $t('landing.localeViCode')
                : $t('landing.localeEnCode')
            }}</span>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectGroup>
              <SelectItem value="en-US">
                {{ $t('landing.localeEn') }}
              </SelectItem>
              <SelectItem value="vi-VN">
                {{ $t('landing.localeVi') }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Separator orientation="vertical" class="hidden h-4 sm:inline-block" />

        <Button size="sm" @click="emit('navigate', 'quickstart')">
          <Download data-icon="inline-start" />
          <span>{{ $t('landing.navGetOperon') }}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              size="icon"
              variant="outline"
              :aria-label="$t('landing.navMenuAria')"
              class="md:hidden"
            >
              <Menu />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-44">
            <DropdownMenuGroup>
              <DropdownMenuItem @click="emit('navigate', 'features')">
                {{ $t('landing.navArchitecture') }}
              </DropdownMenuItem>
              <DropdownMenuItem @click="emit('navigate', 'showcase', 'vault')">
                {{ $t('landing.navSecurity') }}
              </DropdownMenuItem>
              <DropdownMenuItem @click="emit('navigate', 'faq')">
                {{ $t('landing.navFaq') }}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem @click="emit('openExternal', 'docs')">
                {{ $t('landing.navDocs') }}
              </DropdownMenuItem>
              <DropdownMenuItem @click="emit('openExternal', 'releases')">
                {{ $t('landing.navReleases') }}
              </DropdownMenuItem>
              <DropdownMenuItem @click="emit('openExternal', 'github')">
                {{ $t('landing.navGithub') }}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  </header>
</template>
