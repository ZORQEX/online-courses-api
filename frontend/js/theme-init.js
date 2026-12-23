// Тема выбирается до отрисовки страницы, чтобы сохранённая тёмная тема не вспыхивала светлой.
// Подключается обычным скриптом: встроенные скрипты запрещены политикой безопасности.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("konspekt.theme");
  } catch (error) {
    theme = null;
  }
  // Фирменный вид сайта светлый; тёмная тема включается только кнопкой в шапке.
  if (theme !== "dark") theme = "light";
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#0d1226" : "#14204d";
})();
