########################################
# Stage 1: Install dependencies
########################################
FROM node:18-alpine AS deps

WORKDIR /app

# Install deps (prefer npm ci when lockfile exists)
COPY package*.json ./
RUN npm ci || npm install

########################################
# Stage 2: Build
########################################
FROM node:18-alpine AS builder

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_APP_NAME
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build Next.js (generates .next including standalone server)
RUN npm run build

########################################
# Stage 3: Runtime
########################################
FROM node:18-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_APP_NAME=${NEXT_PUBLIC_APP_NAME}

# Copy standalone server and static assets
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Expose Next.js default port
EXPOSE 3000

# Use non-root user for better security
USER node

# Start the Next.js server
CMD ["node", "server.js"]


