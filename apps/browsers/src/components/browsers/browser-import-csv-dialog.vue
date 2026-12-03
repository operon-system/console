<script lang="ts" setup>
import type { CsvImportResult } from '@operon/common-ui';

import { CsvImportDialog, useAsyncAction } from '@operon/common-ui';

import { $t } from '../../locales';
import { useBrowsersStore } from '../../stores/browsers';

defineOptions({ name: 'BrowserImportCsvDialog' });

const open = defineModel<boolean>('open', { default: false });

const store = useBrowsersStore();
const { executeAction } = useAsyncAction();

const SAMPLE_CSV = `id,name,userAgent,timezone,proxy,group,tags
,US Storefront 01,,America/New_York,socks5://127.0.0.1:1080,marketing,vip|us
,VN Checkout 02,,Asia/Ho_Chi_Minh,,checkout,vn|flash`;

async function handleImport(csvText: string): Promise<CsvImportResult> {
  const res = await executeAction(() => store.importCsv(csvText), {
    errorFallback: $t('browsers.browser_action_failed'),
    rethrow: true,
    success: (data) =>
      data.imported > 0
        ? $t('browsers.csv_result', {
            imported: data.imported,
            skipped: data.skipped,
          })
        : '',
    tracking: { action: 'importCsv', view: 'BrowserImportCsvDialog' },
  });
  return res as CsvImportResult;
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
