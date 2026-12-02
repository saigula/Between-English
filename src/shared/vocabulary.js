import { esc, icon } from "./ui.js";

export function vocabularyDefinition(record, dictionary) {
  const { word, meaning, partOfSpeech, senseId } = record;
  const entry = Object.hasOwn(dictionary, word) ? dictionary[word] : null;
  const dictionarySenses = entry?.senses || [];
  const selected = dictionarySenses.indexOf(meaning);
  const senses =
    selected > 0
      ? [meaning, ...dictionarySenses.filter((_, index) => index !== selected)]
      : dictionarySenses;
  const visible = senses.slice(0, 3);
  const remaining = senses.slice(3);
  const definitions = entry?.definition?.trim().split(/\n+/).filter(Boolean);
  const savedMeaning =
    typeof meaning === "string" && meaning && !visible.includes(meaning);
  const contextual =
    typeof senseId === "string" && senseId.startsWith("editorial:");

  return `<header class="notebook-word-heading">
      <h3 class="en-serif notebook-word" lang="en">${esc(word)}</h3>
      ${entry?.phonetic ? `<span class="notebook-phonetic mono">[${esc(entry.phonetic)}]</span>` : ""}
    </header>
    ${visible.length ? `<ul class="notebook-senses">${visible.map((sense) => `<li>${esc(sense)}</li>`).join("")}</ul>` : ""}
    ${savedMeaning ? `<p class="notebook-meaning"><strong>${contextual ? "本句释义" : "已存释义"}</strong> ${typeof partOfSpeech === "string" && partOfSpeech ? `${esc(partOfSpeech)} · ` : ""}${esc(meaning)}</p>` : ""}
    ${
      remaining.length || definitions?.length
        ? `<details class="lesson-disclosure vocabulary-more">
            <summary>${remaining.length ? "更多词典释义" : "英文释义"}${icon("down")}</summary>
            ${remaining.length ? `<ul class="notebook-senses">${remaining.map((sense) => `<li>${esc(sense)}</li>`).join("")}</ul>` : ""}
            ${definitions?.length ? `${remaining.length ? "<h4>英文释义</h4>" : ""}<ol class="notebook-senses" lang="en">${definitions.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>` : ""}
          </details>`
        : ""
    }`;
}
