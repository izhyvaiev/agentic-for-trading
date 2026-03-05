# MCP for code graph context

to install neo4j run

```bash
docker-compose up -d
```

Initialize graph context by running in the project root:

```bash
./scripts/init-ckb.sh
```

To enable watching for the code changes in this directory run

```bash
pm2 start ecosystem.config.cjs
```
