// Возвращает копию объекта только с перечисленными полями, которые реально переданы.
// Так лишние поля из запроса (role, userId и т. п.) не доходят до базы.
export function pick(source, keys) {
  return Object.fromEntries(
    keys.filter((key) => source?.[key] !== undefined).map((key) => [key, source[key]])
  );
}
