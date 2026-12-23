<script lang="ts" setup>
import { computed, ref } from 'vue';

import { OperonSelect, useClipboard } from '@operon/common-ui';

import {
  Badge,
  Button,
  Card,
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Label,
  Switch,
} from '@operon-core/shadcn-ui';

import {
  ChevronDown,
  CircleDot,
  Copy,
  Layers,
  MessageSquare,
  Plug,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Wrench,
} from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';

defineOptions({ name: 'WorkflowBuilderPanel' });

const store = useWorkflowsStore();
const { copyToClipboard } = useClipboard();

const recorderOpen = ref(false);
const selectedBrowserId = ref('');
const recordUniqueId = ref('recorded.block.v1');
const recordName = ref('Recorded Block');
const recorderBusy = ref(false);

interface ComposerStage {
  blockId: string;
  id: string;
  requireApproval: boolean;
}

const workflowSlug = ref('');
const workflowName = ref('');
const workflowConcurrency = ref(2);
const composerStages = ref<ComposerStage[]>([
  { blockId: '', id: 'stage_1', requireApproval: false },
]);
const composerBusy = ref(false);

const blockOptions = computed(() =>
  store.blocks.map((blk) => ({
    label: `${blk.name} (${blk.uniqueId})`,
    value: blk.id,
  })),
);

function addComposerStage() {
  composerStages.value = [
    ...composerStages.value,
    {
      blockId: store.blocks[0]?.id ?? '',
      id: `stage_${composerStages.value.length + 1}`,
      requireApproval: false,
    },
  ];
}

function removeComposerStage(idx: number) {
  if (composerStages.value.length <= 1) return;
  composerStages.value = composerStages.value.filter((_, i) => i !== idx);
}

async function handleSaveWorkflow() {
  const slug = workflowSlug.value.trim();
  const name = workflowName.value.trim();
  const stages = composerStages.value
    .filter((s) => s.blockId.trim().length > 0)
    .map((s, idx) => {
      const blk = store.blocks.find((b) => b.id === s.blockId);
      return {
        blockId: s.blockId,
        id: s.id || `stage_${idx + 1}`,
        label: blk?.name ?? s.blockId,
        params: {},
        requireApproval: s.requireApproval,
      };
    });
  if (!slug || !name || stages.length === 0) return;

  composerBusy.value = true;
  try {
    const saved = await store.saveWorkflow({
      description: '',
      failClosed: true,
      maxConcurrency: Math.max(1, Math.min(32, workflowConcurrency.value || 2)),
      name,
      paramsSchema: [],
      pipeline: stages,
      slug,
    });
    store.notify(
      'success',
      $t('workflows.savedWorkflowToast', { slug: saved.slug }),
    );
    workflowSlug.value = '';
    workflowName.value = '';
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    composerBusy.value = false;
  }
}

const effectiveProfileId = computed(
  () => selectedBrowserId.value || store.profiles[0]?.id || '',
);

const profileOptions = computed(() =>
  store.profiles.map((prof) => ({
    label: `${prof.name} (${prof.status})`,
    value: prof.id,
  })),
);

const samplePrompts = computed(() => [
  {
    body: $t('workflows.promptFbBody'),
    id: 'fb-comment',
    tag: 'fb.comment.v1',
    title: $t('workflows.promptFbTitle'),
  },
  {
    body: $t('workflows.promptExportBody'),
    id: 'portal-export',
    tag: 'portal.export.v1',
    title: $t('workflows.promptExportTitle'),
  },
  {
    body: $t('workflows.promptCheckinBody'),
    id: 'batch-safe',
    tag: 'ApprovalGate',
    title: $t('workflows.promptCheckinTitle'),
  },
]);

const mcpConfigSnippet = JSON.stringify(
  {
    mcpServers: {
      operon: {
        args: ['mcp'],
        command: 'opn',
      },
    },
  },
  null,
  2,
);

const mcpTools = [
  'workflow_block_list',
  'workflow_block_draft',
  'workflow_list',
  'workflow_run',
  'workflow_run_status',
  'workflow_run_approve',
  'browser_interact',
  'browser_screenshot',
];

async function handleCopyPrompt(text: string) {
  await copyToClipboard(text);
  store.notify('success', $t('workflows.copiedPromptToast'));
}

