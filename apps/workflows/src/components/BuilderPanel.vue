<script lang="ts" setup>
import type { ActionParamField, ActionStep, WorkflowStage } from '@operon/sdk';

import { computed, ref } from 'vue';

import { OperonCheckbox, OperonSelect } from '@operon/common-ui';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from '@operon-core/shadcn-ui';

import {
  CircleDot,
  Lock,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
} from '@lucide/vue';

import { $t } from '../locales';
import { useWorkflowsStore } from '../stores/workflows';

defineOptions({ name: 'WorkflowBuilderPanel' });

const store = useWorkflowsStore();

const promptText = ref('');
const targetUrl = ref('');
const draftUniqueId = ref('custom.block.v1');
const draftName = ref('New Action Block');
const draftDomain = ref('*');
const draftSensitive = ref(false);
const draftParams = ref<ActionParamField[]>([]);
const draftSteps = ref<ActionStep[]>([]);
const drafting = ref(false);
const savingBlock = ref(false);

const selectedBrowserId = ref('');
const recordUniqueId = ref('recorded.block.v1');
const recordName = ref('Recorded Block');
const recorderBusy = ref(false);

const workflowSlug = ref('batch-flow');
const workflowName = ref('Batch Flow');
const maxConcurrency = ref(2);
const stages = ref<WorkflowStage[]>([]);
const savingWorkflow = ref(false);

const effectiveProfileId = computed(() => {
  if (selectedBrowserId.value) return selectedBrowserId.value;
  return store.profiles[0]?.id ?? '';
});

const profileOptions = computed(() =>
  store.profiles.map((prof) => ({
    label: `${prof.name} (${prof.status})`,
    value: prof.id,
  })),
);

const blockOptions = computed(() =>
  store.blocks.map((blk) => ({
    label: `${blk.uniqueId} — ${blk.name}`,
    value: blk.uniqueId,
  })),
);

function kindLabel(kind: ActionStep['kind']) {
  switch (kind) {
    case 'approval_gate': {
      return $t('workflows.stepKindApprovalGate');
    }
    case 'click': {
      return $t('workflows.stepKindClick');
    }
    case 'extract': {
      return $t('workflows.stepKindExtract');
    }
    case 'navigate': {
      return $t('workflows.stepKindNavigate');
    }
    case 'type': {
      return $t('workflows.stepKindType');
    }
    default: {
      return $t('workflows.stepKindWait');
    }
  }
}

async function handleGenerateDraft() {
  if (!promptText.value.trim()) return;
  drafting.value = true;
  try {
    const draft = await store.draftFromPrompt(
      promptText.value,
      targetUrl.value,
    );
    draftUniqueId.value = draft.uniqueId;
    draftName.value = draft.name;
    draftDomain.value = draft.domainPattern;
    draftSensitive.value = draft.isSensitive;
    draftParams.value = draft.paramsSchema ?? [];
    draftSteps.value = draft.steps ?? [];
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    drafting.value = false;
  }
}

function appendStep(kind: ActionStep['kind']) {
  const idx = draftSteps.value.length + 1;
  draftSteps.value.push({
    fallbacks: [],
    id: `step_${idx}`,
    isSensitive: kind === 'approval_gate',
    kind,
    label:
      kind === 'approval_gate' ? 'Confirm sensitive action' : 'Pause briefly',
    timeoutMs: kind === 'wait' ? 1200 : undefined,
  });
}

function removeStep(index: number) {
  draftSteps.value.splice(index, 1);
}

async function handleSaveBlock() {
  if (!draftUniqueId.value.trim() || !draftName.value.trim()) return;
  savingBlock.value = true;
  try {
    const saved = await store.saveActionBlock({
      description: promptText.value.trim(),
      domainPattern: draftDomain.value.trim() || '*',
      isSensitive: draftSensitive.value,
      name: draftName.value.trim(),
      paramsSchema: draftParams.value,
      steps: draftSteps.value,
      uniqueId: draftUniqueId.value.trim(),
    });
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
    savingBlock.value = false;
  }
}

