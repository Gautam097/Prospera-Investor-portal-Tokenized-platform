# Stage 1: Install production dependencies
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

# Stage 3: Final runtime
FROM node:18-alpine

RUN apk add --no-cache dumb-init && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

WORKDIR /app
RUN chmod 777 /app/logs
COPY --from=deps /app/node_modules ./node_modules
COPY --from=prisma /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=nodejs:nodejs package.json ./
COPY --chown=nodejs:nodejs prisma ./prisma/
COPY --chown=nodejs:nodejs src ./src/
COPY --chown=nodejs:nodejs server.js ./

# Strip junk from node_modules
RUN find node_modules -name "*.md" -delete && \
    find node_modules -name "*.map" -delete && \
    find node_modules -type d -name "test" -o -name "tests" | xargs rm -rf

RUN mkdir -p uploads && chown nodejs:nodejs uploads

USER nodejs
EXPOSE 8080
CMD ["dumb-init", "node", "server.js"]