async function handleStartRecording() {
  if (!effectiveProfileId.value) return;
  recorderBusy.value = true;
  try {
    await store.startRecording(effectiveProfileId.value);
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    recorderBusy.value = false;
  }
}

async function handlePollRecording() {
  const bid = store.recording?.browserId ?? effectiveProfileId.value;
  if (!bid) return;
  recorderBusy.value = true;
  try {
    await store.pollRecording(bid);
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    recorderBusy.value = false;
  }
}

async function handleStopRecording() {
  const bid = store.recording?.browserId ?? effectiveProfileId.value;
  if (!bid || !recordUniqueId.value.trim() || !recordName.value.trim()) return;
  recorderBusy.value = true;
  try {
    const saved = await store.stopRecording(
      bid,
      recordUniqueId.value.trim(),
      recordName.value.trim(),
    );
    store.notify(
      'success',
      $t('workflows.savedBlockToast', { id: saved.uniqueId }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    recorderBusy.value = false;
  }
}
</script>

<template>
  <div class="grid gap-4 pb-6 lg:grid-cols-12">
    <div class="flex flex-col gap-4 lg:col-span-7">
      <Card
        class="border-border shadow-none"
        data-testid="workflow-pipeline-composer"
      >
        <CardHeader>
          <div class="flex items-center gap-2">
            <Layers class="text-primary size-4" />
            <CardTitle class="text-base">
              {{ $t('workflows.pipelineTitle') }}
            </CardTitle>
          </div>
          <CardDescription>
            {{ $t('workflows.pipelineDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <div class="grid gap-2 sm:grid-cols-3">
            <Input
              v-model="workflowSlug"
              :placeholder="$t('workflows.workflowSlugLabel')"
            />
            <Input
              v-model="workflowName"
              :placeholder="$t('workflows.workflowNameLabel')"
            />
            <Input
              v-model.number="workflowConcurrency"
              min="1"
              max="32"
              type="number"
              :placeholder="$t('workflows.maxConcurrencyLabel')"
            />
          </div>

          <div
            v-for="(stage, idx) in composerStages"
            :key="stage.id"
            class="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5"
          >
            <div class="min-w-[180px] flex-1">
              <OperonSelect
                v-model="stage.blockId"
                :options="blockOptions"
                :placeholder="
                  store.blocks.length === 0
                    ? $t('workflows.emptyBlocks')
                    : $t('workflows.selectBlockPlaceholder')
                "
              />
            </div>
            <Label class="flex items-center gap-1.5 text-xs font-normal">
              <Switch v-model="stage.requireApproval" />
              <span>{{ $t('workflows.stageGateLabel') }}</span>
            </Label>
            <Button
              :disabled="composerStages.length <= 1"
              size="icon-sm"
              variant="ghost"
              @click="removeComposerStage(idx)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="outline" @click="addComposerStage">
              <Plus class="mr-1 size-3.5" />
              {{ $t('workflows.addStage') }}
            </Button>
            <Button
              :disabled="
                composerBusy ||
                !workflowSlug.trim() ||
                !workflowName.trim() ||
                !composerStages.some((s) => s.blockId)
              "
              size="sm"
              @click="handleSaveWorkflow"
            >
              {{ $t('workflows.saveWorkflow') }}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border shadow-none">
        <CardHeader>
          <div class="flex items-center gap-2">
            <Sparkles class="text-primary size-4" />
            <CardTitle class="text-base">
              {{ $t('workflows.samplePromptsTitle') }}
            </CardTitle>
          </div>
          <CardDescription>
            {{ $t('workflows.samplePromptsDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <div
            v-for="item in samplePrompts"
            :key="item.id"
            class="border-border bg-muted/20 flex flex-col gap-2 rounded-lg border p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="text-sm font-medium">{{ item.title }}</span>
                <Badge variant="outline" class="font-mono text-[11px]">
                  {{ item.tag }}
                </Badge>
              </div>
              <div class="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  @click="handleCopyPrompt(item.body)"
                >
                  <Copy class="mr-1 size-3.5" />
                  {{ $t('workflows.copyPrompt') }}
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  @click="store.openAgentChat()"
                >
                  <MessageSquare class="mr-1 size-3.5" />
                  {{ $t('workflows.openChatAction') }}
                </Button>
              </div>
            </div>
            <p class="text-muted-foreground text-xs leading-relaxed">
              {{ item.body }}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border shadow-none">
        <CardHeader>
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Wrench class="text-primary size-4" />
              <CardTitle class="text-base">
                {{ $t('workflows.skillsHarnessTitle') }}
              </CardTitle>
            </div>
            <Badge variant="secondary">{{ store.skills.length }}</Badge>
          </div>
          <CardDescription>
            {{ $t('workflows.skillsHarnessDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-2">
          <p
            v-if="store.skills.length === 0"
            class="text-muted-foreground text-sm"
          >
            {{ $t('workflows.emptySkills') }}
          </p>
          <div
            v-for="skill in store.skills"
            :key="skill.id"
            class="border-border flex items-start justify-between gap-2 rounded-md border p-2.5"
          >
            <div class="flex flex-col gap-0.5">
              <div class="flex items-center gap-2">
                <span class="text-sm font-medium">{{ skill.name }}</span>
                <Badge variant="outline" class="font-mono text-[11px]">
                  {{ skill.slug }}
                </Badge>
              </div>
              <span class="text-muted-foreground text-xs">
                {{ skill.description }}
              </span>
            </div>
            <Badge :variant="skill.enabled ? 'default' : 'secondary'">
              v{{ skill.version }}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>

    <div class="flex flex-col gap-4 lg:col-span-5">
      <Card class="border-border shadow-none">
        <CardHeader>
          <div class="flex items-center gap-2">
            <Plug class="text-primary size-4" />
            <CardTitle class="text-base">
              {{ $t('workflows.mcpTitle') }}
            </CardTitle>
          </div>
          <CardDescription>
            {{ $t('workflows.mcpDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <CodeBlock :code="mcpConfigSnippet" language="json">
            <CodeBlockHeader>
              <CodeBlockTitle>mcp.json</CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton :value="mcpConfigSnippet" />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent />
          </CodeBlock>

          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium">
              {{ $t('workflows.mcpToolsTitle') }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              <Badge
                v-for="tool in mcpTools"
                :key="tool"
                variant="secondary"
                class="font-mono text-[11px]"
              >
                {{ tool }}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Collapsible v-model:open="recorderOpen">
        <Card class="border-border shadow-none">
          <CollapsibleTrigger as-child>
            <CardHeader class="cursor-pointer">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <CircleDot class="text-destructive size-4" />
                  <CardTitle class="text-sm">
                    {{ $t('workflows.recorderToggle') }}
                  </CardTitle>
                </div>
                <ChevronDown
                  class="text-muted-foreground size-4 transition-transform"
                  :class="[recorderOpen && 'rotate-180']"
                />
              </div>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent class="flex flex-col gap-3 pt-0">
              <OperonSelect
                v-model="selectedBrowserId"
                :options="profileOptions"
                :placeholder="
                  store.profiles.length === 0
                    ? $t('workflows.noProfilesFound')
                    : $t('workflows.selectProfilePlaceholder')
                "
              />
              <div class="grid gap-2 sm:grid-cols-2">
                <Input
                  v-model="recordUniqueId"
                  :placeholder="$t('workflows.blockIdLabel')"
                />
                <Input
                  v-model="recordName"
                  :placeholder="$t('workflows.blockNameLabel')"
                />
              </div>
              <div class="flex flex-wrap gap-2">
                <Button
                  :disabled="
                    recorderBusy || !effectiveProfileId || !!store.recording
                  "
                  size="sm"
                  @click="handleStartRecording"
                >
                  {{ $t('workflows.startRecording') }}
                </Button>
                <Button
                  :disabled="recorderBusy || !store.recording"
                  size="sm"
                  variant="outline"
                  @click="handlePollRecording"
                >
                  {{ $t('workflows.pollEvents') }}
                </Button>
                <Button
                  :disabled="recorderBusy || !store.recording"
                  size="sm"
                  variant="destructive"
                  @click="handleStopRecording"
                >
                  <Square class="mr-1 size-3.5" />
                  {{ $t('workflows.stopAndSave') }}
                </Button>
              </div>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  </div>
</template>
