# Конспект: REST API системы управления онлайн-курсами

Курсовая работа и учебная практика по ПМ4 «Разработка браузерных приложений».
Серверное приложение на Node.js и Express с базой PostgreSQL (Prisma ORM), подтверждением почты, JWT-аутентификацией, ролями, тестовой оплатой и веб-клиентом.

![Главная страница](docs/screenshots/home.jpg)

## Содержание

- [Возможности](#возможности)
- [Технологии](#технологии)
- [ER-диаграмма](#er-диаграмма)
- [Структура проекта](#структура-проекта)
- [Установка и запуск](#установка-и-запуск)
- [Проверка CRUD, JWT и прав](#проверка-crud-jwt-и-прав)
- [Почта](#почта)
- [Тестовая оплата](#тестовая-оплата)
- [Матрица прав](#матрица-прав)
- [Документация API](#документация-api)
- [Веб-клиент](#веб-клиент)
- [Безопасность](#безопасность)
- [Тесты и CI](#тесты-и-ci)
- [Развёртывание](#развёртывание)
- [Ограничения](#ограничения)

## Возможности

- Каталог с поиском, фильтрами по направлению, уровню и цене, сортировкой и страницами.
- Авторские курсы: автор с биографией, «чему вы научитесь», итоговый проект и программа.
- В уроке — текст с примерами кода, практическое задание, совет автора и мини-тест.
- Прогресс по урокам и сертификат с проверяемым номером после всех уроков.
- Регистрация с кодом из письма, вход по JWT, восстановление пароля, роли `user` и `admin`.
- Корзина, заявка и тестовая оплата картой с подтверждением кодом, чек и возврат.
- Письма: коды, новая заявка, чек, отмена, сертификат.
- Отзывы и рейтинг курса: оценка от 1 до 5 и комментарий от студента с оплаченным курсом, сводка по оценкам, сортировка каталога по рейтингу, удаление отзывов администратором.
- Управление курсами, уроками, авторами, направлениями и заявками; загрузка обложек.
- Тёмная тема веб-клиента: переключатель в шапке, выбор запоминается.

## Технологии

Node.js 26 LTS (JavaScript, ES Modules), Express 5, Prisma ORM 7, PostgreSQL, JWT, Argon2id, Nodemailer, express-validator, Helmet, CORS, express-rate-limit, Multer, Jest, Supertest, GitHub Actions. Клиент — HTML, CSS и JavaScript без сборки.

## ER-диаграмма

![ER-диаграмма](docs/diagrams/er.png)

| Связь | Кратность | При удалении |
|---|---|---|
| Category → Course | 1 : N | категория с курсами не удаляется |
| Author → Course | 0..1 : N | автор с курсами не удаляется |
| Course → Lesson | 1 : N | уроки удаляются вместе с курсом |
| User → Order | 1 : N | заявки удаляются вместе с пользователем |
| Order → Enrollment | 1 : N | записи удаляются вместе с заявкой |
| User → Enrollment | 1 : N | записи удаляются вместе с пользователем |
| Course → Enrollment | 1 : N | курс с записями не удаляется |
| User, Lesson → LessonProgress | 1 : N | прогресс удаляется вместе с пользователем или уроком |
| User → EmailCode | 1 : N | коды удаляются вместе с пользователем |
| Order → Payment | 1 : N | платежи удаляются вместе с заявкой |
| User → Review | 1 : N | отзывы удаляются вместе с пользователем |
| Course → Review | 1 : N | отзывы удаляются вместе с курсом |

`Enrollment` связывает студентов и курсы (многие ко многим). Поле `is_active` равно `true` у действующей записи и `NULL` у отменённой. PostgreSQL считает значения `NULL` различными, поэтому уникальный индекс `(user_id, course_id, is_active)` запрещает вторую действующую запись, но не мешает записаться снова после отмены.

## Структура проекта

```text
├── app.js, server.js      сборка приложения Express и запуск
├── config/                переменные окружения, клиент Prisma
├── routes/                адреса, методы и цепочки middleware
├── controllers/           чтение запроса и формирование ответа
├── services/              бизнес-логика и запросы Prisma
├── middleware/            JWT и роли, проверка данных, загрузка, лимиты, ошибки
├── validators/            правила проверки полей
├── errors/, utils/        тип ошибки и вспомогательные функции
├── prisma/                schema.prisma, миграции, seed
├── frontend/              веб-клиент
├── tests/                 unit и integration
├── scripts/               smoke-тест, локальный почтовый ящик, проверка почты
├── deploy/                systemd, Nginx, скрипты установки и обновления
└── docs/                  диаграммы, развёртывание, коллекция запросов
```

![Путь запроса](docs/diagrams/architecture.png)

Route → Controller → Service → Prisma → PostgreSQL. Бизнес-логика находится только в сервисах; все ошибки обрабатывает `middleware/errorHandler.js`.

## Установка и запуск

### 1. Node.js и PostgreSQL

- **Node.js** 22.12 или новее (рекомендуется 26 LTS): установщик с [nodejs.org](https://nodejs.org) или менеджер версий (`nvm`, `mise`). Проверка: `node --version`.
- **PostgreSQL** 14 или новее:
  - Windows и macOS — установщик с [postgresql.org/download](https://www.postgresql.org/download/);
  - Ubuntu — `sudo apt install postgresql`;
  - Docker — `docker run -d --name courses-db -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:18-alpine`.

### 2. Код и база данных

```bash
git clone https://github.com/ZORQEX/online-courses-api.git
cd online-courses-api
npm ci
```

Откройте [`prisma/create-database.sql`](prisma/create-database.sql), замените `CHANGE_ME` на свой пароль и выполните файл от имени суперпользователя:

```bash
psql -U postgres -h localhost -f prisma/create-database.sql
```

На Ubuntu: `sudo -u postgres psql < prisma/create-database.sql`.

### 3. Файл .env

```bash
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
```

| Переменная | Что указать |
|---|---|
| `DATABASE_URL` | пароль из предыдущего шага, порт своего PostgreSQL |
| `JWT_SECRET` | случайная строка от 32 символов: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` |
| `SEED_ADMIN_PASSWORD`, `SEED_USER_PASSWORD` | пароли тестовых учётных записей (от 8 символов) |
| `CORS_ORIGINS` | адреса отдельных веб-клиентов, если они есть |
| `MAIL_TRANSPORT`, `SMTP_*` | `file` — локальный ящик, `smtp` — настоящая почта (см. [Почта](#почта)) |

Остальные значения описаны комментариями в `.env.example`. Файл `.env` в Git не попадает.

### 4. Prisma, данные и запуск

```bash
npm run db:generate    # Prisma Client
npm run db:deploy      # миграции
npm run db:seed        # тестовые данные, повторный запуск ничего не дублирует
npm start
```

Во втором окне терминала запустите локальный почтовый ящик, чтобы видеть коды:

```bash
npm run mailbox        # http://localhost:8025
```

Клиент: <http://localhost:3000>, проверка состояния: <http://localhost:3000/api/health>.

Тестовые учётные записи (пароли — из вашего `.env`):

| Email | Роль | Данные после seed |
|---|---|---|
| `admin@example.com` | admin | — |
| `student@example.com` | user | оплаченная и неоплаченная заявки, 2 пройденных урока |
| `student2@example.com` | user | оплаченная заявка и сертификат |

Тестовые учётные записи уже подтверждены. Новые аккаунты подтверждаются кодом из письма. Если база осталась от прошлой версии, `npm run db:migrate` (или `db:deploy`) помечает существующих пользователей подтверждёнными, а `db:seed` добавляет авторов, задания и тесты только туда, где их нет.

## Проверка CRUD, JWT и прав

Готовая коллекция всех запросов: [`docs/requests.http`](docs/requests.http) (расширение REST Client для VS Code).

### Получение JWT (bash)

Подставьте пароли из `.env`.

```bash
login() {
  curl -s http://localhost:3000/api/auth/login -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"$2\"}" |
    node -pe 'JSON.parse(require("fs").readFileSync(0)).data.accessToken'
}
ADMIN=$(login admin@example.com 'ПАРОЛЬ_АДМИНИСТРАТОРА')
STUDENT=$(login student@example.com 'ПАРОЛЬ_СТУДЕНТА')
```

### CRUD курса

```bash
# создать (201); в ответе будет id — подставьте его вместо 10
curl -i http://localhost:3000/api/courses -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Git на практике","description":"Коммиты, ветки и GitHub","price":15000,"level":"beginner","categoryId":1}'
# список и один курс (200)
curl -i "http://localhost:3000/api/courses?search=git" -H "Authorization: Bearer $ADMIN"
curl -i http://localhost:3000/api/courses/10
# изменить (200)
curl -i -X PATCH http://localhost:3000/api/courses/10 -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' -d '{"price":12000}'
# удалить (200)
curl -i -X DELETE http://localhost:3000/api/courses/10 -H "Authorization: Bearer $ADMIN"
```

### Права user и admin

```bash
curl -i http://localhost:3000/api/orders                                       # 401: нет токена
curl -i http://localhost:3000/api/orders -H "Authorization: Bearer $STUDENT"   # 403: роль user
curl -i http://localhost:3000/api/orders -H "Authorization: Bearer $ADMIN"     # 200: администратор
```

### То же в PowerShell

```powershell
$body = @{ email = "admin@example.com"; password = "ПАРОЛЬ_АДМИНИСТРАТОРА" } | ConvertTo-Json
$admin = (Invoke-RestMethod http://localhost:3000/api/auth/login -Method Post -ContentType "application/json" -Body $body).data.accessToken
Invoke-RestMethod http://localhost:3000/api/orders -Headers @{ Authorization = "Bearer $admin" } | ConvertTo-Json -Depth 6
```

### Регистрация и подтверждение почты

```bash
curl -i http://localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Тест","email":"test@example.com","password":"Passw0rd123"}'     # 201, письмо с кодом
curl -i http://localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"Passw0rd123"}'                    # 403 EMAIL_NOT_VERIFIED
# код возьмите в http://localhost:8025
curl -i http://localhost:3000/api/auth/verify -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","code":"123456"}'                             # 200 и accessToken
```

## Почта

| Режим | Настройка | Куда уходят письма |
|---|---|---|
| Локальный (по умолчанию) | `MAIL_TRANSPORT=file` | файлы в `storage/outbox`, просмотр `npm run mailbox` |
| Настоящая почта | `MAIL_TRANSPORT=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | на адрес получателя |
| Тесты | `memory` | в память теста |

Для Gmail, Mail.ru и Яндекса нужен «пароль приложения», а не обычный пароль. Проверка настроек: `node scripts/send-test-mail.js ваш@адрес`.

Коды состоят из 6 цифр, действуют 10 минут и допускают 5 попыток; новый код отправляется не чаще раза в минуту. В базе хранится только HMAC кода.

## Тестовая оплата

![Страница оплаты](docs/screenshots/payment.jpg)

Настоящих списаний нет, принимаются только эти номера (любой будущий срок и CVC из трёх цифр):

| Карта | Результат |
|---|---|
| 4242 4242 4242 4242 | оплата проходит |
| 5555 5555 5555 4444 | оплата проходит |
| 4000 0000 0000 0002 | банк отклоняет (402) |
| 4000 0000 0000 9995 | недостаточно средств (402) |

1. `POST /api/orders/:id/payments` — проверка карты, письмо с кодом (аналог 3-D Secure).
2. `POST /api/payments/:id/confirm` — три попытки, 10 минут; заявка получает статус `paid`, приходит чек.
3. Отмена оплаченной заявки администратором помечает платёж `refunded`.

Номер карты и CVC не сохраняются: в базе только платёжная система и 4 последние цифры. Модуль `services/bankSimulator.js` в рабочем проекте заменяется эквайрингом банка.

## Матрица прав

| Действие | guest | user | admin |
|---|:-:|:-:|:-:|
| Каталог, карточка курса, программа, направления | да | да | да |
| Курсы, снятые с публикации | нет | только те, на которые записан | да |
| Регистрация, подтверждение почты, вход, смена пароля | да | да | да |
| Страницы авторов, проверка сертификата | да | да | да |
| Свой профиль | нет | да | да |
| Оформить заявку, мои заявки, мои курсы | нет | да | да |
| Оплатить заявку | нет | только свою | только свою |
| Чек | нет | только свой | любой |
| Мини-тест и прогресс | нет | после оплаты курса | да |
| Посмотреть заявку по id | нет | только свою | любую |
| Отменить неоплаченную заявку | нет | только свою | через смену статуса |
| Текст урока | нет | после оплаты курса | да |
| Создать, изменить, удалить курс, урок, автора, направление | нет | нет | да |
| Загрузить обложку | нет | нет | да |
| Все заявки, смена статуса, список студентов курса | нет | нет | да |
| Читать отзывы о курсе | да | да | да |
| Оставить, изменить и удалить свой отзыв | нет | после записи на курс | нет |
| Удалить любой отзыв | нет | нет | да |

Правила проверки: токен принимается только из заголовка `Authorization: Bearer <accessToken>`; проверяются подпись HS256, срок действия, издатель и получатель; пользователь и его роль на каждом запросе читаются из базы. Владелец ресурса определяется по `req.user.id`; `userId` и `role` из тела запроса не используются.

## Документация API

Базовый адрес: `http://localhost:3000`.

- Тела запросов и ответы — JSON. Единственное исключение — загрузка обложки (`multipart/form-data`).
- Успешный ответ: `{ "data": … }`, для списка курсов дополнительно `meta`.
- Ошибка: `{ "error": { "status", "message", "details" } }`; `details` перечисляет неверные поля.

| Статус | Когда |
|---|---|
| 200 / 201 | успешно / создано |
| 400 | неверные данные или JSON, неверный или просроченный код |
| 402 | платёж отклонён |
| 401 | нет токена, токен неверен или просрочен, неверный пароль |
| 403 | роли или прав недостаточно, почта не подтверждена |
| 404 | ресурс или маршрут не найден |
| 409 | конфликт: занятое значение, повторная запись, недопустимый переход |
| 413 | слишком большое тело запроса или файл |
| 429 | превышено число запросов (общий 300, вход и регистрация 10, коды и оплата 30 за 15 минут) |
| 500 | внутренняя ошибка без технических подробностей |
| 503 | `/api/health`: база данных недоступна |

Любой маршрут, кроме `/api/health`, может вернуть 429, и любой — 500.

Значения в примерах получены от работающего приложения; длинные строки и массивы сокращены, токен заменён на `<accessToken>`.

| Метод | URL | Назначение | Доступ |
|---|---|---|---|
| GET | `/api/health` | Проверка состояния приложения и базы данных | guest |
| GET | `/api` | Список ресурсов API | guest |
| GET | `/api/config` | Открытые настройки: тестовые карты и локальная почта | guest |
| POST | `/api/auth/register` | Регистрация пользователя с ролью user и отправка кода на почту | guest |
| POST | `/api/auth/resend` | Отправить код подтверждения ещё раз (не чаще раза в минуту) | guest |
| POST | `/api/auth/verify` | Подтвердить почту кодом из письма и получить JWT | guest |
| POST | `/api/auth/password/forgot` | Запросить код для смены пароля | guest |
| POST | `/api/auth/password/reset` | Задать новый пароль по коду и войти | guest |
| POST | `/api/auth/login` | Вход и получение JWT | guest |
| GET | `/api/auth/me` | Профиль владельца токена | user |
| GET | `/api/authors` | Список авторов с числом курсов | guest |
| GET | `/api/authors/:id` | Автор и его курсы | guest |
| POST | `/api/authors` | Добавить автора | admin |
| PATCH | `/api/authors/:id` | Изменить автора | admin |
| DELETE | `/api/authors/:id` | Удалить автора без курсов | admin |
| GET | `/api/categories` | Список направлений с числом курсов | guest |
| GET | `/api/categories/:id` | Направление и его курсы (связанный запрос) | guest |
| POST | `/api/categories` | Создать направление | admin |
| PATCH | `/api/categories/:id` | Изменить направление | admin |
| DELETE | `/api/categories/:id` | Удалить пустое направление | admin |
| GET | `/api/courses` | Каталог курсов с фильтрами и страницами | guest |
| GET | `/api/courses/:id` | Карточка курса: направление, автор, навыки, проект и программа | guest |
| POST | `/api/courses` | Создать курс | admin |
| PATCH | `/api/courses/:id` | Изменить часть полей курса | admin |
| POST | `/api/courses/:id/cover` | Загрузить обложку курса | admin |
| GET | `/api/courses/:courseId/lessons` | Программа курса без текстов уроков, с отметками о прохождении | guest |
| POST | `/api/courses/:courseId/lessons` | Добавить урок в курс | admin |
| GET | `/api/lessons/:id` | Урок: текст, практика, совет и мини-тест (без номера верного ответа) | user |
| POST | `/api/lessons/:id/answer` | Ответить на мини-тест и засчитать урок | user |
| PATCH | `/api/lessons/:id` | Изменить урок | admin |
| DELETE | `/api/lessons/:id` | Удалить урок | admin |
| DELETE | `/api/courses/:id` | Удалить курс вместе с уроками и обложкой | admin |
| POST | `/api/orders` | Оформить заявку на выбранные курсы | user |
| POST | `/api/orders/:id/payments` | Начать тестовую оплату: проверка карты и код на почту | user |
| POST | `/api/payments/:id/resend` | Отправить код оплаты ещё раз | user |
| POST | `/api/payments/:id/confirm` | Подтвердить оплату кодом из письма | user |
| GET | `/api/payments/:id` | Чек по платежу | user |
| GET | `/api/orders/my` | Заявки текущего пользователя | user |
| GET | `/api/orders/:id` | Одна заявка | user |
| GET | `/api/orders` | Все заявки с данными студентов | admin |
| PATCH | `/api/orders/:id/status` | Подтвердить оплату или отменить заявку | admin |
| PATCH | `/api/orders/:id/cancel` | Отменить свою неоплаченную заявку | user |
| GET | `/api/enrollments/my` | Мои курсы: оплата, прогресс, следующий урок и сертификат | user |
| GET | `/api/courses/:id/students` | Студенты, записанные на курс | admin |
| GET | `/api/certificates/:code` | Проверить подлинность сертификата по номеру | guest |
| GET | `/api/courses/:courseId/reviews` | Отзывы о курсе со сводкой: средняя оценка и число оценок каждого значения | guest |
| GET | `/api/courses/:courseId/reviews/my` | Мой отзыв о курсе и право его оставить | user |
| PUT | `/api/courses/:courseId/reviews/my` | Оставить или изменить свой отзыв | user |
| DELETE | `/api/courses/:courseId/reviews/my` | Удалить свой отзыв | user |
| DELETE | `/api/reviews/:id` | Удалить отзыв (модерация) | admin |

### Служебные

#### GET /api/health

- **Назначение:** Проверка состояния приложения и базы данных.
- **Доступ:** все (guest).
- **Параметры:** нет.
- **Заголовки:** не требуются.
- **Успех:** 200.
- **Ошибки:** 503 база данных недоступна.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/health
```

Пример ответа (200):

```json
{
  "data": {
    "status": "ok",
    "database": "up",
    "version": "1.0.0",
    "uptimeSeconds": 1
  }
}
```

#### GET /api

- **Назначение:** Список ресурсов API.
- **Доступ:** все (guest).
- **Параметры:** нет.
- **Заголовки:** не требуются.
- **Успех:** 200.
- **Ошибки:** 429 превышен лимит запросов.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api
```

Пример ответа (200):

```json
{
  "data": {
    "name": "Online Courses API",
    "resources": [
      "/api/auth",
      "/api/authors"
    ]
  }
}
```

#### GET /api/config

- **Назначение:** Открытые настройки: тестовые карты и локальная почта.
- **Доступ:** все (guest).
- **Параметры:** нет.
- **Заголовки:** не требуются.
- **Успех:** 200.
- **Ошибки:** 429.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/config
```

Пример ответа (200):

```json
{
  "data": {
    "mailPreviewUrl": "http://localhost:8025",
    "payments": {
      "mode": "test",
      "testCards": [
        {
          "number": "4242424242424242",
          "brand": "Visa",
          "result": "Оплата пройдёт"
        },
        {
          "number": "5555555555554444",
          "brand": "Mastercard",
          "result": "Оплата пройдёт"
        }
      ]
    }
  }
}
```

### Аутентификация

#### POST /api/auth/register

- **Назначение:** Регистрация пользователя с ролью user и отправка кода на почту.
- **Доступ:** все (guest).
- **Параметры:** тело: `name` (2–100), `email`, `password` (8–128, буква и цифра).
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные, 409 email занят, 429 слишком много попыток.

Пример запроса:

```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "Мадина Омарова",
  "email": "madina89551@example.com",
  "password": "Passw0rd123"
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 4,
    "name": "Мадина Омарова",
    "email": "madina89551@example.com",
    "role": "user",
    "createdAt": "2026-12-01T15:13:09.581Z",
    "emailSent": true,
    "verificationRequired": true,
    "sentTo": "m***1@example.com"
  }
}
```

#### POST /api/auth/resend

- **Назначение:** Отправить код подтверждения ещё раз (не чаще раза в минуту).
- **Доступ:** все (guest).
- **Параметры:** тело: `email`. Ответ одинаков для любого адреса.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 429.

Пример запроса:

```http
POST /api/auth/resend
Content-Type: application/json

{
  "email": "madina89551@example.com"
}
```

Пример ответа (200):

```json
{
  "data": {
    "message": "Если такой адрес зарегистрирован, мы отправили на него код"
  }
}
```

#### POST /api/auth/verify

- **Назначение:** Подтвердить почту кодом из письма и получить JWT.
- **Доступ:** все (guest).
- **Параметры:** тело: `email`, `code` (6 цифр). Код действует 10 минут, не более 5 попыток.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверный или просроченный код, 429.

Пример запроса:

```http
POST /api/auth/verify
Content-Type: application/json

{
  "email": "madina89551@example.com",
  "code": "{{code}}"
}
```

Пример ответа (200):

```json
{
  "data": {
    "accessToken": "<accessToken>",
    "tokenType": "Bearer",
    "expiresIn": "1h",
    "user": {
      "id": 4,
      "name": "Мадина Омарова",
      "email": "madina89551@example.com",
      "role": "user",
      "createdAt": "2026-12-01T15:13:09.581Z"
    }
  }
}
```

#### POST /api/auth/password/forgot

- **Назначение:** Запросить код для смены пароля.
- **Доступ:** все (guest).
- **Параметры:** тело: `email`. Ответ не сообщает, зарегистрирован ли адрес.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 429.

Пример запроса:

```http
POST /api/auth/password/forgot
Content-Type: application/json

{
  "email": "madina89551@example.com"
}
```

Пример ответа (200):

```json
{
  "data": {
    "message": "Если такой адрес зарегистрирован, мы отправили на него код"
  }
}
```

#### POST /api/auth/password/reset

- **Назначение:** Задать новый пароль по коду и войти.
- **Доступ:** все (guest).
- **Параметры:** тело: `email`, `code`, `password`.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверный код или слабый пароль, 429.

Пример запроса:

```http
POST /api/auth/password/reset
Content-Type: application/json

{
  "email": "madina89551@example.com",
  "code": "{{code}}",
  "password": "NewPassw0rd1"
}
```

Пример ответа (200):

```json
{
  "data": {
    "accessToken": "<accessToken>",
    "tokenType": "Bearer",
    "expiresIn": "1h",
    "user": {
      "id": 4,
      "name": "Мадина Омарова",
      "email": "madina89551@example.com",
      "role": "user",
      "createdAt": "2026-12-01T15:13:09.581Z"
    }
  }
}
```

#### POST /api/auth/login

- **Назначение:** Вход и получение JWT.
- **Доступ:** все (guest).
- **Параметры:** тело: `email`, `password`.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401 неверный email или пароль, 403 почта не подтверждена (code EMAIL_NOT_VERIFIED, новый код уходит на почту), 429.

Пример запроса:

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "student@example.com",
  "password": "{{userPassword}}"
}
```

Пример ответа (200):

```json
{
  "data": {
    "accessToken": "<accessToken>",
    "tokenType": "Bearer",
    "expiresIn": "1h",
    "user": {
      "id": 2,
      "name": "Алия Сериккызы",
      "email": "student@example.com",
      "role": "user",
      "createdAt": "2026-12-01T15:13:08.590Z"
    }
  }
}
```

#### GET /api/auth/me

- **Назначение:** Профиль владельца токена.
- **Доступ:** user и admin.
- **Параметры:** нет.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401 нет токена или он недействителен.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/auth/me
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 2,
    "name": "Алия Сериккызы",
    "email": "student@example.com",
    "role": "user",
    "createdAt": "2026-12-01T15:13:08.590Z"
  }
}
```

### Авторы

#### GET /api/authors

- **Назначение:** Список авторов с числом курсов.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** нет.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 401.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/authors
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 1,
      "name": "Арман Сейтов",
      "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
      "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
      "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
      "avatarUrl": "/images/authors/arman.svg",
      "_count": {
        "courses": 2
      }
    }
  ]
}
```

#### GET /api/authors/:id

- **Назначение:** Автор и его курсы.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400, 401, 404.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/authors/1
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "name": "Арман Сейтов",
    "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
    "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
    "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
    "avatarUrl": "/images/authors/arman.svg",
    "courses": [
      {
        "id": 1,
        "title": "REST API на Node.js и Express",
        "price": 45000,
        "level": "intermediate",
        "coverUrl": "/images/covers/rest-api.svg"
      },
      {
        "id": 7,
        "title": "Безопасность веб-приложений",
        "price": 52000,
        "level": "advanced",
        "coverUrl": "/images/covers/security.svg"
      }
    ]
  }
}
```

#### POST /api/authors

- **Назначение:** Добавить автора.
- **Доступ:** только admin.
- **Параметры:** тело: `name`, `headline`, `bio`, необязательное `quote`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные, 401, 403, 409 имя занято.

Пример запроса:

```http
POST /api/authors
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "name": "Ержан Тест 89551",
  "headline": "Преподаёт мобильную разработку",
  "bio": "Ведёт практические занятия по приложениям для телефонов."
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 5,
    "name": "Ержан Тест 89551",
    "headline": "Преподаёт мобильную разработку",
    "bio": "Ведёт практические занятия по приложениям для телефонов.",
    "quote": null,
    "avatarUrl": null
  }
}
```

#### PATCH /api/authors/:id

- **Назначение:** Изменить автора.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; тело: любые поля из POST.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 403, 404, 409.

Пример запроса:

```http
PATCH /api/authors/5
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "quote": "Начинайте с маленького экрана."
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "name": "Ержан Тест 89551",
    "headline": "Преподаёт мобильную разработку",
    "bio": "Ведёт практические занятия по приложениям для телефонов.",
    "quote": "Начинайте с маленького экрана.",
    "avatarUrl": null
  }
}
```

#### DELETE /api/authors/:id

- **Назначение:** Удалить автора без курсов.
- **Доступ:** только admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403, 404, 409 у автора есть курсы.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/authors/5
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "name": "Ержан Тест 89551",
    "headline": "Преподаёт мобильную разработку",
    "bio": "Ведёт практические занятия по приложениям для телефонов.",
    "quote": "Начинайте с маленького экрана.",
    "avatarUrl": null
  }
}
```

### Направления (категории)

#### GET /api/categories

- **Назначение:** Список направлений с числом курсов.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** нет.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 401 передан неверный токен.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/categories
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web",
      "description": "Сайты и серверные приложения: от HTML до REST API",
      "_count": {
        "courses": 3
      }
    }
  ]
}
```

#### GET /api/categories/:id

- **Назначение:** Направление и его курсы (связанный запрос).
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 404 нет направления.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/categories/1
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "name": "Веб-разработка",
    "slug": "web",
    "description": "Сайты и серверные приложения: от HTML до REST API",
    "courses": [
      {
        "id": 2,
        "title": "HTML и CSS с нуля",
        "price": 0,
        "level": "beginner",
        "coverUrl": "/images/covers/html-css.svg"
      },
      {
        "id": 1,
        "title": "REST API на Node.js и Express",
        "price": 45000,
        "level": "intermediate",
        "coverUrl": "/images/covers/rest-api.svg"
      }
    ]
  }
}
```

#### POST /api/categories

- **Назначение:** Создать направление.
- **Доступ:** только admin.
- **Параметры:** тело: `name`, `slug`, необязательное `description`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные, 401, 403, 409 название или slug заняты.

Пример запроса:

```http
POST /api/categories
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "name": "Тестирование 89551",
  "slug": "qa-89551",
  "description": "Проверка качества программ"
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 5,
    "name": "Тестирование 89551",
    "slug": "qa-89551",
    "description": "Проверка качества программ"
  }
}
```

#### PATCH /api/categories/:id

- **Назначение:** Изменить направление.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; тело: любое из `name`, `slug`, `description`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 403, 404, 409.

Пример запроса:

```http
PATCH /api/categories/5
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "description": "Ручное и автоматическое тестирование"
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "name": "Тестирование 89551",
    "slug": "qa-89551",
    "description": "Ручное и автоматическое тестирование"
  }
}
```

#### DELETE /api/categories/:id

- **Назначение:** Удалить пустое направление.
- **Доступ:** только admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403, 404, 409 в направлении есть курсы.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/categories/5
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "name": "Тестирование 89551",
    "slug": "qa-89551",
    "description": "Ручное и автоматическое тестирование"
  }
}
```

### Курсы (основная сущность)

#### GET /api/courses

- **Назначение:** Каталог курсов с фильтрами и страницами.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** query: `search`, `categoryId`, `level` (beginner, intermediate, advanced), `minPrice`, `maxPrice`, `sort` (newest, title, price_asc, price_desc, rating), `page` (с 1), `limit` (1–50, по умолчанию 9).
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400 неверные данные в query, 401.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses?level=beginner&sort=price_desc&limit=1
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 5,
      "title": "PostgreSQL и SQL на практике",
      "description": "Таблицы, ключи и связи, выборки с JOIN, индексы и транзакции на пример…",
      "price": 30000,
      "level": "beginner",
      "isPublished": true,
      "coverUrl": "/images/covers/postgresql.svg",
      "categoryId": 3,
      "authorId": 4,
      "outcomes": [
        "Проектировать таблицы и ключи",
        "Связывать данные внешними ключами"
      ],
      "project": "База маленького магазина: товары, покупатели и заказы с отчётом о продажах за месяц.",
      "ratingAvg": 4.67,
      "ratingCount": 3,
      "createdAt": "2026-12-01T15:13:08.699Z",
      "updatedAt": "2026-12-01T15:13:08.699Z",
      "category": {
        "id": 3,
        "name": "Данные и аналитика",
        "slug": "data"
      },
      "author": {
        "id": 4,
        "name": "Мадина Оспанова",
        "headline": "Проектирует базы данных и учит задавать им правильные вопросы",
        "avatarUrl": "/images/authors/madina.svg"
      },
      "_count": {
        "lessons": 4
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 1,
    "total": 5,
    "totalPages": 5
  }
}
```

#### GET /api/courses/:id

- **Назначение:** Карточка курса: направление, автор, навыки, проект и программа.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400, 401, 404 нет курса или это черновик.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses/1
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "title": "REST API на Node.js и Express",
    "description": "Маршруты, контроллеры и сервисы. Статусы HTTP, проверка данных, обрабо…",
    "price": 45000,
    "level": "intermediate",
    "isPublished": true,
    "coverUrl": "/images/covers/rest-api.svg",
    "categoryId": 1,
    "authorId": 1,
    "outcomes": [
      "Читать HTTP-запрос и выбирать правильный статус ответа",
      "Разделять код на routes, controllers и services"
    ],
    "project": "API библиотеки заметок: регистрация, свои и чужие записи, понятные ошибки и документация.",
    "ratingAvg": 4.67,
    "ratingCount": 3,
    "createdAt": "2026-12-01T15:13:08.662Z",
    "updatedAt": "2026-12-01T15:13:08.662Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "author": {
      "id": 1,
      "name": "Арман Сейтов",
      "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
      "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
      "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
      "avatarUrl": "/images/authors/arman.svg"
    },
    "lessons": [
      {
        "id": 1,
        "title": "Как устроен HTTP",
        "position": 1,
        "durationMinutes": 35,
        "hasTask": true,
        "hasQuiz": true
      },
      {
        "id": 2,
        "title": "Первый сервер на Express",
        "position": 2,
        "durationMinutes": 40,
        "hasTask": true,
        "hasQuiz": true
      }
    ]
  }
}
```

#### POST /api/courses

- **Назначение:** Создать курс.
- **Доступ:** только admin.
- **Параметры:** тело: `title` (3–150), `description` (10–2000), `price` (целое, ₸), `level`, `categoryId`; необязательные `isPublished`, `authorId` (или null), `outcomes` (до 8 строк), `project`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные или нет такого направления, 401, 403, 409 название занято.

Пример запроса:

```http
POST /api/courses
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "title": "Docker для разработчиков 89551",
  "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
  "price": 40000,
  "level": "intermediate",
  "categoryId": 1,
  "authorId": 1,
  "outcomes": [
    "Собирать образ приложения"
  ],
  "project": "Приложение с базой в контейнерах."
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 10,
    "title": "Docker для разработчиков 89551",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 40000,
    "level": "intermediate",
    "isPublished": true,
    "coverUrl": null,
    "categoryId": 1,
    "authorId": 1,
    "outcomes": [
      "Собирать образ приложения"
    ],
    "project": "Приложение с базой в контейнерах.",
    "createdAt": "2026-12-01T15:13:11.197Z",
    "updatedAt": "2026-12-01T15:13:11.197Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "author": {
      "id": 1,
      "name": "Арман Сейтов",
      "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
      "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
      "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
      "avatarUrl": "/images/authors/arman.svg"
    },
    "lessons": []
  }
}
```

#### PATCH /api/courses/:id

- **Назначение:** Изменить часть полей курса.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; тело: любые поля из POST.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 403, 404, 409.

Пример запроса:

```http
PATCH /api/courses/10
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "price": 36000,
  "isPublished": false
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 10,
    "title": "Docker для разработчиков 89551",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": null,
    "categoryId": 1,
    "authorId": 1,
    "outcomes": [
      "Собирать образ приложения"
    ],
    "project": "Приложение с базой в контейнерах.",
    "createdAt": "2026-12-01T15:13:11.197Z",
    "updatedAt": "2026-12-01T15:13:11.211Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "author": {
      "id": 1,
      "name": "Арман Сейтов",
      "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
      "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
      "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
      "avatarUrl": "/images/authors/arman.svg"
    },
    "lessons": []
  }
}
```

#### POST /api/courses/:id/cover

- **Назначение:** Загрузить обложку курса.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; поле формы `image`: JPEG, PNG или WebP до 2 МБ.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`.
- **Успех:** 200.
- **Ошибки:** 400 не изображение или нет файла, 401, 403, 404, 413 файл больше 2 МБ.

