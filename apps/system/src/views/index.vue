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

import { $t } from '../locales';

defineOptions({ name: 'SystemControlView' });

const props = defineProps<{
  tab?: 'audit' | 'overview' | 'plugins' | 'roles' | 'users';
}>();

const router = useRouter();
const kernel = useKernel();
const activeTab = computed(() => props.tab ?? 'overview');

const TAB_CONFIG = computed(() => ({
  audit: {
    description: $t('system.tab_audit_desc'),
    icon: ScrollText,
    title: $t('system.tab_audit_title'),
  },
  plugins: {
    description: $t('system.tab_plugins_desc'),
    icon: Puzzle,
    title: $t('system.tab_plugins_title'),
  },
  roles: {
    description: $t('system.tab_roles_desc'),
    icon: KeyRound,
    title: $t('system.tab_roles_title'),
  },
  users: {
    description: $t('system.tab_users_desc'),
    icon: Users,
    title: $t('system.tab_users_title'),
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
            {{ $t('system.title') }}
          </h1>
          <Badge variant="outline" class="border-primary/40 text-primary">
            @operon/system
          </Badge>
        </div>
        <p class="text-sm text-muted-foreground">
          {{ $t('system.subtitle') }}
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
            {{ $t('system.card_iam_label') }}
          </span>
          <CheckCircle2 class="size-4 text-success" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">
          {{
            kernel.auth.hasCloudAuth
              ? $t('system.mode_cloud')
              : $t('system.mode_local')
          }}
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          {{
            $t('system.workspace_prefix', {
              id: kernel.auth.workspaceId || 'local-default',
            })
          }}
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
            {{ $t('system.card_users_label') }}
          </span>
          <Users class="size-4 text-primary" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">
          {{ $t('system.card_users_value') }}
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          {{
            $t('system.card_users_sub', {
              user: kernel.auth.username || $t('system.authenticated'),
            })
          }}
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
            {{ $t('system.card_roles_label') }}
          </span>
          <KeyRound class="size-4 text-warning" />
        </div>
        <div
          class="mt-2 font-mono text-2xl font-bold text-foreground tabular-nums"
        >
          {{ $t('system.card_roles_value', { count: kernel.auth.roles.length }) }}
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          {{ kernel.auth.roles.join(', ') || $t('system.none_assigned') }}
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
            {{ $t('system.card_plugins_label') }}
          </span>
          <Puzzle class="size-4 text-muted-foreground" />
        </div>
        <div class="mt-2 text-2xl font-bold text-foreground">
          {{ $t('system.card_plugins_value') }}
        </div>
        <div class="mt-1 text-ui-caption text-muted-foreground">
          {{ $t('system.card_plugins_sub') }}
        </div>
      </Card>
    </div>

    <Card class="border-border bg-card p-6">
      <div v-if="activeTab === 'overview'" class="flex flex-col gap-4">
        <h3 class="text-lg text-foreground">{{ $t('system.overview_title') }}</h3>
        <div class="rounded-lg border border-border/60 bg-muted/30 p-4">
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <span class="text-xs text-muted-foreground">
                {{ $t('system.shell_session') }}
              </span>
              <div class="font-medium text-foreground">
                {{
                  kernel.auth.hasCloudAuth
                    ? $t('system.session_cloud')
                    : $t('system.session_local')
                }}
              </div>
            </div>
            <div>
              <span class="text-xs text-muted-foreground">
                {{ $t('system.current_workspace_id') }}
              </span>
              <div class="text-xs text-foreground">
                {{ kernel.auth.workspaceId || $t('system.global_scope') }}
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