async function handleStartRecording() {
  if (!effectiveProfileId.value) return;
  recorderBusy.value = true;
  try {
    await store.startRecording(effectiveProfileId.value, targetUrl.value);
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

function addWorkflowStage() {
  const firstBlock = store.blocks[0];
  if (!firstBlock) return;
  stages.value.push({
    blockId: firstBlock.uniqueId,
    id: `stage_${stages.value.length + 1}`,
    label: firstBlock.name,
    params: {},
    requireApproval: firstBlock.isSensitive,
  });
}

function removeWorkflowStage(index: number) {
  stages.value.splice(index, 1);
}

async function handleSaveWorkflow() {
  if (!workflowSlug.value.trim() || !workflowName.value.trim()) return;
  savingWorkflow.value = true;
  try {
    const saved = await store.saveWorkflow({
      description: '',
      failClosed: true,
      maxConcurrency: maxConcurrency.value,
      name: workflowName.value.trim(),
      paramsSchema: [],
      pipeline: stages.value,
      slug: workflowSlug.value.trim(),
    });
    store.notify(
      'success',
      $t('workflows.savedWorkflowToast', { slug: saved.slug }),
    );
  } catch (error) {
    store.notify(
      'error',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    savingWorkflow.value = false;
  }
}
</script>

<template>
  <div class="grid gap-4 pb-6 lg:grid-cols-2">
    <Card class="border-border shadow-none">
      <CardHeader>
        <div class="flex items-center gap-2">
          <Sparkles class="text-primary size-4" />
          <CardTitle class="text-base">
            {{ $t('workflows.promptCardTitle') }}
          </CardTitle>
        </div>
        <CardDescription>
          {{ $t('workflows.promptCardDesc') }}
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-3">
        <div class="flex flex-col gap-1.5">
          <Label for="wf-prompt">{{ $t('workflows.promptLabel') }}</Label>
          <Textarea
            id="wf-prompt"
            v-model="promptText"
            :placeholder="$t('workflows.promptPlaceholder')"
            rows="2"
          />
        </div>
        <div class="flex flex-col gap-1.5 sm:flex-row sm:items-end">
          <div class="flex flex-1 flex-col gap-1.5">
            <Label for="wf-url">{{ $t('workflows.targetUrlLabel') }}</Label>
            <Input
              id="wf-url"
              v-model="targetUrl"
              :placeholder="$t('workflows.targetUrlPlaceholder')"
            />
          </div>
          <Button
            :disabled="drafting || !promptText.trim()"
            @click="handleGenerateDraft"
          >
            {{ $t('workflows.generateDraft') }}
          </Button>
        </div>

        <div class="grid gap-2 sm:grid-cols-3">
          <div class="flex flex-col gap-1">
            <Label for="blk-uid">{{ $t('workflows.blockIdLabel') }}</Label>
            <Input id="blk-uid" v-model="draftUniqueId" />
          </div>
          <div class="flex flex-col gap-1">
            <Label for="blk-name">{{ $t('workflows.blockNameLabel') }}</Label>
            <Input id="blk-name" v-model="draftName" />
          </div>
          <div class="flex flex-col gap-1">
            <Label for="blk-domain">{{
              $t('workflows.blockDomainLabel')
            }}</Label>
            <Input id="blk-domain" v-model="draftDomain" />
          </div>
        </div>

        <div class="border-border flex flex-col gap-2 rounded-lg border p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm font-medium">
              {{ $t('workflows.draftStepsTitle') }} ({{ draftSteps.length }})
            </span>
            <div class="flex gap-1.5">
              <Button size="sm" variant="outline" @click="appendStep('wait')">
                <Plus class="mr-1 size-3.5" />
                {{ $t('workflows.addWaitStep') }}
              </Button>
              <Button
                size="sm"
                variant="outline"
                @click="appendStep('approval_gate')"
              >
                <Lock class="mr-1 size-3.5" />
                {{ $t('workflows.addGateStep') }}
              </Button>
            </div>
          </div>

          <p class="text-muted-foreground text-xs">
            {{ $t('workflows.vaultHint') }}
          </p>

          <div
            v-for="(step, idx) in draftSteps"
            :key="step.id + idx"
            class="bg-muted/30 border-border flex flex-col gap-1.5 rounded border p-2"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Badge variant="secondary">{{ kindLabel(step.kind) }}</Badge>
                <span class="text-sm font-medium">{{ step.label }}</span>
                <Badge v-if="step.isSensitive" variant="destructive">
                  {{ $t('workflows.sensitiveTag') }}
                </Badge>
              </div>
              <Button size="sm" variant="ghost" @click="removeStep(idx)">
                <Trash2 class="size-3.5" />
              </Button>
            </div>
            <Input
              v-if="step.kind === 'navigate'"
              :model-value="step.url ?? ''"
              class="h-8 text-xs"
              placeholder="https://..."
              @update:model-value="(val) => (step.url = String(val))"
            />
            <Input
              v-if="
                step.selector !== undefined ||
                step.kind === 'click' ||
                step.kind === 'type'
              "
              :model-value="step.selector ?? ''"
              class="h-8 font-mono text-xs"
              placeholder="CSS or XPath selector"
              @update:model-value="(val) => (step.selector = String(val))"
            />
            <Input
              v-if="step.kind === 'type'"
              :model-value="step.value ?? ''"
              class="h-8 font-mono text-xs"
              placeholder="vault://secret_key or param"
              @update:model-value="(val) => (step.value = String(val))"
            />
          </div>
        </div>

        <Button
          :disabled="savingBlock || !draftUniqueId.trim() || !draftName.trim()"
          @click="handleSaveBlock"
        >
          <Save class="mr-1.5 size-4" />
          {{ $t('workflows.saveBlock') }}
        </Button>
      </CardContent>
    </Card>

    <div class="flex flex-col gap-4">
      <Card class="border-border shadow-none">
        <CardHeader>
          <div class="flex items-center gap-2">
            <CircleDot class="text-destructive size-4" />
            <CardTitle class="text-base">
              {{ $t('workflows.recorderTitle') }}
            </CardTitle>
          </div>
          <CardDescription>
            {{ $t('workflows.recorderDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <div class="flex flex-col gap-1.5">
            <Label for="rec-profile">{{
              $t('workflows.profileSelectLabel')
            }}</Label>
            <OperonSelect
              v-model="selectedBrowserId"
              :options="profileOptions"
              :placeholder="
                store.profiles.length === 0
                  ? $t('workflows.noProfilesFound')
                  : $t('workflows.selectProfilePlaceholder')
              "
            />
          </div>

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
              variant="default"
              @click="handleStartRecording"
            >
              {{ $t('workflows.startRecording') }}
            </Button>
            <Button
              :disabled="recorderBusy || !store.recording"
              variant="outline"
              @click="handlePollRecording"
            >
              {{ $t('workflows.pollEvents') }}
            </Button>
            <Button
              :disabled="recorderBusy || !store.recording"
              variant="destructive"
              @click="handleStopRecording"
            >
              <Square class="mr-1.5 size-3.5" />
              {{ $t('workflows.stopAndSave') }}
            </Button>
          </div>

          <div
            v-if="store.recording"
            class="border-border bg-muted/20 flex flex-col gap-1.5 rounded-md border p-2.5 text-xs"
          >
            <div class="font-medium">
              {{
                $t('workflows.recordingActive', {
                  count: store.recording.events.length,
                  id: store.recording.browserId,
                })
              }}
            </div>
            <p
              v-if="store.recording.events.length === 0"
              class="text-muted-foreground"
            >
              {{ $t('workflows.recordedEventsEmpty') }}
            </p>
            <div
              v-for="(ev, idx) in store.recording.events"
              :key="idx"
              class="flex items-center justify-between gap-2 font-mono"
            >
              <span class="truncate"> [{{ ev.kind }}] {{ ev.selector }} </span>
              <Badge v-if="ev.isSensitive" variant="destructive">
                [REDACTED]
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card class="border-border shadow-none">
        <CardHeader>
          <CardTitle class="text-base">
            {{ $t('workflows.pipelineTitle') }}
          </CardTitle>
          <CardDescription>
            {{ $t('workflows.pipelineDesc') }}
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-3">
          <div class="grid gap-2 sm:grid-cols-3">
            <div class="flex flex-col gap-1">
              <Label for="wf-slug">{{
                $t('workflows.workflowSlugLabel')
              }}</Label>
              <Input id="wf-slug" v-model="workflowSlug" />
            </div>
            <div class="flex flex-col gap-1">
              <Label for="wf-name">{{
                $t('workflows.workflowNameLabel')
              }}</Label>
              <Input id="wf-name" v-model="workflowName" />
            </div>
            <div class="flex flex-col gap-1">
              <Label for="wf-conc">{{
                $t('workflows.maxConcurrencyLabel')
              }}</Label>
              <Input
                id="wf-conc"
                v-model.number="maxConcurrency"
                max="32"
                min="1"
                type="number"
              />
            </div>
          </div>

          <div class="flex items-center justify-between">
            <Button
              :disabled="store.blocks.length === 0"
              size="sm"
              variant="outline"
              @click="addWorkflowStage"
            >
              <Plus class="mr-1 size-3.5" />
              {{ $t('workflows.addStage') }}
            </Button>
            <Button
              :disabled="savingWorkflow || stages.length === 0"
              size="sm"
              @click="handleSaveWorkflow"
            >
              <Save class="mr-1.5 size-3.5" />
              {{ $t('workflows.saveWorkflow') }}
            </Button>
          </div>

          <div
            v-for="(stage, idx) in stages"
            :key="stage.id + idx"
            class="border-border flex flex-col gap-1.5 rounded border p-2"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex-1">
                <OperonSelect
                  v-model="stage.blockId"
                  :options="blockOptions"
                  :placeholder="$t('workflows.selectBlockPlaceholder')"
                />
              </div>
              <Button
                size="sm"
                variant="ghost"
                @click="removeWorkflowStage(idx)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </div>
            <label class="flex items-center gap-2 text-xs">
              <OperonCheckbox v-model="stage.requireApproval" />
              <span>{{ $t('workflows.stageGateLabel') }}</span>
            </label>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
