/**
 * Incident and behavior tools for CrowdStrike Falcon.
 */

import { z } from "zod";
import { queryIncidents, getIncidents, getBehaviors } from "../falcon/client.js";
import type { ToolResponse, SearchResult } from "../types.js";

// ============================================================================
// Search Incidents
// ============================================================================

/**
 * Input schema for falcon_search_incidents.
 */
export const searchIncidentsSchema = z.object({
    filter: z
        .string()
        .optional()
        .describe("FQL filter expression for incidents"),
    sort: z
        .string()
        .optional()
        .describe("Sort expression (e.g., 'start|desc')"),
    limit: z
        .number()
        .int()
        .min(1)
        .max(500)
        .default(50)
        .describe("Maximum number of incident IDs to return (1-500)"),
    offset: z
        .number()
        .int()
        .min(0)
        .default(0)
        .describe("Starting position for pagination"),
}).strict();

export type SearchIncidentsInput = z.infer<typeof searchIncidentsSchema>;

/**
 * Search for incident IDs matching the given criteria.
 */
export async function searchIncidents(input: SearchIncidentsInput): Promise<ToolResponse<SearchResult>> {
    const response = await queryIncidents({
        filter: input.filter,
        sort: input.sort,
        limit: input.limit,
        offset: input.offset,
    });

    if (response.ok && response.data) {
        return {
            ok: true,
            data: response.data as SearchResult,
            meta: response.meta,
        };
    }

    return {
        ok: false,
        error: response.error!,
        meta: response.meta,
    };
}

// ============================================================================
// Get Incidents
// ============================================================================

/**
 * Input schema for falcon_get_incidents.
 */
export const getIncidentsSchema = z.object({
    ids: z
        .array(z.string())
        .min(1)
        .max(100)
        .describe("Incident IDs to retrieve (1-100)"),
}).strict();

export type GetIncidentsInput = z.infer<typeof getIncidentsSchema>;

/**
 * Get incident details by IDs.
 */
export async function getIncidentsById(input: GetIncidentsInput): Promise<ToolResponse<unknown[]>> {
    const response = await getIncidents(input.ids);

    if (response.ok && response.data) {
        return {
            ok: true,
            data: response.data.resources || [],
            meta: response.meta,
        };
    }

    return {
        ok: false,
        error: response.error!,
        meta: response.meta,
    };
}

// ============================================================================
// Get Behaviors
// ============================================================================

/**
 * Input schema for falcon_get_behaviors.
 */
export const getBehaviorsSchema = z.object({
    ids: z
        .array(z.string())
        .min(1)
        .max(100)
        .describe("Behavior IDs to retrieve (1-100)"),
}).strict();

export type GetBehaviorsInput = z.infer<typeof getBehaviorsSchema>;

/**
 * Get behavior details by IDs.
 */
export async function getBehaviorsById(input: GetBehaviorsInput): Promise<ToolResponse<unknown[]>> {
    const response = await getBehaviors(input.ids);

    if (response.ok && response.data) {
        return {
            ok: true,
            data: response.data.resources || [],
            meta: response.meta,
        };
    }

    return {
        ok: false,
        error: response.error!,
        meta: response.meta,
    };
}
