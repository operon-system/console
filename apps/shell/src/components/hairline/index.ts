import type { Figure, HairlineOptions } from '@lucasmarkes/hairline';

export type HairlineFactory = (
  el: HTMLElement,
  options?: HairlineOptions,
) => Figure;

export type HairlineLoader = () => Promise<HairlineFactory>;

export const basket: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.basket);
export const branches: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.branches);
export const cabinet: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.cabinet);
export const dish: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.dish);
export const drawer: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.drawer);
export const elevator: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.elevator);
export const exploded: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.exploded);
export const format: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.format);
export const hub: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.hub);
export const keyboard: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.keyboard);
export const laptop: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.laptop);
export const lockers: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.lockers);
export const loupe: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.loupe);
export const padlock: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.padlock);
export const patch: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.patch);
export const phone: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.phone);
export const phosphor: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.phosphor);
export const plot: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.plot);
export const plug: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.plug);
export const query: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.query);
export const rail: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.rail);
export const rebuild: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.rebuild);
export const relay: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.relay);
export const riffle: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.riffle);
export const router: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.router);
export const settle: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.settle);
export const sieve: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.sieve);
export const slow: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.slow);
export const stack: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.stack);
export const terminal: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.terminal);
export const terrain: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.terrain);
export const turntable: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.turntable);
export const vault: HairlineLoader = () =>
  import('@lucasmarkes/hairline').then((m) => m.vault);

export { default as HairlineFigure } from './hairline-figure.vue';
