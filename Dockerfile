FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci
COPY apps/api apps/api
RUN npm run build --workspace @aifoto/api

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV MALLOC_ARENA_MAX=2
ENV UV_THREADPOOL_SIZE=1
ENV OMP_NUM_THREADS=1
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --omit=dev && npm cache clean --force
RUN mkdir -p models && node --input-type=module -e "import { createHash } from 'node:crypto'; import { writeFile } from 'node:fs/promises'; const url='https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx'; const data=Buffer.from(await (await fetch(url)).arrayBuffer()); const md5=createHash('md5').update(data).digest('hex'); if(md5!=='8e83ca70e441ab06c318d82300c84806') throw new Error('u2netp checksum mismatch'); await writeFile('models/u2netp.onnx',data);"
COPY --from=build /app/apps/api/dist apps/api/dist
COPY supabase/migrations supabase/migrations
USER node
EXPOSE 3000
CMD ["sh", "-c", "node apps/api/dist/run-migrations.js && exec node apps/api/dist/server.js"]
