<script lang="ts" setup>
import type { CsvImportResult } from '@operon/common-ui';

import { CsvImportDialog } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'BrowserImportCsvDialog' });

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const store = useBrowsersStore();

const SAMPLE_CSV = `id,name,userAgent,timezone,proxy,group,tags
,US Storefront 01,,America/New_York,socks5://127.0.0.1:1080,marketing,vip|us
,VN Checkout 02,,Asia/Ho_Chi_Minh,,checkout,vn|flash`;

async function handleImport(csvText: string): Promise<CsvImportResult> {
  try {
    const res = await store.importCsv(csvText);
    if (res.imported > 0) {
      kernel.events.notify(
        'success',
        $t('browsers.csv_result', {
          imported: res.imported,
          skipped: res.skipped,
        }),
      );
    }
    return res;
  } catch (error: any) {
    const message = error?.message || $t('browsers.browser_action_failed');
    kernel.events.notify('error', message);
    throw error;
  }
}
</script>

<template>
  <CsvImportDialog
    v-model:open="open"
    :description="$t('browsers.csv_desc')"
    :on-import="handleImport"
    placeholder="id,name,userAgent,timezone,proxy,group,tags"
    :required-columns="['name']"
    :sample-csv="SAMPLE_CSV"
    sample-filename="browsers-sample.csv"
    :submit-label="$t('browsers.csv_import_btn')"
    :title="$t('browsers.csv_title')"
  />
</template>
