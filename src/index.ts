/**
 * CrowdStrike Falcon MCP Server entry point.
 * Exposes read-only investigation tools via stdio transport.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "./util/zod-to-json.js";
import { logger } from "./config.js";

// Import tool implementations
import {
    validateConnectionSchema,
    validateConnection,
} from "./tools/validate.js";
import {
    searchAlertsSchema,
    searchAlerts,
    getAlertsSchema,
    getAlertsById,
    getAlertSchema,
    getAlertById,
    alertAggregatesSchema,
    alertAggregatesQuery,
} from "./tools/alerts.js";
import {
    searchIncidentsSchema,
    searchIncidents,
    getIncidentsSchema,
    getIncidentsById,
    getBehaviorsSchema,
    getBehaviorsById,
} from "./tools/incidents.js";
import {
    searchHostsSchema,
    searchHosts,
    getHostsSchema,
    getHostsById,
} from "./tools/hosts.js";
import {
    enrichAlertSchema,
    enrichAlert,
} from "./tools/enrich.js";

/**
 * Tool definition with schema and handler.
 */
interface ToolDefinition {
    name: string;
    description: string;
    schema: z.ZodObject<z.ZodRawShape>;
    handler: (input: unknown) => Promise<unknown>;
}

/**
 * All available tools.
 */
const tools: ToolDefinition[] = [
    {
        name: "falcon_validate_connection",
        description:
            "Validate connection to CrowdStrike Falcon API. Tests authentication and basic API access.",
        schema: validateConnectionSchema,
        handler: async () => validateConnection(),
    },
    {
        name: "falcon_search_alerts",
        description:
            "Search for alert IDs matching filter criteria. Returns alert IDs with pagination metadata.",
        schema: searchAlertsSchema,
        handler: async (input) => searchAlerts(searchAlertsSchema.parse(input)),
    },
    {
        name: "falcon_get_alerts",
        description:
            "Get detailed information for multiple alerts by their IDs. Maximum 100 IDs per request.",
        schema: getAlertsSchema,
        handler: async (input) => getAlertsById(getAlertsSchema.parse(input)),
    },
    {
        name: "falcon_get_alert",
        description: "Get detailed information for a single alert by its ID.",
        schema: getAlertSchema,
        handler: async (input) => getAlertById(getAlertSchema.parse(input)),
    },
    {
        name: "falcon_alert_aggregates",
        description:
            "Run aggregation queries on alerts for investigation analytics. Supports grouping, counting, and statistical analysis.",
        schema: alertAggregatesSchema,
        handler: async (input) =>
            alertAggregatesQuery(alertAggregatesSchema.parse(input)),
    },
    {
        name: "falcon_search_incidents",
        description:
            "Search for incident IDs matching filter criteria. Returns incident IDs with pagination metadata.",
        schema: searchIncidentsSchema,
        handler: async (input) =>
            searchIncidents(searchIncidentsSchema.parse(input)),
    },
    {
        name: "falcon_get_incidents",
        description:
            "Get detailed information for multiple incidents by their IDs. Maximum 100 IDs per request.",
        schema: getIncidentsSchema,
        handler: async (input) =>
            getIncidentsById(getIncidentsSchema.parse(input)),
    },
    {
        name: "falcon_get_behaviors",
        description:
            "Get detailed behavior information by behavior IDs. Behaviors are the individual detections within incidents. Maximum 100 IDs per request.",
        schema: getBehaviorsSchema,
        handler: async (input) =>
            getBehaviorsById(getBehaviorsSchema.parse(input)),
    },
    {
        name: "falcon_search_hosts",
        description:
            "Search for host AIDs (Agent IDs) matching filter criteria. Uses scroll-based pagination for large result sets.",
        schema: searchHostsSchema,
        handler: async (input) => searchHosts(searchHostsSchema.parse(input)),
    },
    {
        name: "falcon_get_hosts",
        description:
            "Get detailed host/device information by AIDs (Agent IDs). Maximum 100 AIDs per request.",
        schema: getHostsSchema,
        handler: async (input) => getHostsById(getHostsSchema.parse(input)),
    },
    {
        name: "falcon_enrich_alert",
        description:
            "Enrich an alert with related host and behavior data. Fetches alert details, associated host information, and behavior details in a single combined response for investigation.",
        schema: enrichAlertSchema,
        handler: async (input) => enrichAlert(enrichAlertSchema.parse(input)),
    },
];

/**
 * Create and configure the MCP server.
 */
function createServer(): Server {
    const server = new Server(
        {
            name: "crowdstrike-falcon",
            version: "1.0.0",
        },
        {
            capabilities: {
                tools: {},
            },
        }
    );

    // Handle list tools request
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        logger.debug("Listing available tools");

        return {
            tools: tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                inputSchema: zodToJsonSchema(tool.schema),
            })),
        };
    });

    // Handle call tool request
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;

        logger.info({ tool: name }, "Tool invoked");

        const tool = tools.find((t) => t.name === name);
        if (!tool) {
            logger.warn({ tool: name }, "Unknown tool requested");
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            ok: false,
                            error: {
                                message: `Unknown tool: ${name}`,
                            },
                            meta: {
                                request_id: `err_${Date.now().toString(36)}`,
                                elapsed_ms: 0,
                                source: "crowdstrike_falcon",
                            },
                        }),
                    },
                ],
            };
        }

        try {
            const result = await tool.handler(args || {});

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(result, null, 2),
                    },
                ],
            };
        } catch (error) {
            logger.error(
                { tool: name, error: error instanceof Error ? error.message : "Unknown" },
                "Tool execution failed"
            );

            // Handle Zod validation errors
            if (error instanceof z.ZodError) {
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                ok: false,
                                error: {
                                    message: "Invalid input parameters",
                                    validation_errors: error.errors.map((e) => ({
                                        path: e.path.join("."),
                                        message: e.message,
                                    })),
                                },
                                meta: {
                                    request_id: `err_${Date.now().toString(36)}`,
                                    elapsed_ms: 0,
                                    source: "crowdstrike_falcon",
                                },
                            }),
                        },
                    ],
                };
            }

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            ok: false,
                            error: {
                                message: error instanceof Error ? error.message : "Unknown error",
                            },
                            meta: {
                                request_id: `err_${Date.now().toString(36)}`,
                                elapsed_ms: 0,
                                source: "crowdstrike_falcon",
                            },
                        }),
                    },
                ],
            };
        }
    });

    return server;
}

/**
 * Main entry point.
 */
async function main(): Promise<void> {
    logger.info("Starting CrowdStrike Falcon MCP server");

    const server = createServer();
    const transport = new StdioServerTransport();

    await server.connect(transport);

    logger.info("CrowdStrike Falcon MCP server running on stdio");

    // Handle graceful shutdown
    process.on("SIGINT", async () => {
        logger.info("Received SIGINT, shutting down");
        await server.close();
        process.exit(0);
    });

    process.on("SIGTERM", async () => {
        logger.info("Received SIGTERM, shutting down");
        await server.close();
        process.exit(0);
    });
}

main().catch((error) => {
    logger.fatal({ error: error instanceof Error ? error.message : "Unknown" }, "Fatal error");
    process.exit(1);
});
