<script lang="ts" setup>
import type { StealthAuditResult } from '../../api/browsers';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'StealthAuditDialog' });

const props = withDefaults(
  defineProps<{
    loading?: boolean;
    report: null | StealthAuditResult;
  }>(),
  {
    loading: false,
  },
);

const emit = defineEmits<{
  recheck: [browserId: string];
}>();

const open = defineModel<boolean>('open', { default: false });
const activeCategory = ref<
  'all' | 'botd' | 'browser' | 'hardware' | 'software'
>('all');

watch(
  () => props.report?.browserId,
  () => {
    activeCategory.value = 'all';
  },
);

const categories = computed(() => [
  { id: 'all' as const, label: $t('browsers.stealth_cat_all') },
  { id: 'botd' as const, label: $t('browsers.stealth_cat_botd') },
  { id: 'hardware' as const, label: $t('browsers.stealth_cat_hardware') },
  { id: 'software' as const, label: $t('browsers.stealth_cat_software') },
  { id: 'browser' as const, label: $t('browsers.stealth_cat_browser') },
]);

const filteredChecks = computed(() => {
  const list = props.report?.checks ?? [];
  if (activeCategory.value === 'all') return list;
  return list.filter((c) => c.category === activeCategory.value);
});

function resolveFallbackGrade(report: null | StealthAuditResult): string {
  if (!report) return '';
  if (report.failed === 0 && report.warnings === 0) return 'A+';
  if (report.failed === 0 && report.warnings <= 2) return 'A';
  if (report.failed === 0) return 'B';
  if (report.failed === 1) return 'C';
  return 'F';
}

const summaryMeta = computed(() => {
  const s = (props.report?.summary ?? {}) as Record<string, unknown>;
  const str = (key: string) => (typeof s[key] === 'string' ? s[key] : '');
  const engines = Array.isArray(s.engines)
    ? s.engines.filter((item): item is string => typeof item === 'string')
    : [
        'FingerprintJS BotD v2.0.0 (MIT)',
        'Rebrowser CDP & Native Prototype Probes',
        'CreepJS Worker, Font & WebGL Consistency',
      ];
  const fallbackGrade = resolveFallbackGrade(props.report);
  return {
    architecture: str('architecture'),
    auditDigest: str('auditDigest'),
    auditedAt: str('auditedAt'),
    audioHash: str('audioHash'),
    canvasHash: str('canvasHash'),
    clientRectsHash: str('clientRectsHash'),
    engines,
    fontHash: str('fontHash'),
    grade: str('grade') || fallbackGrade,
    platform: str('platform'),
    pluginsHash: str('pluginsHash'),
    storageQuotaGb: str('storageQuotaGb'),
    timezone: str('timezone'),
    webglHash: str('webglHash'),
    webglRenderer: str('webglRenderer'),
  };
});

const certCopied = ref(false);
let copyResetTimer: null | ReturnType<typeof setTimeout> = null;

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});

async function copyCertificateJson() {
  if (
    !props.report ||
    typeof navigator === 'undefined' ||
    !navigator.clipboard
  ) {
    return;
  }
  const payload = {
    standard: 'operon-offline-cdp-stealth-v2026',
    browserId: props.report.browserId,
    profileName: props.report.profileName,
    mode: props.report.mode,
    grade: summaryMeta.value.grade,
    auditDigest: summaryMeta.value.auditDigest || undefined,
    auditedAt: summaryMeta.value.auditedAt || new Date().toISOString(),
    engines: summaryMeta.value.engines,
    score: props.report.score,
    passed: props.report.passed,
    warnings: props.report.warnings,
    failed: props.report.failed,
    botdDetected: props.report.botdDetected,
    botdKind: props.report.botdKind,
    summary: props.report.summary,
    checks: props.report.checks,
  };
  await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
  certCopied.value = true;
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
  }
  copyResetTimer = setTimeout(() => {
    certCopied.value = false;
  }, 1800);
}

function statusBadgeVariant(status: string) {
  if (status === 'fail') return 'destructive';
  if (status === 'warn') return 'secondary';
  return 'outline';
}

