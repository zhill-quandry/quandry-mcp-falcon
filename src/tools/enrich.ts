/**
 * Alert enrichment tool for CrowdStrike Falcon.
 * Combines alert details with related host and behavior data.
 */

import { z } from "zod";
import { getAlerts, getHosts, getBehaviors } from "../falcon/client.js";
import { logger } from "../config.js";
import type { ToolResponse, EnrichedAlert, ResponseMeta } from "../types.js";

/**
 * Input schema for falcon_enrich_alert.
 */
export const enrichAlertSchema = z.object({
    alert_id: z
        .string()
        .min(1)
        .describe("Alert ID to enrich with related data"),
}).strict();

export type EnrichAlertInput = z.infer<typeof enrichAlertSchema>;

/**
 * Extract device ID/AID from alert data.
 */
function extractDeviceId(alert: unknown): string | undefined {
    if (typeof alert !== "object" || alert === null) {
        return undefined;
    }

    const alertObj = alert as Record<string, unknown>;

    // Try common field names for device identifier
    const deviceFields = ["device_id", "aid", "agent_id", "host_info.device_id"];

    for (const field of deviceFields) {
        const parts = field.split(".");
        let value: unknown = alertObj;

        for (const part of parts) {
            if (typeof value === "object" && value !== null) {
                value = (value as Record<string, unknown>)[part];
            } else {
                value = undefined;
                break;
            }
        }

        if (typeof value === "string" && value.length > 0) {
            return value;
        }
    }

    return undefined;
}

/**
 * Extract behavior IDs from alert data.
 */
function extractBehaviorIds(alert: unknown): string[] {
    if (typeof alert !== "object" || alert === null) {
        return [];
    }

    const alertObj = alert as Record<string, unknown>;

    // Try common field names for behavior IDs
    const behaviorFields = ["behaviors", "behavior_ids", "composite_id"];

    for (const field of behaviorFields) {
        const value = alertObj[field];

        if (Array.isArray(value)) {
            // Filter to only valid string IDs
            return value.filter((id): id is string => typeof id === "string" && id.length > 0);
        }

        // Handle array of behavior objects
        if (field === "behaviors" && Array.isArray(value)) {
            return value
                .map((b) => (typeof b === "object" && b !== null ? (b as Record<string, unknown>).behavior_id : undefined))
                .filter((id): id is string => typeof id === "string" && id.length > 0);
        }
    }

    return [];
}

/**
 * Enrich an alert with related host and behavior data.
 */
export async function enrichAlert(input: EnrichAlertInput): Promise<ToolResponse<EnrichedAlert>> {
    const startTime = Date.now();
    const requestId = `enrich_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

    logger.debug({ requestId, alertId: input.alert_id }, "Starting alert enrichment");

    // Fetch alert details
    const alertResponse = await getAlerts([input.alert_id]);

    if (!alertResponse.ok || !alertResponse.data) {
        return {
            ok: false,
            error: alertResponse.error!,
            meta: {
                request_id: requestId,
                elapsed_ms: Date.now() - startTime,
                source: "crowdstrike_falcon",
            },
        };
    }

    const alerts = alertResponse.data.resources || [];
    if (alerts.length === 0) {
        return {
            ok: false,
            error: {
                message: `Alert not found: ${input.alert_id}`,
                http_status: 404,
                endpoint: "/alerts/entities/alerts/v2",
            },
            meta: {
                request_id: requestId,
                elapsed_ms: Date.now() - startTime,
                source: "crowdstrike_falcon",
            },
        };
    }

    const alert = alerts[0];
    const enrichedData: EnrichedAlert = { alert };

    // Extract and fetch host details
    const deviceId = extractDeviceId(alert);
    if (deviceId) {
        logger.debug({ requestId, deviceId }, "Fetching host details for enrichment");
        const hostResponse = await getHosts([deviceId]);

        if (hostResponse.ok && hostResponse.data) {
            const hosts = hostResponse.data.resources || [];
            if (hosts.length > 0) {
                enrichedData.host = hosts[0];
            }
        } else {
            logger.warn(
                { requestId, deviceId, error: hostResponse.error?.message },
                "Failed to fetch host details for enrichment"
            );
        }
    }

    // Extract and fetch behavior details
    const behaviorIds = extractBehaviorIds(alert);
    if (behaviorIds.length > 0) {
        logger.debug({ requestId, behaviorCount: behaviorIds.length }, "Fetching behaviors for enrichment");

        // Cap at 100 behaviors per request
        const idsToFetch = behaviorIds.slice(0, 100);
        const behaviorResponse = await getBehaviors(idsToFetch);

        if (behaviorResponse.ok && behaviorResponse.data) {
            enrichedData.behaviors = behaviorResponse.data.resources || [];
        } else {
            logger.warn(
                { requestId, error: behaviorResponse.error?.message },
                "Failed to fetch behaviors for enrichment"
            );
        }
    }

    const meta: ResponseMeta = {
        request_id: requestId,
        elapsed_ms: Date.now() - startTime,
        source: "crowdstrike_falcon",
    };

    logger.debug(
        {
            requestId,
            hasHost: !!enrichedData.host,
            behaviorCount: enrichedData.behaviors?.length || 0,
            elapsedMs: meta.elapsed_ms,
        },
        "Alert enrichment completed"
    );

    return {
        ok: true,
        data: enrichedData,
        meta,
    };
}
