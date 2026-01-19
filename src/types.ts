/**
 * Shared types for the CrowdStrike Falcon MCP server.
 */

/**
 * Metadata included in all tool responses.
 */
export interface ResponseMeta {
    request_id: string;
    elapsed_ms: number;
    source: "crowdstrike_falcon";
}

/**
 * Structured error information for failed requests.
 */
export interface FalconErrorInfo {
    message: string;
    http_status?: number;
    falcon_errors?: unknown[];
    endpoint?: string;
}

/**
 * Successful tool response.
 */
export interface ToolSuccessResponse<T> {
    ok: true;
    data: T;
    meta: ResponseMeta;
}

/**
 * Failed tool response.
 */
export interface ToolErrorResponse {
    ok: false;
    error: FalconErrorInfo;
    meta: ResponseMeta;
}

/**
 * Union type for all tool responses.
 */
export type ToolResponse<T> = ToolSuccessResponse<T> | ToolErrorResponse;

/**
 * Cached OAuth2 token with expiry tracking.
 */
export interface TokenCache {
    access_token: string;
    expires_at: number; // Unix timestamp in milliseconds
}

/**
 * Falcon API query response structure.
 */
export interface FalconQueryResponse<T = string[]> {
    resources: T;
    meta?: {
        query_time?: number;
        pagination?: {
            total?: number;
            offset?: number;
            limit?: number;
        };
        trace_id?: string;
    };
    errors?: FalconApiError[];
}

/**
 * Falcon API entity response structure.
 */
export interface FalconEntityResponse<T> {
    resources: T[];
    meta?: {
        query_time?: number;
        trace_id?: string;
    };
    errors?: FalconApiError[];
}

/**
 * Falcon API error structure.
 */
export interface FalconApiError {
    code?: number;
    message?: string;
    id?: string;
}

/**
 * Falcon OAuth2 token response.
 */
export interface FalconTokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
}

/**
 * Query parameters for alert/incident/host searches.
 */
export interface QueryParams {
    filter?: string;
    sort?: string;
    limit?: number;
    offset?: number;
}

/**
 * Search results with IDs and pagination metadata.
 */
export interface SearchResult {
    ids: string[];
    total?: number;
    offset?: number;
    next_offset?: number;
}

/**
 * Aggregation request body structure.
 */
export interface AggregateBody {
    date_ranges?: Array<{
        from: string;
        to: string;
    }>;
    exclude?: string;
    field?: string;
    filter?: string;
    from?: number;
    include?: string;
    interval?: string;
    max_doc_count?: number;
    min_doc_count?: number;
    missing?: string;
    name?: string;
    q?: string;
    ranges?: Array<{
        from: number;
        to: number;
    }>;
    size?: number;
    sort?: string;
    sub_aggregates?: AggregateBody[];
    time_zone?: string;
    type?: string;
}

/**
 * Enriched alert data with related entities.
 */
export interface EnrichedAlert {
    alert: unknown;
    host?: unknown;
    behaviors?: unknown[];
}
