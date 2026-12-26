FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

FROM node:26-slim
# The LLM CLIs the app runs for tags, summaries, chat and recaps.
RUN npm install -g @anthropic-ai/claude-code @openai/codex && npm cache clean --force
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/metafeed.db
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build
USER node
EXPOSE 3000
CMD ["node", "build"]
