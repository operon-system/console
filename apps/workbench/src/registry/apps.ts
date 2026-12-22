export interface RegisteredMicroApp {
  id: string;
  name: string;
  version: string;
  devPort: number;
  defaultPath: string;
  icon: string;
  titleKey: string;
  order: number;
}

export interface AppRegistryManifest {
  version: string;
  generatedAt: string;
  apps: Record<string, RegisteredMicroApp>;
}

export const APP_REGISTRY: Record<string, RegisteredMicroApp> = {
  browsers: {
    id: 'browsers',
    name: 'Browsers',
    version: '0.1.0',
    devPort: 5321,
    defaultPath: 'index',
    icon: 'lucide:radar',
    titleKey: 'page.browserCenter.title',
    order: 20,
  },
  system: {
    id: 'system',
    name: 'System',
    version: '0.1.0',
    devPort: 5322,
    defaultPath: 'overview',
    icon: 'lucide:shield-check',
    titleKey: 'page.system.title',
    order: 90,
  },
  workspaces: {
    id: 'workspaces',
    name: 'Workspaces',
    version: '0.1.0',
    devPort: 5323,
    defaultPath: '',
    icon: 'lucide:building-2',
    titleKey: 'page.workspaces.title',
    order: 60,
  },
  tasks: {
    id: 'tasks',
    name: 'Tasks',
    version: '0.1.0',
    devPort: 5324,
    defaultPath: 'index',
    icon: 'lucide:list-todo',
    titleKey: 'page.tasks.title',
    order: 30,
  },
  actions: {
    id: 'actions',
    name: 'Actions',
    version: '0.1.0',
    devPort: 5325,
    defaultPath: 'runs',
    icon: 'lucide:circle-play',
    titleKey: 'page.actions.title',
    order: 40,
  },
  chat: {
    id: 'chat',
    name: 'Chat',
    version: '0.1.0',
    devPort: 5326,
    defaultPath: '',
    icon: 'lucide:sparkles',
    titleKey: 'page.chat.title',
    order: 10,
  },
  secrets: {
    id: 'secrets',
    name: 'Secrets',
    version: '0.1.0',
    devPort: 5327,
    defaultPath: 'index',
    icon: 'lucide:key-round',
    titleKey: 'page.secrets.title',
    order: 70,
  },
  'access-tokens': {
    id: 'access-tokens',
    name: 'Access Tokens',
    version: '0.1.0',
    devPort: 5328,
    defaultPath: 'index',
    icon: 'lucide:key',
    titleKey: 'page.access-tokens.title',
    order: 80,
  },
  workflows: {
    id: 'workflows',
    name: 'Workflows',
    version: '0.1.0',
    devPort: 5330,
    defaultPath: 'index',
    icon: 'lucide:layers',
    titleKey: 'page.workflows.title',
    order: 50,
  },
  quiz: {
    id: 'quiz',
    name: 'Quiz',
    version: '0.1.0',
    devPort: 5331,
    defaultPath: 'index',
    icon: 'lucide:book-open-check',
    titleKey: 'page.quiz.title',
    order: 55,
  },
  account: {
    id: 'account',
    name: 'Account',
    version: '0.1.0',
    devPort: 5332,
    defaultPath: 'index',
    icon: 'lucide:user',
    titleKey: 'page.account.title',
    order: 50,
  },
};

export function getRegisteredApp(id: string): RegisteredMicroApp | undefined {
  return APP_REGISTRY[id];
}
