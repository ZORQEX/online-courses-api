// Тесты удаляют все данные, поэтому запускаются только на базе с именем *_test.
export function requireTestDatabase() {
  const url = process.env.DATABASE_URL;
  const name = url ? new URL(url).pathname.slice(1) : "";

  if (process.env.NODE_ENV !== "test" || !name.endsWith("_test")) {
    throw new Error(
      "Интеграционные тесты запускаются только при NODE_ENV=test и базе *_test (см. .env.test.example)"
    );
  }
}
