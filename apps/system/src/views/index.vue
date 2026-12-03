<script lang="ts" setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { useKernel } from '@operon/kernel';

import {
  Badge,
  Card,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  KeyRound,
  Puzzle,
  ScrollText,
  ShieldCheck,
  Users,
} from '@lucide/vue';

defineOptions({ name: 'SystemControlView' });

const props = defineProps<{
  tab?: 'audit' | 'overview' | 'plugins' | 'roles' | 'users';
}>();

const router = useRouter();
const kernel = useKernel();
const activeTab = computed(() => props.tab ?? 'overview');

const TAB_CONFIG = computed(() => ({
  audit: {
    description:
      'Audit trail streaming will appear here once backend log ingestion is enabled.',
    icon: ScrollText,
    title: 'System Audit Trail',
  },
  plugins: {
    description:
      'Plugin registry management is scheduled for a future release.',
    icon: Puzzle,
    title: 'Installed Plugins & Micro-Apps',
  },
  roles: {
    description:
      'Workspace RBAC role assignment UI will connect once IAM endpoints are wired.',
    icon: KeyRound,
    title: 'RBAC Roles & Permissions',
  },
  users: {
    description:
      'Workspace member invitations and role management will connect once IAM endpoints are wired.',
    icon: Users,
    title: 'User Management',
  },
}));

function handleTabChange(
  tab: 'audit' | 'overview' | 'plugins' | 'roles' | 'users',
) {
  const names = {
    audit: 'SystemAuditLogs',
    overview: 'SystemOverview',
    plugins: 'SystemPlugins',
    roles: 'SystemRoles',
    users: 'SystemUsers',
  };
  void router.push({ name: names[tab] });
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div
      class="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-sm sm:flex-row sm:items-center"
    >
      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-2">
          <ShieldCheck class="size-6 text-primary" />
          <h1 class="text-xl font-bold tracking-tight text-foreground">
            System & IAM Control Center
          </h1>
          <Badge variant="outline" class="border-primary/40 text-primary">
            @operon/system
          </Badge>
        </div>
        <p class="text-sm text-muted-foreground">
          Runtime host diagnostics and IAM workspace navigation.
        </p>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card
        class="cursor-pointer border-border bg-card p-4 transition-all hover:border-primary/50"
        :class="{
          'border-primary ring-1 ring-primary': activeTab === 'overview',
        }"
        @click="handleTabChange('overview')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">
            IAM Status
          </span>
          <CheckCircle2 class="size-4 text-success" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">
          {{ kernel.auth.hasCloudAuth ? 'Cloud Auth' : 'Local Runtime' }}
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          Workspace: {{ kernel.auth.workspaceId || 'local-default' }}
        </div>
      </Card>

      <Card
        class="cursor-pointer border-border bg-card p-4 transition-all hover:border-primary/50"
        :class="{
          'border-primary ring-1 ring-primary': activeTab === 'users',
        }"
        @click="handleTabChange('users')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">
            Registered Users
          </span>
          <Users class="size-4 text-primary" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">Multi-Workspace</div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          Current: {{ kernel.auth.username || 'Authenticated' }}
        </div>
      </Card>

      <Card
        class="cursor-pointer border-border bg-card p-4 transition-all hover:border-primary/50"
        :class="{
          'border-primary ring-1 ring-primary': activeTab === 'roles',
        }"
        @click="handleTabChange('roles')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">
            RBAC Roles
          </span>
          <KeyRound class="size-4 text-warning" />
        </div>
        <div
          class="mt-2 font-mono text-2xl font-bold text-foreground tabular-nums"
        >
          {{ kernel.auth.roles.length }} Roles
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          {{ kernel.auth.roles.join(', ') || 'None assigned' }}
        </div>
      </Card>

      <Card
        class="cursor-pointer border-border bg-card p-4 transition-all hover:border-primary/50"
        :class="{
          'border-primary ring-1 ring-primary': activeTab === 'plugins',
        }"
        @click="handleTabChange('plugins')"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted-foreground">
            Active Plugins
          </span>
          <Puzzle class="size-4 text-muted-foreground" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">Modular</div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          Host Kernel Runtime
        </div>
      </Card>
    </div>

    <Card class="border-border bg-card p-6">
      <div v-if="activeTab === 'overview'" class="flex flex-col gap-4">
        <h3 class="text-lg text-foreground">System Overview & Diagnostics</h3>
        <div class="rounded-lg border border-border/60 bg-muted/30 p-4">
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <span class="text-xs text-muted-foreground">Shell Session:</span>
              <div class="font-medium text-foreground">
                {{ kernel.auth.hasCloudAuth ? 'Authenticated' : 'Local Mode' }}
              </div>
            </div>
            <div>
              <span class="text-xs text-muted-foreground">
                Current Workspace ID:
              </span>
              <div class="text-xs text-foreground">
                {{ kernel.auth.workspaceId || 'None (Global Scope)' }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Empty v-else class="min-h-[200px]">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <component :is="TAB_CONFIG[activeTab].icon" />
          </EmptyMedia>
          <EmptyTitle>{{ TAB_CONFIG[activeTab].title }}</EmptyTitle>
          <EmptyDescription>
            {{ TAB_CONFIG[activeTab].description }}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </Card>
  </div>
</template>
