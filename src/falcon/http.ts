/**
 * HTTP request wrapper for CrowdStrike Falcon API.
 * Handles authentication, timeouts, retries, and structured error responses.
 */

import { config, logger } from "../config.js";
import { getToken, clearTokenCache } from "./auth.js";
import { isRetryableStatus, sleep, calculateBackoffDelay, parseRetryAfter } from "../util/retry.js";
import type { FalconErrorInfo, ResponseMeta } from "../types.js";

/**
 * HTTP request options.
 */
export interface FalconRequestOptions {
    method?: "GET" | "POST";
    params?: Record<string, string | number | undefined>;
    body?: unknown;
    retryCount?: number;
}

/**
 * HTTP response wrapper with parsed data.
 */
export interface FalconHttpResponse<T> {
    ok: boolean;
    status: number;
    data?: T;
    error?: FalconErrorInfo;
    meta: ResponseMeta;
}

/**
 * Generate a unique request ID for tracking.
 */
function generateRequestId(): string {
    return `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Build URL with query parameters.
 */
function buildUrl(endpoint: string, params?: Record<string, string | number | undefined>): string {
    const url = new URL(endpoint, config.FALCON_BASE_URL);

    if (params) {
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined && value !== null && value !== "") {
                url.searchParams.append(key, String(value));
            }
        }
    }

    return url.toString();
}

/**
 * Parse error response from Falcon API.
 */
async function parseErrorResponse(
    response: Response,
    endpoint: string
): Promise<FalconErrorInfo> {
    let falconErrors: unknown[] | undefined;
    let message = `HTTP ${response.status}: ${response.statusText}`;

    try {
        const errorBody = await response.json();
        if (errorBody && typeof errorBody === "object") {
            const body = errorBody as Record<string, unknown>;
            if (Array.isArray(body.errors)) {
                falconErrors = body.errors;
                const firstError = body.errors[0] as Record<string, unknown>;
                if (firstError && typeof firstError.message === "string") {
                    message = firstError.message;
                }
            } else if (typeof body.message === "string") {
                message = body.message;
            }
        }
    } catch {
        // Failed to parse JSON, use default message
    }

    return {
        message,
        http_status: response.status,
        falcon_errors: falconErrors,
        endpoint,
    };
}

/**
 * Make an HTTP request to the Falcon API with retry logic.
 */
export async function falconRequest<T>(
    endpoint: string,
    options: FalconRequestOptions = {}
): Promise<FalconHttpResponse<T>> {
    const { method = "GET", params, body, retryCount = 0 } = options;
    const requestId = generateRequestId();
    const startTime = Date.now();
    const url = buildUrl(endpoint, params);

    logger.debug(
        { requestId, method, endpoint, params },
        "Making Falcon API request"
    );

    const makeRequest = async (attempt: number): Promise<FalconHttpResponse<T>> => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), config.FALCON_TIMEOUT_MS);

        try {
            const token = await getToken();

            const headers: Record<string, string> = {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            };

            if (body) {
                headers["Content-Type"] = "application/json";
            }

            const response = await fetch(url, {
                method,
                headers,
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            const elapsedMs = Date.now() - startTime;
            const meta: ResponseMeta = {
                request_id: requestId,
                elapsed_ms: elapsedMs,
                source: "crowdstrike_falcon",
            };

            // Handle auth errors - clear token cache and retry once
            if (response.status === 401 && attempt === 0) {
                logger.warn({ requestId }, "Received 401, clearing token cache and retrying");
                clearTokenCache();
                return makeRequest(attempt + 1);
            }

            // Handle retryable errors with backoff
            if (isRetryableStatus(response.status) && attempt < config.FALCON_MAX_RETRIES) {
                const retryAfter = parseRetryAfter(response.headers.get("Retry-After"));
                const delay = retryAfter ?? calculateBackoffDelay(attempt, {
                    maxRetries: config.FALCON_MAX_RETRIES,
                    baseDelayMs: 1000,
                    maxDelayMs: 30000,
                });

                logger.warn(
                    { requestId, status: response.status, attempt, delay },
                    "Retryable error, backing off"
                );

                await sleep(delay);
                return makeRequest(attempt + 1);
            }

            // Handle error responses
            if (!response.ok) {
                const error = await parseErrorResponse(response, endpoint);
                logger.error(
                    { requestId, status: response.status, error: error.message },
                    "Falcon API request failed"
                );

                return {
                    ok: false,
                    status: response.status,
                    error,
                    meta,
                };
            }

            // Parse successful response
            const data = (await response.json()) as T;

            logger.debug(
                { requestId, status: response.status, elapsedMs },
                "Falcon API request completed"
            );

            return {
                ok: true,
                status: response.status,
                data,
                meta,
            };
        } catch (error) {
            clearTimeout(timeoutId);

            const elapsedMs = Date.now() - startTime;
            const meta: ResponseMeta = {
                request_id: requestId,
                elapsed_ms: elapsedMs,
                source: "crowdstrike_falcon",
            };

            if (error instanceof Error && error.name === "AbortError") {
                logger.error({ requestId, elapsedMs }, "Request timed out");
                return {
                    ok: false,
                    status: 0,
                    error: {
                        message: `Request timed out after ${config.FALCON_TIMEOUT_MS}ms`,
                        endpoint,
                    },
                    meta,
                };
            }

            // Retry on network errors
            if (attempt < config.FALCON_MAX_RETRIES) {
                const delay = calculateBackoffDelay(attempt, {
                    maxRetries: config.FALCON_MAX_RETRIES,
                    baseDelayMs: 1000,
                    maxDelayMs: 30000,
                });

                logger.warn(
                    { requestId, error: error instanceof Error ? error.message : "Unknown", attempt, delay },
                    "Network error, retrying"
                );

                await sleep(delay);
                return makeRequest(attempt + 1);
            }

            logger.error(
                { requestId, error: error instanceof Error ? error.message : "Unknown" },
                "Request failed after retries"
            );

            return {
                ok: false,
                status: 0,
                error: {
                    message: error instanceof Error ? error.message : "Unknown error",
                    endpoint,
                },
                meta,
            };
        }
    };

    return makeRequest(retryCount);
}
