FROM node:22-alpine AS base
WORKDIR /app

COPY package.json bun.lock* package-lock.json* ./
RUN npm install --omit=dev && npm install tsx

COPY shared ./shared
COPY server ./server

ENV NODE_ENV=production
ENV NETCODE_PORT=3001
ENV NETCODE_HOST=0.0.0.0

EXPOSE 3001

HEALTHCHECK --interval=20s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1

CMD ["npx", "tsx", "server/index.ts"]
