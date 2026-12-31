<script setup lang="ts">
import type {
  SkillRecord,
  SkillSummary,
  WorkspaceMemoryListResponse,
  WorkspaceMemoryRecord,
} from '../types';

import { computed, ref, watch } from 'vue';

import { createKernelGatewayClient, useKernel } from '@operon/kernel';

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  ScrollArea,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@operon-core/shadcn-ui';

import { BookOpen, Brain, Pin, Plus, Search, Trash2 } from '@lucide/vue';
import { useDebounceFn } from '@vueuse/core';

import { $t } from '../locales';

const emit = defineEmits<{
  updated: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const client = createKernelGatewayClient(kernel.api);
const workspaceId = computed(() => kernel.workspace.activeId || 'ws_default');

const activeTab = ref<'memory' | 'skills'>('skills');

const skillQuery = ref('');
const skills = ref<SkillSummary[]>([]);
const selectedSkill = ref<null | SkillRecord>(null);
const skillFormOpen = ref(false);
const editingSkillId = ref<null | string>(null);
const draftSlug = ref('');
const draftName = ref('');
const draftDesc = ref('');
const draftTriggers = ref('');
const draftBody = ref('');

const memoryState = ref<WorkspaceMemoryListResponse>({
  entries: [],
  maxChars: 8000,
  totalChars: 0,
});
const newMemCategory = ref<'fact' | 'preference' | 'rule'>('fact');
const newMemContent = ref('');
const newMemPinned = ref(false);

async function loadSkills() {
  try {
    const res = await client.skills.list({
      q: skillQuery.value.trim() || undefined,
      workspaceId: workspaceId.value,
    });
    skills.value = res.skills;
  } catch {
    skills.value = [];
  }
}

async function loadMemories() {
  try {
    memoryState.value = await client.memory.list(workspaceId.value);
  } catch {
    memoryState.value = { entries: [], maxChars: 8000, totalChars: 0 };
  }
}

async function refreshAll() {
  await Promise.all([loadSkills(), loadMemories()]);
}

const debouncedLoadSkills = useDebounceFn(() => {
  if (open.value) void loadSkills();
}, 200);

watch(
  [open, workspaceId],
  ([isOpen]) => {
    if (isOpen) {
      void refreshAll();
    }
  },
  { immediate: true },
);

watch(skillQuery, () => {
  void debouncedLoadSkills();
});

async function openSkillDetail(summary: SkillSummary) {
  try {
    selectedSkill.value = await client.skills.get(summary.id, {
      workspaceId: workspaceId.value,
    });
  } catch {
    toast.error($t('chat.executionError'));
  }
}

function startNewSkill() {
  editingSkillId.value = null;
  selectedSkill.value = null;
  draftSlug.value = '';
  draftName.value = '';
  draftDesc.value = '';
  draftTriggers.value = '';
  draftBody.value = '';
  skillFormOpen.value = true;
}

function startEditSelectedSkill() {
  if (!selectedSkill.value) return;
  editingSkillId.value = selectedSkill.value.id;
  draftSlug.value = selectedSkill.value.slug;
  draftName.value = selectedSkill.value.name;
  draftDesc.value = selectedSkill.value.description;
  draftTriggers.value = selectedSkill.value.triggers.join(', ');
  draftBody.value = selectedSkill.value.body;
  skillFormOpen.value = true;
}

function showError(error: unknown) {
  toast.error(error instanceof Error ? error.message : String(error));
}

async function saveSkillForm() {
  const slug = draftSlug.value.trim();
  const name = draftName.value.trim();
  const body = draftBody.value.trim();
  if (!slug || !name || !body) return;

  const triggers = draftTriggers.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const saved = editingSkillId.value
      ? await client.skills.update(editingSkillId.value, {
          body,
          description: draftDesc.value.trim(),
          name,
          slug,
          triggers,
          workspaceId: workspaceId.value,
        })
      : await client.skills.save({
          body,
          description: draftDesc.value.trim(),
          enabled: true,
          name,
          slug,
          triggers,
          workspaceId: workspaceId.value,
        });
    selectedSkill.value = saved;
    editingSkillId.value = null;
    skillFormOpen.value = false;
    await loadSkills();
    emit('updated');
    toast.success(
      $t('chat.skillSaved', { slug: saved.slug, version: saved.version }),
    );
  } catch (error) {
    showError(error);
  }
}

async function toggleSkillEnabled(skill: SkillSummary, enabled: boolean) {
  try {
    await client.skills.update(skill.id, {
      enabled,
      workspaceId: workspaceId.value,
    });
    await loadSkills();
    emit('updated');
  } catch (error) {
    showError(error);
  }
}