Пример запроса:

```http
POST /api/courses/10/cover
Authorization: Bearer <accessToken администратора>
Content-Type: multipart/form-data

поле image: файл cover.png
```

Пример ответа (200):

```json
{
  "data": {
    "id": 10,
    "title": "Docker для разработчиков 89551",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": "/uploads/covers/c0b5fcfc-734f-4269-bad2-07ea0adf4c5c.png",
    "categoryId": 1,
    "authorId": 1,
    "outcomes": [
      "Собирать образ приложения"
    ],
    "project": "Приложение с базой в контейнерах.",
    "createdAt": "2026-12-01T15:13:11.197Z",
    "updatedAt": "2026-12-01T15:13:11.227Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "author": {
      "id": 1,
      "name": "Арман Сейтов",
      "headline": "Пишет серверную часть на Node.js и разбирает чужие ошибки",
      "bio": "Автор курсов о серверной разработке. Любит показывать, что происходит…",
      "quote": "Хороший API понятен без разговора с его автором: адрес, статус и сообщ…",
      "avatarUrl": "/images/authors/arman.svg"
    },
    "lessons": []
  }
}
```

### Уроки

#### GET /api/courses/:courseId/lessons

- **Назначение:** Программа курса без текстов уроков, с отметками о прохождении.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** `courseId` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400, 401, 404 нет курса.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses/1/lessons
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 1,
      "courseId": 1,
      "title": "Как устроен HTTP",
      "position": 1,
      "durationMinutes": 35,
      "completed": false
    }
  ]
}
```

#### POST /api/courses/:courseId/lessons

- **Назначение:** Добавить урок в курс.
- **Доступ:** только admin.
- **Параметры:** `courseId` в пути; тело: `title`, `content` (10–20000), `position`, `durationMinutes`; необязательные `task`, `tip`, `quizQuestion`, `quizOptions` (2–6), `quizAnswer` (номер с нуля), `quizExplanation`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные, 401, 403, 404 нет курса, 409 номер урока занят.

Пример запроса:

```http
POST /api/courses/10/lessons
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "title": "Что такое контейнер",
  "content": "Контейнер запускает приложение вместе с его зависимостями.",
  "position": 1,
  "durationMinutes": 25,
  "task": "Запустите контейнер hello-world.",
  "quizQuestion": "Что запускает контейнер?",
  "quizOptions": [
    "Приложение с зависимостями",
    "Монитор"
  ],
  "quizAnswer": 0
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 30,
    "courseId": 10,
    "title": "Что такое контейнер",
    "content": "Контейнер запускает приложение вместе с его зависимостями.",
    "position": 1,
    "durationMinutes": 25,
    "task": "Запустите контейнер hello-world.",
    "tip": null,
    "quizQuestion": "Что запускает контейнер?",
    "quizOptions": [
      "Приложение с зависимостями",
      "Монитор"
    ],
    "quizAnswer": 0,
    "quizExplanation": null
  }
}
```

#### GET /api/lessons/:id

- **Назначение:** Урок: текст, практика, совет и мини-тест (без номера верного ответа).
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401, 403 курс не оплачен этим пользователем (администратору доступны все уроки и верный ответ), 404.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/lessons/1
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "courseId": 1,
    "title": "Как устроен HTTP",
    "content": "Клиент отправляет запрос: метод, адрес, заголовки и иногда тело. Серве…",
    "position": 1,
    "durationMinutes": 35,
    "task": "Откройте инструменты разработчика в браузере, вкладку Network, и найди…",
    "tip": "Читайте ответ сервера целиком. Статус и тело ошибки обычно объясняют п…",
    "quizQuestion": "Какой статус вернуть, если ресурс успешно создан?",
    "quizOptions": [
      "200 OK",
      "201 Created"
    ],
    "course": {
      "id": 1,
      "title": "REST API на Node.js и Express"
    },
    "completed": true
  }
}
```

