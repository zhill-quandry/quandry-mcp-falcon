/**
 * Alert tools for CrowdStrike Falcon.
 */

import { z } from "zod";
import { queryAlerts, getAlerts, aggregateAlerts } from "../falcon/client.js";
import type { ToolResponse, SearchResult, AggregateBody } from "../types.js";

// ============================================================================
// Search Alerts
// ============================================================================

/**
 * Input schema for falcon_search_alerts.
 */
export const searchAlertsSchema = z.object({
    filter: z
        .string()
        .optional()
        .describe("FQL filter expression for alerts"),
    sort: z
        .string()
        .optional()
        .describe("Sort expression (e.g., 'created_timestamp|desc')"),
    limit: z
        .number()
        .int()
        .min(1)
        .max(500)
        .default(50)
        .describe("Maximum number of alert IDs to return (1-500)"),
    offset: z
        .number()
        .int()
        .min(0)
        .default(0)
        .describe("Starting position for pagination"),
}).strict();

export type SearchAlertsInput = z.infer<typeof searchAlertsSchema>;

/**
 * Search for alert IDs matching the given criteria.
 */
export async function searchAlerts(input: SearchAlertsInput): Promise<ToolResponse<SearchResult>> {
    const response = await queryAlerts({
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
// Get Alerts (Multiple)
// ============================================================================

/**
 * Input schema for falcon_get_alerts.
 */
export const getAlertsSchema = z.object({
    ids: z
        .array(z.string())
        .min(1)
        .max(100)
        .describe("Alert IDs to retrieve (1-100)"),
}).strict();

export type GetAlertsInput = z.infer<typeof getAlertsSchema>;

/**
 * Get alert details by IDs.
 */
export async function getAlertsById(input: GetAlertsInput): Promise<ToolResponse<unknown[]>> {
    const response = await getAlerts(input.ids);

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
// Get Alert (Single)
// ============================================================================

/**
 * Input schema for falcon_get_alert.
 */
export const getAlertSchema = z.object({
    id: z
        .string()
        .min(1)
        .describe("Alert ID to retrieve"),
}).strict();

export type GetAlertInput = z.infer<typeof getAlertSchema>;

/**
 * Get a single alert by ID.
 */
export async function getAlertById(input: GetAlertInput): Promise<ToolResponse<unknown>> {
    const response = await getAlerts([input.id]);

    if (response.ok && response.data) {
        const alerts = response.data.resources || [];
        if (alerts.length === 0) {
            return {
                ok: false,
                error: {
                    message: `Alert not found: ${input.id}`,
                    http_status: 404,
                    endpoint: "/alerts/entities/alerts/v2",
                },
                meta: response.meta,
            };
        }

        return {
            ok: true,
            data: alerts[0],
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
// Aggregate Alerts
// ============================================================================

/**
 * Input schema for falcon_alert_aggregates.
 * Loosely validated to allow flexible aggregation queries.
 */
export const alertAggregatesSchema = z.object({
    body: z
        .array(
            z.object({
                date_ranges: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
                exclude: z.string().optional(),
                field: z.string().optional(),
                filter: z.string().optional(),
                from: z.number().optional(),
                include: z.string().optional(),
                interval: z.string().optional(),
                max_doc_count: z.number().optional(),
                min_doc_count: z.number().optional(),
                missing: z.string().optional(),
                name: z.string().optional(),
                q: z.string().optional(),
                ranges: z.array(z.object({ from: z.number(), to: z.number() })).optional(),
                size: z.number().optional(),
                sort: z.string().optional(),
                sub_aggregates: z.array(z.any()).optional(),
                time_zone: z.string().optional(),
                type: z.string().optional(),
            }).passthrough()
        )
        .min(1)
        .describe("Array of aggregation specifications"),
}).strict();

export type AlertAggregatesInput = z.infer<typeof alertAggregatesSchema>;

/**
 * Run aggregation query on alerts.
 */
export async function alertAggregatesQuery(input: AlertAggregatesInput): Promise<ToolResponse<unknown>> {
    const response = await aggregateAlerts(input.body as AggregateBody[]);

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
