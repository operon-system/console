<script setup lang="ts">
import { $t } from '@operon/locales';

import { Badge } from '@operon-core/shadcn-ui';

import { CheckCircle2, ShieldCheck } from '@lucide/vue';

defineOptions({ name: 'ProfileSecurityTab' });
</script>

<template>
  <div class="max-w-2xl flex flex-col gap-6 pt-1">
    <div class="flex flex-col gap-4">
      <h4 class="text-foreground">
        {{ $t('profile.securityStatusTitle') }}
      </h4>

      <div
        class="rounded-lg border border-border/60 p-4 flex items-center justify-between"
      >
        <div class="flex items-center gap-3">
          <div
            class="flex size-9 items-center justify-center rounded-lg bg-success/10 text-success"
          >
            <ShieldCheck class="size-5" />
          </div>
          <div>
            <div class="text-foreground">
              {{ $t('profile.mfaTitle') }}
            </div>
            <div class="text-muted-foreground">
              {{ $t('profile.mfaDesc') }}
            </div>
          </div>
        </div>
        <Badge
          variant="outline"
          class="bg-muted text-muted-foreground border-border"
        >
          {{ $t('profile.mfaReady') }}
        </Badge>
      </div>

      <div
        class="rounded-lg border border-border/60 p-4 flex items-center justify-between"
      >
        <div class="flex items-center gap-3">
          <div
            class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <CheckCircle2 class="size-5" />
          </div>
          <div>
            <div class="text-foreground">
              {{ $t('profile.sessionTitle') }}
            </div>
            <div class="text-muted-foreground">
              {{ $t('profile.sessionDesc') }}
            </div>
          </div>
        </div>
        <Badge
          variant="outline"
          class="bg-success/10 text-success border-success/30"
        >
          {{ $t('common.active') }}
        </Badge>
      </div>
    </div>
  </div>
</template>
