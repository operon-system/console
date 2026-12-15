import { isVscodeLayoutEnabled } from './vscode/flag';

const BasicLayout = () =>
  isVscodeLayoutEnabled()
    ? import('./vscode/vscode-workbench-layout.vue')
    : import('./basic.vue');

const IFrameView = () => import('@operon/layouts').then((m) => m.IFrameView);

export { BasicLayout, IFrameView };
