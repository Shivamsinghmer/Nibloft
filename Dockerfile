FROM node:24-alpine
WORKDIR /srv/nibloft
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev --ignore-scripts --no-audit --no-fund
COPY server/*.cjs ./server/
COPY supabase/functions/_shared/guardrails.ts ./supabase/functions/_shared/
COPY src/data/languages.json ./src/data/
ENV NIBLOFT_HOSTED=1 NODE_ENV=production
USER node
CMD ["node", "server/index.cjs"]

