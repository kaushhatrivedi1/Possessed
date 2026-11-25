# Possessed — the full live stack (3 Wanderly instances + the web app) in one container.
# The web app and Wanderly run TypeScript directly through tsx; no build step.
# Node must be >= 22.13 for the built-in node:sqlite module (event store + auth).
FROM node:22-bookworm-slim

# pnpm, pinned to match the repo's lockfile (lockfileVersion 9.0).
RUN corepack enable && corepack prepare pnpm@12.21.0 --activate

WORKDIR /app

# Install against the committed lockfile. Dev deps are required at runtime (tsx), so keep them.
# A clean install is mandatory: native deps (esbuild) are platform-specific and must not be
# copied from a macOS host — .dockerignore excludes node_modules for exactly this reason.
COPY . .
RUN pnpm install --frozen-lockfile --prod=false \
    && pnpm rebuild esbuild 2>/dev/null || true

# Only the web app is exposed; the three Wanderly instances stay internal to the container.
EXPOSE 3300

# demo.mjs spawns and supervises all four processes; "live" runs them on Amazon Bedrock.
CMD ["node", "scripts/demo.mjs", "live"]
