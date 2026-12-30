FROM node:22-bookworm-slim

WORKDIR /app

# Prisma's query engine needs OpenSSL present at runtime on this base image.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production schema changes are applied explicitly through reviewed Prisma migrations.
# Container startup only connects to PostgreSQL; it never runs schema synchronization.
# Hosts can override the default command with `node dist/deploy-commands.js`
# after the image is built if they need to register slash commands separately.
CMD ["npm", "start"]
