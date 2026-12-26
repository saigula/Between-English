const KEY = "between:theme";
const systemTheme = () =>
  matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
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
  return systemTheme();
}

export function applyTheme(theme = currentTheme()) {
  document.documentElement.dataset.theme = theme;
  const followsSystem = theme === systemTheme();
  for (const meta of document.querySelectorAll(
    'meta[name="theme-color"][data-scheme]',
  )) {
    const scheme = meta.dataset.scheme;
    meta.media = followsSystem
      ? `(prefers-color-scheme: ${scheme})`
      : scheme === theme
        ? "all"
        : "not all";
  }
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
  const theme = document.documentElement.dataset.theme || currentTheme();
  const next = theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* 存储不可用时，本次仍然切换 */
  }
  applyTheme(next);
}
