FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
FROM base AS build
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --fetch-retries=3
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build
FROM build AS migrate
COPY prisma ./prisma
COPY prisma.config.ts ./
USER node
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy"]
FROM build AS production-deps
RUN npm prune --omit=dev --no-audit --no-fund
FROM base AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3300
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json .env.defaults ./
USER node
EXPOSE 3300
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 CMD node -e "fetch('http://127.0.0.1:3300/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "--env-file=.env.defaults", "dist/main.js"]
