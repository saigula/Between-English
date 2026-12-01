const KEY = "between:theme";
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export function currentTheme() {
  const saved = read();
  if (saved === "light" || saved === "dark") return saved;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export function applyTheme(theme = currentTheme()) {
  document.documentElement.dataset.theme = theme;
  const background = getComputedStyle(document.documentElement)
    .getPropertyValue("--bg")
    .trim();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", background);
  const button = document.getElementById("theme-toggle");
  if (button) {
    document.getElementById("theme-label").textContent =
      theme === "dark" ? "浅色" : "深色";
    button.setAttribute(
      "aria-label",
      `切换为${theme === "dark" ? "浅色" : "深色"}主题`,
    );
  }
}
export function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* 存储不可用时，本次仍然切换 */
  }
  applyTheme(next);
}
