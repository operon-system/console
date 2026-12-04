interface NotificationItem {
  actionLabel?: string;
  avatar: string;
  date: string;
  id: number | string;
  isRead?: boolean;
  /**
   * Navigation target URL: route path or full URL
   * @example '/dashboard' or 'https://example.com'
   */
  link?: string;
  message: string;
  query?: Record<string, any>;
  severity?: 'error' | 'info' | 'success' | 'warning' | string;
  source?: string;
  state?: Record<string, any>;
  title: string;
  /** Business payload */
  [key: string]: any;
}

export type { NotificationItem };