#### POST /api/lessons/:id/answer

- **Назначение:** Ответить на мини-тест и засчитать урок.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути; тело: `answer` — номер варианта с нуля (пустой объект, если теста нет). Последний пройденный урок выдаёт сертификат.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 нет ответа или нет такого варианта, 401, 403, 404.

Пример запроса:

```http
POST /api/lessons/1/answer
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "answer": 1
}
```

Пример ответа (200):

```json
{
  "data": {
    "correct": true,
    "explanation": "201 сообщает, что появился новый ресурс.",
    "progress": {
      "completed": 2,
      "total": 4,
      "percent": 50
    },
    "certificateCode": null
  }
}
```

#### PATCH /api/lessons/:id

- **Назначение:** Изменить урок.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; тело: любые поля из POST.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 403, 404, 409.

Пример запроса:

```http
PATCH /api/lessons/30
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "durationMinutes": 30
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 30,
    "courseId": 10,
    "title": "Что такое контейнер",
    "content": "Контейнер запускает приложение вместе с его зависимостями.",
    "position": 1,
    "durationMinutes": 30,
    "task": "Запустите контейнер hello-world.",
    "tip": null,
    "quizQuestion": "Что запускает контейнер?",
    "quizOptions": [
      "Приложение с зависимостями",
      "Монитор"
    ],
    "quizAnswer": 0,
    "quizExplanation": null
  }
}
```

