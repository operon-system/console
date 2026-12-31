import type { Component } from 'vue';

import type {
  OperonEcosystemApp,
  OperonEcosystemAppId,
} from '@operon/constants';

import { OPERON_ECOSYSTEM_APPS } from '@operon/constants';
import { BookOpenCheck, ShoppingBag, Terminal } from '@operon/icons';

export const ECOSYSTEM_ICON_MAP: Record<OperonEcosystemAppId, Component> = {
  browser: Terminal,
  quiz: BookOpenCheck,
  store: ShoppingBag,
};

export interface StandaloneEcosystemAppItem extends OperonEcosystemApp {
  icon: Component;
}

export function getStandaloneEcosystemApps(): StandaloneEcosystemAppItem[] {
  return OPERON_ECOSYSTEM_APPS.map((app) => ({
    ...app,
    icon: ECOSYSTEM_ICON_MAP[app.id],
  }));
}

export const STANDALONE_LANGUAGE_OPTIONS = [
  { label: 'Tiếng Việt', shortLabel: 'VI', value: 'vi-VN' },
  { label: 'English', shortLabel: 'EN', value: 'en-US' },
] as const;
