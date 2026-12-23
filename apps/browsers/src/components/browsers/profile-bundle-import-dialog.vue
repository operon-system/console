<script lang="ts" setup>
import { ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
  Switch,
} from '@operon-core/shadcn-ui';

import { AlertTriangle, FileArchive, Upload } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'ProfileBundleImportDialog' });

const emit = defineEmits<{
  imported: [profileName: string, importedCookies: number, warnings: string[]];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useBrowsersStore();
const { executeAction, isLoading } = useAsyncAction();

const selectedFile = ref<File | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const nameOverride = ref('');
const includeProxy = ref(true);
const errorText = ref('');

watch(open, (isOpen) => {
  if (!isOpen) return;
  selectedFile.value = null;
  nameOverride.value = '';
  includeProxy.value = true;
  errorText.value = '';
});

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  selectedFile.value = file;
  errorText.value = '';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 32_768;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCodePoint(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function handleSubmit() {
  if (!selectedFile.value) return;
  errorText.value = '';
  const file = selectedFile.value;
  const buf = await file.arrayBuffer();
  const zipBase64 = arrayBufferToBase64(buf);

  const res = await executeAction(
    () =>
      store.importBundle({
        includeProxy: includeProxy.value,
        name: nameOverride.value.trim() || undefined,
        zipBase64,
      }),
    {
      errorFallback: $t('browsers.browser_action_failed'),
      showErrorToast: false,
      tracking: { action: 'importZip', view: 'ProfileBundleImportDialog' },
    },
  );

  if (res) {
    emit('imported', res.browser.name, res.importedCookies, res.warnings ?? []);
    open.value = false;
  } else {
    errorText.value = $t('browsers.import_zip_failed');
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[460px]">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <FileArchive class="size-4" />
          <span>{{ $t('browsers.import_zip_title') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.import_zip_desc') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3">
        <Field>
          <FieldLabel for="import-zip-file">
            {{ $t('browsers.import_zip_file_label') }}
          </FieldLabel>
          <Button
            type="button"
            variant="outline"
            class="h-auto min-h-10 w-full justify-start gap-2 border-dashed font-normal"
            @click="fileInputRef?.click()"
          >
            <Upload data-icon="inline-start" />
            <span class="truncate">
              {{
                selectedFile
                  ? `${selectedFile.name} · ${Math.round(selectedFile.size / 1024)} KB`
                  : $t('browsers.import_zip_file_label')
              }}
            </span>
          </Button>
          <input
            id="import-zip-file"
            ref="fileInputRef"
            accept=".zip,application/zip"
            class="hidden"
            data-testid="import-zip-file-input"
            type="file"
            @change="handleFileChange"
          />
        </Field>

        <Field>
          <FieldLabel for="import-zip-name">
            {{ $t('browsers.import_zip_name_label') }}
          </FieldLabel>
          <Input
            id="import-zip-name"
            v-model="nameOverride"
            :placeholder="$t('browsers.import_zip_name_ph')"
            data-testid="import-zip-name-input"
          />
        </Field>

        <Field orientation="horizontal" class="justify-between gap-2">
          <FieldLabel for="import-zip-proxy" class="cursor-pointer">
            {{ $t('browsers.import_zip_include_proxy') }}
          </FieldLabel>
          <Switch
            id="import-zip-proxy"
            v-model="includeProxy"
            data-testid="import-zip-proxy-switch"
          />
        </Field>

        <Alert v-if="errorText" variant="destructive">
          <AlertTriangle />
          <AlertDescription>{{ errorText }}</AlertDescription>
        </Alert>
      </FieldGroup>

      <DialogFooter>
        <Button variant="outline" type="button" @click="open = false">
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="!selectedFile || isLoading"
          data-testid="import-zip-submit-btn"
          @click="handleSubmit"
        >
          <Spinner v-if="isLoading" data-icon="inline-start" />
          <Upload v-else data-icon="inline-start" />
          <span>{{ $t('browsers.import_zip_submit') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
