import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteIndex, noteMatch, suggestNotes } from '../js/notes.js';

const tx = (note, date = '2026-12-01T10:00:00', extra = {}) => ({ id: `${note}-${date}`, note, date, ...extra });

test('noteIndex: разные заметки, регистр склеивается по последнему написанию', () => {
  const notes = noteIndex([
    tx('pinduoduo', '2026-11-01T10:00:00'),
    tx('Pinduoduo', '2026-12-01T10:00:00'),
    tx('  Обед  в   кафе '),
    tx(''), tx('   '), { id: 'x', date: '2026-12-01T10:00:00' },
    tx('Удалённая', '2026-12-01T10:00:00', { deleted: true }),
    tx('Покупка Test\n-1 000 ₸'),
  ]);
  assert.deepEqual(notes.sort(), ['Pinduoduo', 'Обед в кафе']);
});

test('noteMatch: начало любого слова, без учёта регистра', () => {
  assert.deepEqual(noteMatch('Pizza Hut', 'pi'), { start: 0, end: 2 });
  assert.deepEqual(noteMatch('Pizza Hut', 'hu'), { start: 6, end: 8 });
  assert.deepEqual(noteMatch('Обед (Кафе)', 'ка'), { start: 6, end: 8 });
  assert.equal(noteMatch('Pinduoduo', 'duo'), null, 'середина слова не считается');
  assert.equal(noteMatch('Pinduoduo', '  '), null);
  assert.equal(noteMatch('a+b', '+'), null, 'спецсимволы регулярных выражений не ломают поиск');
  assert.deepEqual(noteMatch('Цена 1+1', '1+'), { start: 5, end: 7 });
});

test('suggestNotes: по алфавиту, сужается с каждой буквой, пустой ввод — пусто', () => {
  const notes = ['Pizza Hut', 'Pinduoduo', 'Parking Mega', 'Обед', 'Продукты', 'пицца'];
  assert.deepEqual(suggestNotes(notes, ''), []);
  assert.deepEqual(suggestNotes(notes, 'p'), ['Parking Mega', 'Pinduoduo', 'Pizza Hut']);
  assert.deepEqual(suggestNotes(notes, 'pi'), ['Pinduoduo', 'Pizza Hut']);
  assert.deepEqual(suggestNotes(notes, 'П'), ['пицца', 'Продукты']);
  assert.deepEqual(suggestNotes(notes, 'pinduoduo'), [], 'введённая целиком заметка не предлагается');
});
