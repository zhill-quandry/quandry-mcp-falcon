# CrowdStrike Falcon MCP Server

A Model Context Protocol (MCP) server for investigating CrowdStrike Falcon alert telemetry. This server exposes read-only tools to search and retrieve alerts, incidents, hosts, and behaviors, enabling security analysts to investigate threats directly from their MCP-compatible environment (like VS Code or Claude Desktop).

## Features

- **Read-Only Access**: Strictly read-only tools for safe investigation. No state-modifying actions.
- **Comprehensive API Support**:
  - **Alerts**: Search, filter, and view details (v2 API).
  - **Incidents**: Search and view incident details.
  - **Hosts**: Search and view device details.
  - **Enrichment**: Automatically aggregate alert, host, and behavior data.
- **Security**:
  - Automatic redaction of secrets in logs.
  - OAuth2 token caching with auto-refresh.
- **Reliability**:
  - Exponential backoff retries for rate limits (429) and server errors (5xx).
  - Configurable timeouts and bounded limits.

## Prerequisites

- Node.js 20 or higher
- CrowdStrike Falcon API Credentials (Client ID and Secret)

## Setup

### 1. Create CrowdStrike Falcon API Credentials

1. Log in to the Falcon Console.
2. Go to **Support & resources** > **API clients and keys**.
3. Click **Create API client**.
4. Give it a descriptive name (e.g., "MCP Investigation Server").
5. Select the following **Read** scopes (do not select Write):
   - **Alerts**: Read
   - **Incidents**: Read
   - **Hosts**: Read
   - **Detections**: Read (if available/needed for behaviors)
6. Click **Create** and save the **Client ID** and **Client Secret**.
7. Note your Base URL (e.g., `https://api.crowdstrike.com` or `https://api.us-2.crowdstrike.com`).

### 2. Installation

 Clone the repository and install dependencies:

```bash
npm install
```

### 3. Configuration

Create a `.env` file in the root directory (based on `.env.example`):

```bash
FALCON_BASE_URL=https://api.crowdstrike.com
FALCON_CLIENT_ID=your_client_id
FALCON_CLIENT_SECRET=your_client_secret
```

**Environment Variables:**

| Variable | Description | Default |
|----------|-------------|---------|
| `FALCON_BASE_URL` | Your Falcon Cloud API base URL | Required |
| `FALCON_CLIENT_ID` | OAuth2 Client ID | Required |
| `FALCON_CLIENT_SECRET` | OAuth2 Client Secret | Required |
| `FALCON_TIMEOUT_MS` | Request timeout in milliseconds | 30000 |
| `FALCON_MAX_RETRIES` | Max retries for failed requests | 3 |
| `LOG_LEVEL` | Logging level (trace, debug, info, warn, error) | info |

### 4. Build and Run

Build the TypeScript code:

```bash
npm run build
```

Start the MCP server:

```bash
npm start
```

For development (runs directly with `tsx`):

```bash
npm run dev
```

## VS Code Configuration

To use this server with VS Code (or other MCP clients), add it to your MCP settings file (e.g., `~/.vscode/mcp-settings.json` or equivalent):

```json
{
  "mcpServers": {
    "crowdstrike": {
      "command": "node",
      "args": ["/path/to/quandry-mcp-falcon/dist/index.js"],
      "env": {
        "FALCON_BASE_URL": "https://api.crowdstrike.com",
        "FALCON_CLIENT_ID": "your_client_id",
        "FALCON_CLIENT_SECRET": "your_client_secret"
      }
    }
  }
}
```

## Available Tools

### Connection
- **`falcon_validate_connection`**: Verifies authentication and connectivity to the Falcon API.

### Alerts
- **`falcon_search_alerts`**: Search for alert IDs.
  - Inputs: `filter` (FQL), `sort`, `limit` (max 500), `offset`
- **`falcon_get_alerts`**: Get full details for a list of alert IDs.
- **`falcon_get_alert`**: Get details for a single alert ID.
- **`falcon_alert_aggregates`**: Run aggregation queries (e.g., count alerts by severity).

### Incidents & Behaviors
- **`falcon_search_incidents`**: Search for incident IDs.
  - Inputs: `filter` (FQL), `sort`, `limit`, `offset`
- **`falcon_get_incidents`**: Get details for a list of incident IDs.
- **`falcon_get_behaviors`**: Get details for behavior IDs (individual detections).

### Hosts
- **`falcon_search_hosts`**: Search for host Agent IDs (AIDs).
  - Inputs: `filter` (FQL), `limit`, `offset`
- **`falcon_get_hosts`**: Get details for a list of AIDs.

### Investigation
- **`falcon_enrich_alert`**: Retrieves a comprehensive bundle for investigation.
  - Input: `alert_id`
  - Output: Alert details + associated Host details + associated Behaviors.

## Investigation Workflows

**1. Triage by Severity**
Search for high severity alerts to prioritize:
```
falcon_search_alerts(filter: "status:'new' + severity:>'medium'", sort: "severity|desc")
```

**2. Deep Dive on an Alert**
Get the full context of a specific alert:
```
falcon_enrich_alert(alert_id: "alert_12345")
```
This returns the alert, the host it occurred on, and the specific behaviors involved.

**3. Host Investigation**
Check other activity on the same host:
```
falcon_search_alerts(filter: "device.device_id:'<device_id>'")
```

## Troubleshooting

- **401 Unauthorized**: Check your `FALCON_CLIENT_ID` and `FALCON_CLIENT_SECRET`. Ensure the token hasn't expired (the server handles refresh automatically, but system clock skew can cause issues).
- **403 Forbidden**: Ensure your API Client has the **Read** scopes for Alerts, Incidents, and Hosts.
- **429 Too Many Requests**: The server automatically retries with backoff. If reliable, you may need to request a rate limit increase from CrowdStrike.
- **Connection Refused**: Verify `FALCON_BASE_URL` is correct for your cloud region (e.g., `api.us-2.crowdstrike.com` vs `api.crowdstrike.com`).

## Security Notes

- This server does **not** persist tokens to disk.
- All secrets are redacted from console logs.
- Keep your `.env` file secure; do not commit it to version control.
