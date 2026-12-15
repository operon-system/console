<script setup lang="ts">
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@operon-core/shadcn-ui';

import { ArrowUpRight, Check, Copy, Terminal } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'LocalConsoleDialog' });

const props = defineProps<{
  commandCopied: boolean;
  localCommand: string;
}>();

const emit = defineEmits<{
  confirmOpen: [];
  copyCommand: [];
}>();

const open = defineModel<boolean>('open', { default: false });
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ $t('landing.consoleDialogTitle') }}</DialogTitle>
        <DialogDescription>
          {{ $t('landing.consoleDialogDesc') }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-3 text-xs text-muted-foreground">
        <p>{{ $t('landing.consoleDialogStep1') }}</p>
        <div
          class="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 font-mono text-foreground"
        >
          <div class="flex items-center gap-2">
            <Terminal class="size-3.5 text-primary" />
            <code>$ {{ props.localCommand }}</code>
          </div>
          <Button
            size="sm"
            variant="ghost"
            :aria-label="$t('landing.copyAria')"
            @click="emit('copyCommand')"
          >
            <Check v-if="props.commandCopied" data-icon="inline-start" />
            <Copy v-else data-icon="inline-start" />
            <span>{{
              props.commandCopied
                ? $t('landing.copiedLabel')
                : $t('landing.copyLabel')
            }}</span>
          </Button>
        </div>
        <p>{{ $t('landing.consoleDialogStep2') }}</p>
        <p class="rounded-md bg-muted/40 px-3 py-2">
          {{ $t('landing.consoleDialogDockerNote') }}
        </p>
      </div>

      <DialogFooter class="gap-2 sm:gap-0">
        <Button variant="outline" @click="open = false">
          {{ $t('landing.consoleDialogCancel') }}
        </Button>
        <Button @click="emit('confirmOpen')">
          <span>{{ $t('landing.consoleDialogConfirm') }}</span>
          <ArrowUpRight data-icon="inline-end" />
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
