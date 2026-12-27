FROM node:22-alpine

WORKDIR /app
COPY packages/mcp-server ./packages/mcp-server

ENTRYPOINT ["node", "packages/mcp-server/bin/trackpin-mcp.mjs"]
