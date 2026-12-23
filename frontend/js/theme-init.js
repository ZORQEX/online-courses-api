// Тема выбирается до отрисовки страницы, чтобы тёмная не вспыхивала светлой.
// Подключается обычным скриптом: встроенные скрипты запрещены политикой безопасности.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("konspekt.theme");
  } catch (error) {
    theme = null;
  }
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#0d1226" : "#14204d";
})();
