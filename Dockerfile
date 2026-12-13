FROM node:24-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY --chown=node:node . .
RUN chown node:node /app /app/node_modules
USER node
EXPOSE 3000
CMD ["sh", "docker/start.sh"]
