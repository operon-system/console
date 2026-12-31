<script lang="ts" setup>
import type { Component } from 'vue';

import type { NotificationItem } from './types';

import { computed } from 'vue';

import {
  Bell,
  BellOff,
  CheckCheck,
  ChevronDown,
  CircleCheckBig,
  CircleX,
  Info,
  ListX,
  TriangleAlert,
  X,
} from '@operon/icons';
import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
} from '@operon-core/shadcn-ui';

import { useToggle } from '@vueuse/core';

defineOptions({ name: 'NotificationPopup' });

const props = withDefaults(
  defineProps<{
    /** Silence automatic popup toasts while retaining inbox history */
    doNotDisturb?: boolean;
    /** Show dot indicator */
    dot?: boolean;
    /** Notification list */
    notifications?: NotificationItem[];
    /** Show footer View all button when a handler exists */
    showViewAll?: boolean;
    /** Preferred popover placement relative to trigger */
    side?: 'bottom' | 'left' | 'right' | 'top';
  }>(),
  {
    doNotDisturb: false,
    dot: false,
    notifications: () => [],
    showViewAll: false,
    side: 'bottom',
  },
);

const emit = defineEmits<{
  clear: [];
  makeAll: [];
  onClick: [NotificationItem];
  read: [NotificationItem];
  remove: [NotificationItem];
  'update:doNotDisturb': [boolean];
  viewAll: [];
}>();

const [open, toggle] = useToggle();

const unreadCount = computed(
  () => props.notifications.filter((item) => !item.isRead).length,
);

const close = () => {
  open.value = false;
};

function resolveSeverityIcon(severity?: string): Component {
  switch (severity) {
    case 'error': {
      return CircleX;
    }
    case 'success': {
      return CircleCheckBig;
    }
    case 'warning': {
      return TriangleAlert;
    }
    default: {
      return Info;
    }
  }
}

function resolveSeverityIconClass(severity?: string): string {
  switch (severity) {
    case 'error': {
      return 'text-destructive';
    }
    case 'success': {
      return 'text-success';
    }
    case 'warning': {
      return 'text-warning';
    }
    default: {
      return 'text-primary';
    }
  }
}

function handleItemClick(item: NotificationItem) {
  emit('onClick', item);
  if (item.link || item.actionLabel) {
    close();
  }
}

function handleViewAll() {
  emit('viewAll');
  close();
}

function handleMakeAll() {
  emit('makeAll');
}

function handleClear() {
  emit('clear');
}

