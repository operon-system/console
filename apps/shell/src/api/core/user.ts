import type { UserInfo } from '@operon/types';

import { DEFAULT_HOME_PATH } from '@operon/constants';
import { createKernelDaemonClient } from '@operon/kernel';

import { localDaemonFetch } from '#/kernel/local-daemon-fetch';

export interface UpdateUserProfileInput {
  avatar_url?: string;
  full_name?: string;
  introduction?: string;
}

function createSilentProfileClient() {
  return createKernelDaemonClient({
    daemonPort: 8765,
    localDaemonFetch: (endpoint, options) =>
      localDaemonFetch(endpoint, { ...options, silent: true }),
  }).system.profile;
}

/**
 * Get current local operator info from SQLite (operon.sqlite via local daemon).
 */
export async function getCurrentUser(): Promise<UserInfo> {
  let stored: UpdateUserProfileInput = {};
  try {
    const profile = await createSilentProfileClient().get();
    stored = {
      avatar_url: profile.avatarUrl,
      full_name: profile.fullName,
      introduction: profile.introduction,
    };
  } catch {
    // Graceful default before daemon startup completes.
  }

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
 * Persist local operator profile updates into SQLite (system_settings.operator_profile).
 */
export async function updateUserProfile(
  data: UpdateUserProfileInput,
): Promise<void> {
  await createSilentProfileClient().update({
    avatarUrl: data.avatar_url,
    fullName: data.full_name,
    introduction: data.introduction,
  });
}
