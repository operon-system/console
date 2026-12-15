export interface ResolvedOpsIntent {
  args?: Record<string, unknown>;
  helpText?: string;
  needsApproval?: boolean;
  reasoning: string;
  toolName?: string;
  withSubagent?: boolean;
}

type ToolSummaryFormatter = (parsed: Record<string, any>) => string;

const OPS_HELP_MARKDOWN = [
  '### Operon Command Copilot',
  'I can inspect and run your **Local Execution Plane** (`127.0.0.1:8765`) and **Local Workspaces** directly inside this thread:',
  '',
  '- `/gateway` — Check gateway health, version, CPU/RAM & active runners',
  '- `/browsers` — List anti-detect browser profiles & launch sessions',
  '- `/tasks` — Inspect SQLite task assignments',
  '- `/probe socks5://127.0.0.1:1080` — Verify proxy exit IP & latency',
  '- `/ci` — Inspect Actions / Local CI suite results',
  '- `/workspaces` — List or switch active workspace',
  '- `/skills` — List portable SKILL.md procedures in the active workspace',
  '- `/memory` — Inspect bounded workspace memory notes',
  '- `/recall <query>` — Search past local sessions via SQLite FTS5',
  '- `/subagent` — Run a delegated multi-step diagnostics subagent',
  '- `/stop-browsers` — Kill all Chromium sessions *(requires approval)*',
  '',
  'Want open-ended LLM reasoning? Switch **Engine** in the toolbar to **Ollama (Local)** or **OpenAI Compatible (BYOK)**.',
].join('\n');

function safeParseJson(raw: string): Record<string, any> {
  try {
    return JSON.parse(raw) as Record<string, any>;
  } catch {
    return {};
  }
}

