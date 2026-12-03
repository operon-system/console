import type { Preferences } from '@operon/preferences';

import { computed } from 'vue';

import { preferences, updatePreferences } from '@operon/preferences';

/** Two-way computed ref backed directly by `@operon/preferences`. */
export function usePrefField<
  TSection extends keyof Preferences,
  TKey extends keyof Preferences[TSection],
>(section: TSection, key: TKey) {
  return computed<Preferences[TSection][TKey]>({
    get: () => preferences[section][key],
    set: (value) => {
      updatePreferences({
        [section]: { [key]: value },
      } as Partial<Preferences>);
    },
  });
}
