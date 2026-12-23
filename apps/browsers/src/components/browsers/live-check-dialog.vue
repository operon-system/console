<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';

import { computed, onMounted, ref, watch } from 'vue';

import { useKernel } from '@operon/kernel';

import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';

import { Loader2, ShieldCheck } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserSessionsStore } from '../../stores/browser-sessions';

defineOptions({ name: 'LiveCheckDialog' });

const props = defineProps<{
  targets: BrowserProfileRecord[];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const sessionsStore = useBrowserSessionsStore();

const mode = ref<'auto' | 'selected'>('selected');
const selectedDomains = ref<string[]>(['facebook.com']);
const customDomain = ref('');
const offlineOnly = ref(false);

const fallbackPresets = [
  { domain: 'facebook.com', id: 'facebook', label: 'Facebook' },
  { domain: 'tiktok.com', id: 'tiktok', label: 'TikTok' },
  { domain: 'google.com', id: 'google', label: 'Google' },
  { domain: 'shopee.vn', id: 'shopee', label: 'Shopee' },
];

const presetOptions = computed(() =>
  sessionsStore.presets.length > 0 ? sessionsStore.presets : fallbackPresets,
);

onMounted(() => {
  void sessionsStore.fetchPresets();
});

watch(open, (val) => {
  if (val) void sessionsStore.fetchPresets();
});

function toggleDomain(domain: string, checked: boolean) {
  if (checked) {
    if (!selectedDomains.value.includes(domain)) {
      selectedDomains.value = [...selectedDomains.value, domain];
    }
  } else {
    selectedDomains.value = selectedDomains.value.filter((d) => d !== domain);
  }
}

async function handleRun() {
  if (props.targets.length === 0) return;
  const domains = [...selectedDomains.value];
  const extra = customDomain.value.trim();
  if (extra && !domains.includes(extra)) {
    domains.push(extra);
  }

  try {
    const results = await sessionsStore.runLiveCheck(
      props.targets.map((t) => t.id),
      {
        domains: mode.value === 'auto' ? [] : domains,
        mode: mode.value,
        offlineOnly: offlineOnly.value,
      },
    );
    const allChecks = results.flatMap((r) => r.checks);
    const liveCount = allChecks.filter((c) => c.statusCode === 200).length;
    const cpCount = allChecks.filter((c) => c.statusCode === 403).length;
    const outCount = allChecks.filter((c) => c.statusCode === 401).length;
    kernel.events.notify(
      'success',
      $t('browsers.live_check_done_toast', {
        checkpoint: cpCount,
        live: liveCount,
        loggedOut: outCount,
        total: results.length,
      }),
    );
    open.value = false;
  } catch (error) {
    kernel.events.notify(
      'error',
      error instanceof Error ? error.message : $t('browsers.live_check_failed'),
    );
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <ShieldCheck class="size-4 text-primary" />
          {{ $t('browsers.live_check_title') }}
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.live_check_desc', { count: targets.length }) }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-4 py-2">
        <ToggleGroup
          :model-value="mode"
          type="single"
          variant="outline"
          size="sm"
          class="justify-start"
          @update:model-value="
            (v) => {
              if (v === 'selected' || v === 'auto') mode = v;
            }
          "
        >
          <ToggleGroupItem value="selected">
            {{ $t('browsers.live_check_mode_selected') }}
          </ToggleGroupItem>
          <ToggleGroupItem value="auto">
            {{ $t('browsers.live_check_mode_auto') }}
          </ToggleGroupItem>
        </ToggleGroup>

        <div v-if="mode === 'selected'" class="flex flex-col gap-3">
          <div class="grid grid-cols-2 gap-2">
            <Label
              v-for="preset in presetOptions"
              :key="preset.domain"
              class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-normal hover:bg-muted/50"
            >
              <Checkbox
                :model-value="selectedDomains.includes(preset.domain)"
                @update:model-value="
                  (v) => toggleDomain(preset.domain, Boolean(v))
                "
              />
              <span>{{ preset.label }}</span>
            </Label>
          </div>

          <div class="flex flex-col gap-1.5">
            <Label class="text-xs text-muted-foreground">
              {{ $t('browsers.live_check_custom_domain') }}
            </Label>
            <Input
              v-model="customDomain"
              :placeholder="$t('browsers.live_check_custom_domain_ph')"
            />
          </div>
        </div>

        <Label
          class="flex cursor-pointer items-start gap-2.5 rounded-md border border-dashed p-3 text-xs font-normal"
        >
          <Checkbox
            :model-value="offlineOnly"
            @update:model-value="(v) => (offlineOnly = Boolean(v))"
          />
          <div class="flex flex-col gap-0.5">
            <div class="font-medium">
              {{ $t('browsers.live_check_offline_only') }}
            </div>
            <div class="text-muted-foreground">
              {{ $t('browsers.live_check_offline_hint') }}
            </div>
          </div>
        </Label>
      </div>

      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t('browsers.cancel') }}
        </Button>
        <Button
          :disabled="
            sessionsStore.checking ||
            (mode === 'selected' &&
              selectedDomains.length === 0 &&
              !customDomain.trim())
          "
          @click="handleRun"
        >
          <Loader2
            v-if="sessionsStore.checking"
            class="mr-1.5 size-3.5 animate-spin"
          />
          {{
            sessionsStore.checking
              ? $t('browsers.live_check_running')
              : $t('browsers.live_check_run_btn')
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
