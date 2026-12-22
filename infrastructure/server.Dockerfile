FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY packages packages
RUN npm ci -w @vybex/server --include-workspace-root=false
COPY apps/server apps/server
RUN npm run build -w @vybex/server && npm prune --omit=dev -w @vybex/server

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
COPY --from=build /app/apps/server/package.json apps/server/
COPY --from=build /app/apps/server/dist apps/server/dist
RUN mkdir -p /data/storage && chown -R node /data
USER node
WORKDIR /app/apps/server
EXPOSE 4000
CMD ["node", "dist/index.js"]