#### DELETE /api/lessons/:id

- **Назначение:** Удалить урок.
- **Доступ:** только admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403, 404.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/lessons/30
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 30,
    "courseId": 10,
    "title": "Что такое контейнер",
    "content": "Контейнер запускает приложение вместе с его зависимостями.",
    "position": 1,
    "durationMinutes": 30,
    "task": "Запустите контейнер hello-world.",
    "tip": null,
    "quizQuestion": "Что запускает контейнер?",
    "quizOptions": [
      "Приложение с зависимостями",
      "Монитор"
    ],
    "quizAnswer": 0,
    "quizExplanation": null
  }
}
```

#### DELETE /api/courses/:id

- **Назначение:** Удалить курс вместе с уроками и обложкой.
- **Доступ:** только admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403, 404, 409 на курс есть записи студентов.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/courses/10
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 10,
    "title": "Docker для разработчиков 89551",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": "/uploads/covers/c0b5fcfc-734f-4269-bad2-07ea0adf4c5c.png",
    "categoryId": 1,
    "authorId": 1,
    "outcomes": [
      "Собирать образ приложения"
    ],
    "project": "Приложение с базой в контейнерах.",
    "createdAt": "2026-12-01T15:13:11.197Z",
    "updatedAt": "2026-12-01T15:13:11.227Z"
  }
}
```

