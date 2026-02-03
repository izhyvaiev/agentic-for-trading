To init submodules run
 
```bash
submodule update --init --recursive
```

To install postgres MCP

```
docker run -p 8000:8000 \
  -e DATABASE_URI=postgresql://username:password@localhost:5432/dbname \
  crystaldba/postgres-mcp --access-mode=unrestricted --transport=sse
```
