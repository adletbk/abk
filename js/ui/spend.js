// Вкладка «Календарь»: переключатель «Платежи / Траты», общая таблетка месяца и календарь трат.
import { h, clear } from './dom.js';
import { icon } from '../icons.js';
import { screenHeader } from './screen.js';
import { pickAccount, txRow } from './txrow.js';
import { formatMoney, shortAmount } from '../money.js';
import { capitalize, dayTitle, monthTitle, shiftMonth, todayKey } from '../model.js';
import { monthGrid } from '../planned.js';
import { elapsedDays } from '../analytics.js';
import { dayTotals, excludedAccountIds, groupByDay, monthSummary } from '../selectors.js';

export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/**
 * Шапка вкладки: заголовок, кнопка справа и переключатель «Платежи / Траты».
 * left — кнопка слева, sub — подпись под заголовком (выбранный счёт в календаре трат).
 */
export function calendarHeader(ctx, mode, right, { left = null, sub = null } = {}) {
  const choose = (value) => {
    if (value === mode) return;
    ctx.state.calendarMode = value;
    ctx.render();
  };
  const head = screenHeader(ctx, 'Календарь', right, { back: false });
  if (left) head.firstElementChild.replaceWith(left);
  if (sub) head.querySelector('h1').replaceWith(h('div', { class: 'head-title' }, h('h1', { text: 'Календарь' }), h('span', { class: 'head-sub', text: sub })));
  return [
    head,
    h('div', { class: 'cal-switch' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Что показывать' },
        [['planned', 'Платежи'], ['spend', 'Траты']].map(([value, label]) => h('button', {
          type: 'button', 'aria-pressed': String(mode === value), text: label, onClick: () => choose(value),
        })))),
  ];
}

/**
 * Таблетка месяца, общая для обоих календарей (state.planMonth). Нажатие на название и
 * круглая кнопка рядом возвращают к текущему месяцу.
 */
export function monthPill(ctx, month, today) {
  const { state } = ctx;
  const go = (value) => { state.planMonth = value; state.planDay = null; ctx.render(); };
  const [year] = month.split('-');
  const title = `${capitalize(monthTitle(month, `${year}-01-01`))} ${year}`;
  const pill = h('div', { class: 'period' },
    h('button', { type: 'button', 'aria-label': 'Предыдущий месяц', onClick: () => go(shiftMonth(month, -1)) }, icon('chevron-left', 18)),
    h('button', { type: 'button', class: 'period-title', text: title, 'aria-label': `${title}. Вернуться к текущему месяцу`, onClick: () => go(null) }),
    h('button', { type: 'button', 'aria-label': 'Следующий месяц', onClick: () => go(shiftMonth(month, 1)) }, icon('chevron-right', 18)));
  if (month === today.slice(0, 7)) return pill;
  return h('div', { class: 'period-group' }, pill,
    h('button', { type: 'button', class: 'period-now', 'aria-label': 'Вернуться к текущему месяцу', onClick: () => go(null) }, icon('undo', 20)));
}

/** Календарь трат: суммы расхода и дохода под числами, операции выбранного дня. */
export async function renderSpend(root, ctx) {
  const { db, state } = ctx;
  const today = todayKey();
  const [txs, categories, allAccounts] = await Promise.all([db.getAll('transactions'), db.getAll('categories'), db.getAll('accounts')]);
  const month = state.planMonth ?? today.slice(0, 7);
  const selected = state.planDay && state.planDay.slice(0, 7) === month ? state.planDay
    : month === today.slice(0, 7) ? today : null;

  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const accountsById = new Map(allAccounts.map((a) => [a.id, a]));
  const accounts = allAccounts.filter((a) => !a.deleted && !a.hidden).sort((a, b) => a.order - b.order);
  if (state.accountId && !accounts.some((a) => a.id === state.accountId)) state.accountId = null;
  const scope = { accountId: state.accountId, excludeAccounts: excludedAccountIds(allAccounts) };

  const totals = dayTotals(txs, month, scope);
  const summary = monthSummary(txs, month, scope);
  const elapsed = elapsedDays(month, today);

  const stat = (label, value, cls = '') => h('div', { class: 'plan-stat' },
    h('span', { class: 'plan-stat-label', text: label }), h('span', { class: `plan-stat-value num ${cls}`, text: value }));
  const stats = h('div', { class: 'plan-summary' },
    stat('Расход', formatMoney(summary.expense)),
    stat('Доход', formatMoney(summary.income), summary.income ? 'income' : ''),
    stat('В день', elapsed ? formatMoney(Math.round(summary.expense / elapsed / 100) * 100) : '—'));

  const cell = (day) => {
    if (!day) return h('span', { class: 'plan-day blank' });
    const total = totals.get(day);
    const cls = ['plan-day', 'spend-day', day === today && 'today', day === selected && 'sel', day > today && 'future'].filter(Boolean).join(' ');
    const parts = [dayTitle(day, today)];
    if (total?.expense) parts.push(`расход ${formatMoney(total.expense)}`);
    if (total?.income) parts.push(`доход ${formatMoney(total.income)}`);
    return h('button', {
      type: 'button', class: cls, 'aria-label': parts.join(', '), 'aria-pressed': String(day === selected),
      onClick: () => { state.planDay = day; ctx.render(); },
    },
    h('span', { text: String(Number(day.slice(8))) }),
    total?.expense ? h('span', { class: 'spend-v out', text: shortAmount(total.expense) }) : null,
    total?.income ? h('span', { class: 'spend-v in', text: `+${shortAmount(total.income)}` }) : null);
  };
  const grid = h('div', { class: 'plan-grid' },
    WEEKDAYS.map((name) => h('span', { class: 'plan-wd', text: name })),
    monthGrid(month).flat().map(cell));

  let dayBlock = null;
  if (selected) {
    const [group] = groupByDay(txs, { from: selected, to: selected }, scope);
    dayBlock = h('div', { class: 'day' },
      h('div', { class: 'day-head' },
        h('span', { text: dayTitle(selected, today) }),
        group && h('span', { class: 'num' + (group.total > 0 ? ' income' : ''), text: formatMoney(group.total, 'KZT', { sign: true }) })),
      group
        ? group.items.map((tx) => txRow(tx, { categoriesById, accountsById, onClick: () => ctx.navigate(`#/add/${tx.id}`) }))
        : h('p', { class: 'note-text', text: 'В этот день операций нет.' }));
  }

  const addButton = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Добавить операцию', onClick: () => ctx.navigate('#/add') }, icon('plus'));
  // Счёт — круглая кнопка слева в шапке, его название — под заголовком.
  const account = accounts.find((a) => a.id === state.accountId) ?? null;
  const accountName = account ? account.name : 'Все счета';
  const badge = h('span', { class: 'acct-icon' }, icon(account?.icon || 'wallet', 18));
  if (account?.color) badge.style.setProperty('background', account.color);
  const accountButton = h('button', {
    type: 'button', class: 'head-acct', 'aria-label': `Счёт: ${accountName}. Изменить`,
    onClick: () => pickAccount(ctx, { accounts, allAccounts, txs }),
  }, badge);
  clear(root).append(h('div', { class: 'screen screen-planned screen-spend' },
    ...calendarHeader(ctx, 'spend', addButton, { left: accountButton, sub: accountName }),
    h('div', { class: 'plan-period' }, monthPill(ctx, month, today)),
    stats,
    grid,
    dayBlock));
}
