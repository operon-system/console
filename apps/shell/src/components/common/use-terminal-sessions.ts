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

import { useGatewayHeartbeat, useKernel } from '@operon/kernel';
import { usePreferences } from '@operon/preferences';

import { getGatewayToken } from '#/kernel/gateway-token';
import { $t } from '#/locales';

export interface TerminalSessionState {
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

/**
 * Manages multi-tab xterm.js terminal instances, WebSocket auth/stream frames,
 * ResizeObserver fitting, and gateway reconnect handling for PanelTerminalTab.
 */
export function useTerminalSessions() {
  const kernel = useKernel();
  const gateway = useGatewayHeartbeat({ autoStart: false });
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

  async function ensureTerminalMounted(
    session: TerminalSessionState,
  ): Promise<boolean> {
    const container = terminalContainerRefs.get(session.id);
    if (session.term || !container) {
      return true;
    }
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
      return true;
    } catch (error) {
      session.status = 'disconnected';
      session.error =
        error instanceof Error
          ? error.message
          : $t('page.backgroundTasks.terminalDisconnected');
      return false;
    }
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
    if (!(await ensureTerminalMounted(session))) {
      return;
    }

    const port = kernel.api.gatewayPort || 8765;
    const cols = session.term?.cols ?? 80;
    const rows = session.term?.rows ?? 24;
    const socket = new WebSocket(
      `ws://127.0.0.1:${port}/api/v1/terminal/ws?cols=${cols}&rows=${rows}`,
    );
    session.socket = socket;

    socket.addEventListener('open', async () => {
      if (session.socket !== socket) return;
      const token = await getGatewayToken().catch(() => undefined);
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
          session.shellLabel = frame.shell
            ? frame.shell.split(/[/\\]/).pop() || frame.shell
            : 'shell';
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
    () => gateway.isHealthy.value,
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

  return {
    activeSession,
    activeSessionId,
    clearActive,
    closeSession,
    createSession,
    focusActive,
    reconnectActive,
    sessions,
    setTerminalMountRef,
  };
}
