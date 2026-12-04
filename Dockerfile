# 운영 이미지
#   docker build -t nest-app .            (ARM64 대상이면 --platform linux/arm64 --provenance=false)
# 환경변수는 실행 환경(ECS 등)이 넣는다(.env 를 쓰지 않는다). 마이그레이션은 같은 이미지로 일회성 컨테이너를 띄워 /app 기준으로 실행한다:
#   node node_modules/typeorm/cli.js migration:run -d dist/database/typeorm.config.js

# 1) 빌드 — 개발 의존성까지 설치해 dist 를 만든다
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

COPY . .
RUN yarn build

# 2) 운영 의존성 — 실행에 필요한 패키지만
FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --production && yarn cache clean

# 3) 실행 — 소스 · 개발 의존성 · .env 없이 dist 와 운영 의존성만
FROM node:22-alpine AS runner
# 베이스 이미지 OS 패키지 보안 패치 적용
RUN apk upgrade --no-cache
ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY package.json ./

# root 로 실행하지 않는다 — /app 은 읽기 전용으로 쓴다(로그는 stdout 만, 파일을 쓰지 않는다)
USER node

EXPOSE 3000
CMD ["node", "dist/main.js"]
