# Kibana-based Elasticsearch MCP Server

A production-ready Node.js MCP (Model Context Protocol) server that exposes Elasticsearch operations through Kibana's secure API layer. This server provides a modern, secure alternative to direct Elasticsearch access with full support for ES|QL queries.

## Features

- **Secure Authentication**: Proper Kibana integration with session management
- **Five Core Tools**: Complete Elasticsearch operations coverage
  - `list_indices` - List all indices with metadata
  - `get_mappings` - Get field mappings for indices
  - `search` - Execute Elasticsearch Query DSL searches
  - `esql` - Execute ES|QL queries for data analysis
  - `get_shards` - Get shard information and status
- **ES|QL Support**: Full support for Elasticsearch Query Language
- **Automatic Re-authentication**: Seamless session renewal
- **Comprehensive Error Handling**: Detailed error messages and retry logic
- **Structured Logging**: Configurable log levels for debugging
- **Type Safety**: Full TypeScript implementation
- **Docker Support**: Containerized deployment ready
- **Testing**: Comprehensive unit and integration tests

## Prerequisites

- Node.js 20 or higher
- Kibana 8.x with ES|QL support
- Valid Kibana credentials (username/password)
- npm or yarn package manager

## Installation

### Clone and Install

```bash
cd agentic-mcp/kibana-elastic-mcp
npm install
```

### Configuration

Create a `.env` file from the example:

```bash
cp .env.example .env
```

Edit `.env` with your Kibana credentials:

```bash
KIBANA_URL=https://your-kibana-instance.com
KIBANA_USERNAME=your-username
KIBANA_PASSWORD=your-password
KIBANA_TIMEOUT=30000
LOG_LEVEL=info
```

### Environment Variables

| Variable | Required | Default | Description |
|----------|-----------|---------|-------------|
| `KIBANA_URL` | Yes | - | Full URL of your Kibana instance |
| `KIBANA_USERNAME` | Yes | - | Kibana username for authentication |
| `KIBANA_PASSWORD` | Yes | - | Kibana password for authentication |
| `KIBANA_TIMEOUT` | No | 30000 | Request timeout in milliseconds |
| `LOG_LEVEL` | No | info | Logging level (debug, info, warn, error) |

## Building

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `build/` directory.

## Running

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

The server runs as an MCP server using stdio transport.

## Docker Deployment

### Using Docker Compose

```bash
docker-compose up -d
```

### Using Docker Build

```bash
docker build -t kibana-elastic-mcp .
docker run -d \
  -e KIBANA_URL=https://your-kibana.com \
  -e KIBANA_USERNAME=your-username \
  -e KIBANA_PASSWORD=your-password \
  kibana-elastic-mcp
```

## MCP Configuration

Add the server to your MCP client configuration:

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

## Available Tools

### list_indices

Lists all Elasticsearch indices with their metadata.

**Parameters:** None

**Example:**
```json
{
  "name": "list_indices",
  "arguments": {}
}
```

**Response:**
```json
{
  "success": true,
  "count": 5,
  "indices": [
    {
      "health": "green",
      "status": "open",
      "index": "test-index",
      "uuid": "abc123",
      "pri": "1",
      "rep": "1",
      "docs.count": "100",
      "docs.deleted": "0",
      "store.size": "1kb",
      "pri.store.size": "512b"
    }
  ]
}
```

### get_mappings

Gets field mappings for a specific index.

**Parameters:**
- `index` (string, required): The name of the index

**Example:**
```json
{
  "name": "get_mappings",
  "arguments": {
    "index": "test-index"
  }
}
```

**Response:**
```json
{
  "success": true,
  "index": "test-index",
  "mappings": {
    "test-index": {
      "mappings": {
        "properties": {
          "name": { "type": "text" },
          "age": { "type": "integer" }
        }
      }
    }
  }
}
```

### search

Executes an Elasticsearch search query using the Query DSL.

**Parameters:**
- `query` (object, required): The Elasticsearch Query DSL object

**Example:**
```json
{
  "name": "search",
  "arguments": {
    "query": {
      "query": { "match_all": {} },
      "size": 10
    }
  }
}
```

**Response:**
```json
{
  "success": true,
  "took": 5,
  "total": 100,
  "hits": [...],
  "aggregations": {...}
}
```

### esql

Executes an ES|QL query for data analysis and transformation.

**Parameters:**
- `query` (string, required): The ES|QL query string

**Example:**
```json
{
  "name": "esql",
  "arguments": {
    "query": "FROM test-index | WHERE age > 25 | STATS count() BY name"
  }
}
```

**Response:**
```json
{
  "success": true,
  "columns": [
    { "name": "name", "type": "keyword" },
    { "name": "count", "type": "long" }
  ],
  "values": [["John", 10], ["Jane", 15]]
}
```

### get_shards

Gets shard information for all indices or a specific index.

**Parameters:**
- `index` (string, optional): Filter shards by index name

**Example:**
```json
{
  "name": "get_shards",
  "arguments": {}
}
```

**Response:**
```json
{
  "success": true,
  "count": 10,
  "shards": [
    {
      "index": "test-index",
      "shard": 0,
      "prirep": "p",
      "state": "STARTED",
      "docs": "100",
      "store": "1kb",
      "ip": "127.0.0.1",
      "node": "node-1"
    }
  ]
}
```

## Testing

### Run Unit Tests

```bash
npm test
```

### Run Integration Tests

Integration tests require a real Kibana instance. Set up test credentials:

```bash
cp tests/.env.test.example tests/.env.test
# Edit tests/.env.test with your test Kibana credentials
```

Run tests:

```bash
npm test -- --testPathPattern=integration
```

### Run Tests with Coverage

```bash
npm run test:coverage
```

### Watch Mode

```bash
npm run test:watch
```

## Development

### Code Style

The project uses ESLint and Prettier for code formatting:

```bash
npm run lint
npm run format
```

### Project Structure

```
agentic-mcp/kibana-elastic-mcp/
├── src/
│   ├── auth/              # Authentication module
│   ├── client/            # Kibana API client
│   ├── config/            # Configuration management
│   ├── tools/             # MCP tool implementations
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Error handling and logging
│   └── index.ts          # Main server entry point
├── tests/
│   ├── unit/              # Unit tests
│   └── integration/       # Integration tests
├── build/                 # Compiled JavaScript
├── package.json
├── tsconfig.json
├── jest.config.js
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Troubleshooting

### Authentication Errors

**Error:** `Authentication failed`

**Solution:**
- Verify KIBANA_URL is correct and accessible
- Check username and password in .env file
- Ensure user has proper Kibana permissions

### Connection Errors

**Error:** `Cannot connect to Kibana`

**Solution:**
- Check network connectivity to Kibana instance
- Verify firewall rules allow connections
- Increase KIBANA_TIMEOUT if needed

### ES|QL Not Available

**Error:** `ES|QL query failed`

**Solution:**
- Ensure Kibana version is 8.8 or higher
- Verify ES|QL feature is enabled
- Check ES|QL query syntax

## Security Considerations

- **Credential Protection**: Never commit `.env` files to version control
- **Session Security**: Sessions are automatically managed and renewed
- **Input Validation**: All user inputs are validated
- **Error Messages**: Sensitive information is not exposed in errors

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Submit a pull request

## License

MIT License - See LICENSE file for details

## Support

For issues, questions, or contributions, please visit the project repository.