async function removeSkill(id: string) {
  try {
    await client.skills.remove(id, { workspaceId: workspaceId.value });
    if (selectedSkill.value?.id === id) {
      selectedSkill.value = null;
    }
    await loadSkills();
    emit('updated');
  } catch (error) {
    showError(error);
  }
}

async function addMemory() {
  const content = newMemContent.value.trim();
  if (!content) return;
  try {
    await client.memory.create({
      category: newMemCategory.value,
      content,
      pinned: newMemPinned.value,
      workspaceId: workspaceId.value,
    });
    newMemContent.value = '';
    newMemPinned.value = false;
    await loadMemories();
    emit('updated');
    toast.success($t('chat.memorySaved'));
  } catch (error) {
    showError(error);
  }
}

async function togglePinMemory(entry: WorkspaceMemoryRecord) {
  try {
    await client.memory.update(entry.id, { pinned: !entry.pinned });
    await loadMemories();
    emit('updated');
  } catch (error) {
    showError(error);
  }
}

async function removeMemory(id: string) {
  try {
    await client.memory.remove(id);
    await loadMemories();
    emit('updated');
  } catch (error) {
    showError(error);
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[85vh] flex-col sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Brain class="size-4 text-primary" />
          <span>{{ $t('chat.knowledgeTitle') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('chat.knowledgeDesc') }}
        </DialogDescription>
      </DialogHeader>

      <Tabs v-model="activeTab" class="flex min-h-0 flex-1 flex-col">
        <TabsList class="grid w-full grid-cols-2">
          <TabsTrigger value="skills" class="gap-1.5 text-xs">
            <BookOpen class="size-3.5" />
            <span>{{ $t('chat.skillsTab') }} ({{ skills.length }})</span>
          </TabsTrigger>
          <TabsTrigger value="memory" class="gap-1.5 text-xs">
            <Brain class="size-3.5" />
            <span>
              {{ $t('chat.memoryTab') }} ({{ memoryState.totalChars }} /
              {{ memoryState.maxChars }})
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="skills"
          class="mt-3 flex min-h-0 flex-1 flex-col gap-3"
        >
          <div class="flex items-center gap-2">
            <div class="relative flex-1">
              <Search
                class="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground"
              />
              <Input
                v-model="skillQuery"
                class="h-8 pl-8 text-xs"
                :placeholder="$t('chat.searchSkillsPlaceholder')"
              />
            </div>
            <Button size="sm" class="h-8 gap-1 text-xs" @click="startNewSkill">
              <Plus class="size-3.5" />
              <span>{{ $t('chat.newSkill') }}</span>
            </Button>
          </div>

          <div
            v-if="skillFormOpen"
            class="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/25 p-3"
          >
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                v-model="draftSlug"
                class="h-8 font-mono text-xs"
                placeholder="proxy-audit"
              />
              <Input
                v-model="draftName"
                class="h-8 text-xs"
                :placeholder="$t('chat.skillNamePlaceholder')"
              />
            </div>
            <Input
              v-model="draftDesc"
              class="h-8 text-xs"
              :placeholder="$t('chat.skillDescPlaceholder')"
            />
            <Input
              v-model="draftTriggers"
              class="h-8 text-xs"
              :placeholder="$t('chat.skillTriggersPlaceholder')"
            />
            <Textarea
              v-model="draftBody"
              rows="5"
              class="font-mono text-xs"
              :placeholder="$t('chat.skillBodyPlaceholder')"
            />
            <div class="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                class="h-7 text-xs"
                @click="skillFormOpen = false"
              >
                {{ $t('chat.cancel') }}
              </Button>
              <Button size="sm" class="h-7 text-xs" @click="saveSkillForm">
                {{ $t('chat.save') }}
              </Button>
            </div>
          </div>

          <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-12">
            <ScrollArea
              class="h-64 rounded-lg border border-border/70 p-2 md:col-span-5"
            >
              <div
                v-if="skills.length === 0"
                class="p-4 text-center text-xs text-muted-foreground"
              >
                {{ $t('chat.noSkillsDesc') }}
              </div>
              <div v-else class="flex flex-col gap-1.5">
                <div
                  v-for="skill in skills"
                  :key="skill.id"
                  class="flex items-start justify-between gap-2 rounded-md border border-transparent px-2.5 py-2 text-xs transition-colors hover:bg-muted/60"
                  :class="
                    selectedSkill?.id === skill.id
                      ? 'border-border bg-accent/60'
                      : ''
                  "
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
                    @click="openSkillDetail(skill)"
                  >
                    <span class="truncate font-medium text-foreground">
                      {{ skill.name }}
                    </span>
                    <span
                      class="truncate font-mono text-[11px] text-muted-foreground"
                    >
                      {{ skill.slug }} · v{{ skill.version }} ·
                      {{ skill.usageCount }}x
                    </span>
                  </button>
                  <div class="flex shrink-0 items-center gap-1">
                    <Switch
                      :model-value="skill.enabled"
                      @update:model-value="
                        toggleSkillEnabled(skill, Boolean($event))
                      "
                    />
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      @click="removeSkill(skill.id)"
                    >
                      <Trash2 class="size-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              </div>
            </ScrollArea>

            <ScrollArea
              class="h-64 rounded-lg border border-border/70 bg-muted/20 p-3 md:col-span-7"
            >
              <div
                v-if="!selectedSkill"
                class="flex h-full items-center justify-center text-xs text-muted-foreground"
              >
                {{ $t('chat.selectSkillHint') }}
              </div>
              <div v-else class="flex flex-col gap-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="truncate text-sm font-semibold text-foreground">
                      {{ selectedSkill.name }}
                    </div>
                    <div
                      class="truncate font-mono text-[11px] text-muted-foreground"
                    >
                      {{ selectedSkill.filePath }}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    class="h-7 shrink-0 text-xs"
                    @click="startEditSelectedSkill"
                  >
                    {{ $t('chat.refineSkill') }}
                  </Button>
                </div>
                <p class="text-xs text-muted-foreground">
                  {{ selectedSkill.description }}
                </p>
                <div
                  v-if="selectedSkill.triggers.length > 0"
                  class="flex flex-wrap gap-1"
                >
                  <Badge
                    v-for="tag in selectedSkill.triggers"
                    :key="tag"
                    variant="secondary"
                    class="text-[11px]"
                  >
                    {{ tag }}
                  </Badge>
                </div>
                <pre
                  class="overflow-x-auto rounded-md border border-border/60 bg-background/80 p-2.5 font-mono text-[11px] whitespace-pre-wrap text-foreground"
                  >{{ selectedSkill.body }}</pre>
              </div>
            </ScrollArea>
          </div>
        </TabsContent>

        <TabsContent
          value="memory"
          class="mt-3 flex min-h-0 flex-1 flex-col gap-3"
        >
          <div
            class="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-medium text-foreground">
                {{ $t('chat.addMemoryTitle') }}
              </span>
              <span class="font-mono text-[11px] text-muted-foreground">
                {{ memoryState.totalChars }} / {{ memoryState.maxChars }} chars
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Select v-model="newMemCategory">
                <SelectTrigger class="h-8 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="fact">fact</SelectItem>
                    <SelectItem value="preference">preference</SelectItem>
                    <SelectItem value="rule">rule</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Button
                size="sm"
                :variant="newMemPinned ? 'secondary' : 'outline'"
                class="h-8 gap-1 text-xs"
                @click="newMemPinned = !newMemPinned"
              >
                <Pin class="size-3.5" />
                <span>{{ $t('chat.pinMemory') }}</span>
              </Button>
            </div>

            <div class="flex items-start gap-2">
              <Textarea
                v-model="newMemContent"
                rows="2"
                class="flex-1 text-xs"
                :placeholder="$t('chat.memoryPlaceholder')"
              />
              <Button size="sm" class="h-8 shrink-0 text-xs" @click="addMemory">
                {{ $t('chat.save') }}
              </Button>
            </div>
          </div>

          <ScrollArea class="h-60 rounded-lg border border-border/70 p-2">
            <div
              v-if="memoryState.entries.length === 0"
              class="p-4 text-center text-xs text-muted-foreground"
            >
              {{ $t('chat.noMemoryDesc') }}
            </div>
            <div v-else class="flex flex-col gap-2">
              <div
                v-for="entry in memoryState.entries"
                :key="entry.id"
                class="flex items-start justify-between gap-2 rounded-lg border border-border/60 bg-card/60 px-3 py-2 text-xs"
              >
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <div class="flex items-center gap-1.5">
                    <Badge variant="secondary" class="text-[10px]">
                      {{ entry.category }}
                    </Badge>
                    <Badge
                      v-if="entry.pinned"
                      variant="outline"
                      class="text-[10px]"
                    >
                      pinned
                    </Badge>
                  </div>
                  <p class="whitespace-pre-wrap text-foreground">
                    {{ entry.content }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    @click="togglePinMemory(entry)"
                  >
                    <Pin
                      class="size-3.5"
                      :class="
                        entry.pinned ? 'text-primary' : 'text-muted-foreground'
                      "
                    />
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    @click="removeMemory(entry.id)"
                  >
                    <Trash2 class="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>
