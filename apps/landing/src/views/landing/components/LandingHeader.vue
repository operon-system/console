<script setup lang="ts">
import type { SupportedLanguagesType } from '@operon/locales';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
  navigate: [targetId: string];
  openExternal: [url: 'docs' | 'github' | 'releases'];
  toggleTheme: [];
}>();
</script>

<template>
  <header
    data-testid="landing-header"
    class="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md"
  >
    <div
      class="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8 lg:px-10"
    >
      <div class="flex shrink-0 items-center gap-2.5">
        <a
          href="#"
          data-testid="header-brand-link"
          class="flex shrink-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
        >
          <img
            :src="props.logoSrc"
            alt="Operon"
            class="size-6 shrink-0 rounded-md object-contain"
          />
          <span>Operon</span>
        </a>
        <div class="hidden sm:inline-flex">
          <ReleaseStatusMenu :current-locale="props.currentLocale" />
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        data-testid="header-nav"
        class="hidden items-center gap-1 md:flex"
      >
        <Button
          size="sm"
          variant="ghost"
          data-testid="header-nav-features"
          @click="emit('navigate', 'features')"
        >
          {{ $t('landing.navArchitecture') }}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="header-nav-security"
          @click="emit('navigate', 'vault')"
        >
          {{ $t('landing.navSecurity') }}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="header-nav-faq"
          @click="emit('navigate', 'faq')"
        >
          {{ $t('landing.navFaq') }}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          data-testid="header-nav-docs"
          @click="emit('openExternal', 'docs')"
        >
          <span>{{ $t('landing.navDocs') }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
      </nav>

      <div class="flex items-center gap-2">
        <div
          data-testid="desktop-header-controls"
          class="hidden items-center gap-2 md:flex"
        >
          <Button
            size="icon"
            variant="outline"
            data-testid="header-theme-toggle"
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
              data-testid="header-locale-trigger"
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
                <SelectItem value="en-US" data-testid="header-locale-option-en">
                  {{ $t('landing.localeEn') }}
                </SelectItem>
                <SelectItem value="vi-VN" data-testid="header-locale-option-vi">
                  {{ $t('landing.localeVi') }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          <Separator orientation="vertical" class="h-4" />
        </div>

        <Button
          size="sm"
          data-testid="header-get-operon-btn"
          class="px-2.5 sm:px-3"
          @click="emit('navigate', 'quickstart')"
        >
          <Download data-icon="inline-start" />
          <span>{{ $t('landing.navGetOperon') }}</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              size="icon"
              variant="outline"
              data-testid="mobile-menu-trigger"
              :aria-label="$t('landing.navMenuAria')"
              class="md:hidden"
            >
              <Menu />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            data-testid="mobile-menu-content"
            class="w-56"
          >
            <DropdownMenuGroup>
              <DropdownMenuItem
                data-testid="mobile-nav-features"
                @click="emit('navigate', 'features')"
              >
                {{ $t('landing.navArchitecture') }}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="mobile-nav-security"
                @click="emit('navigate', 'vault')"
              >
                {{ $t('landing.navSecurity') }}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="mobile-nav-faq"
                @click="emit('navigate', 'faq')"
              >
                {{ $t('landing.navFaq') }}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                data-testid="mobile-nav-docs"
                @click="emit('openExternal', 'docs')"
              >
                {{ $t('landing.navDocs') }}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="mobile-nav-releases"
                @click="emit('openExternal', 'releases')"
              >
                {{ $t('landing.navReleases') }}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="mobile-nav-github"
                @click="emit('openExternal', 'github')"
              >
                {{ $t('landing.navGithub') }}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {{ $t('landing.navPreferencesLabel') }}
              </DropdownMenuLabel>
              <DropdownMenuItem
                data-testid="mobile-theme-toggle"
                @click="emit('toggleTheme')"
              >
                <Sun v-if="props.isDark" />
                <Moon v-else />
                <span>{{
                  props.isDark
                    ? $t('landing.navThemeLight')
                    : $t('landing.navThemeDark')
                }}</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              :model-value="props.currentLocale"
              @update:model-value="emit('changeLocale', $event)"
            >
              <DropdownMenuRadioItem
                value="en-US"
                data-testid="mobile-locale-option-en"
              >
                {{ $t('landing.localeEn') }}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem
                value="vi-VN"
                data-testid="mobile-locale-option-vi"
              >
                {{ $t('landing.localeVi') }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  </header>
</template>
