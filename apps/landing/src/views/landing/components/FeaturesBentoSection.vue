<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  Switch,
} from '@operon-core/shadcn-ui';

import {
  KeyRound,
  Layers,
  LockKeyhole,
  MousePointerClick,
  Network,
  ShieldAlert,
  ShieldCheck,
} from '@lucide/vue';

import ScrollReveal from '#/components/ScrollReveal.vue';
import SpotlightCard from '#/components/SpotlightCard.vue';
import { $t } from '#/locales';

defineOptions({ name: 'FeaturesBentoSection' });

interface TiledWindow {
  id: string;
  isLeader?: boolean;
  label: string;
  profile: string;
}

const TILED_WINDOWS: TiledWindow[] = [
  { id: 'w1', isLeader: true, label: 'Win 1', profile: 'US-01' },
  { id: 'w2', label: 'Win 2', profile: 'EU-02' },
  { id: 'w3', label: 'Win 3', profile: 'JP-03' },
  { id: 'w4', label: 'Win 4', profile: 'UK-04' },
];

const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "operon": {
      "command": "opn",
      "args": ["mcp"]
    }
  }
}`;

const syncPulseCount = ref(1);
const syncAnimating = ref(false);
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

let syncTimer: ReturnType<typeof setInterval> | undefined;
let pulseResetTimer: ReturnType<typeof setTimeout> | undefined;

function triggerWindowSync() {
  syncPulseCount.value += 1;
  syncAnimating.value = true;
  if (pulseResetTimer) {
    clearTimeout(pulseResetTimer);
  }
  pulseResetTimer = setTimeout(() => {
    syncAnimating.value = false;
  }, 550);
}

onMounted(() => {
  if (typeof window === 'undefined') {
    return;
  }
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion) {
    syncTimer = setInterval(() => {
      syncPulseCount.value = (syncPulseCount.value % 9) + 1;
      syncAnimating.value = true;
      if (pulseResetTimer) {
        clearTimeout(pulseResetTimer);
      }
      pulseResetTimer = setTimeout(() => {
        syncAnimating.value = false;
      }, 500);
    }, 2800);
  }
});

onBeforeUnmount(() => {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = undefined;
  }
  if (pulseResetTimer) {
    clearTimeout(pulseResetTimer);
    pulseResetTimer = undefined;
  }
});
</script>

<template>
  <section
    id="features"
    data-section="features"
    data-testid="features-section"
    class="w-full scroll-mt-20 border-y border-border/50 bg-muted/25 py-14 sm:py-20"
  >
    <div
      class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 sm:px-8 lg:px-10"
    >
      <div class="flex flex-col gap-2">
        <Badge variant="outline" class="w-fit">
          {{ $t('landing.bentoBadge') }}
        </Badge>
        <h2
          data-testid="features-title"
          class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {{ $t('landing.bentoTitle') }}
        </h2>
      </div>

      <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
        <!-- Card 1: Multi-Window Sync 2x2 Interactive Grid -->
        <ScrollReveal>
          <div class="landing-bento-frame h-full">
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tr"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-bl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-br"
            ></span>

            <SpotlightCard
              data-testid="bento-sync-card"
              class="h-full gap-4 py-5"
              glow-color="neutral"
            >
              <CardHeader class="gap-2 pb-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <Layers class="size-4" />
                    </div>
                    <CardTitle class="text-sm font-semibold">
                      {{ $t('landing.bento2Title') }}
                    </CardTitle>
                  </div>
                  <Badge variant="secondary" class="font-mono text-[10px]">
                    {{ $t('landing.bentoSyncBadge') }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{ $t('landing.bento2Desc') }}
                </CardDescription>
              </CardHeader>

              <CardContent class="mt-auto pt-0">
                <div
                  class="flex flex-col gap-2.5 rounded-lg border border-border/70 bg-muted/25 p-3"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span
                      data-testid="bento-sync-status"
                      class="font-mono text-[10px] text-muted-foreground"
                    >
                      {{ $t('landing.bentoSyncActiveStatus') }} · #{{
                        syncPulseCount
                      }}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="bento-sync-trigger-btn"
                      class="h-6 px-2 font-mono text-[10px]"
                      @click="triggerWindowSync"
                    >
                      <MousePointerClick class="size-3" />
                      <span>{{ $t('landing.bentoSyncActionLabel') }}</span>
                    </Button>
                  </div>

                  <!-- 2x2 Tiled Browser Grid -->
                  <div
                    class="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border"
                  >
                    <div
                      v-for="win in TILED_WINDOWS"
                      :key="win.id"
                      :data-testid="`bento-sync-tile-${win.id}`"
                      class="flex flex-col gap-2 bg-card p-2.5 transition-colors"
                      :class="syncAnimating && 'bg-primary/5'"
                    >
                      <div
                        class="flex items-center justify-between gap-1 font-mono text-[10px]"
                      >
                        <span class="font-medium text-foreground">
                          {{ win.profile }}
                        </span>
                        <Badge
                          :variant="win.isLeader ? 'default' : 'outline'"
                          class="h-4 px-1.5 text-[9px]"
                        >
                          {{
                            win.isLeader
                              ? $t('landing.bentoSyncLeaderTag')
                              : win.label
                          }}
                        </Badge>
                      </div>

                      <div
                        class="flex items-center justify-between rounded border border-border/70 bg-muted/40 px-2 py-1 font-mono text-[10px]"
                      >
                        <span class="truncate text-muted-foreground">
                          click #{{ syncPulseCount }}
                        </span>
                        <span
                          class="size-2 shrink-0 rounded-full transition-transform duration-300"
                          :class="
                            syncAnimating
                              ? 'scale-125 bg-primary'
                              : 'bg-muted-foreground/45'
                          "
                        ></span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>

        <!-- Card 2: Local AES-256 Vault + MCP Connection Config -->
        <ScrollReveal id="vault" :delay-ms="80" class="scroll-mt-24">
          <div class="landing-bento-frame h-full">
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-tr"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-bl"
            ></span>
            <span
              aria-hidden="true"
              class="landing-bento-corner landing-bento-corner-br"
            ></span>

            <SpotlightCard
              data-testid="bento-vault-card"
              class="h-full gap-4 py-5"
              glow-color="neutral"
            >
              <CardHeader class="gap-2 pb-0">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <div
                      class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
                    >
                      <ShieldCheck v-if="allProtected" class="size-4" />
                      <ShieldAlert v-else class="size-4 text-destructive" />
                    </div>
                    <CardTitle class="text-sm font-semibold">
                      {{ $t('landing.previewTab3') }}
                    </CardTitle>
                  </div>
                  <Badge
                    data-testid="bento-vault-count-badge"
                    :variant="allProtected ? 'secondary' : 'destructive'"
                    class="font-mono text-[10px]"
                  >
                    {{ activeCount }} / 3 ·
                    {{ $t('landing.vaultStorageValue') }}
                  </Badge>
                </div>
                <CardDescription class="text-xs leading-relaxed">
                  {{
                    allProtected
                      ? $t('landing.vaultAlertSafeDesc')
                      : $t('landing.vaultAlertWarnDesc')
                  }}
                </CardDescription>
              </CardHeader>

              <CardContent class="mt-auto flex flex-col gap-3 pt-0">
                <ItemGroup
                  class="rounded-lg border border-border/70 bg-muted/25 p-1.5"
                >
                  <template
                    v-for="(ctrl, index) in vaultControls"
                    :key="ctrl.id"
                  >
                    <ItemSeparator v-if="index > 0" />
                    <Item size="sm" class="px-2 py-1.5">
                      <ItemMedia variant="icon">
                        <component :is="ctrl.icon" />
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle
                          class="flex flex-wrap items-center gap-1.5 text-xs font-medium"
                        >
                          <span>{{ ctrl.name }}</span>
                          <Badge variant="outline" class="text-[9px]">
                            {{ ctrl.scope }}
                          </Badge>
                        </ItemTitle>
                        <ItemDescription class="text-[11px]">
                          {{ ctrl.rule }}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Switch
                          v-model="guardrails[ctrl.id]"
                          :data-testid="`bento-vault-switch-${ctrl.id}`"
                          :aria-label="ctrl.name"
                        />
                      </ItemActions>
                    </Item>
                  </template>
                </ItemGroup>

                <CodeBlock variant="default" size="sm">
                  <CodeBlockHeader>
                    <CodeBlockTitle>
                      {{ $t('landing.previewMcpSnippetLabel') }}
                    </CodeBlockTitle>
                    <CodeBlockActions>
                      <CodeBlockCopyButton
                        data-testid="bento-mcp-copy-btn"
                        :aria-label="$t('landing.previewMcpCopyAria')"
                        :value="MCP_CONFIG_SNIPPET"
                      />
                    </CodeBlockActions>
                  </CodeBlockHeader>
                  <CodeBlockContent class="text-[11px]">
                    {{ MCP_CONFIG_SNIPPET }}
                  </CodeBlockContent>
                </CodeBlock>
              </CardContent>
            </SpotlightCard>
          </div>
        </ScrollReveal>
      </div>
    </div>
  </section>
</template>
