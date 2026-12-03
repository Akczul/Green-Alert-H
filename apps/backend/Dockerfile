# Backend principal Express (Node.js 24). Multietapa: dependencias de producción desde el lockfile
# en una etapa y una imagen final sin herramientas de compilación, ejecutada como usuario sin privilegios.
FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

FROM node:24-alpine@sha256:da569d43a16b0fb87cfd57abdbf55e8bf7175a19683ebca4328bbddb68061a4c AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
# uploads es un volumen: se crea con el dueño correcto para que Docker herede los permisos.
RUN apk --no-cache upgrade \
    && mkdir -p uploads && chown node:node uploads \
    && rm -rf /usr/local/lib/node_modules/npm /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg
# Las fuentes cambian con más frecuencia: conservar la capa de parches al reconstruir código.
COPY --chown=node:node . .
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
