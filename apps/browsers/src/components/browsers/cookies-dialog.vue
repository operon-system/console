<script setup lang="ts">
import type { BrowserProfileRecord } from '../../api/browsers';

import { ref, watch } from 'vue';

import { useKernel } from '@operon/kernel';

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

const kernel = useKernel();
const store = useBrowsersStore();

const format = ref<'json' | 'netscape'>('json');
const content = ref('');
const exporting = ref(false);
const importing = ref(false);

watch(open, (v) => {
  if (v) {
    content.value = '';
  }
});

async function handleExport() {
  if (!props.profile) return;
  exporting.value = true;
  try {
    const res = await store.exportCookies(props.profile.id, format.value);
    content.value = res.content;
    kernel.events.notify(
      'success',
      $t('browsers.cookies_exported_msg', { count: res.count }),
    );
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  } finally {
    exporting.value = false;
  }
}

async function handleImport() {
  if (!props.profile || !content.value.trim()) return;
  importing.value = true;
  try {
    const res = await store.importCookies(props.profile.id, {
      content: content.value,
      format: format.value,
    });
    kernel.events.notify(
      'success',
      $t('browsers.cookies_imported_msg', { count: res.imported }),
    );
    open.value = false;
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  } finally {
    importing.value = false;
  }
}

async function handleCopy() {
  if (!content.value) return;
  try {
    await navigator.clipboard.writeText(content.value);
    kernel.events.notify('success', $t('common.copied'));
  } catch (error: any) {
    kernel.events.notify(
      'error',
      error?.message || $t('browsers.browser_action_failed'),
    );
  }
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
