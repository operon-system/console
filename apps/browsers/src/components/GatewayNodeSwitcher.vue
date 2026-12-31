<script lang="ts" setup>
import { computed, ref } from 'vue';

import {
  gatewayAuthRequired,
  getActiveGatewayNode,
  listGatewayNodes,
  setActiveGatewayNode,
  useGatewayHeartbeat,
} from '@operon/kernel';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { Check, ChevronDown, Server, Settings2 } from '@lucide/vue';

import { $t } from '../locales';
import { useBrowserNotificationStore } from '../stores/notification';

defineOptions({ name: 'GatewayNodeSwitcher' });

const notificationStore = useBrowserNotificationStore();
const gateway = useGatewayHeartbeat({ autoStart: false });
const version = ref(0);

const nodes = computed(() => {
  void version.value;
  return listGatewayNodes();
});

const activeNode = computed(() => {
  void version.value;
  return getActiveGatewayNode();
});

const statusDotClass = computed(() => {
  if (gatewayAuthRequired.value) return 'bg-warning';
  if (gateway.status.value === 'healthy') return 'bg-success';
  if (gateway.status.value === 'checking') return 'bg-muted-foreground';
  return 'bg-destructive';
});

function handleSelect(id: string) {
  if (id === activeNode.value.id) return;
  setActiveGatewayNode(id);
  version.value += 1;
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function handleOpenChange(open: boolean) {
  if (open) {
    version.value += 1;
  }
}
</script>

<template>
  <DropdownMenu @update:open="handleOpenChange">
    <DropdownMenuTrigger as-child>
      <Button
        size="sm"
        type="button"
        variant="outline"
        class="h-8 max-w-[168px] gap-1.5 px-2.5 text-xs"
        :aria-label="$t('browsers.nodes_switcher_aria')"
        data-testid="gateway-node-switcher"
      >
        <span
          aria-hidden="true"
          class="size-2 shrink-0 rounded-full"
          :class="statusDotClass"
        ></span>
        <Server class="size-3.5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate">{{ activeNode.name }}</span>
        <ChevronDown class="size-3.5 shrink-0 text-muted-foreground" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-60">
      <DropdownMenuLabel class="text-xs font-medium text-muted-foreground">
        {{ $t('browsers.nodes_tab_nodes') }}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        v-for="node in nodes"
        :key="node.id"
        class="flex items-center justify-between gap-2"
        @select="handleSelect(node.id)"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate text-xs font-medium">{{ node.name }}</p>
          <p class="truncate font-mono text-[11px] text-muted-foreground">
            {{ node.baseUrl }}
          </p>
        </div>
        <Check
          v-if="node.id === activeNode.id"
          class="size-3.5 shrink-0 text-primary"
        />
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        data-testid="gateway-node-manage-item"
        @select="notificationStore.openGatewayDialog('nodes')"
      >
        <Settings2 class="size-3.5" />
        <span>{{ $t('browsers.nodes_manage_menu') }}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
