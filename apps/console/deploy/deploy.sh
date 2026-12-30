#!/usr/bin/env bash
#
# deploy.sh — console 开发机一键打包上传部署
#
# 用法：
#   bash deploy.sh <server>            # 构建并部署到指定服务器
#   bash deploy.sh <server> --build    # 强制重新构建镜像
#
set -euo pipefail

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
IMAGE="easywork-console:${VERSION}"
TARBALL="dist/easywork-console-image-${VERSION}.tar.gz"

# ── 1. 构建镜像（不存在或 --build 时） ──────────────────────
if [[ "$FORCE_BUILD" == "true" ]] || ! docker image inspect "$IMAGE" &>/dev/null; then
  echo ">> 构建镜像..."
  pnpm --filter @easywork/console docker
else
  echo "✓ 镜像已存在: $IMAGE"
fi

# ── 2. 打包部署文件为单个 tarball（扁平结构） ───────────────
STAGE="$(mktemp -d)"
cp "$TARBALL" "$STAGE/"
cp docker-compose.yml "$STAGE/"

TARFILE="$(mktemp -t yq-deploy).tar.gz"
echo ">> 打包部署文件..."
tar -czf "$TARFILE" -C "$STAGE" .

# ── 3. 上传并在服务器执行 ───────────────────────────────────
echo ">> 上传到 $SERVER..."
scp "$TARFILE" "$SERVER:/tmp/easywork-console-deploy.tar.gz"

rm -rf "$STAGE" "$TARFILE"

echo ">> 远程部署..."
ssh "$SERVER" 'bash -s' <<'REMOTE'
set -euo pipefail

DEPLOY_DIR="${EASYWORK_CONSOLE_DIR:-$HOME/easywork-console}"
TARFILE="/tmp/easywork-console-deploy.tar.gz"

if ! command -v docker &>/dev/null; then
  echo "✗ Docker 未安装"
  exit 1
fi

mkdir -p "$DEPLOY_DIR"
cd "$DEPLOY_DIR"
tar -xzf "$TARFILE"
rm -f "$TARFILE"

IMAGE_FILE="$(ls -t easywork-console-image-*.tar.gz 2>/dev/null | head -1)"
if [[ -z "$IMAGE_FILE" ]]; then
  echo "✗ 未找到镜像文件"
  exit 1
fi

echo "=== easywork-console 部署 ==="
echo "部署目录: $DEPLOY_DIR"
echo ""

echo ">> 导入镜像..."
docker load < "$IMAGE_FILE"
echo "✓ 镜像导入完成"

# ── 首次部署：提示配置 token ────────────────────────────────
if [[ ! -f .env ]]; then
  echo ""
  echo "════════════════════════════════════════════"
  echo " ⚠ 首次部署：请先配置上报 token 再启动"
  echo "   echo 'E2E_UPLOAD_TOKEN=<随机串>' > $DEPLOY_DIR/.env"
  echo "   # 对公网开放读：追加 E2E_PUBLIC_READ=true（匿名只见 public 数据）"
  echo ""
  echo " 配置好重新执行部署："
  echo "   bash deploy.sh <server>"
  echo "════════════════════════════════════════════"
  exit 0
fi

echo ">> 启动服务..."
docker compose --env-file .env up -d
sleep 2

echo ">> 健康检查..."
if curl -sf http://localhost:3100/healthz &>/dev/null; then
  echo "✓ 服务正常: $(curl -s http://localhost:3100/healthz)"
else
  echo "⚠ 健康检查失败: docker compose logs --tail=20"
fi

echo ""
echo "  状态:  docker compose ps"
echo "  日志:  docker compose logs -f"
REMOTE

echo ""
echo "=== 部署完成 ==="
