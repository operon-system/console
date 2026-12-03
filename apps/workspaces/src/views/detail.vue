<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { useKernel } from '@operon/kernel';

import { Badge, Button, Card } from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  Pencil,
  Trash2,
} from '@lucide/vue';

import WorkspaceDeleteDialog from '../components/workspace-delete-dialog.vue';
import WorkspaceFormDialog from '../components/workspace-form-dialog.vue';
import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

defineOptions({ name: 'WorkspaceDetailStarterView' });

const route = useRoute();
const router = useRouter();
const kernel = useKernel();
const workspacesStore = useWorkspacesStore();

const workspaceId = computed(() => route.params.id as string);
const workspace = computed(
  () =>
    workspacesStore.workspaces.find((t) => t.id === workspaceId.value) || null,
);
const isCurrentActive = computed(
  () => workspace.value?.id === workspacesStore.activeWorkspaceId,
);

const editOpen = ref(false);
const deleteOpen = ref(false);

onMounted(() => {
  if (workspacesStore.workspaces.length === 0) {
    void workspacesStore.fetchWorkspaces();
  }
});

function goBack() {
  void router.push({ name: 'Workspaces' });
}

function openEdit() {
  if (!workspace.value) return;
  editOpen.value = true;
}

function openDelete() {
  if (!workspace.value) return;
  deleteOpen.value = true;
}

async function copyWorkspaceId() {
  if (!workspace.value) return;
  try {
    await navigator.clipboard.writeText(workspace.value.id);
    kernel.events.notify('success', $t('workspaces.copied_workspace_id'));
  } catch {
    kernel.events.notify('error', $t('workspaces.copy_id_failed'));
  }
}
</script>

<template>
  <div class="flex flex-col gap-6 p-4 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <Button variant="outline" size="sm" class="gap-1.5" @click="goBack">
          <ArrowLeft class="size-4" />
          <span>{{ $t('common.back') }}</span>
        </Button>
        <div>
          <h1 class="text-xl font-bold tracking-tight text-foreground">
            {{ workspace?.name || $t('common.unknownWorkspace') }}
          </h1>
          <p class="text-xs text-muted-foreground">
            ID: {{ workspaceId }}
            <template v-if="workspace?.slug">
              | Slug: {{ workspace.slug }}
            </template>
          </p>
        </div>
      </div>

      <div v-if="workspace" class="flex items-center gap-2">
        <Button
          v-if="!isCurrentActive"
          size="sm"
          :disabled="workspace.status !== 'active'"
          @click="workspacesStore.setActiveWorkspace(workspace.id)"
        >
          {{ $t('common.activate') }}
        </Button>
        <Badge
          v-else
          variant="outline"
          class="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        >
          <CheckCircle2 class="mr-1 size-3.5" />
          {{ $t('common.active') }}
        </Badge>
        <Button variant="outline" size="sm" class="gap-1.5" @click="openEdit">
          <Pencil class="size-3.5" />
          <span>{{ $t('workspaces.edit_name_slug') }}</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          class="gap-1.5 text-destructive hover:text-destructive"
          :disabled="workspace.id === 'local-default'"
          @click="openDelete"
        >
          <Trash2 class="size-3.5" />
          <span>{{ $t('common.delete') }}</span>
        </Button>
      </div>
    </div>

    <Card v-if="!workspace" class="border-border p-8 text-center">
      <p class="text-sm text-muted-foreground">
        {{ $t('common.workspaceNotFoundOrDenied') }}
      </p>
    </Card>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Card class="flex flex-col gap-3 border-border bg-card p-5 shadow-none">
        <div class="flex items-center gap-2 text-sm text-primary">
          <Building2 class="size-4" />
          <span>{{ $t('workspaces.workspace_details') }}</span>
        </div>
        <div class="flex items-center gap-2">
          <Badge variant="default" class="text-xs capitalize">
            {{ workspace.plan }}
          </Badge>
          <Badge variant="outline" class="text-xs capitalize">
            {{ workspace.status }}
          </Badge>
        </div>
      </Card>

      <Card class="flex flex-col gap-3 border-border bg-card p-5 shadow-none">
        <div class="text-sm text-primary">
          {{ $t('workspaces.workspace_id') }}
        </div>
        <code class="truncate rounded bg-muted px-2 py-1">
          {{ workspace.id }}
        </code>
        <Button
          variant="outline"
          size="sm"
          class="gap-1.5"
          @click="copyWorkspaceId"
        >
          <Copy class="size-3.5" />
          <span>{{ $t('workspaces.copy_workspace_id') }}</span>
        </Button>
      </Card>

      <Card class="flex flex-col gap-3 border-border bg-card p-5 shadow-none">
        <div class="text-sm text-primary">
          {{ $t('workspaces.pair_cli') }}
        </div>
        <code class="truncate rounded bg-muted px-2 py-1">
          opn workspace switch {{ workspace.slug }}
        </code>
      </Card>
    </div>

    <WorkspaceFormDialog v-model:open="editOpen" :target="workspace" />

    <WorkspaceDeleteDialog
      v-model:open="deleteOpen"
      :target="workspace"
      @deleted="goBack"
    />
  </div>
</template>
