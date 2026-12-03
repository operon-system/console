import type { BasicUserInfo } from '@operon-core/typings';

/** User info */
interface UserInfo extends BasicUserInfo {
  /**
   * Profile biography / introduction
   */
  bio?: string;
  /**
   * User description
   */
  desc: string;
  /**
   * Email address
   */
  email?: string;
  /**
   * Home path
   */
  homePath: string;

  /**
   * accessToken
   */
  token: string;
}

export type { UserInfo };
