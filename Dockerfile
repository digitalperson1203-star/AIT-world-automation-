FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates gosu && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY prisma/schema.prisma ./prisma/
RUN npm ci --include=dev
COPY . .
ARG NEXT_PUBLIC_APP_URL
RUN npm run build && mkdir -p uploads && chown node:node uploads .next
ENV NODE_ENV=production
ENTRYPOINT ["sh", "-c", "chown node:node /app/uploads && exec gosu node \"$@\"", "--"]
CMD ["npm","start"]

