// Поля пользователя, которые разрешено возвращать клиенту. passwordHash сюда не входит.
export const publicUserSelect = Object.freeze({
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true
});

export function toPublicUser(user) {
  return Object.fromEntries(Object.keys(publicUserSelect).map((key) => [key, user[key]]));
}
