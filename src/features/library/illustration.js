// Original geometric cover illustrations, decorative rather than source-book artwork.
export function cover(c) {
  const motifs = {
    fantasy:
      '<circle cx="180" cy="100" r="72" fill="var(--cover-ink)"/><circle cx="180" cy="100" r="53" fill="none" stroke="var(--cover-paper)" stroke-width="2"/><path d="M158 163V95a22 22 0 0 1 44 0v68" fill="var(--cover-paper)"/><path d="m135 180 90-40m-80 22 70-30m-62 10 54-22" stroke="var(--cover-ink)" stroke-width="6"/><ellipse cx="166" cy="66" rx="5" ry="20" fill="var(--cover-paper)"/><ellipse cx="183" cy="65" rx="5" ry="20" fill="var(--cover-paper)"/>',
    fable:
      '<path d="M92 180V99a88 88 0 0 1 176 0v81" fill="var(--cover-ink)"/><path d="M117 180v-75a63 63 0 0 1 126 0v75" fill="var(--cover-paper)"/><path d="M180 185V84m0 48-35-28m35 49 37-33" stroke="var(--cover-ink)" stroke-width="5"/><circle cx="180" cy="78" r="21" fill="#b26452"/><circle cx="143" cy="103" r="15" fill="#b26452"/><circle cx="219" cy="120" r="18" fill="#b26452"/>',
    love: '<circle cx="220" cy="65" r="40" fill="var(--cover-paper)"/><path d="M80 125c40 20 42-77 89-50 20 12 28 41 4 59-30 23-61 23-93-9Z" fill="var(--cover-ink)"/><path d="m163 77 34 10-27 11M112 138l-20 30m41-23-9 30" stroke="var(--cover-ink)" stroke-width="4"/><path d="M242 183v-55" stroke="var(--cover-ink)" stroke-width="5"/><path d="M242 133c-60-35-30-72 0-42 30-30 60 7 0 42Z" fill="#b26452"/>',
  };
  return `<svg class="cover-illustration" viewBox="0 0 360 210" aria-hidden="true"><circle cx="55" cy="43" r="5" fill="var(--cover-ink)"/><path d="M300 135v20m-10-10h20M52 155v12m-6-6h12" stroke="var(--cover-ink)" stroke-width="2"/><g class="cover-motif">${motifs[c.topic] || motifs.fantasy}</g><path d="M55 189h250" stroke="var(--cover-ink)" stroke-opacity=".25"/></svg>`;
}
