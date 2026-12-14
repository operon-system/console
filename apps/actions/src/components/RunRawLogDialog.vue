<script lang="ts" setup>
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Terminal,
  TerminalActions,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  TerminalTitle,
} from '@operon-core/shadcn-ui';

import { $t } from '../locales';

defineOptions({ name: 'RunRawLogDialog' });

defineProps<{
  logFile?: null | string;
  rawContent: string;
}>();

const open = defineModel<boolean>('open', { default: false });
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle>
          {{ logFile || $t('actions.view_raw_btn') }}
        </DialogTitle>
        <DialogDescription>
          {{ $t('actions.raw_log_desc') }}
        </DialogDescription>
      </DialogHeader>
      <Terminal :output="rawContent" :auto-scroll="false">
        <TerminalHeader>
          <TerminalTitle class="text-xs">
            {{ logFile || $t('actions.view_raw_btn') }}
          </TerminalTitle>
          <TerminalActions>
            <TerminalCopyButton />
          </TerminalActions>
        </TerminalHeader>
        <TerminalContent class="max-h-[65vh] p-3 font-mono text-xs leading-5" />
      </Terminal>
    </DialogContent>
  </Dialog>
</template>
