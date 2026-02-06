FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY build ./build

ENV NODE_ENV=production

CMD ["node", "build/index.js"]