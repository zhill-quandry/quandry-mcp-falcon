import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        env: {
            FALCON_BASE_URL: "https://api.crowdstrike.com",
            FALCON_CLIENT_ID: "test_client_id",
            FALCON_CLIENT_SECRET: "test_client_secret",
            FALCON_TIMEOUT_MS: "1000",
            FALCON_MAX_RETRIES: "3",
            LOG_LEVEL: "error"
        },
    },
});
