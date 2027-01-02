// Автономные тесты истории капитала. Реальные данные пользователя сюда не входят.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const analyticsSrc = fs.readFileSync(path.join(root, 'mod-analytics-widget.js'), 'utf8');
const statsSrc = fs.readFileSync(path.join(root, 'mod-stats.js'), 'utf8');
const chartSrc = fs.readFileSync(path.join(root, 'mod-chart.js'), 'utf8');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function baseState(extra = {}) {
  return {
    settings: { hedgingEnabled: true, usdtRate: { mode: 'manual', value: 90 } },
    ui: {},
    categories: [],
    banks: [],
    accounts: [],
    transactions: [],
    snapshots: [],
    ...extra
  };
}

function makeSandbox(state, { today = '2027-01-15', withChart = false } = {}) {
  const noop = () => {};
  const element = () => ({ style: {}, innerHTML: '', textContent: '' });
  const sandbox = {
    S: state,
    console: { log: noop, warn: noop, error: noop },
    today: () => today,
    fmtPlain: n => String(n),
    getAcc: id => state.accounts.find(a => a.id === id),
    getBank: id => state.banks.find(b => b.id === id),
    getCat: id => state.categories.find(c => c.id === id),
    accValue: a => a ? (a.currency === 'USDT' ? (a.balance || 0) * 90 : (a.balance || 0)) : 0,
    save: noop,
    setTimeout: noop,
    document: {
      createElement: element,
      head: { appendChild: noop },
      addEventListener: noop,
      getElementById: () => null,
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
    '\nwindow.__historyTest = { getHistoricalValue, getHistoricalCapitalPoint, getLedgerHistoryPoint };\n' +
    statsSrc.slice(tail);
  vm.runInContext(instrumented, sandbox);
  if (withChart) vm.runInContext(chartSrc, sandbox);
  return sandbox;
}

const close = (actual, expected, eps = 0.005) => {
  assert.equal(typeof actual, 'number');
  assert.ok(Math.abs(actual - expected) < eps, `${actual} != ${expected}`);
};

test('состав текущего капитала сходится с итогом и не задваивает хедж', () => {
  const state = baseState({
    accounts: [
      { id: 'debit', name: 'Дебет', type: 'debit', balance: 5000, initialBalance: 5000, archived: false },
      { id: 'card', name: 'Карта', type: 'credit', balance: 60000, initialBalance: 60000, creditLimit: 100000, archived: false },
      { id: 'hedge', name: 'Хедж', type: 'deposit', balance: 30000, initialBalance: 30000, hedgeFor: 'card', archived: false }
    ]
  });
  const s = makeSandbox(state);
  const c = s.getCustomCapital();
  close(c.net, -5000);
  close(c.debt, 10000);
  close(c.savings, 5000);
  assert.ok(Array.isArray(c.composition));
  const netFromParts = c.composition.reduce((sum, x) => sum + (x.group === 'debt' ? -x.amount : x.group === 'hedge' ? 0 : x.amount), 0);
  close(netFromParts, c.net);
  assert.ok(c.composition.some(x => x.group === 'hedge' && x.accountId === 'hedge' && x.amount === 30000));
});

test('текущий месяц считается живьём, прошлый — из последнего снимка месяца', () => {
  const state = baseState({
    accounts: [{ id: 'd', name: 'Дебет', type: 'debit', balance: 1000, initialBalance: 1000, archived: false }],
    snapshots: [
      { date: '2026-12-15', total: 900, breakdown: { cushion: 0, pds: 0, stocks: 0, savings: 1000, crypto: 0, debt: 100 } },
      { date: '2026-12-31', total: 1450, breakdown: { cushion: 250, pds: 300, stocks: 500, savings: 500, crypto: 0, debt: 100 } }
    ]
  });
  const s = makeSandbox(state);
  const dec = s.getHistoricalCapitalPoint('2026-12');
  assert.equal(dec.source, 'snapshot');
  assert.equal(dec.date, '2026-12-31');
  close(dec.values.capital, 1450);
  close(dec.values.cushion, 250);
  close(dec.values.pds, 300);
  close(dec.values.stocks, 500);
  close(dec.values.savings, 500);
  close(dec.values.debt, 100);
  const jan = s.getHistoricalCapitalPoint('2027-01');
  assert.equal(jan.source, 'current');
  close(jan.values.capital, 1000);
  close(s.__historyTest.getHistoricalValue('capital', '2026-12'), 1450);
});

test('старый снимок без состава не придумывает остатки по счетам', () => {
  const state = baseState({
    accounts: [{ id: 'd', name: 'Дебет', type: 'debit', balance: 1000, initialBalance: 1000, archived: false }],
    snapshots: [{ date: '2026-12-31', total: 1450, breakdown: { cushion: 250, pds: 300, stocks: 500, savings: 500, crypto: 0, debt: 100 } }]
  });
  const s = makeSandbox(state);
  assert.equal(s.__historyTest.getHistoricalValue('savings_acc_d', '2026-12'), null);
  close(s.__historyTest.getHistoricalValue('savings', '2026-12'), 500);
});

test('старый снимок отдаёт единственному счёту ПДС сохранённый итог группы', () => {
  const state = baseState({
    accounts: [{ id: 'pds', name: 'ПДС', type: 'pds', balance: 573114.98, initialBalance: 0, openedAt: '2024-01-01', archived: false }],
    snapshots: [
      { date: '2026-11-30', total: 1850374.27, breakdown: { cushion: 45538.66, pds: 573114.98, stocks: 1271230.96, savings: 155048.63, crypto: 0, debt: 194558.96 } },
      { date: '2026-12-31', total: 1551534.95, breakdown: { cushion: 44076.27, pds: 573114.98, stocks: 1247542.06, savings: 1501, crypto: 0, debt: 314699.36 } }
    ]
  });
  const s = makeSandbox(state);
  close(s.__historyTest.getHistoricalValue('pds_acc_pds', '2026-11'), 573114.98);
  close(s.__historyTest.getHistoricalValue('pds_acc_pds', '2026-12'), 573114.98);
});

test('старый снимок не распределяет ПДС между несколькими счетами', () => {
  const state = baseState({
    accounts: [
      { id: 'pds-1', name: 'ПДС 1', type: 'pds', balance: 300, initialBalance: 0, openedAt: '2024-01-01', archived: false },
      { id: 'pds-2', name: 'ПДС 2', type: 'pds', balance: 200, initialBalance: 0, openedAt: '2024-01-01', archived: false }
    ],
    snapshots: [{ date: '2026-12-31', total: 500, breakdown: { cushion: 0, pds: 500, stocks: 0, savings: 0, crypto: 0, debt: 0 } }]
  });
  const s = makeSandbox(state);
  assert.equal(s.__historyTest.getHistoricalValue('pds_acc_pds-1', '2026-12'), null);
  assert.equal(s.__historyTest.getHistoricalValue('pds_acc_pds-2', '2026-12'), null);
});

test('новый снимок отдаёт подробности по счетам из своего состава', () => {
  const state = baseState({
    accounts: [
      { id: 'd', name: 'Дебет', type: 'debit', balance: 1000, initialBalance: 1000, archived: false },
      { id: 'c', name: 'Карта', type: 'credit', balance: 50000, initialBalance: 50000, creditLimit: 100000, archived: false }
    ],
    snapshots: [{
      date: '2026-12-31', total: 800,
      breakdown: { cushion: 0, pds: 0, stocks: 0, savings: 900, crypto: 0, debt: 100 },
      composition: [{ accountId: 'd', group: 'savings', amount: 900 }, { accountId: 'c', group: 'debt', amount: 100 }]
    }]
  });
  const s = makeSandbox(state);
  close(s.__historyTest.getHistoricalValue('savings_acc_d', '2026-12'), 900);
  close(s.__historyTest.getHistoricalValue('debt_acc_c', '2026-12'), 100);
});

test('fallback: isHistory не влияет на баланс, ignoreInStats влияет', () => {
  const state = baseState({
    accounts: [{ id: 'd', name: 'Дебет', type: 'debit', balance: 1150, initialBalance: 1000, archived: false }],
    transactions: [
      { id: 'h', type: 'income', amount: 500, date: '2026-11-01', accountId: 'd', isHistory: true },
      { id: 'e', type: 'expense', amount: 100, date: '2026-11-15', accountId: 'd' },
      { id: 'i', type: 'expense', amount: 50, date: '2026-12-01', accountId: 'd', ignoreInStats: true },
      { id: 'cur', type: 'income', amount: 200, date: '2027-01-05', accountId: 'd' }
    ]
  });
  state.accounts[0].balanceAdjustments = [{ id: 'a', date: '2026-12-20', amount: 100 }];
  const s = makeSandbox(state);
  const nov = s.getHistoricalCapitalPoint('2026-11');
  assert.equal(nov.source, 'ledger');
  close(nov.values.capital, 900);
  close(nov.values.savings, 900);
  const dec = s.getHistoricalCapitalPoint('2026-12');
  close(dec.values.capital, 950);
  close(s.__historyTest.getHistoricalValue('savings_acc_d', '2026-11'), 900);
  const jan = s.getHistoricalCapitalPoint('2027-01');
  assert.equal(jan.source, 'current');
  close(jan.values.capital, 1150);
});

test('fallback: хедж уменьшает долг и не учитывается вторым активом', () => {
  const make = hedgingEnabled => baseState({
    settings: { hedgingEnabled, usdtRate: { mode: 'manual', value: 90 } },
    accounts: [
      { id: 'card', name: 'Карта', type: 'credit', balance: 60000, initialBalance: 60000, creditLimit: 100000, openedAt: '2026-01-01', archived: false },
      { id: 'hedge', name: 'Хедж', type: 'deposit', balance: 30000, initialBalance: 30000, hedgeFor: 'card', openedAt: '2026-01-01', archived: false }
    ]
  });

  for (const enabled of [true, false]) {
    const s = makeSandbox(make(enabled));
    const p = s.getHistoricalCapitalPoint('2026-11');
    assert.equal(p.source, 'ledger');
    close(p.values.capital, -10000);
    if (enabled) {
      close(p.values.debt, 10000);
      close(p.values.savings, 0);
      assert.ok(p.composition.some(x => x.group === 'hedge' && x.accountId === 'hedge'));
    } else {
      close(p.values.debt, 40000);
      close(p.values.savings, 30000);
    }
    const sum = p.values.cushion + p.values.pds + p.values.stocks + p.values.savings + p.values.crypto + p.values.other - p.values.debt;
    close(p.values.capital, sum);
    close(s.getCustomCapital().net, -10000);
  }
});

test('fallback: транзитный счёт не попадает в активы, но может быть хеджем', () => {
  const state = baseState({
    accounts: [
      { id: 'card', name: 'Карта', type: 'credit', balance: 60000, initialBalance: 60000, creditLimit: 100000, openedAt: '2026-01-01', archived: false },
      { id: 'transit', name: 'Транзитный', type: 'savings', balance: 30000, initialBalance: 30000, hedgeFor: 'card', isTransit: true, openedAt: '2026-01-01', archived: false }
    ]
  });
  const s = makeSandbox(state);
  const p = s.getHistoricalCapitalPoint('2026-11');
  close(p.values.capital, -10000);
  close(p.values.debt, 10000);
  close(p.values.savings, 0);
});

test('снимок пополняется составом, старые снимки не переписываются', () => {
  const state = baseState({
    accounts: [{ id: 'd', name: 'Дебет', type: 'debit', balance: 1000, initialBalance: 1000, archived: false }],
    snapshots: [
      { date: '2026-12-31', total: 1450, breakdown: { cushion: 250, pds: 300, stocks: 500, savings: 500, crypto: 0, debt: 100 } },
      { date: '2027-01-15', total: 1000, breakdown: { cushion: 0, pds: 0, stocks: 0, savings: 1000, crypto: 0, debt: 0 } }
    ]
  });
  const s = makeSandbox(state, { withChart: true });
  const changed = s.refreshTodaySnapshot();
  assert.equal(changed, true);
  const todaySnap = state.snapshots.find(x => x.date === '2027-01-15');
  assert.ok(Array.isArray(todaySnap.composition));
  close(todaySnap.composition.reduce((sum, x) => sum + (x.group === 'debt' ? -x.amount : x.group === 'hedge' ? 0 : x.amount), 0), 1000);
  assert.ok(todaySnap._updatedAt);
  assert.equal('composition' in state.snapshots.find(x => x.date === '2026-12-31'), false);
  assert.equal(s.refreshTodaySnapshot(), false);
});

test('датированная корректировка не меняет месяцы до своей даты', () => {
  const state = baseState({
    accounts: [{
      id: 'd', name: 'Дебет', type: 'debit', balance: 1100, initialBalance: 1000, archived: false,
      balanceAdjustments: [{ id: 'a1', date: '2026-12-20', amount: 100 }]
    }]
  });
  const s = makeSandbox(state);
  close(s.__historyTest.getHistoricalValue('capital', '2026-11'), 1000);
  close(s.__historyTest.getHistoricalValue('capital', '2026-12'), 1100);
  const jan = s.getHistoricalCapitalPoint('2027-01');
  close(jan.values.capital, 1100);
});
