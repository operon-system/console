<script setup lang="ts">
import { Button, Separator } from '@operon-core/shadcn-ui';

import { ExternalLink } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'LandingFooter' });

const props = defineProps<{
  prioritizedOsLinks: string;
}>();

const emit = defineEmits<{
  openExternal: [url: 'docs' | 'github' | 'releases'];
}>();
</script>

<template>
  <Separator />

  <footer id="footer" data-section="footer" class="w-full bg-muted/30">
    <div
      class="mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-3 px-4 py-6 text-ui-caption text-muted-foreground sm:flex-row sm:items-center sm:px-8 lg:px-10"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-medium text-foreground">Operon</span>
        <span class="hidden text-border sm:inline">·</span>
        <span>{{ $t('landing.footerNote') }}</span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          @click="emit('openExternal', 'releases')"
        >
          <span>{{ props.prioritizedOsLinks }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
        <Button size="sm" variant="ghost" @click="emit('openExternal', 'docs')">
          <span>{{ $t('landing.navDocs') }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          @click="emit('openExternal', 'github')"
        >
          <span>{{ $t('landing.navGithub') }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          @click="emit('openExternal', 'releases')"
        >
          <span>{{ $t('landing.navReleases') }}</span>
          <ExternalLink data-icon="inline-end" />
        </Button>
      </div>
    </div>
  </footer>
</template>
