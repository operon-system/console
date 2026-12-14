import type {
  BrowserPresetItem,
  BrowserProfileRecord,
  DriverSchemaField,
  FingerprintConfig,
} from '../../api/browsers';

import { parseDriverFailureMessage } from '../../composables/use-browser-actions';
import { useBrowsersStore } from '../../stores/browsers';
import {
  buildCreateBrowserPayload,
  buildPatchBrowserPayload,
} from './browser-profile-payload';
import { resolveViewportPresetValue } from './driver-form-adapter';
import { findPresetById } from './profile-schema-fields';

export function applyPresetValuesToForm(
  presets: BrowserPresetItem[],
  presetId: string,
  setFieldValue: (fieldName: string, nextVal: unknown) => void,
) {
  const matched = findPresetById(presets, presetId);
  if (!matched) return;
  setFieldValue('fp__osPlatform', matched.osPlatform);
  setFieldValue('fp__osVersion', matched.osVersion);
  setFieldValue('fp__brand', matched.browserBrand);
  setFieldValue('fp__hardwareConcurrency', String(matched.hardwareConcurrency));
  setFieldValue('fp__screenWidth', matched.screenWidth);
  setFieldValue('fp__screenHeight', matched.screenHeight);
  setFieldValue(
    'viewportPreset',
    resolveViewportPresetValue(matched.screenWidth, matched.screenHeight),
  );
  setFieldValue('fp__devicePixelRatio', String(matched.devicePixelRatio || 1));
}

export async function submitBrowserProfileForm(options: {
  actionKey?: string;
  baseFingerprint: FingerprintConfig;
  driverFields: DriverSchemaField[];
  onSaved: (
    mode: 'create' | 'restart' | 'update',
    name: string,
    profileId?: string,
  ) => void;
  record: BrowserProfileRecord | null;
  store: ReturnType<typeof useBrowsersStore>;
  values: Record<string, any>;
}) {
  const {
    actionKey,
    baseFingerprint,
    driverFields,
    onSaved,
    record,
    store,
    values,
  } = options;

  if (record) {
    const { name: trimmedName, payload } = buildPatchBrowserPayload(
      values,
      baseFingerprint,
      driverFields,
    );
    await store.patchProfile(record.id, payload);
    const nextWorkspaceId = String(values.workspaceId ?? '').trim();
    if (
      !record.isRunning &&
      nextWorkspaceId &&
      nextWorkspaceId !== record.workspaceId
    ) {
      await store.moveProfileToWorkspace(record.id, nextWorkspaceId);
    }
    if (actionKey === 'save-restart' && record.isRunning) {
      await store.stopProfile(record.id, false);
      try {
        await store.launchProfile(record.id);
      } catch (error) {
        const raw = error instanceof Error ? error.message : String(error);
        const parsed = parseDriverFailureMessage(raw);
        throw new Error(parsed.message || raw, { cause: error });
      }
      onSaved('restart', trimmedName, record.id);
    } else {
      onSaved('update', trimmedName, record.id);
    }
    return;
  }

  const { name: trimmedName, payload } = buildCreateBrowserPayload(
    values,
    driverFields,
  );
  const created = await store.createProfile(payload);
  onSaved(
    'create',
    created?.browser?.name || trimmedName || created?.id || 'Profile',
    created?.id ?? created?.browser?.id,
  );
}
