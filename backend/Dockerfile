# syntax=docker/dockerfile:1
# EMS API image.
#
# The Prisma schema is SQLite by default so `npm run dev` works with no database server.
# Compose builds this image with PRISMA_PROVIDER=postgresql; the provider line is patched
# before the client is generated, which is why the build arg exists.

FROM node:20-alpine AS build
WORKDIR /app
ARG PRISMA_PROVIDER=postgresql
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN if [ "$PRISMA_PROVIDER" = "postgresql" ]; then \
      sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma; \
    fi \
 && npm ci
RUN npx prisma generate
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ARG PRISMA_PROVIDER=postgresql
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN if [ "$PRISMA_PROVIDER" = "postgresql" ]; then \
      sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma; \
    fi \
 && npm ci
RUN npx prisma generate
COPY --from=build /app/dist ./dist
RUN mkdir -p uploads outbox
EXPOSE 4000

# Push the schema (idempotent for a fresh database) once PostgreSQL accepts connections,
# then start the API. Seed demo data explicitly with:
#   docker compose exec backend npm run db:seed
CMD ["sh", "-c", "until npx prisma db push --skip-generate; do echo 'waiting for database...'; sleep 2; done; node dist/server.js"]
