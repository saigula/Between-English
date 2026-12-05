import { studyContexts } from "./learning.js";

function sourceRows(text, sentences, paragraph) {
  const starts = [0];
  let cursor = 0;
  for (const sentence of sentences) {
    if (sentence.paragraph !== paragraph) continue;
    const offset = text.indexOf(sentence.text, cursor);
    if (offset < 0) continue;
    if (cursor > 0) starts.push(offset);
    cursor = offset + sentence.text.length;
  }
  return starts.map((start, index) => ({
    start,
    end: starts[index + 1] ?? text.length,
    text: text.slice(start, starts[index + 1]),
    notes: [],
  }));
}

function quoteOccurrences(text, quote) {
  const matches = [];
  for (
    let at = text.indexOf(quote);
    at !== -1;
    at = text.indexOf(quote, at + 1)
  )
    matches.push(at);
  return matches;
}

const normalizedWord = (word) => word.toLowerCase().replaceAll("’", "'");

function listeningNotes(text) {
  // Keep the editor's wording and punctuation when separating instructions.
  return (
    text
      .match(/.+?(?:[。！？；]+|(?=，(?:以及|并听|再听|最后听))|$)/gs)
      ?.map((clause) => clause.trim())
      .filter(Boolean) || []
  );
}

function listeningRow(rows, clause) {
  const normalized = (text) =>
    normalizedWord(text).normalize("NFC").replace(/\s+/g, " ");
  const cues = [
    ...clause.matchAll(/[\p{Script=Latin}\p{N}][\p{Script=Latin}\p{N}'’ -]*/gu),
  ].map(([cue]) => normalized(cue.trim()));
  const hits = rows.map((row) =>
    cues.reduce(
      (length, cue) =>
        length + (normalized(row.text).includes(cue) ? cue.length : 0),
      0,
    ),
  );
  const best = Math.max(...hits);
  if (best > 0) return rows[hits.indexOf(best)];
  return /最后一句|末句|收尾/.test(clause) ? rows.at(-1) : rows[0];
}

export function readingParagraph(chapter, paragraph) {
  const text = chapter.paragraphs[paragraph];
  const passage = chapter.learning.passages.find(
    (p) => p.paragraph === paragraph,
  );
  const rows = sourceRows(text, chapter.timing?.sentences || [], paragraph);
  const notes = [];
  for (const entry of studyContexts(chapter)) {
    if (entry.paragraph !== paragraph) continue;
    const matches = [
      ...entry.quote.matchAll(/[A-Za-z]+(?:[’'][A-Za-z]+)?/g),
    ].filter(([word]) => normalizedWord(word) === entry.word);
    for (const offset of quoteOccurrences(text, entry.quote)) {
      for (const match of matches) {
        const start = offset + match.index;
        notes.push({
          type: "context",
          start,
          end: start + match[0].length,
          quote: match[0],
          detail: entry.partOfSpeech,
          meaning: entry.meaning,
        });
      }
    }
  }
  const phrases = chapter.learning.guide
    ? chapter.learning.guide.expressions.filter(
        (item) => item.paragraph === paragraph,
      )
    : passage?.phrases || [];
  for (const { quote, meaning } of phrases) {
    for (const start of quoteOccurrences(text, quote)) {
      notes.push({
        type: "phrase",
        start,
        end: start + quote.length,
        quote,
        meaning,
      });
    }
  }
  notes.sort((a, b) => a.start - b.start || a.end - b.end);
  notes.forEach((note, index) => {
    note.number = index + 1;
    rows
      .find((row) => note.end > row.start && note.end <= row.end)
      .notes.push(note);
  });
  if (passage?.listening) {
    for (const clause of listeningNotes(passage.listening)) {
      listeningRow(rows, clause).notes.push({
        type: "listen",
        meaning: clause,
      });
    }
  }
  return { passage, rows, notes };
}
