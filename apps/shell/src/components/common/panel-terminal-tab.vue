<script lang="ts" setup>
import type { FitAddon } from '@xterm/addon-fit';
import type { Terminal as XTerm } from '@xterm/xterm';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';

import { useDaemonHeartbeat, useKernel } from '@operon/kernel';
import { usePreferences } from '@operon/preferences';

import { Alert, AlertDescription, Badge, Button } from '@operon-core/shadcn-ui';

import { Eraser, Plus, RefreshCw, Terminal, Trash2 } from '@lucide/vue';

import { getDaemonToken } from '#/kernel/daemon-token';
import { $t } from '#/locales';

import '@xterm/xterm/css/xterm.css';

defineOptions({ name: 'PanelTerminalTab' });

interface TerminalSessionState {
  cwd: string;
  error: null | string;
  exitCode: null | number;
  fitAddon: FitAddon | null;
  id: string;
  resizeObserver: null | ResizeObserver;
  shellLabel: string;
  socket: null | WebSocket;
  status: 'connecting' | 'disconnected' | 'ready';
  term: null | XTerm;
}

const kernel = useKernel();
const daemon = useDaemonHeartbeat({ autoStart: false });
const { isDark } = usePreferences();

const sessions = ref<TerminalSessionState[]>([]);
const activeSessionId = ref<string>('');
const terminalContainerRefs = new Map<string, HTMLElement>();
let sessionSeq = 0;

const activeSession = computed(
  () =>
    sessions.value.find((item) => item.id === activeSessionId.value) ?? null,
);

function setTerminalMountRef(id: string, el: unknown) {
  if (el instanceof HTMLElement) {
    terminalContainerRefs.set(id, el);
  } else {
    terminalContainerRefs.delete(id);
  }
}

function resolveXtermTheme() {
  if (isDark.value) {
    return {
      background: '#09090b',
      cursor: '#e4e4e7',
      foreground: '#e4e4e7',
      selectionBackground: '#27272a',
    };
  }
  return {
    background: '#fafafa',
    cursor: '#18181b',
    foreground: '#18181b',
    selectionBackground: '#e4e4e7',
  };
}

function sendFrame(
  session: TerminalSessionState,
  payload: Record<string, unknown>,
) {
  if (session.socket && session.socket.readyState === WebSocket.OPEN) {
    session.socket.send(JSON.stringify(payload));
  }
}

function fitSession(session: TerminalSessionState) {
  if (!session.fitAddon || !session.term) return;
  try {
    session.fitAddon.fit();
    sendFrame(session, {
      cols: session.term.cols,
      rows: session.term.rows,
      type: 'resize',
    });
  } catch {
    // Container may still be hidden during layout transitions
  }
}

function cleanupSessionSocket(session: TerminalSessionState) {
  if (session.socket) {
    const socket = session.socket;
    session.socket = null;
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.close();
    }
  }
}

function disposeSession(session: TerminalSessionState) {
  cleanupSessionSocket(session);
  session.resizeObserver?.disconnect();
  session.resizeObserver = null;
  session.term?.dispose();
  session.term = null;
  session.fitAddon = null;
}

