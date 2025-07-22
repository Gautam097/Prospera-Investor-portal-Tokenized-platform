# Stage 1: Install Node.js deps
FROM node:18-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --only=production && npm cache clean --force

# Stage 2: Build Prisma Client
FROM node:18-alpine AS prisma
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY prisma ./prisma/
RUN npx prisma generate && npm prune --production

# Stage 3: Final runtime image with Redis and Node.js
FROM node:18-alpine

# Install Redis and supervisor
RUN apk update && apk add --no-cache dumb-init redis supervisor

# Create non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

WORKDIR /app

# Copy built dependencies
COPY --from=deps /app/node_modules ./node_modules
COPY --from=prisma /app/node_modules/.prisma ./node_modules/.prisma

# Copy app source
COPY package.json ./
COPY prisma ./prisma/
COPY src ./src/
COPY server.js ./
COPY .env .env

# Copy supervisor config
COPY supervisord.conf /etc/supervisord.conf

# Permissions
RUN chown -R nodejs:nodejs /app

USER nodejs
EXPOSE 8080 6379

CMD ["dumb-init", "supervisord", "-c", "/etc/supervisord.conf"]
