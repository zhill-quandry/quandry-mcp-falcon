/**
 * CrowdStrike Falcon API client.
 * Provides typed methods for querying and retrieving entities.
 */

import { falconRequest } from "./http.js";
import type {
    FalconQueryResponse,
    FalconEntityResponse,
    SearchResult,
    QueryParams,
    AggregateBody,
} from "../types.js";

// Maximum IDs per entity request
const MAX_IDS_PER_REQUEST = 100;

/**
 * Validate and cap ID array size.
 */
function validateIds(ids: string[], max: number = MAX_IDS_PER_REQUEST): string[] {
    if (ids.length === 0) {
        throw new Error("At least one ID is required");
    }
    if (ids.length > max) {
        throw new Error(`Maximum ${max} IDs allowed per request, got ${ids.length}`);
    }
    return ids;
}

// ============================================================================
// Alerts API (v2)
// ============================================================================

/**
 * Search for alert IDs.
 * GET /alerts/queries/alerts/v2
 */
export async function queryAlerts(params: QueryParams = {}) {
    const { filter, sort, limit = 50, offset = 0 } = params;

    const response = await falconRequest<FalconQueryResponse>("/alerts/queries/alerts/v2", {
        method: "GET",
        params: {
            filter,
            sort,
            limit: Math.min(limit, 500),
            offset,
        },
    });

    if (!response.ok || !response.data) {
        return response;
    }

    const result: SearchResult = {
        ids: response.data.resources || [],
        total: response.data.meta?.pagination?.total,
        offset: response.data.meta?.pagination?.offset,
    };

    // Calculate next offset if there are more results
    if (result.total !== undefined && offset + result.ids.length < result.total) {
        result.next_offset = offset + result.ids.length;
    }

    return {
        ...response,
        data: result,
    };
}

/**
 * Get alert details by IDs.
 * GET /alerts/entities/alerts/v2
 */
export async function getAlerts(ids: string[]) {
    validateIds(ids);

    // Build IDs as repeated query params
    const params: Record<string, string> = {};
    ids.forEach((id, index) => {
        params[`ids[${index}]`] = id;
    });

    return falconRequest<FalconEntityResponse<unknown>>("/alerts/entities/alerts/v2", {
        method: "GET",
        params,
    });
}

/**
 * Aggregate alerts.
 * POST /alerts/aggregates/alerts/v1
 */
export async function aggregateAlerts(body: AggregateBody[]) {
    return falconRequest<FalconEntityResponse<unknown>>("/alerts/aggregates/alerts/v1", {
        method: "POST",
        body,
    });
}

// ============================================================================
// Incidents API
// ============================================================================

/**
 * Search for incident IDs.
 * GET /incidents/queries/incidents/v1
 */
export async function queryIncidents(params: QueryParams = {}) {
    const { filter, sort, limit = 50, offset = 0 } = params;

    const response = await falconRequest<FalconQueryResponse>("/incidents/queries/incidents/v1", {
        method: "GET",
        params: {
            filter,
            sort,
            limit: Math.min(limit, 500),
            offset,
        },
    });

    if (!response.ok || !response.data) {
        return response;
    }

    const result: SearchResult = {
        ids: response.data.resources || [],
        total: response.data.meta?.pagination?.total,
        offset: response.data.meta?.pagination?.offset,
    };

    if (result.total !== undefined && offset + result.ids.length < result.total) {
        result.next_offset = offset + result.ids.length;
    }

    return {
        ...response,
        data: result,
    };
}

/**
 * Get incident details by IDs.
 * GET /incidents/entities/incidents/v1
 */
export async function getIncidents(ids: string[]) {
    validateIds(ids);

    const params: Record<string, string> = {};
    ids.forEach((id, index) => {
        params[`ids[${index}]`] = id;
    });

    return falconRequest<FalconEntityResponse<unknown>>("/incidents/entities/incidents/v1", {
        method: "GET",
        params,
    });
}

/**
 * Get behavior details by IDs.
 * GET /incidents/entities/behaviors/v1
 */
export async function getBehaviors(ids: string[]) {
    validateIds(ids);

    const params: Record<string, string> = {};
    ids.forEach((id, index) => {
        params[`ids[${index}]`] = id;
    });

    return falconRequest<FalconEntityResponse<unknown>>("/incidents/entities/behaviors/v1", {
        method: "GET",
        params,
    });
}

// ============================================================================
// Hosts/Devices API
// ============================================================================

/**
 * Search for host AIDs.
 * GET /devices/queries/devices-scroll/v1
 */
export async function queryHosts(params: { filter?: string; limit?: number; offset?: string } = {}) {
    const { filter, limit = 100, offset } = params;

    const response = await falconRequest<FalconQueryResponse & { meta?: { pagination?: { offset?: string } } }>(
        "/devices/queries/devices-scroll/v1",
        {
            method: "GET",
            params: {
                filter,
                limit: Math.min(limit, 5000),
                offset,
            },
        }
    );

    if (!response.ok || !response.data) {
        return response;
    }

    const result: SearchResult & { next_cursor?: string } = {
        ids: response.data.resources || [],
        total: response.data.meta?.pagination?.total,
    };

    // Scroll endpoint uses cursor-based pagination
    if (response.data.meta?.pagination?.offset) {
        result.next_cursor = String(response.data.meta.pagination.offset);
    }

    return {
        ...response,
        data: result,
    };
}

/**
 * Get host/device details by AIDs.
 * GET /devices/entities/devices/v2
 */
export async function getHosts(aids: string[]) {
    validateIds(aids);

    const params: Record<string, string> = {};
    aids.forEach((aid, index) => {
        params[`ids[${index}]`] = aid;
    });

    return falconRequest<FalconEntityResponse<unknown>>("/devices/entities/devices/v2", {
        method: "GET",
        params,
    });
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Test connection by making a minimal API call.
 */
export async function testConnection() {
    // Use a minimal alerts query to test auth and connectivity
    return queryAlerts({ limit: 1 });
}
