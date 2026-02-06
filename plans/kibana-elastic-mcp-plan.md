# Kibana-based Elasticsearch MCP Server Plan

## Overview

This plan outlines the creation of a Node.js MCP (Model Context Protocol) server that exposes Elasticsearch operations through Kibana's API rather than direct Elasticsearch connection. The server will authenticate with Kibana and use the `/api/console/proxy` endpoint to execute Elasticsearch commands.

## Architecture

### High-Level Design

```mermaid
graph TD
    A[MCP Client] --> B[Kibana Elastic MCP Server]
    B --> C[Kibana Authentication]
    C --> D[Kibana API Client]
    D --> E["/api/console/proxy Endpoint"]
    E --> F[Elasticsearch Cluster]
    
    B --> G[Tool Implementations]
    G --> H[list_indices]
    G --> I[get_mappings]
    G --> J[search]
    G --> K[esql]
    G --> L[get_shards]
```

### Key Components

1. **Authentication Module**: Handles Kibana login and session management
2. **API Client**: Manages communication with Kibana's proxy endpoint
3. **Tool Implementations**: Five core Elasticsearch operations
4. **Error Handling**: Comprehensive error management and validation
5. **Configuration Management**: Environment variable handling

## Technical Specifications

### Environment Variables

```bash
KIBANA_URL=https://your-kibana-instance.com
KIBANA_USERNAME=your-username
KIBANA_PASSWORD=your-password
# Optional:
KIBANA_TIMEOUT=30000
LOG_LEVEL=info
```

### Dependencies

```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "axios": "^1.6.0",
    "zod": "^3.22.0",
    "node-fetch": "^3.3.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0",
    "jest": "^29.0.0",
    "@types/jest": "^29.0.0",
    "ts-jest": "^29.0.0"
  }
}
```

### Project Structure

```
agentic-mcp/kibana-elastic-mcp/
├── package.json
├── tsconfig.json
├── jest.config.js
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── README.md
├── src/
│   ├── index.ts                 # Main server entry point
│   ├── types/
│   │   ├── kibana.ts           # Kibana API types
│   │   ├── elasticsearch.ts    # Elasticsearch response types
│   │   └── index.ts
│   ├── auth/
│   │   ├── kibana-auth.ts      # Authentication logic
│   │   └── index.ts
│   ├── client/
│   │   ├── kibana-client.ts    # API client implementation
│   │   └── index.ts
│   ├── tools/
│   │   ├── list-indices.ts     # list_indices tool
│   │   ├── get-mappings.ts     # get_mappings tool
│   │   ├── search.ts           # search tool
│   │   ├── esql.ts            # esql tool
│   │   ├── get-shards.ts       # get_shards tool
│   │   └── index.ts
│   ├── utils/
│   │   ├── error-handler.ts    # Error handling utilities
│   │   ├── logger.ts          # Logging utilities
│   │   └── index.ts
│   └── config/
│       ├── environment.ts      # Environment configuration
│       └── index.ts
├── tests/
│   ├── auth/
│   ├── client/
│   ├── tools/
│   └── utils/
└── build/                     # Compiled JavaScript output
```

## Implementation Details

### 1. Authentication Flow

The server will implement a robust authentication mechanism:

1. **Initial Login**: POST to `/api/security/v1/login` with credentials
2. **Session Management**: Store and refresh session cookies
3. **Automatic Re-authentication**: Handle session expiration gracefully

```typescript
interface KibanaAuth {
  username: string;
  password: string;
  sessionCookie?: string;
  csrfToken?: string;
}
```

### 2. API Client Design

The Kibana client will wrap the `/api/console/proxy` endpoint:

```typescript
interface KibanaClient {
  authenticate(): Promise<void>;
  makeRequest(method: string, path: string, data?: any): Promise<any>;
  listIndices(): Promise<IndicesResponse>;
  getMappings(index: string): Promise<MappingsResponse>;
  search(query: any): Promise<SearchResponse>;
  executeESQL(query: string): Promise<ESQLResponse>;
  getShards(index?: string): Promise<ShardsResponse>;
}
```

