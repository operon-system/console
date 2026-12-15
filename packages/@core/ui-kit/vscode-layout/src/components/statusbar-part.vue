<script setup lang="ts">
import type { StatusBarItem, StatusBarTone } from '../types';

import { computed } from 'vue';

import {
  Badge,
  Button,
  Separator,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { useOptionalWorkbenchService } from '../context/workbench-context';
import { useStatusBarItems } from '../registry/status-bar-registry';

defineOptions({
  name: 'StatusBarPart',
});

const workbench = useOptionalWorkbenchService();

const fallbackContext = computed<import('../types').WorkbenchContextKeys>(
  () => ({
    auxiliaryVisible: false,
    canToggleAuxiliary: true,
    canTogglePanel: true,
    canToggleSidebar: true,
    commandCenterVisible: true,
    hasAuxiliary: true,
    hasPanel: true,
    hasSidebar: true,
    inZenMode: false,
    isDesktop: false,
    isMobile: false,
    panelMaximized: false,
    panelVisible: false,
    sidebarCollapsed: false,
    sidebarVisible: true,
    statusBarVisible: true,
    titlebarVisible: true,
  }),
);

const contextGetter = computed(
  () => workbench?.contextKeys.value ?? fallbackContext.value,
);

const leftItems = useStatusBarItems('left', contextGetter);
const rightItems = useStatusBarItems('right', contextGetter);

const sides = computed(() => [
  { items: leftItems.value, name: 'left' as const },
  { items: rightItems.value, name: 'right' as const },
]);

/**
 * Screen-reader announcement for items flagged `live` (e.g. gateway health).
 * Kept out of the buttons so the accessible name stays stable.
 */
const liveAnnouncement = computed(() =>
  [...leftItems.value, ...rightItems.value]
    .filter((item) => item.live && item.text)
    .map((item) => item.text)
    .join('. '),
);

const TONE_CLASS_MAP: Record<StatusBarTone, string> = {
  default: 'text-muted-foreground hover:text-foreground',
  error: 'text-destructive hover:text-destructive',
  info: 'text-primary hover:text-primary',
  success: 'text-success hover:text-success',
  warning: 'text-warning hover:text-warning',
};

function getToneClass(tone?: StatusBarTone): string {
  return TONE_CLASS_MAP[tone ?? 'default'];
}

function handleItemClick(item: StatusBarItem) {
  item.onClick?.();
}
</script>

<template>
  <footer
    data-layout-region="workbench-statusbar"
    class="flex h-[calc(var(--workbench-statusbar-height,1.75rem)+env(safe-area-inset-bottom))] w-full shrink-0 items-center justify-between border-t border-border/60 bg-sidebar px-2 pb-[env(safe-area-inset-bottom)] text-xs text-muted-foreground select-none [contain:layout_style]"
  >
    <span class="sr-only" aria-live="polite">{{ liveAnnouncement }}</span>

    <div
      v-for="side in sides"
      :key="side.name"
      class="flex min-w-0 items-center gap-1.5"
      :class="side.name === 'left' ? 'shrink-0' : 'justify-end'"
    >
      <slot v-if="side.name === 'left'" name="left-prepend"></slot>

      <template v-for="(item, index) in side.items" :key="item.id">
        <Separator
          v-if="index > 0"
          orientation="vertical"
          class="mx-0.5 h-3.5"
        />
        <component
          :is="item.component"
          v-if="item.component"
          :data-status-item="item.id"
        />
        <Tooltip v-else :disabled="!item.tooltip">
          <TooltipTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              :data-status-item="item.id"
              :aria-label="
                item.ariaLabel ?? item.text ?? item.tooltip ?? item.id
              "
              :class="
                cn(
                  'min-w-0 shrink px-2 font-normal',
                  side.name === 'right' && 'max-w-56',
                  getToneClass(item.tone),
                )
              "
              @click="handleItemClick(item)"
            >
              <Spinner
                v-if="item.spinning"
                class="size-3"
                data-icon="inline-start"
              />
              <component
                :is="item.icon"
                v-else-if="item.icon"
                data-icon="inline-start"
              />
              <span v-if="item.text" class="min-w-0 truncate">{{
                item.text
              }}</span>
              <Badge
                v-if="item.badgeCount !== undefined && item.badgeCount > 0"
                variant="secondary"
                class="h-4 min-w-4 px-1 text-[10px] tabular-nums"
              >
                {{ item.badgeCount }}
              </Badge>
            </Button>
          </TooltipTrigger>
          <TooltipContent v-if="item.tooltip" side="top" :side-offset="6">
            {{ item.tooltip }}
          </TooltipContent>
        </Tooltip>
      </template>

      <slot v-if="side.name === 'right'" name="right-append"></slot>
    </div>
  </footer>
</template>
