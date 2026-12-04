const BasicLayout = () => import('./basic.vue');

const IFrameView = () => import('@operon/layouts').then((m) => m.IFrameView);

export { BasicLayout, IFrameView };