async function connectSession(session: TerminalSessionState) {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    session.status = 'disconnected';
    session.error = $t('page.backgroundTasks.terminalDisconnected');
    return;
  }

  cleanupSessionSocket(session);
  session.status = 'connecting';
  session.error = null;
  session.exitCode = null;

  await nextTick();
  const container = terminalContainerRefs.get(session.id);

  if (!session.term && container) {
    try {
      const [{ Terminal: XTermCtor }, { FitAddon: FitAddonCtor }] =
        await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);

      const term = new XTermCtor({
        convertEol: false,
        cursorBlink: true,
        fontFamily:
          'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 12.5,
        lineHeight: 1.35,
        scrollback: 3000,
        theme: resolveXtermTheme(),
      });
      const fitAddon = new FitAddonCtor();
      term.loadAddon(fitAddon);
      term.attachCustomKeyEventHandler((event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.shiftKey &&
          !event.altKey &&
          (event.code === 'Backquote' || event.key === '`')
        ) {
          return false;
        }
        return true;
      });
      term.open(container);
      term.onData((data) => {
        sendFrame(session, { data, type: 'input' });
      });

      const resizeObserver = new ResizeObserver(() => {
        if (activeSessionId.value === session.id) {
          fitSession(session);
        }
      });
      resizeObserver.observe(container);

      session.term = term;
      session.fitAddon = fitAddon;
      session.resizeObserver = resizeObserver;
      fitSession(session);
    } catch (error) {
      session.status = 'disconnected';
      session.error =
        error instanceof Error
          ? error.message
          : $t('page.backgroundTasks.terminalDisconnected');
      return;
    }
  }

  const port = kernel.api.daemonPort || 8765;
  const cols = session.term?.cols ?? 80;
  const rows = session.term?.rows ?? 24;
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/api/v1/terminal/ws?cols=${cols}&rows=${rows}`,
  );
  session.socket = socket;

  socket.addEventListener('open', async () => {
    if (session.socket !== socket) return;
    const token = await getDaemonToken().catch(() => undefined);
    if (session.socket !== socket) return;
    sendFrame(session, {
      cols: session.term?.cols ?? 80,
      rows: session.term?.rows ?? 24,
      token: token ?? '',
      type: 'auth',
    });
  });

  socket.addEventListener('message', (event) => {
    if (session.socket !== socket || typeof event.data !== 'string') return;
    try {
      const frame = JSON.parse(event.data) as {
        code?: null | number;
        cwd?: string;
        data?: string;
        message?: string;
        shell?: string;
        type: string;
      };
      if (frame.type === 'ready') {
        session.status = 'ready';
        session.error = null;
        const shortShell = frame.shell
          ? frame.shell.split(/[/\\]/).pop() || frame.shell
          : 'shell';
        session.shellLabel = shortShell;
        session.cwd = frame.cwd || '';
        fitSession(session);
        session.term?.focus();
      } else if (frame.type === 'output' && typeof frame.data === 'string') {
        session.term?.write(frame.data);
      } else if (frame.type === 'exit') {
        session.status = 'disconnected';
        session.exitCode = frame.code ?? null;
      } else if (frame.type === 'error' && frame.message) {
        session.status = 'disconnected';
        session.error = frame.message;
      }
    } catch {
      // Ignore malformed frames
    }
  });

  socket.addEventListener('error', () => {
    if (session.socket !== socket) return;
    if (session.status !== 'disconnected') {
      session.status = 'disconnected';
      session.error = $t('page.backgroundTasks.terminalDisconnected');
    }
  });

  socket.addEventListener('close', () => {
    if (session.socket === socket) {
      session.socket = null;
      session.status = 'disconnected';
      if (!session.error && session.exitCode === null) {
        session.error = $t('page.backgroundTasks.terminalDisconnected');
      }
    }
  });
}

async function createSession() {
  sessionSeq += 1;
  const id = `term-${sessionSeq}`;
  const session: TerminalSessionState = {
    cwd: '',
    error: null,
    exitCode: null,
    fitAddon: null,
    id,
    resizeObserver: null,
    shellLabel: `shell ${sessionSeq}`,
    socket: null,
    status: 'connecting',
    term: null,
  };
  sessions.value = [...sessions.value, session];
  activeSessionId.value = id;
  await connectSession(session);
}

function closeSession(id: string) {
  const target = sessions.value.find((s) => s.id === id);
  if (target) {
    disposeSession(target);
  }
  const remaining = sessions.value.filter((s) => s.id !== id);
  sessions.value = remaining;
  if (activeSessionId.value === id) {
    activeSessionId.value = remaining[remaining.length - 1]?.id ?? '';
  }
}

function clearActive() {
  activeSession.value?.term?.clear();
  activeSession.value?.term?.focus();
}

function reconnectActive() {
  if (!activeSession.value) {
    void createSession();
    return;
  }
  void connectSession(activeSession.value);
}

function focusActive() {
  const current = activeSession.value;
  if (!current) {
    void createSession();
    return;
  }
  fitSession(current);
  current.term?.focus();
}

watch(isDark, () => {
  const theme = resolveXtermTheme();
  for (const session of sessions.value) {
    if (session.term) {
      session.term.options.theme = theme;
    }
  }
});

watch(activeSessionId, async () => {
  await nextTick();
  if (activeSession.value) {
    fitSession(activeSession.value);
    activeSession.value.term?.focus();
  }
});

watch(
  () => daemon.isHealthy.value,
  (healthy, wasHealthy) => {
    if (
      healthy &&
      wasHealthy === false &&
      activeSession.value?.status === 'disconnected' &&
      activeSession.value.exitCode === null
    ) {
      void connectSession(activeSession.value);
    }
  },
);

onMounted(() => {
  if (sessions.value.length === 0) {
    void createSession();
  }
});

onBeforeUnmount(() => {
  for (const session of sessions.value) {
    disposeSession(session);
  }
  sessions.value = [];
});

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
