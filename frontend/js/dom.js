// Элементы создаются через DOM API: данные из базы вставляются только как текст,
// поэтому HTML внутри названия курса не выполнится.
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;

    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name === "class") element.className = value;
    else if (name in element && typeof value !== "string") element[name] = value;
    else element.setAttribute(name, value === true ? "" : value);
  }

  element.append(...children.flat(Infinity).filter((child) => child || child === 0));
  return element;
}
