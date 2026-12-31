<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { EmptyState, useClipboard } from '@operon/common-ui';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  Pencil,
  Trash2,
} from '@lucide/vue';

import WorkspaceDeleteDialog from '../components/workspace-delete-dialog.vue';
import WorkspaceFormSheet from '../components/workspace-form-sheet.vue';
import { $t } from '../locales';
import { useWorkspacesStore } from '../stores/workspaces';

defineOptions({ name: 'WorkspaceDetailStarterView' });

const route = useRoute();
const router = useRouter();
const workspacesStore = useWorkspacesStore();
const { copyToClipboard } = useClipboard();

const workspaceId = computed(() => route.params.id as string);
const workspace = computed(
  () =>
    workspacesStore.workspaces.find((t) => t.id === workspaceId.value) || null,
);
const isCurrentActive = computed(
  () => workspace.value?.id === workspacesStore.activeWorkspaceId,
);

const editOpen = ref(false);
const editMounted = ref(false);
watch(
  editOpen,
  (isOpen) => {
    if (isOpen) editMounted.value = true;
  },
  { flush: 'sync' },
);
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
  await copyToClipboard(workspace.value.id, $t('workspaces.workspace_id'));
}
</script>

<template>
  <div class="flex flex-col gap-6 p-4 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <Button variant="outline" size="sm" @click="goBack">
          <ArrowLeft data-icon="inline-start" />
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
        <Badge v-else variant="success">
          <CheckCircle2 data-icon="inline-start" />
          {{ $t('common.active') }}
        </Badge>
        <Button
          variant="outline"
          size="sm"
          :disabled="Boolean(workspace.isDefault)"
          @click="openEdit"
        >
          <Pencil data-icon="inline-start" />
          <span>{{ $t('workspaces.edit_name_slug') }}</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          class="text-destructive hover:text-destructive"
          :disabled="Boolean(workspace.isDefault)"
          @click="openDelete"
        >
          <Trash2 data-icon="inline-start" />
          <span>{{ $t('common.delete') }}</span>
        </Button>
      </div>
    </div>

    <EmptyState
      v-if="!workspace"
      class="min-h-[200px]"
      :title="$t('common.workspaceNotFoundOrDenied')"
    />

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Card class="shadow-none">
        <CardHeader class="pb-3">
          <CardTitle class="flex items-center gap-2 text-sm text-primary">
            <Building2 class="size-4" />
            <span>{{ $t('workspaces.workspace_details') }}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Badge variant="outline" class="text-xs capitalize">
            {{ workspace.status }}
          </Badge>
        </CardContent>
      </Card>

      <Card class="shadow-none">
        <CardHeader class="pb-3">
          <CardTitle class="text-sm text-primary">
            {{ $t('workspaces.workspace_id') }}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <code class="block truncate rounded bg-muted px-2 py-1">
            {{ workspace.id }}
          </code>
        </CardContent>
        <CardFooter class="pt-0">
          <Button variant="outline" size="sm" @click="copyWorkspaceId">
            <Copy data-icon="inline-start" />
            <span>{{ $t('workspaces.copy_workspace_id') }}</span>
          </Button>
        </CardFooter>
      </Card>

      <Card class="shadow-none">
        <CardHeader class="pb-3">
          <CardTitle class="text-sm text-primary">
            {{ $t('workspaces.pair_cli') }}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <code class="block truncate rounded bg-muted px-2 py-1">
            opn workspace switch {{ workspace.slug }}
          </code>
        </CardContent>
      </Card>
    </div>

    <WorkspaceFormSheet
      v-if="editMounted"
      v-model:open="editOpen"
      :target="workspace"
    />

    <WorkspaceDeleteDialog
      v-model:open="deleteOpen"
      :target="workspace"
      @deleted="goBack"
    />
  </div>
</template>
