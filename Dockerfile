FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

FROM node:26-slim
# The LLM CLIs the app runs for summaries and recaps.
RUN npm install -g @anthropic-ai/claude-code @openai/codex && npm cache clean --force
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/metafeed.db
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
# Owned by "node": a new Docker volume mounted here takes this owner, so the
# app can write the database, the backups, the voice model and Codex's login.
RUN mkdir -p /data /home/node/.codex && chown node:node /data /home/node/.codex
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
	CMD node -e "fetch('http://127.0.0.1:3000/up').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "build"]
