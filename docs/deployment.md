# Развёртывание

Приложение разворачивается двумя способами: на платформе Render и на собственном сервере Ubuntu.

## Render

Всё описано в [`render.yaml`](../render.yaml): веб-сервис Node.js и база PostgreSQL.

1. Загрузить репозиторий на GitHub.
2. В [панели Render](https://dashboard.render.com) выбрать **New → Blueprint** и указать репозиторий.
3. Ввести значения `SEED_ADMIN_PASSWORD` и `SEED_USER_PASSWORD` (минимум 8 символов), данные почты `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` и адрес сайта `APP_URL`. `JWT_SECRET` Render создаст сам.
4. Дождаться сборки. При запуске выполняются `prisma migrate deploy`, `prisma/seed.js` и `server.js`.
5. Проверить выпуск: `node scripts/smoke-test.js https://АДРЕС.onrender.com`.

Особенности бесплатного тарифа (проверьте актуальные условия на сайте Render):

- сервис засыпает без запросов, и первый ответ после паузы приходит с задержкой;
- исходящие соединения на почтовые порты 25, 465 и 587 [заблокированы](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports): выберите почтовый сервис с портом 2525 (уже указан в `render.yaml`) или платный тариф. Без почты новые пользователи не получат код;
- диск временный: загруженные обложки пропадают при перезапуске, картинки начальных курсов остаются (они лежат в репозитории);
- бесплатная база PostgreSQL выдаётся на ограниченный срок.

После публикации проверьте, что ограничение частоты запросов считается по адресу клиента. Если все посетители получают общий лимит, увеличьте `TRUST_PROXY`.

## Ubuntu Server 24.04

![Схема развёртывания](diagrams/deployment.png)

| Что | Где |
|---|---|
| Выпуски приложения | `/opt/online-courses/releases/<дата-время>`, ссылка `current` |
| Секреты и настройки | `/etc/online-courses.env` (владелец root, группа courses, права 640) |
| Загруженные обложки | `/var/lib/online-courses/covers` |
| Письма без SMTP | `/var/lib/online-courses/outbox` |
| Резервные копии базы | `/var/backups/online-courses` |
| Служба | `online-courses.service` (пользователь `courses`) |
| Прокси | `/etc/nginx/sites-available/online-courses` |

### Первая установка

```bash
git clone https://github.com/ВАШ_ЛОГИН/online-courses-api.git
cd online-courses-api
sudo deploy/setup-server.sh https://github.com/ВАШ_ЛОГИН/online-courses-api.git
```

Вместо адреса репозитория можно передать папку с кодом: `sudo deploy/setup-server.sh "$PWD"`.

Скрипт ставит Node.js, PostgreSQL и Nginx, создаёт пользователя, базу и файл окружения со случайными паролями, включает службу и брандмауэр, выполняет первый выпуск и smoke-тест. Пароли учётных записей:

```bash
sudo grep SEED /etc/online-courses.env
```

### Почта на сервере

Сразу после установки письма складываются в `/var/lib/online-courses/outbox` и никуда не отправляются. Для настоящей отправки отредактируйте `/etc/online-courses.env`: `MAIL_TRANSPORT="smtp"`, заполните `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, проверьте `APP_URL` и выполните `sudo systemctl restart online-courses`.

Прочитать последнее письмо без SMTP: `sudo sh -c 'cat "$(ls -t /var/lib/online-courses/outbox/*.json | head -1)"'`.

### Обновление

```bash
sudo deploy/update.sh https://github.com/ВАШ_ЛОГИН/online-courses-api.git main
```

Порядок действий скрипта: резервная копия базы → получение кода в новую папку → `npm ci` → `prisma generate` → `prisma migrate deploy` → переключение ссылки `current` → перезапуск службы → smoke-тест. Если smoke-тест не пройден, возвращается предыдущий выпуск, а неудачный удаляется.

### Контрольный список обновления и проверки

До обновления:

- [ ] тесты в GitHub Actions пройдены для нужного коммита;
- [ ] новые переменные окружения добавлены в `/etc/online-courses.env`;
- [ ] миграции совместимы с предыдущей версией кода (откат кода не откатывает базу);
- [ ] на диске есть место: `df -h`.

Обновление:

- [ ] `sudo deploy/update.sh <репозиторий> <ветка>` завершился строкой «Выпуск … работает»;
- [ ] путь резервной копии из вывода записан.

После обновления:

- [ ] `systemctl is-active online-courses nginx postgresql` — три раза `active`;
- [ ] `curl http://АДРЕС/api/health` — `status: ok`, `database: up`, ожидаемая `version`;
- [ ] `node scripts/smoke-test.js http://АДРЕС` — все проверки пройдены;
- [ ] вход: `SMOKE_EMAIL=… SMOKE_PASSWORD=… node scripts/smoke-test.js http://АДРЕС`;
- [ ] в браузере открываются каталог, карточка курса и вход;
- [ ] регистрация присылает письмо с кодом, а тестовая оплата — код и чек;
- [ ] `sudo journalctl -u online-courses -n 50` без ошибок;
- [ ] `sudo ufw status` — открыты только SSH и HTTP.

### Диагностика

```bash
sudo systemctl status online-courses
sudo journalctl -u online-courses -f
sudo nginx -t
```

### Откат и восстановление

Вернуть предыдущий выпуск вручную:

```bash
ls /opt/online-courses/releases
sudo ln -sfn /opt/online-courses/releases/ПРЕДЫДУЩИЙ /opt/online-courses/current
sudo systemctl restart online-courses
```

Восстановить базу из копии (текущие данные будут заменены):

```bash
sudo systemctl stop online-courses
sudo cat /var/backups/online-courses/ФАЙЛ.dump |
  sudo -u postgres pg_restore --clean --if-exists -d online_courses
sudo systemctl start online-courses
```

### HTTPS

Для учебного сервера без домена используется HTTP. С доменом сертификат подключается так: `sudo apt install certbot python3-certbot-nginx && sudo certbot --nginx -d ваш-домен.kz`, затем `sudo ufw allow 'Nginx HTTPS'`.
