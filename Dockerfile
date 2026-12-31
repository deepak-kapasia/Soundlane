FROM node:22-bookworm-slim AS web
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit
COPY backend/src ./src
COPY --from=web /app/frontend/dist /app/frontend/dist
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4176
EXPOSE 4176
USER node
HEALTHCHECK --interval=30s --timeout=4s CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","src/demo.js"]
