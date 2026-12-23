import { h } from "./dom.js";
import { icon } from "./icons.js";

const KEY = "konspekt.theme";

export const currentTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0d1226" : "#14204d");
}

// Кнопка в шапке: переключает тему и запоминает выбор. Пока выбор не сделан, действует настройка системы.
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

  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
    let saved = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      saved = null;
    }
    if (saved) return;
    apply(event.matches ? "dark" : "light");
    paint();
  });

  paint();
  container.append(button);
}
