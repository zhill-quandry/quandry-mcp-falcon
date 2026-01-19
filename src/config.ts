/**
 * Configuration loading and validation.
 */

import { config as dotenvConfig } from "dotenv";
import { z } from "zod";
import pino from "pino";
import { redactConfig } from "./util/redact.js";

// Load .env file
dotenvConfig();

/**
 * Environment variable schema with validation.
 */
const envSchema = z.object({
    FALCON_BASE_URL: z
        .string()
        .url("FALCON_BASE_URL must be a valid URL")
        .transform((url) => url.replace(/\/$/, "")), // Remove trailing slash

    FALCON_CLIENT_ID: z
        .string()
        .min(1, "FALCON_CLIENT_ID is required"),

    FALCON_CLIENT_SECRET: z
        .string()
        .min(1, "FALCON_CLIENT_SECRET is required"),

    FALCON_TIMEOUT_MS: z
        .string()
        .optional()
        .transform((val) => (val ? parseInt(val, 10) : 30000))
        .pipe(z.number().min(1000).max(120000)),

    FALCON_MAX_RETRIES: z
        .string()
        .optional()
        .transform((val) => (val ? parseInt(val, 10) : 3))
        .pipe(z.number().min(0).max(10)),

    LOG_LEVEL: z
        .enum(["trace", "debug", "info", "warn", "error", "fatal"])
        .optional()
        .default("info"),
});

/**
 * Validated configuration type.
 */
export type Config = z.infer<typeof envSchema>;

/**
 * Parse and validate environment variables.
 */
function loadConfig(): Config {
    const result = envSchema.safeParse(process.env);

    if (!result.success) {
        const errors = result.error.errors
            .map((e) => `  - ${e.path.join(".")}: ${e.message}`)
            .join("\n");
        throw new Error(`Configuration validation failed:\n${errors}`);
    }

    return result.data;
}

/**
 * Validated configuration object.
 */
export const config = loadConfig();

/**
 * Create a configured pino logger with secret redaction.
 */
export const logger = pino({
    level: config.LOG_LEVEL,
    redact: redactConfig,
    transport:
        process.env.NODE_ENV !== "production"
            ? {
                target: "pino/file",
                options: { destination: 2 }, // stderr
            }
            : undefined,
});
