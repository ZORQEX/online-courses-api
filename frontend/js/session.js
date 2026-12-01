// Токен хранится в localStorage, чтобы вход сохранялся после перезагрузки страницы.
// Выход удаляет его, и на этом сеанс заканчивается.
const KEY = "konspekt.session";

let session = read();
const listeners = new Set();

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

export const getToken = () => session?.token ?? null;
export const getUser = () => session?.user ?? null;
export const isAdmin = () => session?.user?.role === "admin";

export function startSession(token, user) {
  session = { token, user };
  localStorage.setItem(KEY, JSON.stringify(session));
  notify();
}

export function updateUser(user) {
  if (session) startSession(session.token, user);
}

export function endSession() {
  session = null;
  localStorage.removeItem(KEY);
  notify();
}

export function onSessionChange(listener) {
  listeners.add(listener);
}

// Вход или выход в соседней вкладке.
window.addEventListener("storage", (event) => {
  if (event.key !== KEY) return;
  session = read();
  notify();
});
