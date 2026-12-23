import { h } from "./dom.js";
import { icon } from "./icons.js";

const KEY = "konspekt.theme";

export const currentTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0d1226" : "#14204d");
}

// Кнопка в шапке: переключает тему и запоминает выбор. По умолчанию сайт светлый.
export function setupThemeToggle(container) {
  const button = h("button", { type: "button", class: "theme-toggle" });

  const paint = () => {
    const dark = currentTheme() === "dark";
    button.replaceChildren(icon(dark ? "sun" : "moon", 22));
    button.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
    button.title = dark ? "Светлая тема" : "Тёмная тема";
  };

  button.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    apply(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Без localStorage тема действует до перезагрузки страницы.
    }
    paint();
  });

  paint();
  container.append(button);
}
