FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates openssl gosu fontconfig fonts-dejavu-core \
    && fc-cache -f \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY requirements-verification.txt ./
RUN python3 -m venv /opt/verification \
    && /opt/verification/bin/pip install --no-cache-dir -r requirements-verification.txt
COPY tsconfig.json ./
COPY src ./src
COPY knowledge ./knowledge
COPY scripts/copy-contracts.cjs ./scripts/copy-contracts.cjs
COPY scripts/admin-grant.cjs ./scripts/admin-grant.cjs
RUN npx prisma generate && npm run build \
    && mkdir -p /app/uploads && chown -R node:node /app/uploads \
    && ln -s /data/private-uploads /app/private-uploads
COPY scripts/docker-entrypoint.sh /usr/local/bin/artmarket-entrypoint
RUN sed -i 's/\r$//' /usr/local/bin/artmarket-entrypoint && chmod +x /usr/local/bin/artmarket-entrypoint
ENV NODE_ENV=production PORT=4000 VERIFICATION_PYTHON=/opt/verification/bin/python
EXPOSE 4000
ENTRYPOINT ["artmarket-entrypoint"]
CMD ["node", "dist/server.js"]
