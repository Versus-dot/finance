// Автономные тесты стартового вида конструктора отчётов. Реальные данные сюда не входят.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const analyticsSrc = fs.readFileSync(path.join(root, 'mod-analytics-widget.js'), 'utf8');
const statsSrc = fs.readFileSync(path.join(root, 'mod-stats.js'), 'utf8');

function baseState(extra = {}) {
  return {
    settings: { hedgingEnabled: false, usdtRate: { mode: 'manual', value: 90 } },
    ui: { showHidden: false },
    categories: [
      { id: 'c_sal', type: 'income', name: 'Зарплата', passive: false },
      { id: 'c_food', type: 'expense', name: 'Еда', passive: false }
    ],
    banks: [],
    accounts: [],
    transactions: [],
    snapshots: [],
    ...extra
  };
}

function reportState() {
  return baseState({
    accounts: [
      { id: 'card', name: 'Карта', type: 'debit', balance: 3000, initialBalance: 0, archived: false },
      { id: 'inv', name: 'Брокерский', type: 'brokerage', balance: 0, initialBalance: 0, tinvestId: 'test', archived: false }
    ],
    transactions: [
      // Старые служебные пополнения/выводы: за октябрь 2021 их итог по каждой
      // строке отчёта равен нулю, поэтому это ещё не начало содержательной истории.
      { id: 'old-1', type: 'transfer', date: '2021-10-20', amount: 0.39, accountId: 'card', toAccountId: 'inv' },
      { id: 'old-2', type: 'transfer', date: '2021-10-21', amount: 1.09, accountId: 'inv', toAccountId: 'card' },
      { id: 'old-3', type: 'transfer', date: '2021-10-21', amount: 0.22, accountId: 'card', toAccountId: 'inv' },
      { id: 'old-4', type: 'transfer', date: '2021-10-21', amount: 0.48, accountId: 'card', toAccountId: 'inv' },
      // Первая запись, которая реально меняет строки отчёта.
      { id: 'first', type: 'income', date: '2024-04-17', amount: 1000, accountId: 'card', categoryId: 'c_sal' },
      { id: 'may', type: 'income', date: '2024-05-15', amount: 2000, accountId: 'card', categoryId: 'c_sal' }
    ]
  });
}

function makeSandbox(state, today = '2027-01-03') {
  const noop = () => {};
  const page = { innerHTML: '', style: {}, textContent: '' };
  const canvas = {
    width: 600,
    height: 300,
    cleared: 0,
    getContext() {
      return { clearRect: () => { canvas.cleared++; } };
    }
  };
  const charts = [];
  class FakeChart {
    constructor(ctx, config) {
      this.ctx = ctx;
      this.config = config;
      this.destroyed = false;
      charts.push(config);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  const elements = { 'page-stats': page, reportDynamicChart: canvas };
  const sandbox = {
    S: state,
    Chart: FakeChart,
    console: { log: noop, warn: noop, error: noop },
    today: () => today,
    fmtPlain: n => String(n),
    fmt: n => String(n),
    esc: s => String(s || ''),
    getAcc: id => state.accounts.find(a => a.id === id),
    getBank: id => state.banks.find(b => b.id === id),
    getCat: id => state.categories.find(c => c.id === id),
    accValue: a => a ? (a.balance || 0) : 0,
    save: noop,
    setTimeout: noop,
    document: {
      createElement: () => ({ style: {}, innerHTML: '', textContent: '' }),
      head: { appendChild: noop },
      addEventListener: noop,
      getElementById: id => elements[id] || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      body: { style: {} }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(analyticsSrc, sandbox);
  const tail = statsSrc.lastIndexOf('})();');
  assert.ok(tail > 0, 'mod-stats.js должен иметь IIFE-обёртку');
  const instrumented = statsSrc.slice(0, tail) +
    '\nwindow.__reportTest = { generateTablePeriods, renderReportChart };\n' +
    statsSrc.slice(tail);
  vm.runInContext(instrumented, sandbox);
  return { sandbox, page, canvas, charts };
}

function tableHeaders(html) {
  const thead = html.split('<thead>')[1].split('</thead>')[0];
  return Array.from(thead.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g), m => m[1].trim());
}

test('по умолчанию выбран капитал за весь период и строится линейный график', () => {
  const { sandbox, charts } = makeSandbox(reportState());
  assert.equal(sandbox._statsTablePeriod, 'all');
  assert.equal(sandbox._statsTableGroup, 'month');
  assert.deepEqual(Array.from(sandbox._statsSelectedRows), ['capital']);

  sandbox.__reportTest.renderReportChart();
  assert.equal(charts.length, 1);
  assert.equal(charts[0].type, 'bar');
  assert.equal(charts[0].data.datasets.length, 1);
  assert.equal(charts[0].data.datasets[0].label, 'Капитал');
  assert.equal(charts[0].data.datasets[0].type, 'line');
  assert.ok(charts[0].data.datasets[0].data.some(v => typeof v === 'number' && v !== 0));
});

test('сброс очищает график и не возвращает капитал до новой загрузки', () => {
  const { sandbox, canvas, charts } = makeSandbox(reportState());
  sandbox.__reportTest.renderReportChart();
  assert.equal(charts.length, 1);

  sandbox.resetReportChart();
  assert.deepEqual(Array.from(sandbox._statsSelectedRows), []);

  sandbox.__reportTest.renderReportChart();
  assert.equal(charts.length, 1, 'после сброса новый график не должен создаваться');
  assert.ok(canvas.cleared >= 1, 'поле графика должно быть очищено');
});

test('таблица пропускает ведущие пустые месяцы и начинается с апреля 2024', () => {
  const { sandbox, page } = makeSandbox(reportState());
  const rawPeriods = Array.from(sandbox.__reportTest.generateTablePeriods());
  assert.equal(rawPeriods[0].dateStr, '2021-10');
  const april2024 = rawPeriods.find(p => p.dateStr === '2024-04');
  const may2024 = rawPeriods.find(p => p.dateStr === '2024-05');
  assert.ok(april2024 && may2024);

  sandbox.renderStats();
  let heads = tableHeaders(page.innerHTML);
  assert.equal(heads[0], 'Параметр');
  assert.equal(heads[1], april2024.label);
  assert.equal(heads[2], may2024.label);
  assert.equal(heads[heads.length - 1], 'Итого');
  assert.ok(!heads.includes(rawPeriods[0].label), 'октябрь 2021 не должен попадать в таблицу');
  assert.ok(!heads.includes(rawPeriods.find(p => p.dateStr === '2024-03').label), 'пустой март 2024 скрыт');
  assert.equal(heads.length, rawPeriods.length - rawPeriods.findIndex(p => p.dateStr === '2024-04') + 2);
});

test('граница первой записи работает для пяти лет, кварталов и годов', () => {
  const { sandbox, page } = makeSandbox(reportState());

  sandbox._statsTablePeriod = '5y';
  sandbox.renderStats();
  assert.equal(tableHeaders(page.innerHTML)[1], 'апр 24 г.');

  sandbox._statsTablePeriod = 'all';
  sandbox._statsTableGroup = 'quarter';
  sandbox.renderStats();
  assert.equal(tableHeaders(page.innerHTML)[1], '2024 Q2');

  sandbox._statsTableGroup = 'year';
  sandbox.renderStats();
  assert.equal(tableHeaders(page.innerHTML)[1], '2024');
});
