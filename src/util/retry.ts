/**
 * Retry utilities with exponential backoff and jitter.
 */

export interface RetryOptions {
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
}

const DEFAULT_RETRY_OPTIONS: RetryOptions = {
    maxRetries: 3,
    baseDelayMs: 1000,
    maxDelayMs: 30000,
};

/**
 * Calculate delay with exponential backoff and jitter.
 * Uses full jitter strategy for better distribution.
 */
export function calculateBackoffDelay(
    attempt: number,
    options: RetryOptions = DEFAULT_RETRY_OPTIONS
): number {
    const exponentialDelay = options.baseDelayMs * Math.pow(2, attempt);
    const cappedDelay = Math.min(exponentialDelay, options.maxDelayMs);
    // Full jitter: random value between 0 and capped delay
    const jitter = Math.random() * cappedDelay;
    return Math.floor(jitter);
}

/**
 * Check if an HTTP status code is retryable.
 * Retries on 429 (rate limit) and 5xx (server errors).
 */
export function isRetryableStatus(status: number): boolean {
    return status === 429 || (status >= 500 && status < 600);
}

/**
 * Sleep for a specified duration.
 */
export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute an async function with retry logic.
 */
export async function withRetry<T>(
    fn: () => Promise<T>,
    shouldRetry: (error: unknown) => boolean,
    options: Partial<RetryOptions> = {}
): Promise<T> {
    const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };
    let lastError: unknown;

    for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;

            if (attempt >= opts.maxRetries || !shouldRetry(error)) {
                throw error;
            }

            const delay = calculateBackoffDelay(attempt, opts);
            await sleep(delay);
        }
    }

    throw lastError;
}

/**
 * Parse Retry-After header value.
 * Returns delay in milliseconds, or undefined if not parseable.
 */
export function parseRetryAfter(headerValue: string | null): number | undefined {
    if (!headerValue) {
        return undefined;
    }

    // Try parsing as seconds (integer)
    const seconds = parseInt(headerValue, 10);
    if (!isNaN(seconds) && seconds > 0) {
        return seconds * 1000;
    }

    // Try parsing as HTTP date
    const date = Date.parse(headerValue);
    if (!isNaN(date)) {
        const delay = date - Date.now();
        return delay > 0 ? delay : undefined;
    }

    return undefined;
}