const TOOL_SUMMARY_FORMATTERS: Record<string, ToolSummaryFormatter> = {
  inspect_ci_runs(parsed) {
    const files = Array.isArray(parsed.files) ? parsed.files : [];
    const running = Array.isArray(parsed.runningSuites)
      ? parsed.runningSuites
      : [];
    return [
      '### Actions & Local CI Summary',
      `- **Runner Available**: \`${String(Boolean(parsed.runnerAvailable))}\``,
      `- **Running Suites**: ${running.length > 0 ? running.join(', ') : 'None'}`,
      `- **Archived Logs**: ${files.length} log file(s)`,
      '',
      'You can inspect live logs or trigger suites from the Actions module.',
    ].join('\n');
  },
  inspect_gateway_health(parsed) {
    if (!parsed.reachable) {
      return [
        `### Local Gateway Unreachable (\`:${parsed.port ?? 8765}\`)`,
        parsed.error ? `Error: \`${String(parsed.error)}\`` : '',
        '',
        'Start your local Operon gateway to unlock browser isolation, tasks, and proxy probing:',
        '',
        '```bash\nopn gateway start\n```',
      ]
        .filter(Boolean)
        .join('\n');
    }
    const metrics = parsed.metrics ?? {};
    const memUsedGb =
      metrics.memoryTotal && metrics.memoryFree
        ? ((metrics.memoryTotal - metrics.memoryFree) / 1024 ** 3).toFixed(1)
        : '—';
    const memTotalGb = metrics.memoryTotal
      ? (metrics.memoryTotal / 1024 ** 3).toFixed(1)
      : '—';
    return [
      `### Local Gateway Healthy (\`:${parsed.port ?? 8765}\`)`,
      `- **Version**: \`${parsed.health?.version ?? 'unknown'}\``,
      `- **Active Runners**: \`${metrics.activeRunners ?? 0}\``,
      `- **CPU Usage**: \`${typeof metrics.cpuUsage === 'number' ? `${metrics.cpuUsage.toFixed(1)}%` : '—'}\``,
      `- **Memory**: \`${memUsedGb} GB / ${memTotalGb} GB\``,
    ].join('\n');
  },
  launch_browser_profile(parsed) {
    return `Started browser profile \`${parsed.profileId ?? ''}\` successfully.`;
  },
  list_browser_profiles(parsed) {
    const profiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
    if (profiles.length === 0) {
      return 'No browser profiles found on local gateway. Use `/browsers` or open **Browser Profiles** to create one.';
    }
    const rows = profiles
      .slice(0, 8)
      .map(
        (p: any) =>
          `- **${p.name || p.id}** (\`${p.id}\`) · status: \`${p.status ?? 'idle'}\``,
      )
      .join('\n');
    return `### Browser Profiles (${parsed.count ?? profiles.length})\n${rows}`;
  },
  list_tasks(parsed) {
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    if (tasks.length === 0) {
      return 'No tasks currently queued in local SQLite storage.';
    }
    const rows = tasks
      .slice(0, 8)
      .map(
        (t: any) =>
          `- **${t.title || t.id}** · status: \`${t.status ?? 'todo'}\`${t.browserName ? ` · browser: \`${t.browserName}\`` : ''}`,
      )
      .join('\n');
    return `### Isolated Tasks (${parsed.count ?? tasks.length})\n${rows}`;
  },
  manage_workspaces(parsed) {
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const list = items
      .map(
        (w: any) =>
          `- **${w.name}** (\`${w.slug}\`)${w.id === parsed.activeId ? ' **(Active)**' : ''}`,
      )
      .join('\n');
    return `### Workspaces\nActive: **${parsed.activeName || parsed.activeId}**\n\n${list}`;
  },
  probe_proxy(parsed) {
    return [
      '### Proxy Probe Result',
      `- **Target**: \`${parsed.proxy ?? ''}\``,
      '',
      '```json',
      JSON.stringify(parsed.result ?? parsed, null, 2),
      '```',
    ].join('\n');
  },
  list_skills(parsed) {
    const skills = Array.isArray(parsed.skills) ? parsed.skills : [];
    if (skills.length === 0) {
      return 'No workspace skills saved yet. Save reusable procedures in **Skills & Memory** or call `save_skill`.';
    }
    const rows = skills
      .slice(0, 12)
      .map(
        (s: any) =>
          `- **${s.name || s.slug}** (\`${s.slug}\`, v${s.version ?? 1}, used ${s.usageCount ?? 0}x) — ${s.description || 'No description'}`,
      )
      .join('\n');
    return `### Workspace Skills (${parsed.count ?? skills.length})\n${rows}`;
  },
  list_workspace_memory(parsed) {
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const budget = `${parsed.totalChars ?? 0} / ${parsed.maxChars ?? 8000} chars`;
    if (entries.length === 0) {
      return `No saved memory notes in this workspace (${budget}).`;
    }
    const rows = entries
      .slice(0, 12)
      .map((m: any) => `- [${m.category ?? 'fact'}] ${m.content ?? ''}`)
      .join('\n');
    return `### Workspace Memory (${budget})\n${rows}`;
  },
  recall_sessions(parsed) {
    const matches = Array.isArray(parsed.matches) ? parsed.matches : [];
    if (matches.length === 0) {
      return 'No matching sessions found in SQLite FTS5 index.';
    }
    const rows = matches
      .slice(0, 10)
      .map(
        (m: any) =>
          `- **${m.title || m.threadId}** (${m.messageCount ?? 0} msgs): ${m.snippet ?? ''}`,
      )
      .join('\n');
    return `### Session Recall (${parsed.count ?? matches.length})\n${rows}`;
  },
  stop_all_browsers() {
    return 'All running managed Chromium sessions have been terminated.';
  },
};

export function formatToolSummary(
  toolName: string,
  content: string,
  error?: string,
): string {
  if (error) {
    return `Tool **\`${toolName}\`** failed:\n\n\`\`\`text\n${error}\n\`\`\``;
  }
  const formatter = TOOL_SUMMARY_FORMATTERS[toolName];
  if (!formatter) {
    return `Completed \`${toolName}\`:\n\n\`\`\`json\n${content}\n\`\`\``;
  }
  return formatter(safeParseJson(content));
}

function normalizePromptText(prompt: string): string {
  return prompt
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036F]/g, '')
    .replaceAll('\u0111', 'd');
}

interface OpsIntentRule {
  match: (normalized: string, rawPrompt: string) => null | ResolvedOpsIntent;
}

