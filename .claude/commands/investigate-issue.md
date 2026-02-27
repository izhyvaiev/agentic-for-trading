---
description: Investigate a production issue using logs and codebase analysis from a JIRA ticket
agent: debug
argument-hint: "[Region] [Jira Ticket] [Optional: Additional Instructions]"
---

Investigate the production issue described in JIRA ticket **$2** by analyzing logs in the **$1** region and the relevant microservice codebase, then suggest a fix plan.

## Phase 1: Understand the Issue

1. Use Atlassian MCP `jira_get_issue` to read ticket **$2** including:
   - Description, acceptance criteria, comments
   - Any linked JIRA tickets or Confluence pages (fetch those too)
   - Priority, affected components, labels
2. Extract key investigation parameters from the ticket:
   - Which microservice(s) are involved
   - Which API endpoints are affected
   - Which accounts/users are reporting the issue
   - When the issue started (timeframe for log queries)
   - Any error messages or status codes mentioned

## Phase 2: Log Analysis

### Setup
1. Read `agentic-mcp/logs-elastic-structure.md` for field reference
2. Set Kibana context using `kibana` MCP `set_context`:
   - `us`/`US` -> `US_LOGS`
   - `eu`/`EU` -> `EU_LOGS`
3. Verify connectivity with `get_status`

### Kibana MCP Query Format
```json
{
  "method": "POST",
  "path": "/api/console/proxy",
  "params": { "method": "POST", "path": "<index-pattern>/_search" },
  "body": { "size": 0, "query": { ... }, "aggs": { ... } }
}
```

### Key Index Patterns and Fields

| Index | Time Field | Use For |
|---|---|---|
| `apisix-prod*` | `@timestamp` | Gateway request/response logs |
| `error*` | `timestamp` | Error alerter data |
| `logs-apm.error*` | `@timestamp` | Application errors with stack traces |
| `traces-apm*` | `@timestamp` | Distributed traces and spans |
| `logs-kubernetes.container_logs*` | `@timestamp` | Container stdout/stderr |

Text fields need `.keyword` suffix for aggregations: `request.uri.keyword`, `service_id.keyword`, `ServiceName.keyword`, `request.headers.x-account-id.keyword`.

### Query Strategy

Build queries based on the ticket context. Typical approaches:

**If specific endpoint is known:**
```json
{
  "body": {
    "size": 0,
    "query": {
      "bool": {
        "must": [
          { "range": { "@timestamp": { "gte": "now-<timeframe>", "lte": "now" } } },
          { "wildcard": { "request.uri.keyword": "/v1/<service>/<endpoint>*" } }
        ]
      }
    },
    "aggs": {
      "by_status": { "terms": { "field": "response.status", "size": 20 } },
      "latency_stats": { "stats": { "field": "latency" } },
      "by_account": { "terms": { "field": "request.headers.x-account-id.keyword", "size": 15 } },
      "over_time": { "date_histogram": { "field": "@timestamp", "fixed_interval": "1h" } },
      "sample_errors": {
        "filter": { "range": { "response.status": { "gte": 400 } } },
        "aggs": {
          "docs": {
            "top_hits": {
              "size": 5,
              "sort": [{ "@timestamp": "desc" }],
              "_source": ["@timestamp", "request.uri", "request.method", "response.status", "latency", "upstream_latency", "request.headers.x-account-id", "request.headers.x-user-email"]
            }
          }
        }
      }
    }
  },
  "method": "POST",
  "path": "/api/console/proxy",
  "params": { "method": "POST", "path": "apisix-prod*/_search" }
}
```

**If specific account is known:**
Filter by `request.headers.x-account-id.keyword` or `request.headers.x-user-email.keyword`.

**If specific service is known (APM errors):**
```json
{
  "body": {
    "size": 0,
    "query": {
      "bool": {
        "must": [
          { "range": { "@timestamp": { "gte": "now-<timeframe>" } } },
          { "term": { "service.name": "<service-name>" } }
        ]
      }
    },
    "aggs": {
      "by_error_group": {
        "terms": { "field": "error.grouping_key", "size": 10 },
        "aggs": {
          "sample": {
            "top_hits": {
              "size": 1,
              "_source": ["error.exception.message", "error.exception.type", "error.culprit", "error.grouping_name", "transaction.name", "service.environment"]
            }
          }
        }
      }
    }
  },
  "method": "POST",
  "path": "/api/console/proxy",
  "params": { "method": "POST", "path": "logs-apm.error*/_search" }
}
```

**For error alerter data (use `timestamp` not `@timestamp`):**
Query `error*` index filtered by `ServiceName.keyword` matching the affected service.

### Log Analysis Deliverables
- Total occurrences of the reported issue in the timeframe
- Affected accounts and frequency
- Error pattern over time (constant, spiky, growing)
- Latency statistics for affected endpoints
- Actual error messages from APM logs
- Related/correlated errors in other services

## Phase 3: Codebase Analysis

Based on log findings, investigate the relevant microservice code:

1. Use `ckb` MCP `set_context` to switch to the affected microservice directory name (e.g., `users`, `report-service`, `findings`)
2. Use `ckb` MCP tools to understand the code:
   - `explore` - get overview of the service structure
   - `explainFile` / `explainSymbol` - understand specific files and functions
   - `findReferences` - trace how affected code is used
   - `getCallGraph` - understand the call chain for the affected endpoint
   - `analyzeImpact` - assess what would be affected by a fix
   - `traceUsage` - follow data flow through the service
3. Use `search_code` (claude-context MCP) to search for:
   - The endpoint handler code
   - Error handling logic
   - Related Kafka topic handlers (search for `KAFKA_TOPICS.<topic-name>`)
   - Shared types in `common` service
4. Use `postgres` MCP if database-related:
   - `set_context` to the service database
   - `get_object_details` for relevant tables
   - `explain_query` for slow queries if performance issue

### Codebase Analysis Deliverables
- Identified root cause in specific file:line
- Call chain from entry point to error
- Any related code issues (missing error handling, race conditions, etc.)
- Impact assessment of a potential fix

## Phase 4: Fix Plan

Present a structured fix plan:

### Summary
- One-line description of the root cause
- Confidence level (high/medium/low) based on evidence

### Evidence
- Log data supporting the diagnosis (counts, patterns, error messages)
- Code references (file:line) showing the problematic logic

### Proposed Fix
For each required change:
1. **Service**: which microservice
2. **File**: specific file path
3. **Change**: what needs to change and why
4. **Risk**: what could break
5. **Testing**: how to verify the fix

### Implementation Order
- Ordered list of changes with dependencies noted
- Whether changes span multiple services (requires coordinated deploy)
- If new types needed in `common` package, flag this as a prerequisite

### Verification Queries
Provide Kibana Dev Tools queries the user can run after deployment to confirm the fix:
```
POST apisix-prod*/_search
{
  "size": 0,
  "query": { ... },
  "aggs": { ... }
}
```

## Critical Rules

- ALWAYS read the JIRA ticket first before any log queries
- ALWAYS verify Kibana region data before analysis (run a total count with `_index` aggregation)
- ALWAYS use `.keyword` suffix on text fields for aggregations
- ALWAYS use `timestamp` (not `@timestamp`) for the `error*` index
- NEVER assume region data mapping - verify it
- NEVER propose code changes without reading the actual source files first
- Run independent queries in parallel to speed up investigation
- Cross-reference APISIX gateway logs with APM application logs for complete picture
- If the issue spans multiple services, trace the full request flow using Kafka topics and HTTP calls
- Present fix plan to user for confirmation before any implementation

$3
