<script setup lang="ts">
import type { LinkedBrowserOption } from '../../api/tasks';
import type { Task } from '../data/schema';

import { computed } from 'vue';

import { OperonVxeBulkBar } from '@operon/common-ui';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
} from '@operon-core/shadcn-ui';

import {
  Check,
  CheckCircle2,
  Download,
  FileJson,
  Flame,
  Globe,
  Trash2,
  UserCheck,
} from '@lucide/vue';

import { $t } from '../../locales';
import {
  assignees,
  getPriorityText,
  getStatusText,
  priorities,
  statuses,
} from '../data/data';

interface TasksTableBulkBarProps {
  browsers?: LinkedBrowserOption[];
  selectedTasks: Task[];
}

const props = defineProps<TasksTableBulkBarProps>();

const emit = defineEmits<{
  bulkDelete: [];
  bulkUpdate: [
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
  ];
  clear: [];
  exportCsv: [];
  exportJson: [];
}>();

const browserOptions = computed(() => props.browsers ?? []);
const hasUnfinished = computed(() =>
  props.selectedTasks.some((t) => t.status !== 'done'),
);

type BulkField = 'assignee' | 'priority' | 'status';

interface BulkMenuOption {
  icon?: unknown;
  label: string;
  value: string;
}

interface BulkMenuConfig {
  field: BulkField;
  icon: unknown;
  iconClass: string;
  items: readonly BulkMenuOption[];
  label: string;
  menuLabel: string;
  widthClass: string;
}

const bulkMenus = computed<BulkMenuConfig[]>(() => [
  {
    field: 'status',
    icon: CheckCircle2,
    iconClass: 'text-primary',
    items: statuses.map((s) => ({
      ...s,
      label: getStatusText(s.value, s.label),
    })),
    label: $t('tasks.col_status'),
    menuLabel: $t('tasks.bulk_set_status'),
    widthClass: 'w-[160px]',
  },
  {
    field: 'priority',
    icon: Flame,
    iconClass: 'text-warning',
    items: priorities.map((p) => ({
      ...p,
      label: getPriorityText(p.value, p.label),
    })),
    label: $t('tasks.col_priority'),
    menuLabel: $t('tasks.bulk_set_priority'),
    widthClass: 'w-[150px]',
  },
  {
    field: 'assignee',
    icon: UserCheck,
    iconClass: 'text-success',
    items: assignees,
    label: $t('tasks.bulk_assign'),
    menuLabel: $t('tasks.bulk_assign_owner'),
    widthClass: 'w-[175px]',
  },
]);
</script>

<template>
  <OperonVxeBulkBar
    :count="selectedTasks.length"
    :selected-label="$t('tasks.bulk_selected')"
    @clear="emit('clear')"
  >
    <Button
      v-if="hasUnfinished"
      variant="ghost"
      size="sm"
      data-testid="tasks-bulk-mark-done"
      class="h-8 text-xs"
      @click="emit('bulkUpdate', { status: 'done' })"
    >
      <Check data-icon="inline-start" class="text-success" />
      {{ $t('tasks.action_mark_done') }}
    </Button>

    <DropdownMenu v-for="menu in bulkMenus" :key="menu.field">
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="sm" class="h-8 text-xs">
          <component
            :is="menu.icon"
            data-icon="inline-start"
            :class="menu.iconClass"
          />
          {{ menu.label }}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" :class="menu.widthClass">
        <DropdownMenuLabel class="text-xs">
          {{ menu.menuLabel }}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            v-for="item in menu.items"
            :key="item.value"
            @select="emit('bulkUpdate', { [menu.field]: item.value })"
          >
            <component
              :is="item.icon"
              v-if="item.icon"
              class="text-muted-foreground mr-2 size-3.5"
            />
            {{ item.label }}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>

    <DropdownMenu v-if="browserOptions.length > 0">
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="sm" class="h-8 text-xs">
          <Globe data-icon="inline-start" class="text-primary" />
          {{ $t('tasks.col_browser') }}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" class="w-[195px]">
        <DropdownMenuLabel class="text-xs">
          {{ $t('tasks.bulk_assign_browser') }}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem @select="emit('bulkUpdate', { browserId: null })">
            <span class="text-muted-foreground italic">{{
              $t('tasks.unassigned')
            }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-for="b in browserOptions"
            :key="b.id"
            @select="emit('bulkUpdate', { browserId: b.id })"
          >
            <Globe class="text-muted-foreground mr-2 size-3.5" />
            <span class="truncate">{{ b.name }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>

    <Separator orientation="vertical" class="mx-1 h-5" />

    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('exportCsv')"
    >
      <Download data-icon="inline-start" />
      CSV
    </Button>
    <Button
      variant="ghost"
      size="sm"
      class="h-8 text-xs"
      @click="emit('exportJson')"
    >
      <FileJson data-icon="inline-start" />
      JSON
    </Button>

    <Separator orientation="vertical" class="mx-1 h-5" />

    <Button
      variant="ghost"
      size="sm"
      class="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 text-xs"
      @click="emit('bulkDelete')"
    >
      <Trash2 data-icon="inline-start" />
      {{ $t('common.delete') }}
    </Button>
  </OperonVxeBulkBar>
</template>
