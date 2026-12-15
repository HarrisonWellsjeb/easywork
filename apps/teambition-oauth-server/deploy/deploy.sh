#!/usr/bin/env bash
#
# deploy.sh — teambition-oauth-server 一键打包上传部署
#
# 用法：
#   bash deploy.sh <server>            # 构建并部署到指定服务器
#   bash deploy.sh <server> --build    # 强制重新构建镜像
#
# 服务器上首次部署会创建 .env（需手动填 TB_APP_ID/TB_APP_SECRET），后续部署保留。
set -euo pipefail

# 过滤掉 pnpm 传入的 -- 分隔符
ARGS=()
for arg in "$@"; do
  [[ "$arg" == "--" ]] && continue
  ARGS+=("$arg")
done
set -- "${ARGS[@]}"

SERVER="${1:?用法: bash deploy.sh <server> [--build]}"
shift || true
FORCE_BUILD=false
for arg in "$@"; do
  case "$arg" in
    --build) FORCE_BUILD=true ;;
  esac
done

DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR"
VERSION="$(node -p "require('./package.json').version")"
IMAGE="teambition-oauth-server:${VERSION}"
TARBALL="dist/teambition-oauth-server-image-${VERSION}.tar.gz"

# ── 1. 构建镜像 ──────────────────────────────────────────────
if [[ "$FORCE_BUILD" == "true" ]] || ! docker image inspect "$IMAGE" &>/dev/null; then
  echo ">> 构建产物..."
  pnpm --filter @easywork/teambition-oauth-server build
  echo ">> 构建镜像（linux/amd64）..."
  docker buildx build --platform linux/amd64 --load -t "$IMAGE" .
  echo ">> 打包镜像..."
  mkdir -p dist
  docker save "$IMAGE" | gzip > "$TARBALL"
else
  echo "✓ 镜像已存在: $IMAGE"
fi

# ── 2. 打包部署文件 ──────────────────────────────────────────
STAGE="$(mktemp -d)"
cp "$TARBALL" "$STAGE/"
cp docker-compose.yml "$STAGE/"

TARFILE="$(mktemp -t yq-oauth-deploy).tar.gz"
echo ">> 打包部署文件..."
tar -czf "$TARFILE" -C "$STAGE" .

# ── 3. 上传并在服务器执行 ────────────────────────────────────
echo ">> 上传到 $SERVER..."
scp "$TARFILE" "$SERVER:/tmp/yq-oauth-deploy.tar.gz"

rm -rf "$STAGE" "$TARFILE"

echo ">> 远程部署..."
ssh "$SERVER" 'bash -s' <<'REMOTE'
set -euo pipefail

DEPLOY_DIR="${OAUTH_SERVER_DIR:-$HOME/teambition-oauth-server}"
TARFILE="/tmp/yq-oauth-deploy.tar.gz"

if ! command -v docker &>/dev/null; then
  echo "✗ Docker 未安装"
  exit 1
fi

# ── 创建部署目录并解压 ──────────────────────────────────────
mkdir -p "$DEPLOY_DIR"
cd "$DEPLOY_DIR"
tar -xzf "$TARFILE"
rm -f "$TARFILE"

# 找到镜像文件
IMAGE_FILE="$(ls -t teambition-oauth-server-image-*.tar.gz 2>/dev/null | head -1)"
if [[ -z "$IMAGE_FILE" ]]; then
  echo "✗ 未找到镜像文件"
  exit 1
fi
VERSION=$(basename "$IMAGE_FILE" | sed -n 's/.*-\([0-9]*\.[0-9]*\.[0-9]*\)\.tar\.gz/\1/p')

echo "=== teambition-oauth-server 部署 ==="
echo "部署目录: $DEPLOY_DIR"
echo "版本:     $VERSION"
echo ""

# ── 导入镜像 ────────────────────────────────────────────────
echo ">> 导入镜像..."
docker load < "$IMAGE_FILE"
echo "✓ 镜像导入完成"

# ── .env 文件（首次创建，后续保留） ─────────────────────────
FIRST_RUN=false
if [[ ! -f .env ]]; then
  cat > .env <<'ENV'
TB_APP_ID=填入你的_APP_ID
TB_APP_SECRET=填入你的_APP_SECRET
TB_API_BASE=https://open.teambition.com/api
GITLAB_APP_ID=填入或留空
GITLAB_APP_SECRET=填入或留空
GITLAB_API_BASE=填入你的GitLab实例地址
FIGMA_APP_ID=填入或留空
FIGMA_APP_SECRET=填入或留空
DINGTALK_APP_KEY=填入或留空
DINGTALK_APP_SECRET=填入或留空
PORT=3001
ENV
  FIRST_RUN=true
  echo "✓ 已创建 .env"
else
  echo "✓ .env 已存在，保留"
fi

# ── 首次部署：提示填配置 ────────────────────────────────────
if [[ "$FIRST_RUN" == "true" ]]; then
  echo ""
  echo "════════════════════════════════════════════"
  echo " ⚠ 首次部署：请先填写 .env 再启动"
  echo "   vim $DEPLOY_DIR/.env"
  echo ""
  echo " 填好后重新执行部署："
  echo "   bash deploy.sh <server>"
  echo "════════════════════════════════════════════"
  exit 0
fi

# ── 启动服务（VERSION 由脚本注入，不进 .env） ───────────────
echo ">> 启动服务..."
VERSION="$VERSION" docker compose up -d
sleep 2

# ── 健康检查 ────────────────────────────────────────────────
echo ">> 健康检查..."
if curl -sf http://localhost:3001/healthz &>/dev/null; then
  echo "✓ 服务正常: $(curl -s http://localhost:3001/healthz)"
else
  echo "⚠ 健康检查失败: docker compose logs --tail=20"
fi

echo ""
echo "  状态:  docker compose ps"
echo "  日志:  docker compose logs -f"
REMOTE

echo ""
echo "=== 部署完成 ==="
