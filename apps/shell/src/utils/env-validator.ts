/**
 * Environment Validator for Offline-First Phase 1 Console
 */

export interface EnvValidationResult {
  errors: string[];
  warnings: string[];
}

export function validateEnvironment(): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const daemonPort = import.meta.env.VITE_DAEMON_PORT?.trim();
  if (daemonPort) {
    const parsed = Number(daemonPort);
    if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65_535) {
      errors.push(
        `VITE_DAEMON_PORT must be a valid port between 1024 and 65535. Received: "${daemonPort}"`,
      );
    }
  }

  const daemonUrl = import.meta.env.VITE_DAEMON_URL?.trim();
  if (daemonUrl && !/^https?:\/\//i.test(daemonUrl)) {
    errors.push(
      `VITE_DAEMON_URL must be a valid HTTP/HTTPS URL. Received: "${daemonUrl}"`,
    );
  }

  return { errors, warnings };
}

export function assertValidEnvironment(): void {
  const { errors, warnings } = validateEnvironment();

  for (const warning of warnings) {
    console.warn(`[Env Warning] ${warning}`);
  }

  if (errors.length > 0) {
    const formattedErrors = errors.map((err) => `  - ${err}`).join('\n');
    const message = `[FATAL] Environment validation failed. Halting application bootstrap:\n${formattedErrors}\nPlease review your .env or .env.local file. See .env.example for details.`;
    console.error(message);
    throw new Error(message);
  }
}
