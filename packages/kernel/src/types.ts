export interface KernelAuthContext {
  accessToken: null | string;
  /** Active user ID or 'local-operator' */
  userId: null | string;
  /** Active workspace organization ID */
  workspaceId: null | string;
  /** User role identifiers, e.g. ['local_operator'] */
  roles: string[];
  /** True if the user has platform superadmin privileges */
  isSuperadmin: boolean;
  /** Display username or nickname */
  username?: string;
}

/** Public local gateway request options. */
export interface GatewayFetchOptions extends RequestInit {
  silent?: boolean;
}

export interface KernelApiContext {
  /** Client for invoking device-local CLI gateway (opn) on port 8765 */
  localGatewayFetch: <T = unknown>(
    endpoint: string,
    options?: GatewayFetchOptions,
  ) => Promise<T>;
  /** Base URL / port of local gateway (default: 8765) */
  gatewayPort: number;
  /** Optional explicit gateway origin URL (e.g. https://pc.ts.net) for multi-node standalone clients */
  gatewayBaseUrl?: string;
}

export type NotificationPlatform = 'pwa' | 'tauri' | 'web';

export type NotificationPermissionState =
  | 'default'
  | 'denied'
  | 'granted'
  | 'unsupported';

export type NotificationSeverity = 'error' | 'info' | 'success' | 'warning';

export type NotificationChannel = 'in-app' | 'native' | 'toast';

export interface NotificationPayload {
  /** Optional unique ID (auto-generated when omitted) */
  id?: string;
  /** Notification title */
  title: string;
  /** Optional CTA button label rendered inside the notification bell popover */
  actionLabel?: string;
  /** Detailed notification message */
  body?: string;
  /** Visual severity level for toast & in-app indicator */
  severity?: NotificationSeverity;
  /** Avatar or icon URL */
  icon?: string;
  /** Badge icon URL (used by PWA Service Worker notifications) */
  badge?: string;
  /** Deduplication tag for native Web/PWA notifications */
  tag?: string;
  /** Target route path or external URL when clicked */
  link?: string;
  /** Optional route query params */
  query?: Record<string, unknown>;
  /** Optional route state */
  state?: Record<string, unknown>;
  /** Suppress sound/vibration on native notifications */
  silent?: boolean;
  /**
   * Delivery channels. Defaults to `['in-app', 'toast']`.
   * Include `'native'` to also dispatch an OS/Browser/PWA notification.
   */
  channels?: NotificationChannel[];
}

export interface NativeNotificationOptions {
  badge?: string;
  body?: string;
  data?: Record<string, unknown>;
  icon?: string;
  link?: string;
  onClick?: () => void;
  silent?: boolean;
  tag?: string;
  title: string;
}

export interface NotificationDriver {
  readonly platform: NotificationPlatform;
  getPermission: () => Promise<NotificationPermissionState>;
  isSupported: () => boolean | Promise<boolean>;
  requestPermission: () => Promise<NotificationPermissionState>;
  send: (options: NativeNotificationOptions) => Promise<boolean>;
}

export interface KernelNotificationContext {
  /** Active runtime notification platform ('web' | 'pwa' | 'tauri') */
  readonly platform: NotificationPlatform;
  /** Push a notification across configured channels (in-app, toast, native) */
  push: (payload: NotificationPayload) => Promise<void>;
  /** Query current native notification permission state */
  getPermission: () => Promise<NotificationPermissionState>;
  /** Request native notification permission from the user */
  requestPermission: () => Promise<NotificationPermissionState>;
}

export interface KernelWorkspaceRecord {
  avatarUrl: null | string;
  createdAt: string;
  createdBy: null | string;
  id: string;
  isDefault?: boolean;
  metadata?: Record<string, unknown>;
  name: string;
  slug: string;
  status: 'active' | 'archived' | 'suspended';
  updatedAt: string;
}

export interface CreateKernelWorkspaceInput {
  name: string;
  slug: string;
}

export interface UpdateKernelWorkspacePatch {
  name?: string;
  slug?: string;
  status?: 'active' | 'archived' | 'suspended';
}

export interface KernelWorkspaceContext {
  /** Active workspace UUID */
  activeId: string;
  /** Active workspace URL-safe slug */
  activeSlug: null | string;
  /** Active workspace display name */
  activeName: null | string;
  /** All accessible workspaces for the active session */
  items: KernelWorkspaceRecord[];
  /** True while workspaces are being loaded or mutated */
  isLoading: boolean;
  /** Refresh workspace list from local store */
  refresh?: (force?: boolean) => Promise<KernelWorkspaceRecord[]>;
  /** Switch the host shell's active workspace */
  switchWorkspace?: (id: string) => void;
  /** Create a new local workspace */
  createWorkspace?: (
    input: CreateKernelWorkspaceInput,
  ) => Promise<KernelWorkspaceRecord>;
  /** Update workspace name, slug, or status */
  updateWorkspace?: (
    id: string,
    patch: UpdateKernelWorkspacePatch,
  ) => Promise<KernelWorkspaceRecord>;
  /** Delete a custom workspace */
  deleteWorkspace?: (id: string) => Promise<void>;
}

export interface KernelAccountProfile {
  avatarUrl: string;
  bio: string;
  email: string;
  fullName: string;
  roles: string[];
  userId: string;
  username: string;
}

export interface UpdateKernelAccountProfileInput {
  avatarUrl?: string;
  bio?: string;
  fullName?: string;
}

export interface KernelAccountCapabilities {
  /** Can sign in, sign up, and sign out directly (standalone Operon ID mode). */
  authForms: boolean;
  /** True when the session entered password-recovery mode from an email link. */
  inRecovery?: boolean;
  /** Optional external URL to the hosted Operon ID Account Center. */
  manageUrl?: string;
  /** Can change password while signed in or recovering an account. */
  passwordChange: boolean;
  /** Can send a password reset link by email. */
  passwordReset: boolean;
  /** Can edit profile fields (full name, avatar URL, bio). */
  profileEdit: boolean;
}

export interface KernelAccountContext {
  readonly capabilities: Readonly<KernelAccountCapabilities>;
  readonly isAuthenticated: boolean;
  changePassword?: (newPassword: string) => Promise<void>;
  getProfile: () => Promise<KernelAccountProfile>;
  requestPasswordReset?: (email: string, redirectTo?: string) => Promise<void>;
  signIn?: (email: string, password: string) => Promise<void>;
  signOut?: () => Promise<void>;
  signUp?: (
    email: string,
    password: string,
    redirectTo?: string,
  ) => Promise<void>;
  updateProfile: (input: UpdateKernelAccountProfileInput) => Promise<void>;
}

export interface KernelEventContext {
  /** Push global notification toast */
  notify: (
    type: 'error' | 'info' | 'success' | 'warning',
    message: string,
  ) => void;
  /** Navigate across routes */
  navigate: (path: string) => void;
}

export interface KernelContext {
  account?: Readonly<KernelAccountContext>;
  auth: Readonly<KernelAuthContext>;
  api: Readonly<KernelApiContext>;
  events: Readonly<KernelEventContext>;
  notifications: Readonly<KernelNotificationContext>;
  /** True when mounted standalone on its own domain rather than embedded inside Workbench. */
  standalone?: boolean;
  workspace: Readonly<KernelWorkspaceContext>;
}
