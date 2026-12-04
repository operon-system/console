<script setup lang="ts">
import type { Task } from '../data/schema';

import { computed } from 'vue';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { Check, Copy, MoreHorizontal, Pencil, Star, Trash2 } from '@lucide/vue';

import { $t } from '../../locales';
import {
  getLabelText,
  getPriorityText,
  getStatusText,
  labels,
  priorities,
  statuses,
} from '../data/data';
import { taskSchema } from '../data/schema';

export interface RowActionCallbacks {
  onCopyId: (id: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onInspect: (task: Task) => void;
  onQuickUpdate: (
    id: string,
    patch: Partial<
      Pick<Task, 'assignee' | 'browserId' | 'label' | 'priority' | 'status'>
    >,
  ) => void;
  onToggleFavorite: (id: string) => void;
}

interface TasksTableRowActionsProps {
  actions: RowActionCallbacks;
  task: Task;
}

const props = defineProps<TasksTableRowActionsProps>();

const task = computed(() => taskSchema.parse(props.task));
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        class="data-[state=open]:bg-muted flex size-8 p-0"
      >
        <MoreHorizontal class="size-4" />
        <span class="sr-only">{{ $t('tasks.action_open_menu') }}</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-[180px]">
      <DropdownMenuGroup>
        <DropdownMenuItem
          v-if="task.status !== 'done'"
          data-testid="task-row-mark-done"
          @select="actions.onQuickUpdate(task.id, { status: 'done' })"
        >
          <Check class="text-success mr-2 size-3.5" />
          {{ $t('tasks.action_mark_done') }}
        </DropdownMenuItem>
        <DropdownMenuItem @select="actions.onInspect(task)">
          <Pencil class="text-muted-foreground mr-2 size-3.5" />
          {{ $t('tasks.action_inspect_edit') }}
        </DropdownMenuItem>
        <DropdownMenuItem @select="actions.onDuplicate(task.id)">
          <Copy class="text-muted-foreground mr-2 size-3.5" />
          {{ $t('tasks.action_duplicate') }}
        </DropdownMenuItem>
        <DropdownMenuItem @select="actions.onToggleFavorite(task.id)">
          <Star
            class="mr-2 size-3.5"
            :class="
              task.favorite
                ? 'fill-warning text-warning'
                : 'text-muted-foreground'
            "
          />
          {{
            task.favorite
              ? $t('tasks.unpin_favorite')
              : $t('tasks.pin_favorite')
          }}
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {{ $t('tasks.col_status') }}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              :model-value="task.status"
              @update:model-value="
                (val) => actions.onQuickUpdate(task.id, { status: String(val) })
              "
            >
              <DropdownMenuRadioItem
                v-for="status in statuses"
                :key="status.value"
                :value="status.value"
              >
                {{ getStatusText(status.value, status.label) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {{ $t('tasks.col_priority') }}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              :model-value="task.priority"
              @update:model-value="
                (val) =>
                  actions.onQuickUpdate(task.id, { priority: String(val) })
              "
            >
              <DropdownMenuRadioItem
                v-for="priority in priorities"
                :key="priority.value"
                :value="priority.value"
              >
                {{ getPriorityText(priority.value, priority.label) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {{ $t('tasks.col_label') }}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              :model-value="task.label"
              @update:model-value="
                (val) => actions.onQuickUpdate(task.id, { label: String(val) })
              "
            >
              <DropdownMenuRadioItem
                v-for="label in labels"
                :key="label.value"
                :value="label.value"
              >
                {{ getLabelText(label.value, label.label) }}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuItem
          class="text-destructive focus:text-destructive"
          @select="actions.onDelete(task.id)"
        >
          <Trash2 />
          {{ $t('common.delete') }}
          <DropdownMenuShortcut>⌘⌫</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
