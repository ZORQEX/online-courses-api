// Быстрая проверка развёрнутого приложения:
//   node scripts/smoke-test.js https://адрес
// Дополнительно проверяет вход, если заданы SMOKE_EMAIL и SMOKE_PASSWORD.
const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const WAIT_SECONDS = Number(process.env.SMOKE_WAIT ?? 60);

async function call(path, options) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(10_000), ...options });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

// После перезапуска серверу нужно несколько секунд.
async function waitUntilReady() {
  const deadline = Date.now() + WAIT_SECONDS * 1000;

  while (Date.now() < deadline) {
    try {
      if ((await call("/api/health")).status === 200) return;
    } catch {
      // сервер ещё не отвечает
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

let failed = 0;

async function check(name, action) {
  try {
    await action();
    console.log(`OK    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

console.log(`Проверка ${base}`);
await waitUntilReady();

await check("GET /api/health → 200, база доступна", async () => {
  const { status, body } = await call("/api/health");
  expect(status === 200 && body?.data?.database === "up", `статус ${status}`);
});

let firstCourse;
await check("GET /api/courses → 200, есть курсы", async () => {
  const { status, body } = await call("/api/courses");
  expect(status === 200, `статус ${status}`);
  expect(body.data.length > 0, "список пуст");
  firstCourse = body.data[0];
});

await check("GET /api/courses/:id → 200 с программой", async () => {
  expect(firstCourse, "нет курса для проверки");
  const { status, body } = await call(`/api/courses/${firstCourse.id}`);
  expect(status === 200 && Array.isArray(body.data.lessons), `статус ${status}`);
});

await check("GET /api/courses/999999999 → 404", async () => {
  const { status } = await call("/api/courses/999999999");
  expect(status === 404, `статус ${status}`);
});

await check("GET /api/orders/my без токена → 401", async () => {
  const { status } = await call("/api/orders/my");
  expect(status === 401, `статус ${status}`);
});

await check("POST /api/courses без токена → 401", async () => {
  const { status } = await call("/api/courses", { method: "POST" });
  expect(status === 401, `статус ${status}`);
});

await check("GET /api/authors → 200, есть авторы", async () => {
  const { status, body } = await call("/api/authors");
  expect(status === 200 && body.data.length > 0, `статус ${status}`);
});

await check("GET /api/config → 200, оплата в тестовом режиме", async () => {
  const { status, body } = await call("/api/config");
  expect(status === 200 && body.data.payments.mode === "test", `статус ${status}`);
});

await check("главная страница клиента отдаётся", async () => {
  const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(10_000) });
  expect(response.ok && (await response.text()).includes("Конспект"), `статус ${response.status}`);
});

const { SMOKE_EMAIL: email, SMOKE_PASSWORD: password } = process.env;

if (email && password) {
  await check("вход и GET /api/auth/me → 200", async () => {
    const login = await call("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    expect(login.status === 200, `вход: статус ${login.status}`);

    const me = await call("/api/auth/me", {
      headers: { Authorization: `Bearer ${login.body.data.accessToken}` }
    });
    expect(me.status === 200 && me.body.data.email === email, `профиль: статус ${me.status}`);
  });
}

console.log(failed ? `Не пройдено проверок: ${failed}` : "Все проверки пройдены");
process.exit(failed ? 1 : 0);
