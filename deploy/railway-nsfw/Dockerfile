FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY classifier.cjs server.cjs smoke.cjs ./
ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=256
USER node
EXPOSE 8080
CMD ["node", "server.cjs"]