### Заявки, оплата и записи на курсы

#### POST /api/orders

- **Назначение:** Оформить заявку на выбранные курсы.
- **Доступ:** user и admin.
- **Параметры:** тело: `courseIds` — от 1 до 20 разных идентификаторов. Владелец берётся из токена, цены — из базы.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные или курс недоступен, 401, 409 уже есть запись на курс.

Пример запроса:

```http
POST /api/orders
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "courseIds": [
    4,
    6
  ]
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 4,
    "userId": 2,
    "status": "new",
    "total": 57000,
    "createdAt": "2026-12-01T15:13:11.297Z",
    "updatedAt": "2026-12-01T15:13:11.297Z",
    "enrollments": [
      {
        "id": 5,
        "price": 22000,
        "isActive": true,
        "course": {
          "id": 4,
          "title": "Python для начинающих",
          "coverUrl": "/images/covers/python.svg"
        }
      },
      {
        "id": 6,
        "price": 35000,
        "isActive": true,
        "course": {
          "id": 6,
          "title": "Prisma ORM для разработчиков",
          "coverUrl": "/images/covers/prisma.svg"
        }
      }
    ],
    "payments": []
  }
}
```

#### POST /api/orders/:id/payments

- **Назначение:** Начать тестовую оплату: проверка карты и код на почту.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути; тело: `cardNumber` (только тестовые карты), `expiry` ММ/ГГ, `cvc`, `holder`. Номер и CVC не сохраняются.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные или не тестовая карта, 401, 402 банк отклонил, 403 чужая заявка, 404, 409 заявка уже оплачена или отменена, 429.

