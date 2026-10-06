FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS test
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
COPY --from=fixtures . /fixtures
ENV TEST_FIXTURES_DIR=/fixtures
RUN npm test && touch /unit-tests-passed

FROM node:20-slim AS builder
WORKDIR /app
ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
COPY --from=test /unit-tests-passed /tmp/unit-tests-passed
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN node scripts/copy-pyodide.mjs
RUN npm run build

FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000
CMD ["node", "server.js"]
