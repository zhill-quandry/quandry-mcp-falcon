import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import nock from "nock";
import { falconRequest } from "../src/falcon/http.js";
import { config } from "../src/config.js";
import { clearTokenCache } from "../src/falcon/auth.js";

describe("Falcon HTTP", () => {
    beforeEach(() => {
        clearTokenCache();
        nock.cleanAll();
        // Mock auth token for all requests
        nock(config.FALCON_BASE_URL)
            .persist()
            .post("/oauth2/token")
            .reply(200, {
                access_token: "mock_token",
                token_type: "bearer",
                expires_in: 3600,
            });
    });

    afterEach(() => {
        nock.cleanAll();
    });

    it("should make a successful GET request", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .get("/alerts/queries/alerts/v2")
            .matchHeader("Authorization", "Bearer mock_token")
            .reply(200, {
                resources: ["id1", "id2"],
                meta: { pagination: { total: 2 } },
            });

        const response = await falconRequest<any>("/alerts/queries/alerts/v2");

        expect(response.ok).toBe(true);
        expect(response.data.resources).toEqual(["id1", "id2"]);
        scope.done();
    });

    it("should retry on 429 Too Many Requests", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .get("/alerts/entities/alerts/v2")
            .reply(429, { errors: [{ message: "Rate limit exceeded" }] }, { "Retry-After": "1" }) // 1 second
            .get("/alerts/entities/alerts/v2")
            .reply(200, { resources: [] });

        const startTime = Date.now();
        const response = await falconRequest<any>("/alerts/entities/alerts/v2");
        const duration = Date.now() - startTime;

        expect(response.ok).toBe(true);
        // Should have waited at least 1000ms
        expect(duration).toBeGreaterThanOrEqual(900); // Allow some buffer
        scope.done();
    }, 10000); // Increase test timeout

    it("should retry on 5xx Server Error", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .get("/incidents/queries/incidents/v1")
            .reply(503, "Service Unavailable")
            .get("/incidents/queries/incidents/v1")
            .reply(200, { resources: [] });

        const response = await falconRequest<any>("/incidents/queries/incidents/v1", {
            // limit retry delay for test speed
            retryCount: 0 // logic inside handles this
        });

        expect(response.ok).toBe(true);
        scope.done();
    });

    it("should handle 401 Unauthorized by refreshing token", async () => {
        // First request fails with 401
        // Second request succeeds
        const scope = nock(config.FALCON_BASE_URL)
            .get("/devices/queries/devices/v1")
            .reply(401, { errors: [{ message: "Unauthorized" }] })
            .get("/devices/queries/devices/v1")
            .reply(200, { resources: [] });

        // Note: The auth mock in beforeEach is persistent, so it will serve the token for the retry

        const response = await falconRequest<any>("/devices/queries/devices/v1");

        expect(response.ok).toBe(true);
        scope.done();
    });

    it("should return structured error on non-retryable failure", async () => {
        const scope = nock(config.FALCON_BASE_URL)
            .get("/alerts/entities/alerts/v2")
            .reply(400, {
                errors: [{ message: "Invalid filter expression" }],
            });

        const response = await falconRequest<any>("/alerts/entities/alerts/v2");

        expect(response.ok).toBe(false);
        expect(response.status).toBe(400);
        expect(response.error?.message).toBe("Invalid filter expression");
        scope.done();
    });
});
