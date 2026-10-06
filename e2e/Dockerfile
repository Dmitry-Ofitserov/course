FROM mcr.microsoft.com/playwright:v1.49.0-jammy

WORKDIR /e2e
COPY package.json package-lock.json ./
RUN npm ci && chmod -R a+rX /e2e

ENTRYPOINT ["npx", "playwright", "test"]
