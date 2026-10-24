// 由 tools/export-miniprogram.mjs 生成，请勿手改；改 data/ 或 src/domain/ 后重新导出。
// 行舟每页列出的航班数：板块再长，列表也按页展开。
export const FERRY_PAGE = 12;
export function ferryPage(items, page = 0, size = FERRY_PAGE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(0, Math.trunc(page) || 0), pages - 1);
  return {
    items: items.slice(current * size, (current + 1) * size),
    page: current,
    pages,
  };
}
