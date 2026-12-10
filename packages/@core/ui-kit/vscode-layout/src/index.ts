export { default as AuxiliaryBarPart } from './components/auxiliary-bar-part.vue';
export { default as EditorAreaPart } from './components/editor-area-part.vue';
export { default as PanelPart } from './components/panel-part.vue';
export { default as SidebarPart } from './components/sidebar-part.vue';
export { default as StatusBarPart } from './components/statusbar-part.vue';
export { default as TitleBarPart } from './components/titlebar-part.vue';
export { default as WorkbenchShell } from './components/workbench-shell.vue';

export {
  createWorkbenchService,
  provideWorkbenchService,
  useOptionalWorkbenchService,
  useWorkbenchService,
} from './context/workbench-context';
export { useGhostSash } from './hooks/use-ghost-sash';
export {
  registerStatusBarItem,
  useStatusBarItem,
  useStatusBarItems,
} from './registry/status-bar-registry';
export type {
  Disposer,
  GhostSashStartOptions,
  PanelTabId,
  SidebarMode,
  StatusBarAlignment,
  StatusBarItem,
  StatusBarTone,
  WorkbenchContextKeys,
  WorkbenchService,
  WorkbenchServiceOptions,
} from './types';
