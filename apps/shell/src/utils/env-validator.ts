/**
 * Environment Validator for Local-First Phase 1 Console
 */

export interface EnvValidationResult {
  errors: string[];
  warnings: string[];
}

export function validateEnvironment(): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const gatewayPort = import.meta.env.VITE_GATEWAY_PORT?.trim();
  if (gatewayPort) {
    const parsed = Number(gatewayPort);
    if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65_535) {
      errors.push(
        `VITE_GATEWAY_PORT must be a valid port between 1024 and 65535. Received: "${gatewayPort}"`,
      );
    }
  }

  const gatewayUrl = import.meta.env.VITE_GATEWAY_URL?.trim();
  if (gatewayUrl && !/^https?:\/\//i.test(gatewayUrl)) {
    errors.push(
      `VITE_GATEWAY_URL must be a valid HTTP/HTTPS URL. Received: "${gatewayUrl}"`,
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
