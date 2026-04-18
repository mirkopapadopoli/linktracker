# ---- Build ----
FROM node:20-alpine AS builder
WORKDIR /app

# Copy manifests only (lockfile now clean of darwin-only bindings)
COPY package.json package-lock.json ./
COPY tsconfig.base.json ./
COPY client/package.json ./client/

RUN npm ci --workspace=client

COPY client ./client

ARG VITE_DASHBOARD_SECRET
ENV VITE_DASHBOARD_SECRET=$VITE_DASHBOARD_SECRET

RUN cd client && npm run build

# ---- Runtime ----
FROM nginx:alpine
COPY --from=builder /app/client/dist /usr/share/nginx/html
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