Пример запроса:

```http
POST /api/orders/4/payments
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "cardNumber": "4242 4242 4242 4242",
  "expiry": "12/39",
  "cvc": "123",
  "holder": "Test Student"
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 3,
    "orderId": 4,
    "amount": 57000,
    "status": "pending",
    "cardBrand": "Visa",
    "cardLast4": "4242",
    "failureReason": null,
    "receiptNumber": null,
    "createdAt": "2026-12-01T15:13:11.310Z",
    "paidAt": null,
    "emailSent": true,
    "sentTo": "s***t@example.com"
  }
}
```

#### POST /api/payments/:id/resend

- **Назначение:** Отправить код оплаты ещё раз.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401, 403, 404, 409 платёж завершён, 429 раньше чем через минуту.

Тело запроса отсутствует.

Пример запроса:

```http
POST /api/payments/3/resend
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 3,
    "emailSent": true,
    "sentTo": "s***t@example.com"
  }
}
```

#### POST /api/payments/:id/confirm

- **Назначение:** Подтвердить оплату кодом из письма.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути; тело: `code`. Не более 3 попыток, 10 минут.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверный код, 401, 402 попытки или время закончились, 403, 404, 409.

Пример запроса:

```http
POST /api/payments/3/confirm
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "code": "{{code}}"
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 3,
    "orderId": 4,
    "amount": 57000,
    "status": "succeeded",
    "cardBrand": "Visa",
    "cardLast4": "4242",
    "failureReason": null,
    "receiptNumber": "KS-20261201-00003",
    "createdAt": "2026-12-01T15:13:11.310Z",
    "paidAt": "2026-12-01T15:13:12.047Z",
    "order": {
      "id": 4,
      "status": "paid",
      "items": [
        {
          "id": 4,
          "title": "Python для начинающих",
          "price": 22000
        },
        {
          "id": 6,
          "title": "Prisma ORM для разработчиков",
          "price": 35000
        }
      ]
    },
    "payer": {
      "name": "Алия Сериккызы",
      "email": "student@example.com"
    }
  }
}
```

#### GET /api/payments/:id

- **Назначение:** Чек по платежу.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401, 403 чужой платёж (администратору доступен любой), 404.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/payments/3
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 3,
    "orderId": 4,
    "amount": 57000,
    "status": "succeeded",
    "cardBrand": "Visa",
    "cardLast4": "4242",
    "failureReason": null,
    "receiptNumber": "KS-20261201-00003",
    "createdAt": "2026-12-01T15:13:11.310Z",
    "paidAt": "2026-12-01T15:13:12.047Z",
    "order": {
      "id": 4,
      "status": "paid",
      "items": [
        {
          "id": 4,
          "title": "Python для начинающих",
          "price": 22000
        },
        {
          "id": 6,
          "title": "Prisma ORM для разработчиков",
          "price": 35000
        }
      ]
    },
    "payer": {
      "name": "Алия Сериккызы",
      "email": "student@example.com"
    }
  }
}
```

#### GET /api/orders/my

- **Назначение:** Заявки текущего пользователя.
- **Доступ:** user и admin.
- **Параметры:** нет.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/orders/my
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 4,
      "userId": 2,
      "status": "paid",
      "total": 57000,
      "createdAt": "2026-12-01T15:13:11.297Z",
      "updatedAt": "2026-12-01T15:13:12.046Z",
      "enrollments": [
        {
          "id": 5,
          "price": 22000,
          "isActive": true,
          "course": {
            "id": 4,
            "title": "Python для начинающих",
            "coverUrl": "/images/covers/python.svg"
          }
        },
        {
          "id": 6,
          "price": 35000,
          "isActive": true,
          "course": {
            "id": 6,
            "title": "Prisma ORM для разработчиков",
            "coverUrl": "/images/covers/prisma.svg"
          }
        }
      ],
      "payments": [
        {
          "id": 3,
          "status": "succeeded",
          "cardBrand": "Visa",
          "cardLast4": "4242",
          "receiptNumber": "KS-20261201-00003"
        }
      ]
    }
  ]
}
```

#### GET /api/orders/:id

