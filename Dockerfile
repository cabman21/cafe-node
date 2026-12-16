# Cafe ordering app. Built and run by compose.yaml (see DEPLOY.md).

# ---- build the customer pages (Vite) and the staff/HQ console (Next.js, static export) ----
FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY console/package.json console/package-lock.json ./console/
RUN npm ci && npm --prefix console ci
COPY . .
# The brand name is written into the pages and the console when they are built.
ARG VITE_BRAND_NAME="COFFEE NODE"
ENV VITE_BRAND_NAME=$VITE_BRAND_NAME
RUN npm run build

# ---- run: Node runs the TypeScript sources directly; only Express is installed ----
FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/console/out ./console/out
COPY src ./src
# Database, uploaded photos and daily backups, in one volume. Not run as root.
RUN mkdir -p /data && chown node:node /data
USER node
ENV DB_PATH=/data/cafe.db \
    PORT=3000
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "src/server.ts"]
