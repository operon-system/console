export type ErrorScope =
  | 'action'
  | 'ai'
  | 'auth'
  | 'cloud'
  | 'daemon'
  | 'desktop';

export interface KernelApiErrorContext {
  cause?: unknown;
  code?: string;
  details?: unknown;
  endpoint?: string;
  method?: string;
  scope?: ErrorScope;
  silent?: boolean;
}

export type ActionResult<T> =
  | { data: T; error?: never; ok: true }
  | { data?: never; error: Error; ok: false };

/** HTTP / transport error shared by host implementations and standalone clients. */
export class KernelApiError extends Error {
  readonly code?: string;
  readonly details?: unknown;
  readonly endpoint?: string;
  readonly method?: string;
  readonly scope?: ErrorScope;
  readonly silent?: boolean;

  constructor(
    message: string,
    public readonly status: number,
    context?: KernelApiErrorContext,
  ) {
    super(
      message,
      context?.cause === undefined ? undefined : { cause: context.cause },
    );
    this.name = 'KernelApiError';
    this.code = context?.code;
    this.details = context?.details;
    this.endpoint = context?.endpoint;
    this.method = context?.method;
    this.scope = context?.scope;
    this.silent = context?.silent;
  }
}
