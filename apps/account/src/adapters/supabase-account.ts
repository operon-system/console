import type {
  KernelAccountContext,
  KernelAccountProfile,
  UpdateKernelAccountProfileInput,
} from '@operon/kernel';

import { reactive } from 'vue';

interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  user: {
    email?: string;
    id: string;
    user_metadata?: Record<string, unknown>;
  };
}

interface SupabaseAuthResponse {
  access_token?: string;
  error_description?: string;
  message?: string;
  msg?: string;
  refresh_token?: string;
  user?: SupabaseSession['user'];
}

const SESSION_KEY = 'operon_account_session_v1';

function readStoredSession(): null | SupabaseSession {
  if (globalThis.window === undefined) return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseSession>;
    if (!parsed.accessToken || !parsed.user?.id) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken || '',
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

function writeStoredSession(session: null | SupabaseSession) {
  if (globalThis.window === undefined) return;
  try {
    if (session) {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function mapUserToProfile(user: SupabaseSession['user']): KernelAccountProfile {
  const meta = user.user_metadata ?? {};
  const email = user.email || '';
  const fallbackName = email.split('@')[0] || 'Operon User';
  const rawRoles = Array.isArray(meta.roles)
    ? meta.roles.filter((r): r is string => typeof r === 'string')
    : [];
  return {
    avatarUrl: typeof meta.avatar_url === 'string' ? meta.avatar_url : '',
    bio: typeof meta.bio === 'string' ? meta.bio : '',
    email,
    fullName:
      typeof meta.full_name === 'string' ? meta.full_name : fallbackName,
    roles: rawRoles,
    userId: user.id,
    username: email || fallbackName,
  };
}

/**
 * Zero-dependency Supabase Auth REST adapter for standalone Operon ID hosting
 * (`account.tuquet.com`). Views never import this module; they use `useKernel()`.
 */
export function createSupabaseAccountAdapter(config: {
  anonKey: string;
  supabaseUrl: string;
}): {
  account: KernelAccountContext;
  getAccessToken: () => null | string;
} {
  const baseUrl = config.supabaseUrl.replace(/\/$/, '');
  const state = reactive<{
    inRecovery: boolean;
    session: null | SupabaseSession;
  }>({
    inRecovery: false,
    session: readStoredSession(),
  });

  if (globalThis.window !== undefined && window.location.hash) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token') || '';
    const type = params.get('type');
    if (accessToken) {
      state.session = {
        accessToken,
        refreshToken,
        user: { email: '', id: 'recovering' },
      };
      state.inRecovery = type === 'recovery';
      writeStoredSession(state.session);
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }

  async function authRequest<T>(
    path: string,
    init: RequestInit & { useToken?: boolean } = {},
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('apikey', config.anonKey);
    headers.set('Content-Type', 'application/json');
    if (init.useToken && state.session?.accessToken) {
      headers.set('Authorization', `Bearer ${state.session.accessToken}`);
    }
    const res = await fetch(`${baseUrl}/auth/v1${path}`, {
      ...init,
      headers,
    });
    const text = await res.text();
    let data: SupabaseAuthResponse = {};
    if (text) {
      try {
        data = JSON.parse(text) as SupabaseAuthResponse;
      } catch {
        data = { message: text.slice(0, 200) };
      }
    }
    if (!res.ok) {
      const msg =
        data.error_description ||
        data.msg ||
        data.message ||
        `Auth request failed (${res.status})`;
      throw new Error(msg);
    }
    return data as T;
  }

  function applySession(data: SupabaseAuthResponse) {
    if (!data.access_token || !data.user?.id) {
      return;
    }
    state.session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || '',
      user: data.user,
    };
    state.inRecovery = false;
    writeStoredSession(state.session);
  }

  const account: KernelAccountContext = {
    capabilities: reactive({
      authForms: true,
      get inRecovery() {
        return state.inRecovery;
      },
      passwordChange: true,
      passwordReset: true,
      profileEdit: true,
    }),
    get isAuthenticated() {
      return Boolean(state.session?.accessToken);
    },
    async changePassword(newPassword: string) {
      const updated = await authRequest<SupabaseSession['user']>('/user', {
        body: JSON.stringify({ password: newPassword }),
        method: 'PUT',
        useToken: true,
      });
      if (state.session) {
        state.session = { ...state.session, user: updated };
        writeStoredSession(state.session);
      }
      state.inRecovery = false;
    },
    async getProfile() {
      if (!state.session?.accessToken) {
        throw new Error('Not authenticated');
      }
      const user = await authRequest<SupabaseSession['user']>('/user', {
        method: 'GET',
        useToken: true,
      });
      state.session = { ...state.session, user };
      writeStoredSession(state.session);
      return mapUserToProfile(user);
    },
    async requestPasswordReset(email: string, redirectTo?: string) {
      const target =
        redirectTo ||
        (globalThis.window === undefined
          ? undefined
          : `${window.location.origin}${window.location.pathname}`);
      const query = target ? `?redirect_to=${encodeURIComponent(target)}` : '';
      await authRequest(`/recover${query}`, {
        body: JSON.stringify({ email }),
        method: 'POST',
      });
    },
    async signIn(email: string, password: string) {
      const data = await authRequest<SupabaseAuthResponse>(
        '/token?grant_type=password',
        {
          body: JSON.stringify({ email, password }),
          method: 'POST',
        },
      );
      applySession(data);
    },
    async signOut() {
      try {
        if (state.session?.accessToken) {
          await authRequest('/logout', { method: 'POST', useToken: true });
        }
      } finally {
        state.session = null;
        state.inRecovery = false;
        writeStoredSession(null);
      }
    },
    async signUp(email: string, password: string, redirectTo?: string) {
      const data = await authRequest<SupabaseAuthResponse>('/signup', {
        body: JSON.stringify({
          email,
          options: redirectTo ? { email_redirect_to: redirectTo } : undefined,
          password,
        }),
        method: 'POST',
      });
      applySession(data);
    },
    async updateProfile(input: UpdateKernelAccountProfileInput) {
      const updated = await authRequest<SupabaseSession['user']>('/user', {
        body: JSON.stringify({
          data: {
            ...(input.avatarUrl === undefined
              ? {}
              : { avatar_url: input.avatarUrl }),
            ...(input.bio === undefined ? {} : { bio: input.bio }),
            ...(input.fullName === undefined
              ? {}
              : { full_name: input.fullName }),
          },
        }),
        method: 'PUT',
        useToken: true,
      });
      if (state.session) {
        state.session = { ...state.session, user: updated };
        writeStoredSession(state.session);
      }
    },
  };

  return {
    account,
    getAccessToken: () => state.session?.accessToken || null,
  };
}
