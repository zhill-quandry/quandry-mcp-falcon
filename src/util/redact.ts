/**
 * Secret redaction configuration for pino logger.
 * Ensures sensitive values are never logged.
 */

/**
 * Paths to redact in log output.
 * These paths will have their values replaced with "[REDACTED]".
 */
export const REDACT_PATHS: string[] = [
    "client_secret",
    "clientSecret",
    "access_token",
    "accessToken",
    "authorization",
    "Authorization",
    "headers.authorization",
    "headers.Authorization",
    "req.headers.authorization",
    "req.headers.Authorization",
    "body.client_secret",
    "body.access_token",
    "config.clientSecret",
    "token",
    "password",
    "secret",
];

/**
 * Pino redaction configuration object.
 */
export const redactConfig = {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
};

/**
 * Manually redact a string value for safe logging.
 * Used when constructing log messages that might contain secrets.
 */
export function redactString(value: string, visibleChars: number = 4): string {
    if (value.length <= visibleChars) {
        return "[REDACTED]";
    }
    return value.substring(0, visibleChars) + "..." + "[REDACTED]";
}

/**
 * Redact Authorization header value for logging.
 */
export function redactAuthHeader(header: string): string {
    if (header.toLowerCase().startsWith("bearer ")) {
        return "Bearer [REDACTED]";
    }
    return "[REDACTED]";
}
