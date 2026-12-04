import type { UserInfo } from '@operon/types';

import { DEFAULT_HOME_PATH } from '@operon/constants';

export interface UpdateUserProfileInput {
  avatar_url?: string;
  full_name?: string;
  introduction?: string;
}

const LOCAL_PROFILE_KEY = 'operon:local-operator-profile';

function readStoredProfile(): UpdateUserProfileInput {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      return JSON.parse(raw) as UpdateUserProfileInput;
    }
  } catch {
    // ignore invalid storage payload
  }
  return {};
}

/**
 * Get current local operator info (Phase 1 offline-first mode).
 */
export async function getCurrentUser(): Promise<UserInfo> {
  const stored = readStoredProfile();
  return {
    avatar: stored.avatar_url || '',
    bio: stored.introduction || '',
    desc: 'Local Operator',
    email: '',
    homePath: DEFAULT_HOME_PATH,
    realName: stored.full_name || 'Local Operator',
    roles: ['local_operator'],
    token: '',
    userId: 'local-operator',
    username: 'operator',
  };
}

/**
 * Persist local operator profile updates in device-local storage.
 */
export async function updateUserProfile(
  data: UpdateUserProfileInput,
): Promise<void> {
  const next = {
    ...readStoredProfile(),
    ...data,
  };
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}
