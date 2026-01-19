/**
 * OAuth2 token management for CrowdStrike Falcon API.
 * Implements token caching with early refresh (60 seconds before expiry).
 */

import { config, logger } from "../config.js";
import type { TokenCache, FalconTokenResponse } from "../types.js";

/**
 * Cached token storage.
 */
let tokenCache: TokenCache | null = null;

/**
 * Early refresh buffer in milliseconds.
 * Token will be refreshed 60 seconds before actual expiry.
 */
const EARLY_REFRESH_MS = 60 * 1000;

/**
 * Check if the cached token is still valid.
 */
function isTokenValid(): boolean {
    if (!tokenCache) {
        return false;
    }
    // Check if token expires within the early refresh window
    return tokenCache.expires_at > Date.now() + EARLY_REFRESH_MS;
}

/**
 * Fetch a new OAuth2 access token from CrowdStrike Falcon.
 */
async function fetchToken(): Promise<TokenCache> {
    const tokenUrl = `${config.FALCON_BASE_URL}/oauth2/token`;

    logger.debug({ url: tokenUrl }, "Fetching new OAuth2 token");

    const body = new URLSearchParams({
        client_id: config.FALCON_CLIENT_ID,
        client_secret: config.FALCON_CLIENT_SECRET,
        grant_type: "client_credentials",
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.FALCON_TIMEOUT_MS);

    try {
        const response = await fetch(tokenUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json",
            },
            body: body.toString(),
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            const errorText = await response.text().catch(() => "Unknown error");
            logger.error(
                { status: response.status, statusText: response.statusText },
                "OAuth2 token request failed"
            );
            throw new Error(
                `OAuth2 token request failed: ${response.status} ${response.statusText} - ${errorText}`
            );
        }

        const data = (await response.json()) as FalconTokenResponse;

        if (!data.access_token || !data.expires_in) {
            throw new Error("Invalid token response: missing access_token or expires_in");
        }

        const cache: TokenCache = {
            access_token: data.access_token,
            expires_at: Date.now() + data.expires_in * 1000,
        };

        logger.info(
            { expires_in_seconds: data.expires_in },
            "OAuth2 token acquired successfully"
        );

        return cache;
    } catch (error) {
        clearTimeout(timeoutId);

        if (error instanceof Error && error.name === "AbortError") {
            throw new Error(`OAuth2 token request timed out after ${config.FALCON_TIMEOUT_MS}ms`);
        }

        throw error;
    }
}

/**
 * Get a valid access token, using cache when possible.
 * Automatically refreshes expired or soon-to-expire tokens.
 */
export async function getToken(): Promise<string> {
    if (isTokenValid() && tokenCache) {
        logger.debug("Using cached OAuth2 token");
        return tokenCache.access_token;
    }

    logger.debug("Token expired or missing, fetching new token");
    tokenCache = await fetchToken();
    return tokenCache.access_token;
}

/**
 * Clear the cached token.
 * Useful for forcing a token refresh on auth errors.
 */
export function clearTokenCache(): void {
    logger.debug("Clearing OAuth2 token cache");
    tokenCache = null;
}

/**
 * Check if a token is currently cached (for testing/validation).
 */
export function hasTokenCached(): boolean {
    return tokenCache !== null && isTokenValid();
}
