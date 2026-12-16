<script setup lang="ts">
import { computed, reactive } from 'vue';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  Separator,
  Switch,
} from '@operon-core/shadcn-ui';

import {
  KeyRound,
  LockKeyhole,
  Network,
  ShieldAlert,
  ShieldCheck,
} from '@lucide/vue';

import { $t } from '#/locales';

const guardrails = reactive({
  keys: true,
  origin: true,
  vault: true,
});

const vaultControls = computed(() => [
  {
    icon: LockKeyhole,
    id: 'vault' as const,
    name: $t('landing.previewVaultRow1Name'),
    rule: $t('landing.previewVaultRow1Rule'),
    scope: $t('landing.previewVaultRow1Scope'),
  },
  {
    icon: KeyRound,
    id: 'keys' as const,
    name: $t('landing.previewVaultRow2Name'),
    rule: $t('landing.previewVaultRow2Rule'),
    scope: $t('landing.previewVaultRow2Scope'),
  },
  {
    icon: Network,
    id: 'origin' as const,
    name: $t('landing.previewVaultRow3Name'),
    rule: $t('landing.previewVaultRow3Rule'),
    scope: $t('landing.previewVaultRow3Scope'),
  },
]);

const activeCount = computed(
  () =>
    Number(guardrails.vault) +
    Number(guardrails.keys) +
    Number(guardrails.origin),
);
const allProtected = computed(() => activeCount.value === 3);
</script>

<template>
  <div
    class="grid h-full grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-none"
  >
    <div class="flex flex-col gap-4 p-4 sm:p-6 lg:col-span-7">
      <ItemGroup>
        <template v-for="(ctrl, index) in vaultControls" :key="ctrl.id">
          <ItemSeparator v-if="index > 0" />
          <Item size="sm" class="landing-interactive-row">
            <ItemMedia variant="icon">
              <component :is="ctrl.icon" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle class="flex items-center gap-2 text-xs font-medium">
                <span>{{ ctrl.name }}</span>
                <Badge variant="outline">{{ ctrl.scope }}</Badge>
              </ItemTitle>
              <ItemDescription class="text-xs">
                {{ ctrl.rule }}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Switch v-model="guardrails[ctrl.id]" :aria-label="ctrl.name" />
            </ItemActions>
          </Item>
        </template>
      </ItemGroup>
    </div>

    <div
      class="flex flex-col justify-between gap-4 border-t border-border/60 bg-muted/20 p-4 sm:p-6 lg:col-span-5 lg:border-t-0 lg:border-l"
    >
      <Alert :variant="allProtected ? 'default' : 'destructive'">
        <ShieldCheck v-if="allProtected" />
        <ShieldAlert v-else />
        <AlertTitle>
          {{
            allProtected
              ? $t('landing.vaultAlertSafeTitle')
              : $t('landing.vaultAlertWarnTitle')
          }}
        </AlertTitle>
        <AlertDescription>
          {{
            allProtected
              ? $t('landing.vaultAlertSafeDesc')
              : $t('landing.vaultAlertWarnDesc')
          }}
        </AlertDescription>
      </Alert>

      <div class="flex flex-col gap-3 text-xs">
        <Separator />
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.vaultSummaryLabel') }}
          </span>
          <Badge :variant="allProtected ? 'secondary' : 'destructive'">
            {{ activeCount }} / 3
          </Badge>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">
            {{ $t('landing.vaultStorageLabel') }}
          </span>
          <span class="font-medium text-foreground">
            {{ $t('landing.vaultStorageValue') }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
