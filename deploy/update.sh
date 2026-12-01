#!/usr/bin/env bash
# Выпуск новой версии с резервной копией, smoke-тестом и автоматическим откатом.
#   sudo deploy/update.sh <git URL или папка с кодом> [ветка]
set -euo pipefail

SOURCE="${1:?укажите git URL или папку с кодом}"
REF="${2:-main}"
APP=/opt/online-courses
ENV_FILE=/etc/online-courses.env
DATA_DIR=/var/lib/online-courses
BACKUPS=/var/backups/online-courses
KEEP_RELEASES=3

[ "$(id -u)" = 0 ] || { echo "запустите через sudo" >&2; exit 1; }
[ -f "$ENV_FILE" ] || { echo "нет $ENV_FILE — сначала deploy/setup-server.sh" >&2; exit 1; }

stamp="$(date +%Y%m%d-%H%M%S)"
release="$APP/releases/$stamp"
previous="$(readlink -f "$APP/current" 2>/dev/null || true)"

# Команды приложения выполняются от пользователя courses с переменными из файла окружения.
as_app() {
  runuser -u courses -- env HOME="$DATA_DIR" bash -c "cd '$release' && set -a && . '$ENV_FILE' && set +a && $1"
}

# Переменные, появившиеся в новых версиях, добавляются, если их ещё нет.
add_setting() {
  grep -q "^$1=" "$ENV_FILE" || echo "$1=\"$2\"" >> "$ENV_FILE"
}
# Службе разрешена запись только в $DATA_DIR, поэтому письма должны сохраняться там.
add_setting MAIL_TRANSPORT file
add_setting MAIL_OUTBOX_DIR "$DATA_DIR/outbox"

echo "== Резервная копия базы"
runuser -u postgres -- pg_dump -Fc online_courses > "$BACKUPS/$stamp.dump"
chmod 600 "$BACKUPS/$stamp.dump"
echo "$BACKUPS/$stamp.dump"

echo "== Код"
if [ -d "$SOURCE" ]; then
  install -d "$release"
  tar -C "$SOURCE" --exclude=node_modules --exclude=.git --exclude=.env --exclude=.env.test --exclude=coverage --exclude=./storage/outbox -cf - . |
    tar -C "$release" -xf -
else
  git clone --quiet --depth 1 --branch "$REF" "$SOURCE" "$release"
fi
chown -R courses:courses "$release"

echo "== Зависимости, Prisma Client и миграции"
as_app "npm ci --omit=dev --no-audit --no-fund --loglevel=error"
as_app "npx prisma generate"
as_app "npx prisma migrate deploy"
if [ "${SEED:-0}" = 1 ]; then as_app "node prisma/seed.js"; fi

echo "== Переключение версии"
ln -sfn "$release" "$APP/current"
systemctl restart online-courses

echo "== Smoke-тест"
if ! node "$release/scripts/smoke-test.js" http://127.0.0.1; then
  echo "Smoke-тест не пройден." >&2
  journalctl -u online-courses -n 30 --no-pager >&2
  if [ -n "$previous" ] && [ -d "$previous" ]; then
    echo "Откат на $previous" >&2
    ln -sfn "$previous" "$APP/current"
    systemctl restart online-courses
    rm -rf -- "$release"
    echo "Миграции базы не откатываются; при необходимости восстановите $BACKUPS/$stamp.dump" >&2
  fi
  exit 1
fi

# Старые выпуски удаляются, действующий остаётся всегда.
current="$(readlink -f "$APP/current")"
find "$APP/releases" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +$((KEEP_RELEASES + 1)) |
  while read -r old; do [ "$old" = "$current" ] || rm -rf -- "$old"; done

echo "Выпуск $stamp работает."
