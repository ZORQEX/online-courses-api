// Небольшой набор значков в одном стиле (контур 2 px).
const PATHS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  book: "M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2zM5 18a2 2 0 012-2h12",
  cart: "M3 4h2l2.4 11h11.2L21 7H6M9 20h.01M17 20h.01",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5",
  check: "M4 12.5l5 5L20 6.5",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 018 0v3",
  play: "M8 5l11 7-11 7z",
  award: "M12 14a5 5 0 100-10 5 5 0 000 10zM9 13l-2 8 5-3 5 3-2-8",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7",
  card: "M3 6h18v12H3zM3 10h18M7 15h4",
  pencil: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  quiz: "M9.5 9a2.5 2.5 0 114 2c-1 .8-1.5 1.200-1.5 2.500M12 17h.01M12 22a10 10 0 100-20 10 10 0 000 20z",
  back: "M15 5l-7 7 7 7",
  star: "M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.1l-5.4 3 1-6.1-4.4-4.3 6.1-.9z",
  moon: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"
};

export function icon(name, size = 20) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  const attributes = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: "icon"
  };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);

  const path = document.createElementNS(namespace, "path");
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}
