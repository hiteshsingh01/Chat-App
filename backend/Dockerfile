FROM node:18-alpine

WORKDIR /app

# Copy package files first (Docker layer caching)
COPY package*.json ./
RUN npm install --production

# Copy source code
COPY . .

EXPOSE 5000

# Graceful shutdown support
STOPSIGNAL SIGTERM

CMD ["node", "server.js"]
