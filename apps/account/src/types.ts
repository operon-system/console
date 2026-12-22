import type { Component, InjectionKey } from 'vue';

/** Open/Closed extension point allowing hosts to register extra account tabs. */
export interface AccountExtensionTab {
  component?: Component;
  external?: boolean;
  href?: string;
  id: string;
  label: string;
}

export interface AccountManifestOptions {
  /** Extra host-registered tabs appended after core Profile / Security / Workspace tabs. */
  extraTabs?: AccountExtensionTab[];
}

export const ACCOUNT_EXTENSION_TABS_KEY: InjectionKey<AccountExtensionTab[]> =
  Symbol('operon-account-extension-tabs');
