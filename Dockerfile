# syntax=docker/dockerfile:1
# Imagem única: API + portal web (/) + app instalável no navegador (/app/) + descarga do APK (/download/app.apk).
# Construir:  docker build -t telemoveis .

# ---------- 1) Portal web (React + Vite) ----------
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---------- 2) App móvel exportada para o navegador (Expo web / PWA) ----------
FROM node:22-alpine AS app
WORKDIR /mobile
ENV CI=1 EXPO_NO_TELEMETRY=1 NODE_OPTIONS=--max-old-space-size=2048
COPY mobile/package.json mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY mobile/ ./
RUN npx expo export --platform web --output-dir dist

# ---------- 3) Servidor ----------
FROM node:22-alpine
WORKDIR /app
# Seguro por omissão: com NODE_ENV=production o servidor recusa PAYMENT_MODE=SIMULATED.
# Para uma demonstração pública defina NODE_ENV=staging (ver docs/HOSPEDAGEM.md).
ENV NODE_ENV=production PORT=4000
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend/ ./
COPY --from=web /web/dist ./public
COPY --from=app /mobile/dist ./public/app
RUN mkdir -p downloads uploads && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/health" >/dev/null || exit 1
# Migra a base de dados (idempotente), cria o administrador (e a demonstração se SEED_DEMO estiver definido) e arranca.
CMD ["sh", "-c", "node scripts/migrate.js && node scripts/seed.js ${SEED_DEMO:+--demo} && exec node src/server.js"]
