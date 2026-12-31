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
# 版本经位置参数传入：远程同步 compose 镜像 tag（单一来源 = package.json，升版跑本脚本即可）
ssh "$SERVER" "bash -s -- '$VERSION'" <<'REMOTE'
set -euo pipefail
VERSION="${1:?缺版本号参数}"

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
sed -i "s|easywork-console:[0-9][0-9.]*|easywork-console:$VERSION|" docker-compose.yml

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

echo ">> 启动服务..."
if [[ -f .env ]]; then
  docker compose --env-file .env up -d
else
  docker compose up -d
fi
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
