<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { ref, watch } from 'vue';

import { useAsyncAction, useClipboard } from '@operon/common-ui';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Copy, Download, Loader2, Upload } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'CookiesDialog' });

const props = defineProps<{
  profile: BrowserProfileRecord | null;
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useBrowsersStore();
const { copyToClipboard } = useClipboard();
const { execute: executeExport, isLoading: exporting } = useAsyncAction();
const { execute: executeImport, isLoading: importing } = useAsyncAction();

const format = ref<'json' | 'netscape'>('json');
const content = ref('');

watch(open, (v) => {
  if (v) {
    content.value = '';
  }
});

async function handleExport() {
  const profile = props.profile;
  if (!profile) return;
  const result = await executeExport(
    () => store.exportCookies(profile.id, format.value),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (res) =>
        $t('browsers.cookies_exported_msg', { count: res.count }),
      tracking: { action: 'exportCookies', view: 'CookiesDialog' },
    },
  );
  if (result.ok) {
    content.value = result.data.content;
  }
}

async function handleImport() {
  const profile = props.profile;
  if (!profile || !content.value.trim()) return;
  const result = await executeImport(
    () =>
      store.importCookies(profile.id, {
        content: content.value,
        format: format.value,
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      success: (res) =>
        $t('browsers.cookies_imported_msg', { count: res.imported }),
      tracking: { action: 'importCookies', view: 'CookiesDialog' },
    },
  );
  if (result.ok) {
    open.value = false;
  }
}

async function handleCopy() {
  if (!content.value) return;
  await copyToClipboard(
    content.value,
    $t('browsers.cookies_title', { name: props.profile?.name || '' }),
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[600px]">
      <DialogHeader>
        <DialogTitle>
          {{ $t('browsers.cookies_title', { name: profile?.name || '' }) }}
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.cookies_desc') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3">
        <Field class="gap-3">
          <div class="flex items-center justify-between gap-2">
            <Select v-model="format">
              <SelectTrigger class="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="json">
                    {{ $t('browsers.cookies_format_json') }}
                  </SelectItem>
                  <SelectItem value="netscape">
                    {{ $t('browsers.cookies_format_netscape') }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            <div class="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                class="h-8 gap-1.5"
                :disabled="exporting || !profile"
                @click="handleExport"
              >
                <Loader2
                  v-if="exporting"
                  data-icon="inline-start"
                  class="animate-spin"
                />
                <Download v-else data-icon="inline-start" />
                <span>{{ $t('browsers.cookies_export_btn') }}</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                class="h-8 gap-1.5"
                :disabled="!content.trim()"
                @click="handleCopy"
              >
                <Copy data-icon="inline-start" />
                <span>{{ $t('common.copy') }}</span>
              </Button>
            </div>
          </div>

          <Textarea
            v-model="content"
            rows="10"
            class="font-mono text-xs"
            :placeholder="$t('browsers.cookies_placeholder')"
          />
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button variant="outline" size="sm" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          size="sm"
          :disabled="importing || !profile || !content.trim()"
          @click="handleImport"
        >
          <Loader2
            v-if="importing"
            data-icon="inline-start"
            class="animate-spin"
          />
          <Upload v-else data-icon="inline-start" />
          <span>{{ $t('browsers.cookies_import_btn') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
