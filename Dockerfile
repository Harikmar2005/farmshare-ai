# Stage 1: Install dependencies and build Vite client bundle
FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Lean production image with non-root user
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

RUN apk add --no-cache python3 make g++ && \
    addgroup -S farmshare && adduser -S farmshare -G farmshare

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && \
    apk del python3 make g++ && \
    npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY server.ts ./server.ts
COPY server ./server
COPY shared ./shared
COPY public ./public

RUN mkdir -p /app/uploads /app/data && chown -R farmshare:farmshare /app

USER farmshare
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npm", "start"]
