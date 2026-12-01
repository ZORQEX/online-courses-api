#!/usr/bin/env bash
# Первичная настройка чистого Ubuntu Server 24.04 и первый выпуск приложения.
#   sudo deploy/setup-server.sh <git URL или папка с кодом> [ветка]
# Повторный запуск безопасен: существующие пароли и данные не изменяются.
set -euo pipefail

SOURCE="${1:?укажите git URL или папку с кодом}"
REF="${2:-main}"
NODE_MAJOR="${NODE_MAJOR:-26}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE=/etc/online-courses.env
DATA_DIR=/var/lib/online-courses

[ "$(id -u)" = 0 ] || { echo "запустите через sudo" >&2; exit 1; }

echo "== Пакеты"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg git nginx postgresql ufw openssl >/dev/null

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" != "$NODE_MAJOR" ]; then
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key |
    gpg --dearmor --yes -o /usr/share/keyrings/nodesource.gpg
  echo "deb [signed-by=/usr/share/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y -qq nodejs >/dev/null
fi
echo "node $(node --version), npm $(npm --version)"

echo "== Пользователь и папки"
id courses >/dev/null 2>&1 || useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin courses
install -d -o courses -g courses -m 750 "$DATA_DIR" "$DATA_DIR/covers"
install -d -o courses -g courses -m 755 /opt/online-courses /opt/online-courses/releases
install -d -m 700 /var/backups/online-courses

echo "== База данных и переменные окружения"
systemctl enable --now postgresql >/dev/null 2>&1
if [ ! -f "$ENV_FILE" ]; then
  db_password="$(openssl rand -hex 24)"
  as_postgres() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q "$@"; }
  as_postgres -v pw="$db_password" <<'SQL'
SELECT 'CREATE ROLE courses LOGIN' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'courses') \gexec
ALTER ROLE courses PASSWORD :'pw';
SELECT 'CREATE DATABASE online_courses OWNER courses' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'online_courses') \gexec
SQL
  umask 027
  cat > "$ENV_FILE" <<ENV
NODE_ENV="production"
HOST="127.0.0.1"
PORT="3000"
DATABASE_URL="postgresql://courses:${db_password}@127.0.0.1:5432/online_courses?schema=public"
JWT_SECRET="$(openssl rand -hex 32)"
JWT_EXPIRES_IN="1h"
CORS_ORIGINS=""
TRUST_PROXY="1"
PRISMA_HIDE_UPDATE_MESSAGE="1"
UPLOAD_DIR="$DATA_DIR/covers"
# Почта: пока SMTP не настроен, письма складываются в MAIL_OUTBOX_DIR.
# Для настоящей отправки: MAIL_TRANSPORT="smtp" и заполните SMTP_*.
MAIL_TRANSPORT="file"
MAIL_OUTBOX_DIR="$DATA_DIR/outbox"
SMTP_HOST=""
SMTP_PORT="465"
SMTP_USER=""
SMTP_PASSWORD=""
MAIL_FROM=""
APP_URL="http://$(hostname -I | awk '{print $1}')"
SEED_ADMIN_PASSWORD="Admin-$(openssl rand -hex 6)"
SEED_USER_PASSWORD="Student-$(openssl rand -hex 6)"
ENV
  chown root:courses "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "создан $ENV_FILE (пароли учётных записей: sudo grep SEED $ENV_FILE)"
else
  echo "$ENV_FILE уже есть — не изменяю"
fi

echo "== systemd и Nginx"
install -m 644 "$HERE/online-courses.service" /etc/systemd/system/online-courses.service
systemctl daemon-reload
systemctl enable online-courses >/dev/null 2>&1

install -m 644 "$HERE/nginx-online-courses.conf" /etc/nginx/sites-available/online-courses
ln -sfn /etc/nginx/sites-available/online-courses /etc/nginx/sites-enabled/online-courses
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx >/dev/null 2>&1
systemctl reload nginx

echo "== Первый выпуск"
SEED=1 "$HERE/update.sh" "$SOURCE" "$REF"

echo "== Брандмауэр: открыты только SSH и HTTP"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx HTTP' >/dev/null
ufw --force enable >/dev/null
ufw status

echo "Готово."
