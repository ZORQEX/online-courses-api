# Конспект: REST API системы управления онлайн-курсами

Курсовая работа и учебная практика по ПМ4 «Разработка браузерных приложений».
Серверное приложение на Node.js и Express с базой PostgreSQL (Prisma ORM), JWT-аутентификацией, ролями и веб-клиентом.

![Каталог курсов](docs/screenshots/catalog.jpg)

## Содержание

- [Возможности](#возможности)
- [Технологии](#технологии)
- [ER-диаграмма](#er-диаграмма)
- [Структура проекта](#структура-проекта)
- [Установка и запуск](#установка-и-запуск)
- [Проверка CRUD, JWT и прав](#проверка-crud-jwt-и-прав)
- [Матрица прав](#матрица-прав)
- [Документация API](#документация-api)
- [Веб-клиент](#веб-клиент)
- [Безопасность](#безопасность)
- [Тесты и CI](#тесты-и-ci)
- [Развёртывание](#развёртывание)
- [Ограничения](#ограничения)

## Возможности

- Каталог курсов с поиском, фильтрами по направлению, уровню и цене, сортировкой и страницами.
- Карточка курса с программой по урокам.
- Регистрация, вход по JWT, роли `user` и `admin`.
- Корзина и заявка на обучение; уроки открываются после подтверждения оплаты администратором, бесплатные курсы — сразу.
- «Мои заявки» и «Мои курсы».
- Управление курсами, уроками, направлениями и заявками; загрузка обложек.

## Технологии

Node.js 26 LTS (JavaScript, ES Modules), Express 5, Prisma ORM 7, PostgreSQL, JWT, Argon2id, express-validator, Helmet, CORS, express-rate-limit, Multer, Jest, Supertest, GitHub Actions. Клиент — HTML, CSS и JavaScript без сборки.

## ER-диаграмма

![ER-диаграмма](docs/diagrams/er.png)

| Связь | Кратность | При удалении |
|---|---|---|
| Category → Course | 1 : N | категория с курсами не удаляется |
| Course → Lesson | 1 : N | уроки удаляются вместе с курсом |
| User → Order | 1 : N | заявки удаляются вместе с пользователем |
| Order → Enrollment | 1 : N | записи удаляются вместе с заявкой |
| User → Enrollment | 1 : N | записи удаляются вместе с пользователем |
| Course → Enrollment | 1 : N | курс с записями не удаляется |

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
├── scripts/               smoke-тест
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
git clone https://github.com/ВАШ_ЛОГИН/online-courses-api.git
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

Остальные значения описаны комментариями в `.env.example`. Файл `.env` в Git не попадает.

### 4. Prisma, данные и запуск

```bash
npm run db:generate    # Prisma Client
npm run db:deploy      # миграции
npm run db:seed        # тестовые данные, повторный запуск ничего не дублирует
npm start
```

Клиент: <http://localhost:3000>, проверка состояния: <http://localhost:3000/api/health>.

Тестовые учётные записи (пароли — из вашего `.env`):

| Email | Роль | Данные после seed |
|---|---|---|
| `admin@example.com` | admin | — |
| `student@example.com` | user | оплаченная и неоплаченная заявки |
| `student2@example.com` | user | оплаченная заявка |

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

## Матрица прав

| Действие | guest | user | admin |
|---|:-:|:-:|:-:|
| Каталог, карточка курса, программа, направления | да | да | да |
| Курсы, снятые с публикации | нет | только те, на которые записан | да |
| Регистрация и вход | да | да | да |
| Свой профиль | нет | да | да |
| Оформить заявку, мои заявки, мои курсы | нет | да | да |
| Посмотреть заявку по id | нет | только свою | любую |
| Отменить неоплаченную заявку | нет | только свою | через смену статуса |
| Текст урока | нет | после оплаты курса | да |
| Создать, изменить, удалить курс, урок, направление | нет | нет | да |
| Загрузить обложку | нет | нет | да |
| Все заявки, смена статуса, список студентов курса | нет | нет | да |

Правила проверки: токен принимается только из заголовка `Authorization: Bearer <accessToken>`; проверяются подпись HS256, срок действия, издатель и получатель; пользователь и его роль на каждом запросе читаются из базы. Владелец ресурса определяется по `req.user.id`; `userId` и `role` из тела запроса не используются.

## Документация API

Базовый адрес: `http://localhost:3000`.

- Тела запросов и ответы — JSON. Единственное исключение — загрузка обложки (`multipart/form-data`).
- Успешный ответ: `{ "data": … }`, для списка курсов дополнительно `meta`.
- Ошибка: `{ "error": { "status", "message", "details" } }`; `details` перечисляет неверные поля.

| Статус | Когда |
|---|---|
| 200 / 201 | успешно / создано |
| 400 | неверные данные или JSON |
| 401 | нет токена, токен неверен или просрочен, неверный пароль |
| 403 | роли или прав недостаточно |
| 404 | ресурс или маршрут не найден |
| 409 | конфликт: занятое значение, повторная запись, недопустимый переход |
| 413 | слишком большое тело запроса или файл |
| 429 | превышено число запросов (общий лимит 300, вход и регистрация 10 за 15 минут) |
| 500 | внутренняя ошибка без технических подробностей |
| 503 | `/api/health`: база данных недоступна |

Любой маршрут, кроме `/api/health`, может вернуть 429, и любой — 500.

Значения в примерах получены от работающего приложения; длинные строки и массивы сокращены, токен заменён на `<accessToken>`.

| Метод | URL | Назначение | Доступ |
|---|---|---|---|
| GET | `/api/health` | Проверка состояния приложения и базы данных | guest |
| GET | `/api` | Список ресурсов API | guest |
| POST | `/api/auth/register` | Регистрация пользователя с ролью user | guest |
| POST | `/api/auth/login` | Вход и получение JWT | guest |
| GET | `/api/auth/me` | Профиль владельца токена | user |
| GET | `/api/categories` | Список направлений с числом курсов | guest |
| GET | `/api/categories/:id` | Направление и его курсы (связанный запрос) | guest |
| POST | `/api/categories` | Создать направление | admin |
| PATCH | `/api/categories/:id` | Изменить направление | admin |
| DELETE | `/api/categories/:id` | Удалить пустое направление | admin |
| GET | `/api/courses` | Каталог курсов с фильтрами и страницами | guest |
| GET | `/api/courses/:id` | Карточка курса с направлением и программой | guest |
| POST | `/api/courses` | Создать курс | admin |
| PATCH | `/api/courses/:id` | Изменить часть полей курса | admin |
| POST | `/api/courses/:id/cover` | Загрузить обложку курса | admin |
| GET | `/api/courses/:courseId/lessons` | Программа курса без текстов уроков | guest |
| POST | `/api/courses/:courseId/lessons` | Добавить урок в курс | admin |
| GET | `/api/lessons/:id` | Текст урока | user |
| PATCH | `/api/lessons/:id` | Изменить урок | admin |
| DELETE | `/api/lessons/:id` | Удалить урок | admin |
| DELETE | `/api/courses/:id` | Удалить курс вместе с уроками и обложкой | admin |
| POST | `/api/orders` | Оформить заявку на выбранные курсы | user |
| GET | `/api/orders/my` | Заявки текущего пользователя | user |
| GET | `/api/orders/:id` | Одна заявка | user |
| GET | `/api/orders` | Все заявки с данными студентов | admin |
| PATCH | `/api/orders/:id/status` | Подтвердить оплату или отменить заявку | admin |
| PATCH | `/api/orders/:id/cancel` | Отменить свою неоплаченную заявку | user |
| GET | `/api/enrollments/my` | Мои курсы: действующие записи | user |
| GET | `/api/courses/:id/students` | Студенты, записанные на курс | admin |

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
      "/api/categories"
    ]
  }
}
```

### Аутентификация

#### POST /api/auth/register

- **Назначение:** Регистрация пользователя с ролью user.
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
  "email": "madina96140@example.com",
  "password": "Passw0rd123"
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 4,
    "name": "Мадина Омарова",
    "email": "madina96140@example.com",
    "role": "user",
    "createdAt": "2026-12-01T14:14:56.173Z"
  }
}
```

#### POST /api/auth/login

- **Назначение:** Вход и получение JWT.
- **Доступ:** все (guest).
- **Параметры:** тело: `email`, `password`.
- **Заголовки:** `Content-Type: application/json`.
- **Успех:** 200.
- **Ошибки:** 400 неверные данные, 401 неверный email или пароль, 429 слишком много попыток.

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
      "createdAt": "2026-12-01T14:14:54.749Z"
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
    "createdAt": "2026-12-01T14:14:54.749Z"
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
  "name": "Тестирование 96140",
  "slug": "qa-96140",
  "description": "Проверка качества программ"
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 5,
    "name": "Тестирование 96140",
    "slug": "qa-96140",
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
    "name": "Тестирование 96140",
    "slug": "qa-96140",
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
    "name": "Тестирование 96140",
    "slug": "qa-96140",
    "description": "Ручное и автоматическое тестирование"
  }
}
```

### Курсы (основная сущность)

#### GET /api/courses

- **Назначение:** Каталог курсов с фильтрами и страницами.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** query: `search`, `categoryId`, `level` (beginner, intermediate, advanced), `minPrice`, `maxPrice`, `sort` (newest, title, price_asc, price_desc), `page` (с 1), `limit` (1–50, по умолчанию 9).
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
      "createdAt": "2026-12-01T14:14:54.829Z",
      "updatedAt": "2026-12-01T14:14:54.829Z",
      "category": {
        "id": 3,
        "name": "Данные и аналитика",
        "slug": "data"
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

- **Назначение:** Карточка курса с направлением и программой.
- **Доступ:** все; администратор с токеном видит и черновики.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>` (необязательно).
- **Успех:** 200.
- **Ошибки:** 400, 401, 404 нет курса или он скрыт (записанным студентам и администратору скрытый курс доступен).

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
    "createdAt": "2026-12-01T14:14:54.809Z",
    "updatedAt": "2026-12-01T14:14:54.809Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "lessons": [
      {
        "id": 1,
        "title": "Как устроен HTTP",
        "position": 1,
        "durationMinutes": 35
      },
      {
        "id": 2,
        "title": "Первый сервер на Express",
        "position": 2,
        "durationMinutes": 40
      }
    ]
  }
}
```

#### POST /api/courses

- **Назначение:** Создать курс.
- **Доступ:** только admin.
- **Параметры:** тело: `title` (3–150), `description` (10–2000), `price` (целое, ₸), `level`, `categoryId`, необязательное `isPublished`.
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.
- **Успех:** 201.
- **Ошибки:** 400 неверные данные или нет такого направления, 401, 403, 409 название занято.

Пример запроса:

```http
POST /api/courses
Authorization: Bearer <accessToken администратора>
Content-Type: application/json

{
  "title": "Docker для разработчиков 96140",
  "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
  "price": 40000,
  "level": "intermediate",
  "categoryId": 1
}
```

Пример ответа (201):

```json
{
  "data": {
    "id": 10,
    "title": "Docker для разработчиков 96140",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 40000,
    "level": "intermediate",
    "isPublished": true,
    "coverUrl": null,
    "categoryId": 1,
    "createdAt": "2026-12-01T14:14:56.262Z",
    "updatedAt": "2026-12-01T14:14:56.262Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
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
    "title": "Docker для разработчиков 96140",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": null,
    "categoryId": 1,
    "createdAt": "2026-12-01T14:14:56.262Z",
    "updatedAt": "2026-12-01T14:14:56.272Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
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
    "title": "Docker для разработчиков 96140",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": "/uploads/covers/e9905a65-ad9b-45b2-a3ed-99fae099f661.png",
    "categoryId": 1,
    "createdAt": "2026-12-01T14:14:56.262Z",
    "updatedAt": "2026-12-01T14:14:56.284Z",
    "category": {
      "id": 1,
      "name": "Веб-разработка",
      "slug": "web"
    },
    "lessons": []
  }
}
```

### Уроки

#### GET /api/courses/:courseId/lessons

- **Назначение:** Программа курса без текстов уроков.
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
      "durationMinutes": 35
    }
  ]
}
```

#### POST /api/courses/:courseId/lessons

- **Назначение:** Добавить урок в курс.
- **Доступ:** только admin.
- **Параметры:** `courseId` в пути; тело: `title`, `content` (10–20000), `position`, `durationMinutes`.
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
  "durationMinutes": 25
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
    "durationMinutes": 25
  }
}
```

#### GET /api/lessons/:id

- **Назначение:** Текст урока.
- **Доступ:** user и admin.
- **Параметры:** `id` в пути.
- **Заголовки:** `Authorization: Bearer <accessToken>`.
- **Успех:** 200.
- **Ошибки:** 401, 403 курс не оплачен этим пользователем (администратору доступны все уроки), 404.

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
    "content": "Клиент отправляет запрос: метод, адрес, заголовки и тело. Сервер отвеч…",
    "position": 1,
    "durationMinutes": 35,
    "course": {
      "id": 1,
      "title": "REST API на Node.js и Express"
    }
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
    "durationMinutes": 30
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
    "durationMinutes": 30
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
    "title": "Docker для разработчиков 96140",
    "description": "Образы, контейнеры и запуск приложения вместе с базой данных.",
    "price": 36000,
    "level": "intermediate",
    "isPublished": false,
    "coverUrl": "/uploads/covers/e9905a65-ad9b-45b2-a3ed-99fae099f661.png",
    "categoryId": 1,
    "createdAt": "2026-12-01T14:14:56.262Z",
    "updatedAt": "2026-12-01T14:14:56.284Z"
  }
}
```

### Заявки и записи на курсы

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
    "createdAt": "2026-12-01T14:14:56.345Z",
    "updatedAt": "2026-12-01T14:14:56.345Z",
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
    ]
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
      "status": "new",
      "total": 57000,
      "createdAt": "2026-12-01T14:14:56.345Z",
      "updatedAt": "2026-12-01T14:14:56.345Z",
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
    "status": "new",
    "total": 57000,
    "createdAt": "2026-12-01T14:14:56.345Z",
    "updatedAt": "2026-12-01T14:14:56.345Z",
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
      "id": 4,
      "userId": 2,
      "status": "new",
      "total": 57000,
      "createdAt": "2026-12-01T14:14:56.345Z",
      "updatedAt": "2026-12-01T14:14:56.345Z",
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
      "user": {
        "id": 2,
        "name": "Алия Сериккызы",
        "email": "student@example.com",
        "role": "user",
        "createdAt": "2026-12-01T14:14:54.749Z"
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
PATCH /api/orders/4/status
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
    "id": 4,
    "userId": 2,
    "status": "paid",
    "total": 57000,
    "createdAt": "2026-12-01T14:14:56.345Z",
    "updatedAt": "2026-12-01T14:14:56.372Z",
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
    "user": {
      "id": 2,
      "name": "Алия Сериккызы",
      "email": "student@example.com",
      "role": "user",
      "createdAt": "2026-12-01T14:14:54.749Z"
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
PATCH /api/orders/5/cancel
Authorization: Bearer <accessToken>
```

Пример ответа (200):

```json
{
  "data": {
    "id": 5,
    "userId": 3,
    "status": "cancelled",
    "total": 30000,
    "createdAt": "2026-12-01T14:14:56.386Z",
    "updatedAt": "2026-12-01T14:14:56.396Z",
    "enrollments": [
      {
        "id": 7,
        "price": 30000,
        "isActive": null,
        "course": {
          "id": 5,
          "title": "PostgreSQL и SQL на практике",
          "coverUrl": "/images/covers/postgresql.svg"
        }
      }
    ]
  }
}
```

#### GET /api/enrollments/my

- **Назначение:** Мои курсы: действующие записи.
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
      "id": 6,
      "createdAt": "2026-12-01T14:14:56.345Z",
      "order": {
        "id": 4,
        "status": "paid"
      },
      "course": {
        "id": 6,
        "title": "Prisma ORM для разработчиков",
        "level": "intermediate",
        "coverUrl": "/images/covers/prisma.svg",
        "_count": {
          "lessons": 3
        }
      }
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
        "createdAt": "2026-12-01T14:14:54.856Z",
        "order": {
          "id": 1,
          "status": "paid"
        },
        "user": {
          "id": 2,
          "name": "Алия Сериккызы",
          "email": "student@example.com",
          "role": "user",
          "createdAt": "2026-12-01T14:14:54.749Z"
        }
      }
    ]
  }
}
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
| `#/` | каталог с фильтрами | все |
| `#/courses/:id` | карточка курса | все |
| `#/login`, `#/register` | вход и регистрация | все |
| `#/cart` | корзина и оформление заявки | все (оформление — после входа) |
| `#/orders`, `#/learn`, `#/lessons/:id` | мои заявки, мои курсы, урок | user |
| `#/admin/…` | курсы, уроки, заявки, направления | admin |

Токен хранится в `localStorage`; кнопка «Выйти» удаляет его. Получив 401, клиент завершает сеанс и открывает страницу входа.

<img src="docs/screenshots/course-mobile.png" alt="Карточка курса на телефоне" width="300">

Проверка CORS: запустите клиент отдельно (`npx serve frontend -l 5500`) и откройте <http://localhost:5500>. Запросы идут на порт 3000 и разрешены, потому что `http://localhost:5500` указан в `CORS_ORIGINS`.

## Безопасность

- Пароли хранятся как хеши Argon2id; `passwordHash` не возвращается ни одним маршрутом.
- Публичная регистрация всегда создаёт роль `user`.
- Вход не сообщает, существует ли email: ответ и время проверки одинаковы.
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

- Оплата не подключена: администратор подтверждает её вручную.
- Нет refresh token и восстановления пароля; выход удаляет токен на клиенте, а выданный токен действует до окончания срока.
- Счётчики ограничения запросов хранятся в памяти одного процесса.
- На Render без постоянного диска загруженные обложки не сохраняются между перезапусками.
