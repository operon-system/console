<script lang="ts" setup>
import { Alert, AlertDescription, Badge, Button } from '@operon-core/shadcn-ui';

import { Eraser, Plus, RefreshCw, Terminal, Trash2 } from '@lucide/vue';

import { $t } from '#/locales';

import { useTerminalSessions } from './use-terminal-sessions';

import '@xterm/xterm/css/xterm.css';

defineOptions({ name: 'PanelTerminalTab' });

const {
  activeSession,
  activeSessionId,
  clearActive,
  closeSession,
  createSession,
  focusActive,
  reconnectActive,
  sessions,
  setTerminalMountRef,
} = useTerminalSessions();

defineExpose({
  clearActive,
  createSession,
  focusActive,
});
</script>

<template>
  <div
    class="flex min-h-0 flex-1 overflow-hidden bg-background"
    data-testid="panel-terminal-tab"
  >
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        v-if="activeSession?.status === 'disconnected'"
        class="border-b border-border/60 bg-muted/30 px-3 py-1.5"
        data-testid="terminal-disconnected-banner"
      >
        <Alert
          variant="default"
          class="flex items-center justify-between gap-2 border-warning/40 bg-warning/10 py-1.5"
        >
          <AlertDescription
            class="flex min-w-0 flex-wrap items-center gap-2 text-xs text-foreground"
          >
            <span>{{
              activeSession.error ||
              $t('page.backgroundTasks.terminalDisconnected')
            }}</span>
            <span class="text-muted-foreground">
              {{ $t('page.backgroundTasks.terminalOfflineHint') }}
            </span>
          </AlertDescription>
          <Button
            type="button"
            size="xs"
            variant="outline"
            data-testid="terminal-reconnect-btn"
            @click="reconnectActive"
          >
            <RefreshCw data-icon="inline-start" />
            <span>{{ $t('page.backgroundTasks.terminalReconnect') }}</span>
          </Button>
        </Alert>
      </div>

      <div class="relative min-h-0 flex-1">
        <div
          v-for="session in sessions"
          v-show="session.id === activeSessionId"
          :key="session.id"
          :ref="(el) => setTerminalMountRef(session.id, el)"
          class="h-full w-full px-2 py-1.5"
          :data-testid="`terminal-viewport-${session.id}`"
        ></div>
      </div>
    </div>

    <aside
      class="flex w-40 shrink-0 flex-col border-l border-border/60 bg-sidebar/60"
      data-testid="terminal-sessions-rail"
    >
      <div
        class="flex items-center justify-between gap-1 border-b border-border/60 px-2 py-1"
      >
        <Button
          type="button"
          size="xs"
          variant="ghost"
          class="h-6 flex-1 justify-start gap-1 px-1.5 text-xs font-normal"
          data-testid="terminal-new-btn"
          @click="createSession"
        >
          <Plus data-icon="inline-start" />
          <span class="truncate">{{
            $t('page.backgroundTasks.terminalNew')
          }}</span>
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          :aria-label="$t('page.backgroundTasks.terminalClear')"
          :title="$t('page.backgroundTasks.terminalClear')"
          data-testid="terminal-clear-btn"
          @click="clearActive"
        >
          <Eraser />
        </Button>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1">
        <div
          v-for="session in sessions"
          :key="session.id"
          class="group flex items-center justify-between gap-1 rounded px-1.5 py-1 text-xs"
          :class="
            session.id === activeSessionId
              ? 'bg-accent text-accent-foreground font-medium'
              : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
          "
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            @click="activeSessionId = session.id"
          >
            <Terminal class="size-3.5 shrink-0" />
            <span class="truncate">{{ session.shellLabel }}</span>
          </button>
          <Badge
            v-if="session.status === 'ready'"
            variant="secondary"
            class="bg-success/20 text-success size-1.5 rounded-full p-0"
          />
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            class="size-5 opacity-60 hover:text-destructive hover:opacity-100"
            :aria-label="$t('page.backgroundTasks.terminalKill')"
            @click="closeSession(session.id)"
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </aside>
  </div>
</template>
