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
  Bot,
  Globe,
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

type SyncActionId = 'apply' | 'confirm' | 'fill';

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

const SYNC_ACTION_ORDER: SyncActionId[] = ['fill', 'apply', 'confirm'];
const MCP_SECRET_REF = '{{secrets@portal_key}}';

const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "operon": {
      "command": "opn",
      "args": ["mcp"]
    }
  }
}`;

const activeSyncAction = ref<SyncActionId>('fill');
const syncPulseCount = ref(1);
const syncAnimating = ref(false);
const guardrails = reactive({
  keys: true,
  origin: true,
  vault: true,
});

const syncScenarios = computed(() => ({
  apply: {
    btnText: $t('landing.bentoSyncBtnApply'),
    inputText: 'code: VIP-30',
    label: $t('landing.bentoSyncStep2'),
    statusText: $t('landing.bentoSyncStateApplied'),
    url: 'shop.local/cart',
  },
  confirm: {
    btnText: $t('landing.bentoSyncBtnConfirm'),
    inputText: 'code: VIP-30',
    label: $t('landing.bentoSyncStep3'),
    statusText: $t('landing.bentoSyncStateSaved'),
    url: 'shop.local/done',
  },
  fill: {
    btnText: $t('landing.bentoSyncBtnFill'),
    inputText: 'sku: PRO-2026',
    label: $t('landing.bentoSyncStep1'),
    statusText: $t('landing.bentoSyncStateTyped'),
    url: 'shop.local/cart',
  },
}));

const currentSyncView = computed(
  () => syncScenarios.value[activeSyncAction.value],
);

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

function pulseWindows() {
  syncPulseCount.value += 1;
  syncAnimating.value = true;
  if (pulseResetTimer) {
    clearTimeout(pulseResetTimer);
  }
  pulseResetTimer = setTimeout(() => {
    syncAnimating.value = false;
  }, 550);
}

function selectSyncStep(stepId: SyncActionId) {
  activeSyncAction.value = stepId;
  pulseWindows();
}

function triggerWindowSync() {
  const nextIndex =
    (SYNC_ACTION_ORDER.indexOf(activeSyncAction.value) + 1) %
    SYNC_ACTION_ORDER.length;
  activeSyncAction.value = SYNC_ACTION_ORDER[nextIndex] ?? 'fill';
  pulseWindows();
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
      triggerWindowSync();
    }, 3400);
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
        <!-- Card 1: Multi-Window Sync 2x2 Interactive Mini Browsers -->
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

              <CardContent class="flex flex-1 flex-col pt-0">
                <div
                  class="flex flex-1 flex-col justify-between gap-3 rounded-lg border border-border/70 bg-muted/25 p-3"
                >
                  <!-- Interactive Mirror Controls -->
                  <div
                    class="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div class="flex flex-wrap items-center gap-1">
                      <Button
                        v-for="stepKey in SYNC_ACTION_ORDER"
                        :key="stepKey"
                        size="sm"
                        :variant="
                          activeSyncAction === stepKey ? 'secondary' : 'ghost'
                        "
                        :data-testid="`bento-sync-step-${stepKey}`"
                        class="h-6 px-2 text-[10px]"
                        @click="selectSyncStep(stepKey)"
                      >
                        {{ syncScenarios[stepKey].label }}
                      </Button>
                    </div>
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

                  <!-- 2x2 Simulated Tiled Browser Windows -->
                  <div class="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                    <div
                      v-for="win in TILED_WINDOWS"
                      :key="win.id"
                      :data-testid="`bento-sync-tile-${win.id}`"
                      class="flex flex-col justify-between gap-2 rounded-lg border bg-card p-2.5 transition-colors"
                      :class="[
                        win.isLeader ? 'border-primary/60' : 'border-border/70',
                        syncAnimating && 'bg-primary/5',
                      ]"
                    >
                      <!-- Mini Window Chrome Bar -->
                      <div
                        class="flex items-center justify-between gap-1.5 border-b border-border/50 pb-1.5 font-mono text-[10px]"
                      >
                        <div class="flex min-w-0 items-center gap-1.5">
                          <Globe class="size-3 shrink-0 text-primary" />
                          <span class="font-semibold text-foreground">
                            {{ win.profile }}
                          </span>
                          <span class="truncate text-muted-foreground">
                            {{ currentSyncView.url }}
                          </span>
                        </div>
                        <Badge
                          :variant="win.isLeader ? 'default' : 'outline'"
                          class="h-4 shrink-0 px-1.5 text-[9px]"
                        >
                          {{
                            win.isLeader
                              ? $t('landing.bentoSyncLeaderTag')
                              : win.label
                          }}
                        </Badge>
                      </div>

                      <!-- Mini Synchronized Page Content -->
                      <div class="flex flex-col gap-1.5 font-mono text-[10px]">
                        <div
                          class="flex items-center justify-between gap-1.5 rounded border border-border/70 bg-muted/45 px-2 py-1"
                        >
                          <span class="truncate text-foreground">
                            {{ currentSyncView.inputText }}
                          </span>
                          <span
                            class="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-medium text-primary"
                          >
                            {{ currentSyncView.btnText }}
                          </span>
                        </div>
                        <div
                          class="flex items-center justify-between gap-1 text-[10px]"
                        >
                          <span class="truncate text-muted-foreground">
                            {{ currentSyncView.statusText }}
                          </span>
                          <span
                            class="size-1.5 shrink-0 rounded-full transition-transform duration-300"
                            :class="
                              syncAnimating
                                ? 'scale-150 bg-primary'
                                : 'bg-primary/70'
                            "
                          ></span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    class="flex items-center justify-between gap-2 px-0.5 font-mono text-[10px] text-muted-foreground"
                  >
                    <span data-testid="bento-sync-status">
                      {{ $t('landing.bentoSyncActiveStatus') }} · #{{
                        syncPulseCount
                      }}
                    </span>
                    <span>{{ $t('landing.bentoSyncMirrorHint') }}</span>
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

              <CardContent
                class="flex flex-1 flex-col justify-between gap-3 pt-0"
              >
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

                <!-- AI vs Local Browser Split Boundary Readout -->
                <div
                  data-testid="bento-vault-preview"
                  class="flex flex-col gap-1.5 rounded-lg border px-3 py-2 font-mono text-[11px]"
                  :class="
                    allProtected
                      ? 'border-border/70 bg-card text-foreground'
                      : 'border-destructive/50 bg-destructive/5 text-destructive'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span
                      class="flex items-center gap-1.5 text-muted-foreground"
                    >
                      <Bot class="size-3.5 shrink-0 text-primary" />
                      <span>{{ $t('landing.bentoVaultAiSeesLabel') }}</span>
                    </span>
                    <code class="truncate font-semibold">
                      {{
                        allProtected
                          ? MCP_SECRET_REF
                          : $t('landing.vaultAlertWarnTitle')
                      }}
                    </code>
                  </div>
                  <div
                    class="flex items-center justify-between gap-2 text-[10px]"
                  >
                    <span class="text-muted-foreground">
                      {{ $t('landing.bentoVaultLocalLabel') }}
                    </span>
                    <span class="truncate">
                      {{ $t('landing.bentoVaultLocalValue') }}
                    </span>
                  </div>
                </div>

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
