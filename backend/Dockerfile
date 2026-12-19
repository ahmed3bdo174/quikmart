# QuikMart API — Express + PostgreSQL.
# Uploads written to /app/uploads must be persisted with a volume.
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app

# Dependencies first so source changes don't bust the npm ci layer
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY database ./database
COPY scripts ./scripts

# Non-root runtime; the uploads dir is created by the app at boot
RUN mkdir -p uploads && chown -R node:node /app
USER node

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:5000/health >/dev/null 2>&1 || exit 1
CMD ["node", "src/server.js"]
