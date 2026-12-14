// Подсказки для заметки: ранее написанные заметки, подходящие к введённым буквам. Без DOM и хранилища.

const key = (text) => text.toLowerCase();
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Разные заметки из операций. Одинаковые без учёта регистра склеиваются, остаётся
 * написание из самой поздней операции. Удалённые операции и многострочные тексты
 * (например, сырой текст уведомления) не входят.
 */
export function noteIndex(txs) {
  const latest = new Map();
  for (const tx of txs) {
    if (tx.deleted || typeof tx.note !== 'string' || tx.note.includes('\n')) continue;
    const text = tx.note.trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const seen = latest.get(key(text));
    if (!seen || tx.date > seen.date) latest.set(key(text), { text, date: tx.date });
  }
  return [...latest.values()].map((item) => item.text);
}

/**
 * Где в заметке совпадение: начало любого слова с введённых букв, регистр не важен.
 * Возвращает { start, end } или null.
 */
export function noteMatch(text, query) {
  const needle = query.trim();
  if (!needle) return null;
  const found = new RegExp(`(^|[^\\p{L}\\p{N}])(${escape(needle)})`, 'iu').exec(text);
  if (!found) return null;
  const start = found.index + found[1].length;
  return { start, end: start + found[2].length };
}

/** Заметки для подсказки по алфавиту. Пустой запрос — пустой список; заметка, совпадающая с вводом целиком, не предлагается. */
export function suggestNotes(notes, query) {
  const needle = query.trim();
  if (!needle) return [];
  return notes
    .filter((text) => key(text) !== key(needle) && noteMatch(text, needle))
    .sort((a, b) => a.localeCompare(b, 'ru', { sensitivity: 'base' }) || a.localeCompare(b));
}
