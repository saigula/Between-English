import { action, esc, icon } from "./ui.js";

export function vocabularyFavoriteControl(word, favorite) {
  const label = favorite ? "取消收藏生词" : "收藏生词";
  return action(
    "toggle-word-favorite",
    icon("bookmark"),
    `aria-label="${label} ${esc(word)}" title="${label}" data-word="${esc(word)}" aria-pressed="${favorite}"`,
    "icon-btn favorite-control",
  );
}

export function vocabularyCard(
  { word, records, favorite = false },
  dictionary,
  { chapter = "", recall = false } = {},
) {
  const entry = Object.hasOwn(dictionary, word) ? dictionary[word] : null;
  const dictionarySenses = entry?.senses || [];
  const saved = [
    ...new Set(
      records
        .map((record) => record.meaning)
        .filter((meaning) => typeof meaning === "string" && meaning.trim()),
    ),
  ];
  const senses = [
    ...new Set([
      ...saved.filter((meaning) => dictionarySenses.includes(meaning)),
      ...dictionarySenses,
    ]),
  ];
  const visible = senses.slice(0, 3);
  const remaining = senses.slice(3);
  const definitions =
    entry?.definition?.trim().split(/\n+/).filter(Boolean) || [];
  const savedNotes = saved.filter(
    (meaning) => !dictionarySenses.includes(meaning),
  );
  const additionalNotes = savedNotes.slice(2);
  const savedMarkup = (notes) =>
    notes
      .map(
        (meaning) =>
          `<p class="notebook-meaning"><strong>已存义项</strong> ${esc(meaning)}</p>`,
      )
      .join("");
  const detailsId = `vocab-${esc(word)}`;
  const meanings = `
    ${savedMarkup(savedNotes.slice(0, 2))}
    ${visible.length ? `<ul class="notebook-senses">${visible.map((sense) => `<li>${esc(sense)}</li>`).join("")}</ul>` : ""}
    ${!visible.length && !savedNotes.length ? '<p class="muted fine">暂无离线释义</p>' : ""}
    ${
      additionalNotes.length || remaining.length || definitions.length
        ? `<details id="${detailsId}-more" class="lesson-disclosure vocabulary-more">
            <summary>${additionalNotes.length ? "更多义项" : remaining.length ? "更多词典释义" : "英文释义"}${icon("down")}</summary>
            ${savedMarkup(additionalNotes)}
            ${remaining.length ? `<ul class="notebook-senses">${remaining.map((sense) => `<li>${esc(sense)}</li>`).join("")}</ul>` : ""}
            ${definitions.length ? `${remaining.length ? "<h4>英文释义</h4>" : ""}<ol class="notebook-senses" lang="en">${definitions.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>` : ""}
          </details>`
        : ""
    }`;

  return `<article class="note-card vocabulary-card">
    <header class="notebook-word-heading">
      <div class="vocabulary-headword">
      <h3 class="en-serif notebook-word" lang="en">${esc(word)}</h3>
      ${entry?.phonetic ? `<span class="notebook-phonetic mono">[${esc(entry.phonetic)}]</span>` : ""}
      </div>
      <div class="vocabulary-actions">
        ${vocabularyFavoriteControl(word, favorite)}
        ${action("remove-vocabulary", "移除", `aria-label="移除生词 ${esc(word)}" data-word="${esc(word)}" data-chapter="${esc(chapter)}"`, "pill-btn")}
      </div>
    </header>
    ${recall ? `<details id="${detailsId}-recall" class="lesson-disclosure vocabulary-recall"><summary>查看释义${icon("down")}</summary>${meanings}</details>` : meanings}
  </article>`;
}
