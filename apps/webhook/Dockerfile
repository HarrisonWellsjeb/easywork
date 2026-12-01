FROM node:24-alpine

WORKDIR /app

COPY dist/server.bundle.js dist/cli.bundle.js dist/package.json ./dist/

EXPOSE 3000

CMD ["node", "dist/server.bundle.js"]
