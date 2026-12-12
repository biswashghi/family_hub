FROM node:25-bookworm-slim@sha256:81db02c4b671288a03915da9534dbd54f96d0e7c24d80ccc54f5b36b2e684370 AS base

FROM base AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client ./client
COPY src ./src
COPY vite.config.ts tsconfig.json ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM base
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8788 DATA_DIR=/app/data HOME=/tmp
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public/app ./public/app
COPY server ./server
COPY src ./src
COPY scripts/backup-data.mjs ./scripts/
COPY package.json server.js ./
RUN install -d -o 10001 -g 10001 -m 0700 /app/data
USER 10001:10001
VOLUME ["/app/data"]
EXPOSE 8788
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8788) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