- **Назначение:** Одна заявка.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403 чужая заявка (администратору доступна любая), 404.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/orders/4
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 4,
    "userId": 2,
    "status": "paid",
    "total": 57000,
    "createdAt": "2026-12-01T15:13:11.297Z",
    "updatedAt": "2026-12-01T15:13:12.046Z",
    "enrollments": [
      {
        "id": 5,
        "price": 22000,
        "isActive": true,
        "course": {
          "id": 4,
          "title": "Python для начинающих",
          "coverUrl": "/images/covers/python.svg"
        }
      },
      {
        "id": 6,
        "price": 35000,
        "isActive": true,
        "course": {
          "id": 6,
          "title": "Prisma ORM для разработчиков",
          "coverUrl": "/images/covers/prisma.svg"
        }
      }
    ],
    "payments": [
      {
        "id": 3,
        "status": "succeeded",
        "cardBrand": "Visa",
        "cardLast4": "4242",
        "receiptNumber": "KS-20261201-00003"
      }
    ]
  }
}
```

#### GET /api/orders

- **Назначение:** Все заявки с данными студентов.
- **Доступ:** только admin.
- **Параметры:** query: необязательный `status` (new, paid, cancelled).
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/orders?status=new
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 2,
      "userId": 2,
      "status": "new",
      "total": 30000,
      "createdAt": "2026-12-01T15:13:08.739Z",
      "updatedAt": "2026-12-01T15:13:08.739Z",
      "enrollments": [
        {
          "id": 3,
          "price": 30000,
          "isActive": true,
          "course": {
            "id": 5,
            "title": "PostgreSQL и SQL на практике",
            "coverUrl": "/images/covers/postgresql.svg"
          }
        }
      ],
      "payments": [],
      "user": {
        "id": 2,
        "name": "Алия Сериккызы",
        "email": "student@example.com",
        "role": "user",
        "createdAt": "2026-12-01T15:13:08.590Z"
      }
    }
  ]
}
```

#### PATCH /api/orders/:id/status

- **Назначение:** Подтвердить оплату или отменить заявку.
- **Доступ:** только admin.
- **Параметры:** `id` в пути; тело: `status` (paid или cancelled). Переходы: new → paid, new → cancelled, paid → cancelled.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401, 403, 404, 409 недопустимый переход.

Пример запроса:

```http
PATCH /api/orders/5/status
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "status": "paid"
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "userId": 2,
    "status": "paid",
    "total": 52000,
    "createdAt": "2026-12-01T15:13:12.078Z",
    "updatedAt": "2026-12-01T15:13:12.090Z",
    "enrollments": [
      {
        "id": 7,
        "price": 52000,
        "isActive": true,
        "course": {
          "id": 7,
          "title": "Безопасность веб-приложений",
          "coverUrl": "/images/covers/security.svg"
        }
      }
    ],
    "payments": [],
    "user": {
      "id": 2,
      "name": "Алия Сериккызы",
      "email": "student@example.com",
      "role": "user",
      "createdAt": "2026-12-01T15:13:08.590Z"
    }
  }
}
```

#### PATCH /api/orders/:id/cancel

- **Назначение:** Отменить свою неоплаченную заявку.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403 чужая заявка, 404, 409 заявка уже оплачена или отменена.

Тело запроса отсутствует.

Пример запроса:

```http
PATCH /api/orders/6/cancel
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 6,
    "userId": 3,
    "status": "cancelled",
    "total": 30000,
    "createdAt": "2026-12-01T15:13:12.101Z",
    "updatedAt": "2026-12-01T15:13:12.112Z",
    "enrollments": [
      {
        "id": 8,
        "price": 30000,
        "isActive": null,
        "course": {
          "id": 5,
          "title": "PostgreSQL и SQL на практике",
          "coverUrl": "/images/covers/postgresql.svg"
        }
      }
    ],
    "payments": []
  }
}
```

#### GET /api/enrollments/my

- **Назначение:** Мои курсы: оплата, прогресс, следующий урок и сертификат.
- **Доступ:** user и admin.
- **Параметры:** нет.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/enrollments/my
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 7,
      "createdAt": "2026-12-01T15:13:12.078Z",
      "completedAt": null,
      "certificateCode": null,
      "order": {
        "id": 5,
        "status": "paid"
      },
      "course": {
        "id": 7,
        "title": "Безопасность веб-приложений",
        "level": "advanced",
        "coverUrl": "/images/covers/security.svg",
        "author": {
          "id": 1,
          "name": "Арман Сейтов",
          "avatarUrl": "/images/authors/arman.svg"
        }
      },
      "progress": {
        "completed": 0,
        "total": 3,
        "percent": 0
      },
      "nextLessonId": 22
    }
  ]
}
```

#### GET /api/courses/:id/students

- **Назначение:** Студенты, записанные на курс.
- **Доступ:** только admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400, 401, 403, 404.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses/1/students
Authorization: Bearer <accessToken администратора>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "title": "REST API на Node.js и Express",
    "enrollments": [
      {
        "id": 1,
        "createdAt": "2026-12-01T15:13:08.729Z",
        "completedAt": null,
        "order": {
          "id": 1,
          "status": "paid"
        },
        "user": {
          "id": 2,
          "name": "Алия Сериккызы",
          "email": "student@example.com",
          "role": "user",
          "createdAt": "2026-12-01T15:13:08.590Z"
        }
      }
    ]
  }
}
```

### Сертификаты

#### GET /api/certificates/:code

- **Назначение:** Проверить подлинность сертификата по номеру.
- **Доступ:** все (guest).
- **Параметры:** `code` в пути вида KS-XXXX-XXXX.
- **Заголовки:** не требуются.
- **Успех:** 200.
- **Ошибки:** 400 неверный формат, 404 нет сертификата или заявка отменена.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/certificates/KS-DNL2-EJC9
```

Пример ответа (200):

```json
{
  "data": {
    "code": "KS-DNL2-EJC9",
    "studentName": "Данияр Ахметов",
    "completedAt": "2026-12-01T15:13:08.753Z",
    "course": {
      "id": 3,
      "title": "JavaScript: основы языка"
    },
    "author": {
      "name": "Руслан Ким",
      "headline": "Объясняет программирование через маленькие работающие программы"
    },
    "lessons": 4,
    "minutes": 145
  }
}
```

### Отзывы и рейтинг

Отзыв может оставить пользователь с действующей записью на курс: у студента не больше одного отзыва на курс, повторный `PUT` его изменяет. Средняя оценка `ratingAvg` и число оценок `ratingCount` хранятся в курсе и пересчитываются при каждом изменении отзывов под блокировкой строки курса, поэтому каталог сортируется по рейтингу без подсчёта на лету. Оценка округляется до сотых.

#### GET /api/courses/:courseId/reviews

- **Назначение:** Отзывы о курсе, новые сверху, со сводкой оценок.
- **Доступ:** все (guest); с токеном свой отзыв помечается `own: true`.
- **Параметры:** `courseId` в пути; query: `page` (с 1), `limit` (1–50, по умолчанию 5).
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200; `meta` содержит `average`, `count` и `distribution` (сколько оценок каждого значения).
- **Ошибки:** 400 неверные данные, 404 курс не найден или снят с публикации.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses/1/reviews?limit=2
```

Пример ответа (200):

```json
{
  "data": [
    {
      "id": 3,
      "rating": 4,
      "comment": "Хороший темп. Хотелось бы больше примеров с ошибками базы данных.",
      "createdAt": "2026-12-23T06:37:18.568Z",
      "updatedAt": "2026-12-23T06:37:18.568Z",
      "author": {
        "name": "Тимур Бекетов"
      },
      "own": false
    },
    {
      "id": 2,
      "rating": 5,
      "comment": "Понятно объяснили JWT и роли. Тесты в конце курса — то, чего не хватало в других материалах.",
      "createdAt": "2026-12-23T06:37:18.558Z",
      "updatedAt": "2026-12-23T06:37:18.558Z",
      "author": {
        "name": "Ерлан Мусин"
      },
      "own": false
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 3,
    "totalPages": 2,
    "average": 4.67,
    "count": 3,
    "distribution": {
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 1,
      "5": 2
    }
  }
}
```

#### GET /api/courses/:courseId/reviews/my

