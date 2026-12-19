# Two True Headlines — single-service production image (Node 24 + node:sqlite)
FROM node:24-slim

WORKDIR /app

# Install workspace dependencies (includes tsx and vite needed to build/run)
COPY package.json package-lock.json ./
COPY engine/package.json ./engine/
COPY content/package.json ./content/
COPY server/package.json ./server/
COPY web/package.json ./web/
COPY analysis/package.json ./analysis/
COPY sim/package.json ./sim/
RUN npm ci --include=dev

# Copy runtime and build sources (never copy local DBs, secrets, or logs)
COPY engine ./engine
COPY content ./content
COPY server ./server
COPY web ./web

# Build web/ strictly in live mode so the mock and answer keys are excluded
ENV VITE_API=live
RUN npx vite build --config web/vite.config.ts && \
    node -e "const fs=require('fs'),p=require('path'),d='web/dist/assets'; for (const f of fs.readdirSync(d)) { const s=fs.readFileSync(p.join(d,f),'utf8'); for (const k of ['answerKey','solutions','createMockWorld']) { if (s.includes(k)) { console.error('LEAK:', f, k); process.exit(1); } } } console.log('web/dist verified clean');"

# Default runtime configuration (override via platform env vars)
ENV PORT=3001
ENV DB_PATH=/var/data/tth.sqlite
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npx", "tsx", "server/src/index.ts"]
