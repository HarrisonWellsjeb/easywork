# Next standalone 运行镜像：构建产物已含精简 node_modules，无需安装依赖。
# 注意两点：
# 1) pnpm monorepo 下 standalone 按仓库结构嵌套，入口在 apps/site/server.js；
# 2) rewrites 在 build 时烘焙进 .next/required-server-files.json，
#    EASYWORK_CONSOLE_URL 取构建时的值（docker 脚本已显式传入）。
FROM node:24-alpine

WORKDIR /app

COPY .next/standalone ./
COPY .next/static ./apps/site/.next/static
COPY public ./apps/site/public

WORKDIR /app/apps/site

ENV HOSTNAME=0.0.0.0
ENV PORT=80

CMD ["node", "server.js"]
