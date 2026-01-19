import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import nock from "nock";
import { getToken, clearTokenCache } from "../src/falcon/auth.js";
import { config } from "../src/config.js";

describe("Falcon Auth", () => {
    const tokenUrl = new URL("/oauth2/token", config.FALCON_BASE_URL).toString();

    beforeEach(() => {
        clearTokenCache();
        nock.cleanAll();
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it("should fetch a new token when cache is empty", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .post("/oauth2/token")
            .reply(200, {
                access_token: "test_token_123",
                token_type: "bearer",
                expires_in: 1799,
            });

        const token = await getToken();

        expect(token).toBe("test_token_123");
        scope.done();
    });

    it("should cache the token and reuse it", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .post("/oauth2/token")
            .times(1) // Should only be called once
            .reply(200, {
                access_token: "cached_token_456",
                token_type: "bearer",
                expires_in: 3600,
            });

        const token1 = await getToken();
        const token2 = await getToken();

        expect(token1).toBe("cached_token_456");
        expect(token2).toBe("cached_token_456");
        scope.done();
    });

    it("should refresh token when expired (or close to expiry)", async () => {
        // First token expires in 30 seconds (within early refresh window of 60s)
        const scope1 = nock(config.FALCON_BASE_URL)
            .post("/oauth2/token")
            .reply(200, {
                access_token: "expiring_token",
                token_type: "bearer",
                expires_in: 30,
            });

        await getToken();

        // Second request should trigger a new fetch
        const scope2 = nock(config.FALCON_BASE_URL)
            .post("/oauth2/token")
            .reply(200, {
                access_token: "fresh_token",
                token_type: "bearer",
                expires_in: 3600,
            });

        // Force strict cache check order by clearing cache manually for this specific test case flow if needed
        // But our logic should handle it automatically.
        // However, since we just called getToken() and it got a 30s expiry,
        // the next call IMMEDIATELY after might still use it if we are super fast? 
        // Wait, 30s < 60s buffer, so it should be considered invalid immediately.

        const token2 = await getToken();

        expect(token2).toBe("fresh_token");
        scope1.done();
        scope2.done();
    });

    it("should throw error on failed auth", async () => {
        nock(config.FALCON_BASE_URL)
            .post("/oauth2/token")
            .reply(401, {
                error: "invalid_client",
                error_description: "Client authentication failed",
            });

        await expect(getToken()).rejects.toThrow(/OAuth2 token request failed/);
    });
});
