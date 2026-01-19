/**
 * Host/device tools for CrowdStrike Falcon.
 */

import { z } from "zod";
import { queryHosts, getHosts } from "../falcon/client.js";
import type { ToolResponse, SearchResult } from "../types.js";

// ============================================================================
// Search Hosts
// ============================================================================

/**
 * Input schema for falcon_search_hosts.
 */
export const searchHostsSchema = z.object({
    filter: z
        .string()
        .optional()
        .describe("FQL filter expression for hosts"),
    limit: z
        .number()
        .int()
        .min(1)
        .max(5000)
        .default(100)
        .describe("Maximum number of host AIDs to return (1-5000)"),
    offset: z
        .string()
        .optional()
        .describe("Pagination cursor from previous response"),
}).strict();

export type SearchHostsInput = z.infer<typeof searchHostsSchema>;

/**
 * Search hosts response with cursor.
 */
export interface HostSearchResult extends SearchResult {
    next_cursor?: string;
}

/**
 * Search for host AIDs matching the given criteria.
 */
export async function searchHosts(input: SearchHostsInput): Promise<ToolResponse<HostSearchResult>> {
    const response = await queryHosts({
        filter: input.filter,
        limit: input.limit,
        offset: input.offset,
    });

    if (response.ok && response.data) {
        return {
            ok: true,
            data: response.data as HostSearchResult,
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
// Get Hosts
// ============================================================================

/**
 * Input schema for falcon_get_hosts.
 */
export const getHostsSchema = z.object({
    aids: z
        .array(z.string())
        .min(1)
        .max(100)
        .describe("Host AIDs to retrieve (1-100)"),
}).strict();

export type GetHostsInput = z.infer<typeof getHostsSchema>;

/**
 * Get host/device details by AIDs.
 */
export async function getHostsById(input: GetHostsInput): Promise<ToolResponse<unknown[]>> {
    const response = await getHosts(input.aids);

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
