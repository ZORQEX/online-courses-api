// Корзина — список id курсов в браузере. Цены всегда берутся с сервера.
const KEY = "konspekt.cart";
const listeners = new Set();

export function getCart() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

function save(ids) {
  localStorage.setItem(KEY, JSON.stringify(ids));
  for (const listener of listeners) listener();
}

export const inCart = (id) => getCart().includes(id);
export const addToCart = (id) => !inCart(id) && save([...getCart(), id]);
export const removeFromCart = (...ids) => save(getCart().filter((id) => !ids.includes(id)));
export const clearCart = () => save([]);
export const onCartChange = (listener) => listeners.add(listener);

window.addEventListener("storage", (event) => {
  if (event.key === KEY) for (const listener of listeners) listener();
});