const OPS_INTENT_RULES: readonly OpsIntentRule[] = [
  {
    match: (normalized) =>
      normalized.startsWith('/stop-browsers') ||
      /kill\s+browsers|stop\s+all\s+browsers|dung\s+tat\s+ca\s+trinh\s+duyet/.test(
        normalized,
      )
        ? {
            args: {},
            needsApproval: true,
            reasoning:
              'Detected destructive action: terminating all running Chromium sessions requires explicit operator approval via Confirmation interrupt.',
            toolName: 'stop_all_browsers',
          }
        : null,
  },
  {
    match: (normalized) =>
      normalized.startsWith('/subagent') ||
      /full\s+audit|kiem\s+tra\s+toan\s+dien|subagent/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Delegating multi-plane diagnostic check to Diagnostics Subagent, then probing local gateway metrics on port 8765.',
            toolName: 'inspect_gateway_health',
            withSubagent: true,
          }
        : null,
  },
  {
    match: (normalized, rawPrompt) => {
      if (!normalized.startsWith('/start-browser')) return null;
      const profileId = rawPrompt.replace(/^\/start-browser\s*/i, '').trim();
      return profileId
        ? {
            args: { profileId },
            reasoning: `Preparing isolated launch call for browser profile "${profileId}".`,
            toolName: 'launch_browser_profile',
          }
        : null;
    },
  },
  {
    match: (normalized, rawPrompt) => {
      if (!normalized.startsWith('/probe')) return null;
      const proxy = rawPrompt.replace(/^\/probe\s*/i, '').trim();
      return proxy
        ? {
            args: { proxy },
            reasoning: `Routing proxy connectivity check through local gateway for "${proxy}".`,
            toolName: 'probe_proxy',
          }
        : null;
    },
  },
  {
    match: (normalized) =>
      normalized.startsWith('/gateway') ||
      /gateway|health|trang\s+thai|metrics|cpu|8765/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Checking local gateway health (/api/v1/health) and host metrics (/api/v1/system/metrics) on loopback :8765.',
            toolName: 'inspect_gateway_health',
          }
        : null,
  },
  {
    match: (normalized) =>
      normalized.startsWith('/browsers') ||
      /browser|profile|trinh\s+duyet|ho\s+so/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Querying managed anti-detect browser profiles from local gateway (/api/v1/browsers).',
            toolName: 'list_browser_profiles',
          }
        : null,
  },
  {
    match: (normalized) =>
      normalized.startsWith('/tasks') || /\btask|tac\s+vu/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Loading task queue and browser bindings from local SQLite (/api/v1/tasks).',
            toolName: 'list_tasks',
          }
        : null,
  },
  {
    match: (normalized) =>
      normalized.startsWith('/ci') ||
      normalized.startsWith('/actions') ||
      /\bci\b|logs|actions|test/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Inspecting local CI run cache, archived logs, and runner availability (/api/v1/system/ci-logs).',
            toolName: 'inspect_ci_runs',
          }
        : null,
  },
  {
    match: (normalized, rawPrompt) => {
      if (!normalized.startsWith('/recall')) return null;
      const q = rawPrompt.replace(/^\/recall\s*/i, '').trim();
      return q
        ? {
            args: { q },
            reasoning: `Searching past local chat sessions via SQLite FTS5 for "${q}".`,
            toolName: 'recall_sessions',
          }
        : null;
    },
  },
  {
    match: (normalized, rawPrompt) => {
      if (
        !normalized.startsWith('/skills') &&
        !/\bskill|ky\s+nang/.test(normalized)
      ) {
        return null;
      }
      const q = rawPrompt.replace(/^\/skills?\s*/i, '').trim() || undefined;
      return {
        args: q ? { q } : {},
        reasoning:
          'Loading compact workspace SKILL.md catalog from local gateway (/api/v1/skills).',
        toolName: 'list_skills',
      };
    },
  },
  {
    match: (normalized) =>
      normalized.startsWith('/memory') || /\bmemory|bo\s+nho/.test(normalized)
        ? {
            args: {},
            reasoning:
              'Reading bounded workspace memory entries from local SQLite (/api/v1/memory).',
            toolName: 'list_workspace_memory',
          }
        : null,
  },
  {
    match: (normalized, rawPrompt) => {
      if (
        !normalized.startsWith('/workspace') &&
        !/workspace|to\s+chuc/.test(normalized)
      ) {
        return null;
      }
      const switchToId =
        rawPrompt.replace(/^\/workspaces?\s*/i, '').trim() || undefined;
      return {
        args: switchToId ? { switchToId } : {},
        reasoning: switchToId
          ? `Switching active workspace context to "${switchToId}".`
          : 'Listing workspaces available in active session context.',
        toolName: 'manage_workspaces',
      };
    },
  },
];

export function resolveOpsIntent(prompt: string): ResolvedOpsIntent {
  const normalized = normalizePromptText(prompt);
  for (const rule of OPS_INTENT_RULES) {
    const resolved = rule.match(normalized, prompt);
    if (resolved) {
      return resolved;
    }
  }
  return {
    helpText: OPS_HELP_MARKDOWN,
    reasoning:
      'Preparing interactive Operon Command Copilot overview and command reference.',
  };
}
