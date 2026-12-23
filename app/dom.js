export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Leaves a box alone when it already matches, so the cursor doesn't jump while typing. */
export function setValue(id, value) {
  if ($(id).value !== value) $(id).value = value;
}

let timer;
export function say(text) {
  $("message").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("message").textContent = ""), 6000);
}

export const shortDate = (key) =>
  new Date(`${key}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
