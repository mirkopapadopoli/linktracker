# ---- Build ----
FROM mcr.microsoft.com/playwright:v1.48.2-noble AS builder
WORKDIR /app

COPY package*.json ./
COPY tsconfig.base.json ./
COPY server/package*.json ./server/
# Remove Mac-generated lockfile so npm resolves natively for linux/x64
RUN rm -f package-lock.json server/package-lock.json && \
    npm install --workspace=server --ignore-scripts

COPY server ./server
RUN cd server && npx prisma generate && npm run build

# ---- Runtime ----
FROM mcr.microsoft.com/playwright:v1.48.2-noble AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/server/dist ./dist
COPY --from=builder /app/server/prisma ./prisma
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server/node_modules ./server/node_modules

# Install Chromium for Playwright
RUN npx playwright install chromium --with-deps

EXPOSE 3001
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy --schema ./prisma/schema.prisma && node dist/index.js"]
