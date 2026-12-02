FROM oven/bun:1-alpine AS build
WORKDIR /app

COPY package.json bun.lock ./
COPY apps/obs/package.json ./apps/obs/
COPY apps/public-page/package.json ./apps/public-page/
COPY apps/studio/package.json ./apps/studio/
COPY apps/desktop/package.json ./apps/desktop/
COPY packages/api/package.json ./packages/api/
COPY packages/danmaku/package.json ./packages/danmaku/
COPY packages/platform/package.json ./packages/platform/
COPY packages/scene-core/package.json ./packages/scene-core/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/

RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM caddy:alpine
COPY --from=build /app/dist/ /etc/caddy/html/
COPY deploy/caddy/Caddyfile /etc/caddy/

EXPOSE 80
