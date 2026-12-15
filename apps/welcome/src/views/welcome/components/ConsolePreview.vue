<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';

import {
  Badge,
  Button,
  Card,
  CardContent,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';

import { Bot, Check, Copy, Globe, LockKeyhole, ShieldCheck } from '@lucide/vue';

import { $t } from '#/locales';
import { copyToClipboard } from '#/utils/clipboard';

const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "operon": {
      "command": "opn",
      "args": ["mcp"]
    }
  }
}`;

const activePreviewTab = ref<'agent' | 'profiles' | 'vault'>('profiles');
const mcpCopied = ref(false);
let mcpCopyTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  if (mcpCopyTimer) {
    clearTimeout(mcpCopyTimer);
  }
});

async function copyMcpConfig() {
  const ok = await copyToClipboard(MCP_CONFIG_SNIPPET);
  if (!ok) {
    return;
  }
  mcpCopied.value = true;
  if (mcpCopyTimer) {
    clearTimeout(mcpCopyTimer);
  }
  mcpCopyTimer = setTimeout(() => {
    mcpCopied.value = false;
  }, 2000);
}
</script>

<template>
  <section id="console-preview" class="flex flex-col gap-5">
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-2">
        <Badge
          variant="outline"
          class="rounded-full border-border/80 bg-card/70 px-3 py-0.5 font-normal text-muted-foreground"
        >
          {{ $t('welcome.previewBadge') }}
        </Badge>
      </div>
      <h2
        class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
      >
        {{ $t('welcome.previewTitle') }}
      </h2>
      <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {{ $t('welcome.previewSubtitle') }}
      </p>
    </div>

    <Card class="border-border/70 bg-card/75 shadow-lg backdrop-blur-sm">
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-muted/30 px-4 py-3"
      >
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-1.5">
            <span class="size-2.5 rounded-full bg-border"></span>
            <span class="size-2.5 rounded-full bg-border"></span>
            <span class="size-2.5 rounded-full bg-border"></span>
          </div>
          <span class="font-mono text-xs text-muted-foreground">
            http://localhost:5320
          </span>
        </div>

        <Tabs v-model="activePreviewTab">
          <TabsList class="grid grid-cols-3">
            <TabsTrigger value="profiles" class="gap-1.5 text-xs">
              <Globe class="size-3.5" />
              <span class="hidden sm:inline">{{
                $t('welcome.previewTab1')
              }}</span>
            </TabsTrigger>
            <TabsTrigger value="agent" class="gap-1.5 text-xs">
              <Bot class="size-3.5" />
              <span class="hidden sm:inline">{{
                $t('welcome.previewTab2')
              }}</span>
            </TabsTrigger>
            <TabsTrigger value="vault" class="gap-1.5 text-xs">
              <LockKeyhole class="size-3.5" />
              <span class="hidden sm:inline">{{
                $t('welcome.previewTab3')
              }}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <CardContent class="p-5 sm:p-6">
        <Tabs v-model="activePreviewTab">
          <TabsContent value="profiles" class="mt-0 flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div
                class="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-muted/25 p-4"
              >
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <span class="size-2 rounded-full bg-emerald-500"></span>
                    <span class="text-sm font-medium text-foreground">
                      {{ $t('welcome.previewProfile1Title') }}
                    </span>
                  </div>
                  <span class="text-xs text-muted-foreground">
                    {{ $t('welcome.previewProfile1Meta') }}
                  </span>
                </div>
                <Badge variant="secondary" class="font-mono text-[11px]">
                  CDP :9222
                </Badge>
              </div>

              <div
                class="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-muted/25 p-4"
              >
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <span class="size-2 rounded-full bg-primary"></span>
                    <span class="text-sm font-medium text-foreground">
                      {{ $t('welcome.previewProfile2Title') }}
                    </span>
                  </div>
                  <span class="text-xs text-muted-foreground">
                    {{ $t('welcome.previewProfile2Meta') }}
                  </span>
                </div>
                <Badge variant="outline" class="font-mono text-[11px]">
                  fail-closed
                </Badge>
              </div>
            </div>

            <div
              class="flex items-start gap-2.5 rounded-lg border border-border/60 bg-muted/20 p-3.5 text-xs text-muted-foreground"
            >
              <ShieldCheck class="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{{ $t('welcome.previewShieldNote') }}</span>
            </div>
          </TabsContent>

          <TabsContent value="agent" class="mt-0 flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div class="flex flex-col gap-3 lg:col-span-7">
                <div
                  class="ml-auto max-w-xl rounded-xl border border-primary/25 bg-primary/10 px-4 py-2.5 text-xs text-foreground"
                >
                  {{ $t('welcome.previewChatPrompt') }}
                </div>
                <div
                  class="mr-auto flex max-w-2xl items-start gap-2.5 rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs text-muted-foreground"
                >
                  <Bot class="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{{ $t('welcome.previewChatReply') }}</span>
                </div>
              </div>

              <div
                class="flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/25 p-3.5 lg:col-span-5"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-foreground">
                    {{ $t('welcome.previewMcpSnippetLabel') }}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    :aria-label="$t('welcome.previewMcpCopyAria')"
                    class="h-7 gap-1 px-2 text-xs"
                    @click="copyMcpConfig"
                  >
                    <Check v-if="mcpCopied" class="size-3 text-primary" />
                    <Copy v-else class="size-3" />
                    <span>{{
                      mcpCopied
                        ? $t('welcome.copiedLabel')
                        : $t('welcome.copyLabel')
                    }}</span>
                  </Button>
                </div>
                <pre
                  class="overflow-x-auto rounded-lg border border-border/60 bg-background/80 p-3 font-mono text-[11px] leading-relaxed text-foreground"
                ><code>{{ MCP_CONFIG_SNIPPET }}</code></pre>
              </div>
            </div>

            <div
              class="rounded-lg border border-border/60 bg-muted/20 p-3.5 text-xs text-muted-foreground"
            >
              {{ $t('welcome.previewAgentNote') }}
            </div>
          </TabsContent>

          <TabsContent value="vault" class="mt-0">
            <div class="overflow-x-auto rounded-lg border border-border/60">
              <table class="w-full text-left text-xs">
                <thead
                  class="border-b border-border/60 bg-muted/30 text-muted-foreground"
                >
                  <tr>
                    <th class="px-4 py-2.5 font-medium">
                      {{ $t('welcome.previewVaultColName') }}
                    </th>
                    <th class="px-4 py-2.5 font-medium">
                      {{ $t('welcome.previewVaultColScope') }}
                    </th>
                    <th class="px-4 py-2.5 font-medium">
                      {{ $t('welcome.previewVaultColRule') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border/50">
                  <tr class="bg-muted/15">
                    <td class="px-4 py-3 font-medium text-foreground">
                      {{ $t('welcome.previewVaultRow1Name') }}
                    </td>
                    <td class="px-4 py-3 font-mono text-muted-foreground">
                      {{ $t('welcome.previewVaultRow1Scope') }}
                    </td>
                    <td class="px-4 py-3 text-muted-foreground">
                      {{ $t('welcome.previewVaultRow1Rule') }}
                    </td>
                  </tr>
                  <tr class="bg-muted/15">
                    <td class="px-4 py-3 font-medium text-foreground">
                      {{ $t('welcome.previewVaultRow2Name') }}
                    </td>
                    <td class="px-4 py-3 font-mono text-muted-foreground">
                      {{ $t('welcome.previewVaultRow2Scope') }}
                    </td>
                    <td class="px-4 py-3 text-muted-foreground">
                      {{ $t('welcome.previewVaultRow2Rule') }}
                    </td>
                  </tr>
                  <tr class="bg-primary/5">
                    <td class="px-4 py-3 font-medium text-foreground">
                      {{ $t('welcome.previewVaultRow3Name') }}
                    </td>
                    <td class="px-4 py-3 font-mono text-foreground">
                      {{ $t('welcome.previewVaultRow3Scope') }}
                    </td>
                    <td class="px-4 py-3 text-foreground">
                      {{ $t('welcome.previewVaultRow3Rule') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  </section>
</template>
