FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data

COPY package.json server.js ./
COPY lib ./lib
COPY public ./public

# Carpeta de datos (calendario y fotos/videos). Móntala como disco persistente.
RUN mkdir -p /data && chown node:node /data
USER node

VOLUME ["/data"]
EXPOSE 3000

CMD ["node", "server.js"]