- **Назначение:** Свой отзыв о курсе и признак того, что отзыв можно оставить.
- **Доступ:** user, admin.
- **Параметры:** `courseId` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200; `data` равен `null`, если отзыва нет; `meta.canReview` равен `true` при действующей записи на курс.
- **Ошибки:** 401, 404 курс не найден.

Тело запроса отсутствует.

Пример запроса:

```http
GET /api/courses/1/reviews/my
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "rating": 3,
    "comment": "После последнего урока у меня работает собственный API с авторизацией.",
    "createdAt": "2026-12-23T06:37:18.547Z",
    "updatedAt": "2026-12-23T06:37:18.547Z",
    "author": {
      "name": "Алия Сериккызы"
    },
    "own": true
  },
  "meta": {
    "canReview": true
  }
}
```

#### PUT /api/courses/:courseId/reviews/my

- **Назначение:** Оставить отзыв или изменить свой.
- **Доступ:** user с действующей записью на курс.
- **Параметры:** `courseId` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Тело:** `rating` — целое число от 1 до 5 (обязательно); `comment` — строка до 1000 символов (необязательно).
- **Успех:** 201 при создании, 200 при изменении; в ответе `data` с отзывом.
- **Ошибки:** 400 неверные данные, 401, 403 нет записи на курс, 404 курс не найден.

Пример запроса:

```http
PUT /api/courses/1/reviews/my
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "rating": 5,
  "comment": "После последнего урока у меня работает собственный API с авторизацией."
}
```

Пример ответа (200):

```json
{
  "data": {
    "id": 1,
    "rating": 5,
    "comment": "После последнего урока у меня работает собственный API с авторизацией.",
    "createdAt": "2026-12-23T06:37:18.547Z",
    "updatedAt": "2026-12-23T06:40:02.113Z",
    "author": {
      "name": "Алия Сериккызы"
    },
    "own": true
  }
}
```

Пример ошибки (403, записи на курс нет):

```json
{
  "error": {
    "status": 403,
    "message": "Оставить отзыв можно после записи на курс"
  }
}
```

#### DELETE /api/courses/:courseId/reviews/my

- **Назначение:** Удалить свой отзыв; рейтинг курса пересчитывается.
- **Доступ:** user.
- **Параметры:** `courseId` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401, 404 курс или отзыв не найден.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/courses/1/reviews/my
Authorization: Bearer <accessToken>
```

#### DELETE /api/reviews/:id

- **Назначение:** Удалить любой отзыв (модерация); рейтинг курса пересчитывается.
- **Доступ:** admin.
- **Параметры:** `id` отзыва в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 400 неверный id, 401, 403 не администратор, 404 отзыв не найден.

Тело запроса отсутствует.

Пример запроса:

```http
DELETE /api/reviews/3
Authorization: Bearer <adminAccessToken>
```

### Примеры ответов с ошибками

**400 — неверные данные**

```json
{
  "error": {
    "status": 400,
    "message": "Ошибка проверки данных",
    "details": [
      {
        "field": "title",
        "message": "Длина от 3 до 150 символов"
      },
      {
        "field": "description",
        "message": "Обязательное поле"
      },
      {
        "field": "price",
        "message": "Должно быть целое число от 0 до 10000000"
      },
      {
        "field": "level",
        "message": "Обязательное поле"
      },
      {
        "field": "categoryId",
        "message": "Обязательное поле"
      }
    ]
  }
}
```

**401 — нет токена**

```json
{
  "error": {
    "status": 401,
    "message": "Требуется авторизация"
  }
}
```

**403 — роль user обращается к маршруту администратора**

```json
{
  "error": {
    "status": 403,
    "message": "Недостаточно прав"
  }
}
```

**404 — ресурс не найден**

```json
{
  "error": {
    "status": 404,
    "message": "Курс не найден"
  }
}
```

**409 — конфликт**

```json
{
  "error": {
    "status": 409,
    "message": "Пользователь с таким email уже зарегистрирован"
  }
}
```


## Веб-клиент

| Адрес | Страница | Доступ |
|---|---|---|
| `#/` | главная: поиск, как проходит обучение, новые курсы, авторы | все |
| `#/catalog` | каталог с фильтрами | все |
| `#/courses/:id`, `#/authors/:id` | курс (рейтинг и отзывы) и автор | все |
| `#/login`, `#/register`, `#/verify`, `#/forgot` | вход, регистрация, код из письма, новый пароль | все |
| `#/cart` | корзина | все (оформление — после входа) |
| `#/pay/:id`, `#/receipt/:id`, `#/orders` | оплата, чек, заявки | user |
| `#/learn`, `#/lessons/:id`, `#/profile` | обучение, урок, профиль | user |
| `#/certificate/:code` | сертификат | все по номеру |
| `#/admin/…` | курсы, уроки, заявки, авторы, направления | admin |

Кнопка с луной или солнцем в шапке переключает тёмную тему; выбор хранится в `localStorage`, а без выбора действует настройка системы. Токен тоже хранится в `localStorage`; кнопка «Выйти» удаляет его. Получив 401, клиент завершает сеанс и открывает страницу входа. На телефоне главные разделы расположены внизу экрана.

<img src="docs/screenshots/course-mobile.png" alt="Курс на телефоне" width="300">

![Каталог](docs/screenshots/catalog.jpg)

![Рейтинг и отзывы курса](docs/screenshots/reviews.jpg)

![Тёмная тема](docs/screenshots/dark-catalog.jpg)

![Урок с практикой и мини-тестом](docs/screenshots/lesson.jpg)

![Заявки в управлении](docs/screenshots/admin-orders.jpg)

Проверка CORS: запустите клиент отдельно (`npx serve frontend -l 5500`) и откройте <http://localhost:5500>. Запросы идут на порт 3000 и разрешены, потому что `http://localhost:5500` указан в `CORS_ORIGINS`.

## Безопасность

- Пароли хранятся как хеши Argon2id; `passwordHash` не возвращается ни одним маршрутом.
- Публичная регистрация всегда создаёт роль `user`.
- Вход не сообщает, существует ли email: ответ и время проверки одинаковы; повторная отправка и восстановление пароля тоже.
- Войти можно только после подтверждения почты; коды одноразовые, с ограничением попыток и срока.
- Данные карты не сохраняются; настоящие карты не принимаются.
- Все запросы к базе выполняются Prisma с параметрами — это защита от SQL-инъекций.
- Принимаются только перечисленные поля; типы проверяются (`"100"` вместо числа даёт 400).
- Helmet, список разрешённых origin для CORS, ограничение частоты запросов.
- Обложки: проверка содержимого файла по сигнатуре, лимит 2 МБ, случайное имя.
- Секреты только в переменных окружения; `.env` исключён из Git.

## Тесты и CI

```bash
cp .env.test.example .env.test   # укажите пароль и порт; имя базы обязано оканчиваться на _test
npm test                         # все тесты
npm run test:unit                # модульные, база не нужна
npm run test:integration         # Supertest на настоящей PostgreSQL
npm run test:coverage            # покрытие
```

Интеграционные тесты применяют миграции и очищают тестовую базу, поэтому не запускаются на базе без суффикса `_test`.

[GitHub Actions](.github/workflows/ci.yml) при каждом push устанавливает зависимости, генерирует Prisma Client, применяет миграции к чистой PostgreSQL и запускает тесты.

## Развёртывание

Render и Ubuntu Server (systemd, Nginx, UFW), обновление, откат и контрольный список — в [docs/deployment.md](docs/deployment.md).

Проверка состояния: `GET /api/health`. Smoke-тест любого адреса: `npm run smoke -- https://адрес`.

## Ограничения

- Оплата тестовая: настоящий эквайринг не подключён.
- Нет refresh token; выход и смена пароля не отзывают уже выданный токен, он действует до окончания срока.
- Если SMTP не настроен, письма не уходят пользователям.
- Счётчики ограничения запросов хранятся в памяти одного процесса.
- На Render без постоянного диска загруженные обложки не сохраняются между перезапусками.
