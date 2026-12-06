# Production image for the full Sentinel server (sign-in, billing, admin).
# The SQLite database lives on a persistent volume mounted at /data.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public, build-time values (shown in the browser). Set them in fly.toml [build.args].
ARG NEXT_PUBLIC_SENTINEL_SHARE_URL
ARG NEXT_PUBLIC_SENTINEL_LEGAL_NAME
ARG NEXT_PUBLIC_SENTINEL_CONTACT_EMAIL
ARG NEXT_PUBLIC_SENTINEL_GOVERNING_LAW
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 SENTINEL_DB_PATH=/data/sentinel.sqlite
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/sql ./sql
COPY --from=build /app/next.config.ts ./
EXPOSE 8080
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "8080"]
