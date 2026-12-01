#!/usr/bin/env bash
#
# deploy.sh — webhook 开发机一键打包上传部署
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
IMAGE="gitlab-webhook:${VERSION}"
TARBALL="dist/gitlab-webhook-image-${VERSION}.tar.gz"

# ── 1. 构建镜像（不存在或 --build 时） ──────────────────────
if [[ "$FORCE_BUILD" == "true" ]] || ! docker image inspect "$IMAGE" &>/dev/null; then
  echo ">> 构建镜像..."
  pnpm --filter @easywork/webhook docker
else
  echo "✓ 镜像已存在: $IMAGE"
fi

# ── 2. 打包部署文件为单个 tarball（扁平结构，无嵌套目录） ───
STAGE="$(mktemp -d)"
cp "$TARBALL" "$STAGE/"
cp docker-compose.yml "$STAGE/"
cp config.example.json "$STAGE/"
cp deploy/webhook-cli "$STAGE/"

TARFILE="$(mktemp -t yq-deploy).tar.gz"
echo ">> 打包部署文件..."
tar -czf "$TARFILE" -C "$STAGE" .

# ── 3. 上传并在服务器执行 ───────────────────────────────────
echo ">> 上传到 $SERVER..."
scp "$TARFILE" "$SERVER:/tmp/yq-webhook-deploy.tar.gz"

# 清理本地临时文件
rm -rf "$STAGE" "$TARFILE"

echo ">> 远程部署..."
ssh "$SERVER" 'bash -s' <<'REMOTE'
set -euo pipefail

DEPLOY_DIR="${WEBHOOK_DIR:-$HOME/gitlab-webhook}"
TARFILE="/tmp/yq-webhook-deploy.tar.gz"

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
IMAGE_FILE="$(ls -t gitlab-webhook-image-*.tar.gz 2>/dev/null | head -1)"
if [[ -z "$IMAGE_FILE" ]]; then
  echo "✗ 未找到镜像文件"
  exit 1
fi
VERSION=$(basename "$IMAGE_FILE" | sed -n 's/.*-\([0-9]*\.[0-9]*\.[0-9]*\)\.tar\.gz/\1/p')

echo "=== webhook 部署 ==="
echo "部署目录: $DEPLOY_DIR"
echo "版本:     $VERSION"
echo ""

# ── 导入镜像 ────────────────────────────────────────────────
echo ">> 导入镜像..."
docker load < "$IMAGE_FILE"
echo "✓ 镜像导入完成"

# ── 配置文件（首次创建，后续保留） ──────────────────────────
FIRST_RUN=false
if [[ ! -f config.local.json ]]; then
  cp config.example.json config.local.json
  FIRST_RUN=true
  echo "✓ 已创建 config.local.json"
else
  echo "✓ config.local.json 已存在，保留"
fi

# ── 注册 webhook-cli ────────────────────────────────────────
chmod +x webhook-cli
if [[ -w /usr/local/bin ]]; then
  cp webhook-cli /usr/local/bin/webhook-cli
else
  sudo cp webhook-cli /usr/local/bin/webhook-cli 2>/dev/null && \
    sudo chmod +x /usr/local/bin/webhook-cli || \
    echo "⚠ 注册 PATH 失败，手动: sudo cp webhook-cli /usr/local/bin/"
fi
echo "✓ webhook-cli 已注册"

# ── 首次部署：提示填配置 ────────────────────────────────────
if [[ "$FIRST_RUN" == "true" ]]; then
  echo ""
  echo "════════════════════════════════════════════"
  echo " ⚠ 首次部署：请先填写配置再启动"
  echo "   vim $DEPLOY_DIR/config.local.json"
  echo ""
  echo " 填好后重新执行部署："
  echo "   bash deploy.sh <server>"
  echo "════════════════════════════════════════════"
  exit 0
fi

# ── 启动 ────────────────────────────────────────────────────
echo ">> 启动服务..."
docker compose up -d
sleep 2

# ── 健康检查 ────────────────────────────────────────────────
echo ">> 健康检查..."
if curl -sf http://localhost:3000/healthz &>/dev/null; then
  echo "✓ 服务正常: $(curl -s http://localhost:3000/healthz)"
else
  echo "⚠ 健康检查失败: docker compose logs --tail=20"
fi

echo ""
echo "  状态:  docker compose ps"
echo "  日志:  docker compose logs -f"
echo "  配置:  webhook-cli show"
REMOTE

echo ""
echo "=== 部署完成 ==="
