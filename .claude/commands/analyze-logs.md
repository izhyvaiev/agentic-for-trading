---
description: General log analysis for proactive customer support and system monitoring
agent: debug
argument-hint: "[Region] [Days]"
---

Perform a comprehensive production log analysis for the **$1** region over the last **$2** days.

## Prerequisites

1. Read the Elasticsearch field structure documentation:
   - `agentic-mcp/logs-elastic-structure.md` - contains all index patterns, field names, field types, and `.keyword` suffix requirements
2. Set the correct Kibana context using `kibana` MCP `set_context` tool:
   - If region is `us` or `US` -> set context to `US_LOGS`
   - If region is `eu` or `EU` -> set context to `EU_LOGS`
   - If region is `all` or `both` -> you will need to query both contexts sequentially, switching context between them
3. Verify Kibana connectivity with `kibana` MCP `get_status` tool before starting queries

## Kibana MCP API Format

The correct format for Elasticsearch queries through Kibana MCP `execute_kb_api` is:

```json
{
  "method": "POST",
  "path": "/api/console/proxy",
  "params": {
    "method": "POST",
    "path": "<index-pattern>/_search"
  },
  "body": {
    "size": 0,
    "query": { ... },
    "aggs": { ... }
  }
}
```

For non-search operations (like `_cat/indices`):
```json
{
  "method": "POST",
  "path": "/api/console/proxy",
  "params": {
    "method": "GET",
    "path": "_cat/indices/<pattern>?format=json&h=index,docs.count,store.size"
  }
}
```

## Key Index Patterns

| Index Pattern | Time Field | Purpose |
|---|---|---|
| `apisix-prod*` | `@timestamp` | All production API Gateway logs (APISIX) |
| `apisix-prod-us-*` | `@timestamp` | US-specific gateway logs |
| `apisix-prod-eu-*` | `@timestamp` | EU-specific gateway logs |
| `error*` | `timestamp` (NOT @timestamp) | Error alerter data |
| `traces-apm*` | `@timestamp` | APM transaction/span traces |
| `logs-apm.error*` | `@timestamp` | APM error logs with stack traces |
| `logs-kubernetes.container_logs*` | `@timestamp` | Kubernetes container logs |

## Important Field Notes

- Text fields require `.keyword` suffix for aggregations: `request.uri.keyword`, `service_id.keyword`, `ServiceName.keyword`, `route_id.keyword`
- Identity fields: `request.headers.x-account-id`, `request.headers.x-user-email`, `request.headers.x-user-id`
- Latency fields: `latency` (total), `upstream_latency` (service), `apisix_latency` (gateway)
- The `error*` index uses `timestamp` not `@timestamp` as its time field

## Analysis Phases

### Phase 1: Regional Verification (MANDATORY FIRST STEP)
Before any analysis, verify which data exists on the current Kibana context. Run a simple aggregation:
```json
{
  "body": { "size": 0, "query": { "range": { "@timestamp": { "gte": "now-$2d", "lte": "now" } } }, "aggs": { "total": { "value_count": { "field": "response.status" } }, "by_index": { "terms": { "field": "_index", "size": 10 } } } },
  "method": "POST",
  "path": "/api/console/proxy",
  "params": { "method": "POST", "path": "apisix-prod*/_search" }
}
```
Report the total request count and confirm the data belongs to the expected region.

### Phase 2: Traffic Overview
Query the APISIX gateway logs for overall traffic health:
- Total request count over the period
- Status code distribution (all codes)
- Calculate error rate (4xx + 5xx / total)
- Time-based distribution using `date_histogram` with appropriate interval (use `fixed_interval: "6h"` for 3d, `"12h"` for 7d, `"1d"` for 14d+)

### Phase 3: Error Deep-Dive (HTTP 400+)
For each significant error status code (400, 401, 403, 404, 412, 422, 499, 502, 500), query:
- Count and top URIs (`request.uri.keyword`)
- Top affected accounts (`request.headers.x-account-id.keyword`)
- Latency statistics (`stats` aggregation on `latency` field)
- Time distribution (`date_histogram`)
- Sample documents with `top_hits` (include `_source` fields: `@timestamp`, `request.uri`, `request.headers.x-account-id`, `request.headers.x-user-email`, `latency`, `upstream_latency`, `response.status`, `request.method`)

Run queries for different status codes in parallel where possible.

### Phase 4: Latency Analysis
Query for high-latency requests (exclude websocket status 101):
- Filter: `latency >= 5000` AND `response.status != 101`
- Aggregate by `service_id.keyword` with `percentiles` (p95, p99) and `avg` on latency
- Get `top_hits` samples for the slowest requests

### Phase 5: Error Alerter Analysis
Query the `error*` index (use `timestamp` not `@timestamp`):
- Aggregate by `ServiceName.keyword` with sub-aggs for `severity.keyword` and `reason.keyword`
- Get `top_hits` with latest errors per service
- Identify error burst patterns using `date_histogram`

### Phase 6: APM Cross-Reference
Query `logs-apm.error*` for application-level errors:
- Aggregate by `service.name` to get error counts per service
- For top error services, get `error.grouping_key` distribution with `top_hits` samples showing `error.exception.message`, `error.exception.type`, `error.culprit`, `transaction.name`
- Cross-reference APM errors with APISIX patterns found in Phase 3

### Phase 7: Client Abort Analysis (499s)
If 499 count is significant (>20):
- Aggregate by `request.uri.keyword` with latency stats
- Identify endpoints where users consistently give up
- Compare latency of aborted requests vs successful ones

## Output Format

Present findings as a structured report:

1. **Overview Table** - Region, total requests, error rate, period
2. **Error Summary Table** - Status code | Count | Top URI | Severity rating
3. **Issues Requiring Investigation** - Numbered list ordered by priority (P1/P2/P3) with:
   - Issue title and severity
   - US vs EU comparison (if analyzing both)
   - Affected accounts/users
   - Latency patterns
   - Root cause assessment based on the data
   - Recommended action
4. **Error Alerter Summary** - Service alert counts and trends
5. **APM Root Cause Map** - Causal chains linking gateway errors to application errors
6. **Priority Action Items** - Table with Priority | Issue | Impact | Recommended Action

## Critical Rules

- ALWAYS verify region data in Phase 1 before proceeding
- ALWAYS use `.keyword` suffix on text fields when aggregating
- ALWAYS use `timestamp` (not `@timestamp`) for the `error*` index
- NEVER assume which Kibana context contains which region's data - verify it
- When a Kibana MCP tool is unavailable, report it and suggest the user restart the MCP server rather than guessing
- Run queries in parallel when they are independent (e.g., different status codes, different index patterns)
- Include sample documents in deep-dive phases to support root cause assessments
- Distinguish between noise (e.g., JWT expiry on analytics endpoints, WebSocket reconnects) and real issues

$3