defineExpose({ toggle });
</script>
<template>
  <div class="inline-flex empty:hidden">
    <Popover v-model:open="open">
      <PopoverTrigger as-child>
        <slot name="trigger">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="bell-button relative"
            :title="
              doNotDisturb
                ? $t('ui.widgets.doNotDisturb')
                : $t('ui.widgets.notifications')
            "
            :aria-label="$t('ui.widgets.notifications')"
          >
            <span
              v-if="dot && !doNotDisturb"
              class="bg-primary absolute top-0.5 right-0.5 size-2 rounded-full"
              aria-hidden="true"
            ></span>
            <BellOff v-if="doNotDisturb" />
            <Bell v-else />
          </Button>
        </slot>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        :side="side"
        :side-offset="8"
        class="border-border/80 bg-popover w-[410px] max-w-[calc(100vw-1rem)] overflow-hidden p-0 shadow-xl"
        :aria-label="$t('ui.widgets.notifications')"
      >
        <!-- VS Code Notification Center Header -->
        <div
          data-testid="notification-header"
          class="bg-muted/35 flex h-9 items-center justify-between gap-2 px-3"
        >
          <div class="flex min-w-0 items-center gap-1.5">
            <h2
              class="text-foreground/90 truncate text-[11px] font-semibold tracking-wider uppercase"
            >
              {{
                notifications.length > 0
                  ? $t('ui.widgets.notifications')
                  : $t('ui.widgets.noNewNotifications')
              }}
            </h2>
            <Badge
              v-if="unreadCount > 0"
              variant="secondary"
              class="h-4 px-1.5 text-[10px] tabular-nums"
            >
              {{ unreadCount }}
            </Badge>
          </div>

          <div class="flex shrink-0 items-center gap-0.5">
            <Button
              data-testid="notification-clear-all"
              type="button"
              variant="ghost"
              size="icon-xs"
              :disabled="!notifications.length"
              :title="$t('ui.widgets.clearNotifications')"
              :aria-label="$t('ui.widgets.clearNotifications')"
              @click="handleClear"
            >
              <ListX />
            </Button>
            <Button
              data-testid="notification-mark-all"
              type="button"
              variant="ghost"
              size="icon-xs"
              :disabled="unreadCount === 0"
              :title="$t('ui.widgets.markAllAsRead')"
              :aria-label="$t('ui.widgets.markAllAsRead')"
              @click="handleMakeAll"
            >
              <CheckCheck />
            </Button>
            <Button
              data-testid="notification-dnd-btn"
              type="button"
              variant="ghost"
              size="icon-xs"
              :aria-pressed="doNotDisturb"
              :class="
                doNotDisturb && 'bg-primary/15 text-primary hover:bg-primary/20'
              "
              :title="$t('ui.widgets.doNotDisturb')"
              :aria-label="$t('ui.widgets.doNotDisturb')"
              @click="emit('update:doNotDisturb', !doNotDisturb)"
            >
              <BellOff v-if="doNotDisturb" />
              <Bell v-else />
            </Button>
            <Button
              data-testid="notification-close-btn"
              type="button"
              variant="ghost"
              size="icon-xs"
              :title="$t('common.close')"
              :aria-label="$t('common.close')"
              @click="close"
            >
              <ChevronDown />
            </Button>
          </div>
        </div>

        <!-- Notification List -->
        <ScrollArea
          v-if="notifications.length > 0"
          class="border-border/70 max-h-[min(22rem,55vh)] border-t [&_[data-slot=scroll-area-viewport]]:max-h-[inherit]"
        >
          <ul class="divide-border/60 flex w-full flex-col divide-y">
            <li
              v-for="item in notifications"
              :key="item.id ?? item.title"
              class="group hover:bg-accent/55 relative transition-colors"
              :class="
                !item.isRead && 'border-l-primary bg-primary/[0.04] border-l-2'
              "
            >
              <slot name="content" :item="item">
                <div class="flex items-start gap-2.5 px-3 py-2.5">
                  <component
                    :is="resolveSeverityIcon(item.severity)"
                    class="mt-0.5 size-4 shrink-0"
                    :class="resolveSeverityIconClass(item.severity)"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    class="focus-visible:ring-ring flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-xs text-left focus-visible:ring-1 focus-visible:outline-none"
                    @click="handleItemClick(item)"
                  >
                    <span
                      class="text-foreground text-xs leading-snug break-words"
                      :class="!item.isRead ? 'font-medium' : 'font-normal'"
                    >
                      {{ item.title }}
                    </span>
                    <span
                      v-if="item.message"
                      class="text-muted-foreground line-clamp-3 text-xs leading-relaxed break-words"
                    >
                      {{ item.message }}
                    </span>
                  </button>

                  <div class="-mt-0.5 -mr-1 flex shrink-0 items-center gap-0.5">
                    <slot name="action" :item="item">
                      <slot name="action-prepend" :item="item"></slot>
                      <Button
                        v-if="!item.isRead"
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        :title="$t('ui.widgets.markAsRead')"
                        :aria-label="$t('ui.widgets.markAsRead')"
                        @click.stop="emit('read', item)"
                      >
                        <CheckCheck />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        :title="$t('common.delete')"
                        :aria-label="$t('common.delete')"
                        @click.stop="emit('remove', item)"
                      >
                        <X />
                      </Button>
                      <slot name="action-append" :item="item"></slot>
                    </slot>
                  </div>
                </div>

                <div
                  v-if="
                    item.date || item.source || item.link || item.actionLabel
                  "
                  class="flex items-center justify-between gap-2 pr-3 pb-2.5 pl-9.5"
                >
                  <span
                    class="text-muted-foreground truncate text-[11px] tabular-nums"
                  >
                    {{
                      item.source
                        ? `${item.source}${item.date ? ` · ${item.date}` : ''}`
                        : item.date
                    }}
                  </span>
                  <Button
                    v-if="item.link || item.actionLabel"
                    type="button"
                    size="xs"
                    @click.stop="handleItemClick(item)"
                  >
                    {{ item.actionLabel || $t('ui.widgets.openNotification') }}
                  </Button>
                </div>
              </slot>
            </li>
          </ul>
        </ScrollArea>

        <div
          v-if="showViewAll && notifications.length > 0"
          class="border-border/70 flex items-center justify-end border-t px-3 py-1.5"
        >
          <Button
            type="button"
            size="xs"
            variant="ghost"
            @click="handleViewAll"
          >
            {{ $t('ui.widgets.viewAll') }}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