function statusLabel(status: string) {
  if (status === 'fail') return $t('browsers.stealth_audit_failed');
  if (status === 'warn') return $t('browsers.stealth_audit_warnings');
  return $t('browsers.stealth_audit_passed');
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="flex max-h-[86vh] flex-col gap-3 sm:max-w-3xl"
      data-testid="stealth-audit-dialog"
    >
      <DialogHeader>
        <DialogTitle class="flex flex-wrap items-center gap-2">
          <ShieldCheck class="text-primary size-4 shrink-0" />
          <span>
            {{
              $t('browsers.stealth_audit_title', {
                name: report?.profileName || report?.browserId || '',
              })
            }}
          </span>
          <Badge v-if="report" variant="outline" class="font-normal">
            {{
              report.mode === 'attached_live'
                ? $t('browsers.stealth_audit_mode_live')
                : $t('browsers.stealth_audit_mode_headless')
            }}
          </Badge>
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.stealth_audit_desc') }}
        </DialogDescription>
      </DialogHeader>

      <div v-if="report" class="flex min-h-0 flex-1 flex-col gap-3">
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="bg-muted/35 rounded-md border px-3 py-2">
            <div class="text-muted-foreground text-xs">
              {{ $t('browsers.stealth_audit_score') }}
            </div>
            <div class="text-lg font-semibold tabular-nums">
              {{ report.score }}%
            </div>
          </div>
          <div class="bg-muted/35 rounded-md border px-3 py-2">
            <div class="text-muted-foreground text-xs">
              {{ $t('browsers.stealth_audit_passed') }}
            </div>
            <div class="text-success text-lg font-semibold tabular-nums">
              {{ report.passed }}
            </div>
          </div>
          <div class="bg-muted/35 rounded-md border px-3 py-2">
            <div class="text-muted-foreground text-xs">
              {{ $t('browsers.stealth_audit_warnings') }}
            </div>
            <div class="text-warning text-lg font-semibold tabular-nums">
              {{ report.warnings }}
            </div>
          </div>
          <div class="bg-muted/35 rounded-md border px-3 py-2">
            <div class="text-muted-foreground text-xs">
              {{ $t('browsers.stealth_audit_failed') }}
            </div>
            <div class="text-destructive text-lg font-semibold tabular-nums">
              {{ report.failed }}
            </div>
          </div>
        </div>

        <div
          class="bg-muted/25 flex flex-col gap-1.5 rounded-md border px-3 py-2 text-xs"
          data-testid="stealth-audit-certificate"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 font-medium">
              <Award class="text-primary size-3.5 shrink-0" />
              <span>{{ $t('browsers.stealth_cert_heading') }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <Badge
                v-if="summaryMeta.grade"
                :variant="report.failed > 0 ? 'destructive' : 'outline'"
                class="font-mono text-[11px]"
              >
                {{
                  $t('browsers.stealth_cert_grade', {
                    grade: summaryMeta.grade,
                  })
                }}
              </Badge>
              <span
                v-if="summaryMeta.auditDigest"
                class="text-muted-foreground font-mono text-[11px]"
              >
                {{ $t('browsers.stealth_cert_digest') }}:
                {{ summaryMeta.auditDigest }}
              </span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <Badge
              v-for="engine in summaryMeta.engines"
              :key="engine"
              variant="secondary"
              class="text-[11px] font-normal"
            >
              {{ engine }}
            </Badge>
            <span class="text-muted-foreground ml-auto text-[11px]">
              {{ $t('browsers.stealth_cert_offline_stamp') }}
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <Badge :variant="report.botdDetected ? 'destructive' : 'outline'">
            {{
              report.botdDetected
                ? $t('browsers.stealth_audit_botd_flagged', {
                    kind: report.botdKind || 'unknown',
                  })
                : $t('browsers.stealth_audit_botd_clean')
            }}
          </Badge>
          <span
            v-if="summaryMeta.canvasHash"
            class="bg-muted/40 rounded border px-1.5 py-0.5 font-mono text-[11px]"
          >
            Canvas: {{ summaryMeta.canvasHash }}
          </span>
          <span
            v-if="summaryMeta.audioHash"
            class="bg-muted/40 rounded border px-1.5 py-0.5 font-mono text-[11px]"
          >
            Audio: {{ summaryMeta.audioHash }}
          </span>
          <span
            v-if="summaryMeta.webglHash"
            class="bg-muted/40 rounded border px-1.5 py-0.5 font-mono text-[11px]"
          >
            WebGL: {{ summaryMeta.webglHash }}
          </span>
          <span
            v-if="summaryMeta.clientRectsHash"
            class="bg-muted/40 rounded border px-1.5 py-0.5 font-mono text-[11px]"
          >
            Rects: {{ summaryMeta.clientRectsHash }}
          </span>
          <span
            v-if="summaryMeta.fontHash"
            class="bg-muted/40 rounded border px-1.5 py-0.5 font-mono text-[11px]"
          >
            Fonts: {{ summaryMeta.fontHash }}
          </span>
          <span
            v-if="summaryMeta.platform"
            class="text-muted-foreground font-mono"
          >
            {{ summaryMeta.platform }}
          </span>
          <span
            v-if="summaryMeta.timezone"
            class="text-muted-foreground font-mono"
          >
            · {{ summaryMeta.timezone }}
          </span>
        </div>

        <Tabs v-model="activeCategory" class="w-full">
          <TabsList
            class="scrollbar-none flex w-full justify-start overflow-x-auto"
          >
            <TabsTrigger
              v-for="cat in categories"
              :key="cat.id"
              :value="cat.id"
              class="text-xs"
            >
              {{ cat.label }}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div class="min-h-0 flex-1 overflow-y-auto rounded-md border">
          <table class="w-full text-left text-xs">
            <thead
              class="bg-muted/50 text-muted-foreground sticky top-0 border-b"
            >
              <tr>
                <th class="px-3 py-2 font-medium">
                  {{ $t('browsers.stealth_audit_col_check') }}
                </th>
                <th class="px-3 py-2 font-medium">
                  {{ $t('browsers.stealth_audit_col_status') }}
                </th>
                <th class="px-3 py-2 font-medium">
                  {{ $t('browsers.stealth_audit_col_actual') }}
                </th>
                <th class="px-3 py-2 font-medium">
                  {{ $t('browsers.stealth_audit_col_expected') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y">
              <tr
                v-for="check in filteredChecks"
                :key="check.id"
                class="hover:bg-muted/25 align-top"
              >
                <td class="px-3 py-2">
                  <div class="font-medium">{{ check.label }}</div>
                  <div
                    v-if="check.detail"
                    class="text-muted-foreground mt-0.5 text-[11px]"
                  >
                    {{ check.detail }}
                  </div>
                </td>
                <td class="px-3 py-2 whitespace-nowrap">
                  <Badge
                    :variant="statusBadgeVariant(check.status)"
                    class="inline-flex items-center gap-1"
                  >
                    <XCircle v-if="check.status === 'fail'" class="size-3" />
                    <AlertTriangle
                      v-else-if="check.status === 'warn'"
                      class="size-3"
                    />
                    <CheckCircle2 v-else class="size-3" />
                    <span>{{ statusLabel(check.status) }}</span>
                  </Badge>
                </td>
                <td class="max-w-[220px] px-3 py-2 font-mono break-all">
                  {{ check.actual || '—' }}
                </td>
                <td
                  class="text-muted-foreground max-w-[160px] px-3 py-2 font-mono break-all"
                >
                  {{ check.expected || '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <DialogFooter>
        <Button
          v-if="report"
          size="sm"
          variant="outline"
          data-testid="stealth-cert-copy-btn"
          @click="copyCertificateJson"
        >
          <Check v-if="certCopied" class="size-3.5" />
          <Copy v-else class="size-3.5" />
          <span>
            {{
              certCopied
                ? $t('browsers.stealth_cert_copied')
                : $t('browsers.stealth_cert_copy_json')
            }}
          </span>
        </Button>
        <Button
          v-if="report"
          :disabled="loading"
          size="sm"
          variant="outline"
          @click="emit('recheck', report.browserId)"
        >
          <RefreshCw :class="loading ? 'size-3.5 animate-spin' : 'size-3.5'" />
          <span>{{ $t('browsers.stealth_audit_recheck') }}</span>
        </Button>
        <Button size="sm" @click="open = false">
          {{ $t('common.close') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
