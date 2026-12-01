// Возвращает копию объекта только с перечисленными полями, которые реально переданы.
// Так лишние поля из запроса (role, userId и т. п.) не доходят до базы.
export function pick(source, keys) {
  return Object.fromEntries(
    keys.filter((key) => source?.[key] !== undefined).map((key) => [key, source[key]])
  );
}

// Пустая строка в необязательном поле означает «убрать значение».
export function emptyToNull(source, keys) {
  const result = { ...source };
  for (const key of keys) {
    if (result[key] === "") result[key] = null;
  }
  return result;
}
