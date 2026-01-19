/**
 * Connection validation tool.
 */

import { z } from "zod";
import { testConnection } from "../falcon/client.js";
import type { ToolResponse } from "../types.js";

/**
 * Input schema for falcon_validate_connection.
 */
export const validateConnectionSchema = z.object({}).strict();

export type ValidateConnectionInput = z.infer<typeof validateConnectionSchema>;

/**
 * Validate connection response data.
 */
export interface ValidateConnectionData {
    connected: boolean;
    message: string;
}

/**
 * Validate connection to CrowdStrike Falcon API.
 * Tests authentication and basic API access.
 */
export async function validateConnection(): Promise<ToolResponse<ValidateConnectionData>> {
    const response = await testConnection();

    if (response.ok) {
        return {
            ok: true,
            data: {
                connected: true,
                message: "Successfully connected to CrowdStrike Falcon API",
            },
            meta: response.meta,
        };
    }

    return {
        ok: false,
        error: response.error!,
        meta: response.meta,
    };
}
