# Substance — static SPA served by nginx
#
# Multi-stage: build the Vite app in a Node stage, copy dist/ into a tiny nginx.
# Resulting image is ~25MB (nginx-alpine + the static files).

# ---- Stage 1: build ----
FROM node:20-alpine AS build
WORKDIR /app

# Enable pnpm via corepack (shipped with Node 20)
RUN corepack enable

# Install deps first (cached layer)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

# Copy source and build
COPY . .
RUN pnpm build

# ---- Stage 2: serve ----
FROM nginx:alpine
LABEL org.opencontainers.image.title="Substance" \
      org.opencontainers.image.source="https://github.com/depadualab/minimax-house"

# nginx config with the SPA fallback
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf

# Static build output
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