### 3. Tool Implementations

#### list_indices
- **Endpoint**: `GET /_cat/indices?format=json`
- **Parameters**: None
- **Returns**: Array of index information

#### get_mappings
- **Endpoint**: `GET /{index}/_mapping`
- **Parameters**: `index` (string)
- **Returns**: Field mappings for specified index

#### search
- **Endpoint**: `POST /_search`
- **Parameters**: Complete Elasticsearch query DSL
- **Returns**: Search results with hits and aggregations

#### esql
- **Endpoint**: `POST /_query?format=json`
- **Parameters**: ES|QL query string
- **Returns**: ES|QL query results

#### get_shards
- **Endpoint**: `GET /_cat/shards?format=json`
- **Parameters**: Optional `index` filter
- **Returns**: Shard information and status

### 4. Error Handling Strategy

Comprehensive error handling for:

- **Authentication Errors**: Invalid credentials, session expiration
- **Network Errors**: Connection timeouts, unreachable Kibana
- **API Errors**: Invalid queries, missing indices
- **Validation Errors**: Malformed requests, invalid parameters

```typescript
interface MCPError {
  code: string;
  message: string;
  details?: any;
  isRetryable: boolean;
}
```

### 5. Logging and Monitoring

Structured logging with configurable levels:

```typescript
interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  component: string;
  operation: string;
  message: string;
  metadata?: any;
}
```

## Security Considerations

1. **Credential Protection**: Secure storage of Kibana credentials
2. **Session Security**: Proper handling of authentication tokens
3. **Input Validation**: Sanitization of all user inputs
4. **Rate Limiting**: Protection against API abuse
5. **Error Information**: Avoid exposing sensitive data in error messages

## Testing Strategy

### Unit Tests
- Authentication flow testing
- API client method testing
- Tool implementation testing
- Error handling validation

### Integration Tests
- End-to-end tool execution
- Kibana API interaction
- Session management testing

### Test Coverage Target: 90%

## Deployment Options

### Local Development
```bash
cd agentic-mcp/kibana-elastic-mcp
npm install
npm run build
npm start
```

### Docker Deployment
```bash
docker-compose up -d
```

### MCP Configuration
```json
{
  "mcpServers": {
    "kibana-elastic": {
      "command": "node",
      "args": ["/path/to/agentic-mcp/kibana-elastic-mcp/build/index.js"],
      "env": {
        "KIBANA_URL": "https://your-kibana.com",
        "KIBANA_USERNAME": "your-username",
        "KIBANA_PASSWORD": "your-password"
      }
    }
  }
}
```

## Performance Considerations

1. **Connection Pooling**: Reuse HTTP connections
2. **Request Caching**: Cache appropriate responses
3. **Timeout Management**: Configurable timeouts for different operations
4. **Memory Management**: Efficient handling of large result sets

## Future Enhancements

1. **Bulk Operations**: Support for bulk indexing and deletion
2. **Index Management**: Create, delete, and modify indices
3. **Cluster Health**: Monitor cluster status and health metrics
4. **Advanced Queries**: Support for more complex Elasticsearch features
5. **Multi-tenancy**: Support for multiple Kibana instances

## Migration Path

This server provides a modern alternative to the deprecated elastic-mcp Docker container, offering:

- **Authentication**: Proper Kibana integration instead of direct ES access
- **ES|QL Support**: Full support for Elasticsearch Query Language
- **Session Management**: Robust handling of authentication sessions
- **Error Handling**: Comprehensive error management and reporting
- **Extensibility**: Clean architecture for future enhancements

## Success Criteria

1. ✅ All five tools implemented and functional
2. ✅ Robust authentication with Kibana
3. ✅ Comprehensive error handling
4. ✅ Full test coverage
5. ✅ Clear documentation and setup instructions
6. ✅ Integration with MCP framework
7. ✅ Support for Kibana v8.x with ES|QL

This plan provides a solid foundation for implementing a production-ready MCP server that bridges the gap between MCP clients and Elasticsearch through Kibana's secure API layer.