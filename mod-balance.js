// ==========================================
// МОДУЛЬ ДЕТАЛИЗАЦИИ БАЛАНСА И КРЕДИТОВ (mod-balance.js)
// ==========================================
(function() {
    console.log("✅ Модуль детализации баланса и кредитов (mod-balance.js) v270 загружен");

    if (typeof S !== 'undefined') {
        if (!S.ui) S.ui = {};
        if (S.ui.hideBalanceCard === undefined) S.ui.hideBalanceCard = false;
        if (S.ui.hideCreditsCard === undefined) S.ui.hideCreditsCard = false;
    }

    // ФИКС: Убираем "-0", если сумма микроскопическая
    const originalComputeTotals = window.computeTotals;
    window.computeTotals = function() {
        if (!originalComputeTotals) return { totalCap: 0, debt: 0 };
        let totals = originalComputeTotals();
        
        // Если капитал или долг меньше копейки по модулю, делаем ровно 0
        if (Math.abs(totals.totalCap) < 0.01) totals.totalCap = 0;
        if (Math.abs(totals.debt) < 0.01) totals.debt = 0;
        
        return totals;
    };

    const styleEl = document.createElement('style');
    styleEl.innerHTML = `
        .total-cards {
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin-bottom: 16px;
        }
        .total-card {
            background: linear-gradient(135deg, rgba(20, 184, 166, 0.06), rgba(26, 32, 44, 0.5));
            border: 1px solid rgba(20, 184, 166, 0.18);
            border-radius: 20px;
            padding: 16px;
            cursor: pointer;
            transition: transform 0.1s;
            position: relative;
            overflow: hidden;
        }
        .total-card:active { transform: scale(0.99); }
        .total-card--credits {
            background: linear-gradient(135deg, rgba(239, 68, 68, 0.055), rgba(26, 32, 44, 0.5));
            border-color: rgba(239, 68, 68, 0.18);
        }
        .total-card-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
        }
        .total-card-title {
            font-size: 13px;
            font-weight: 600;
            color: var(--text);
            display: flex;
            align-items: center;
            gap: 6px;
            opacity: 0.9;
        }
        .total-card-eye-btn {
            background: transparent;
            border: none;
            border-radius: 8px;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            color: var(--muted);
            transition: background 0.2s, color 0.2s;
            padding: 0;
        }
        .total-card-eye-btn:hover { background: rgba(255,255,255,0.1); color: var(--text); }
        .total-card-eye-btn svg { width: 20px; height: 20px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
        .total-card-amount { margin-top: 0; margin-bottom: 0; }
        .total-card-mini {
            background: var(--card);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 12px 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 13px;
            font-weight: 600;
            color: var(--muted);
            cursor: pointer;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);
        }
        .total-card-mini > span:last-child {
            display: flex;
            align-items: center;
            gap: 6px;
            color: var(--accent);
        }
        .total-card-mini svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
        :root[data-theme="light"] .total-card {
            background: linear-gradient(135deg, rgba(13, 148, 136, 0.06), rgba(255, 255, 255, 0.65));
            border-color: rgba(13, 148, 136, 0.2);
        }
        :root[data-theme="light"] .total-card--credits {
            background: linear-gradient(135deg, rgba(220, 38, 38, 0.05), rgba(255, 255, 255, 0.65));
            border-color: rgba(220, 38, 38, 0.18);
        }
        :root[data-theme="light"] .total-card-mini { box-shadow: 0 4px 12px rgba(15,23,42,0.05); }
        .detail-account-row { cursor: pointer; border-radius: 12px; transition: background 0.2s; }
        .detail-account-row:hover,
        .detail-account-row:active { background: var(--card2); }
        .detail-account-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    `;
    document.head.appendChild(styleEl);

    function openAccountFromDetail(id) {
        const returnFn = window._detailReturnFn;
        if (typeof returnFn === 'function') {
            window._detailReturnPending = returnFn;
            try {
                const state = Object.assign({}, history.state || {}, { __detailBack: true });
                history.replaceState(state, '', location.href);
            } catch (err) {
                window._detailReturnPending = null;
                console.error('Ошибка сохранения контекста возврата:', err);
            }
        } else {
            window._detailReturnPending = null;
        }
        window.openAccountModal(id);
    }

    document.addEventListener('click', function(e) {
        const row = e.target.closest ? e.target.closest('.detail-account-row') : null;
        if (!row) return;
        if (e.target.closest('button, a, input, select, textarea')) return;
        const id = row.dataset.accountId;
        if (id && typeof getAcc === 'function' && getAcc(id)) openAccountFromDetail(id);
    });

    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const row = e.target.closest ? e.target.closest('.detail-account-row') : null;
        if (!row || e.target !== row) return;
        e.preventDefault();
        const id = row.dataset.accountId;
        if (id && typeof getAcc === 'function' && getAcc(id)) openAccountFromDetail(id);
    });

    const eyeOpen = `<svg viewBox="0 0 24 24"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    const eyeClosed = `<svg viewBox="0 0 24 24"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;

    const prevRenderDashboard = window.renderDashboard;
    window.renderDashboard = function() {
        if (prevRenderDashboard) prevRenderDashboard();
        const totalBar = document.querySelector('.total-bar');
        if (!totalBar) return;

        if (typeof S !== 'undefined' && !S.ui) S.ui = {};
        const totals = window.computeTotals ? window.computeTotals() : { totalCap: 0, debt: 0 };
        const hideBalance = typeof S !== 'undefined' && S.ui && S.ui.hideBalanceCard === true;
        const hideCredits = typeof S !== 'undefined' && S.ui && S.ui.hideCreditsCard === true;

        const balanceHtml = hideBalance
            ? `<div class="total-card-mini" onclick="window.toggleTotalCardVisibility('balance')" title="Показать баланс"><span>Баланс (скрыт)</span><span>${eyeOpen} Показать</span></div>`
            : `<div class="total-card total-card--balance" onclick="window.openTotalBalanceDetails()" title="Нажмите для детализации активов">
                    <div class="total-card-header">
                        <div class="total-card-title">Баланс</div>
                        <button type="button" class="total-card-eye-btn" onclick="event.stopPropagation(); window.toggleTotalCardVisibility('balance')" title="Скрыть">${eyeClosed}</button>
                    </div>
                    <div class="total-val total-card-amount" style="color:${totals.totalCap < 0 ? 'var(--muted)' : 'var(--green)'};">${fmt(totals.totalCap)}</div>
                </div>`;

        const creditsHtml = hideCredits
            ? `<div class="total-card-mini" onclick="window.toggleTotalCardVisibility('credits')" title="Показать кредиты"><span>Кредиты (скрыты)</span><span>${eyeOpen} Показать</span></div>`
            : `<div class="total-card total-card--credits" onclick="window.openTotalDebtDetails()" title="Нажмите для детализации долгов">
                    <div class="total-card-header">
                        <div class="total-card-title">Кредиты</div>
                        <button type="button" class="total-card-eye-btn" onclick="event.stopPropagation(); window.toggleTotalCardVisibility('credits')" title="Скрыть">${eyeClosed}</button>
                    </div>
                    <div class="total-val neg total-card-amount">${totals.debt > 0 ? fmt(totals.debt) : '0 ₽'}</div>
                </div>`;

        totalBar.outerHTML = `<div class="total-cards">${balanceHtml}${creditsHtml}</div>`;
    };

    window.toggleTotalCardVisibility = function(card) {
        if (typeof S === 'undefined') return;
        if (!S.ui) S.ui = {};

        if (card === 'balance') S.ui.hideBalanceCard = !S.ui.hideBalanceCard;
        else if (card === 'credits') S.ui.hideCreditsCard = !S.ui.hideCreditsCard;
        else return;

        if (typeof save === 'function') save(false);
        if (typeof renderDashboard === 'function') renderDashboard();
    };

    window.openTotalBalanceDetails = function() {
        if (typeof S === 'undefined') return;
        const totals = window.computeTotals();
        const total = totals.totalCap;
        let displayAccs = [];
        
        S.accounts.forEach(a => {
            if (a.archived) return;
            const val = window.accValue(a);
            let contribution = a.type === 'credit' ? Math.max(0, val - (a.creditLimit || 0)) : val;
            if (S.settings.hedgingEnabled && a.hedgeFor) {
                const card = S.accounts.find(c => c.id === a.hedgeFor && c.type === 'credit' && !c.archived);
                if (card) {
                    const currentDebt = Math.max(0, (card.creditLimit || 0) - window.accValue(card));
                    const allHedges = S.accounts.filter(x => x.hedgeFor === card.id && !x.archived);
                    const totalHedgeVal = allHedges.reduce((sum, h) => sum + window.accValue(h), 0);
                    if (totalHedgeVal > 0) {
                        const coverageRatio = Math.min(1, currentDebt / totalHedgeVal);
                        contribution -= (val * coverageRatio);
                    }
                }
            }
            // Транзитный счёт не считается накоплением, но остаётся частью общего баланса.
            // В детализации скрываем только то, что действительно исключено из computeTotals.
            if (a.ignoreBalance) contribution = 0;
            if (Math.abs(contribution) > 0.01) displayAccs.push({ acc: a, val: contribution });
        });
        
        displayAccs.sort((a, b) => b.val - a.val);
        let listHtml = displayAccs.length === 0 ? '<div class="empty" style="padding: 20px 0;">Нет активов</div>' : '';
        
        displayAccs.forEach(item => {
            const acc = item.acc;
            const val = item.val;
            const pct = (val >= 0 && total > 0) ? (val / total * 100).toFixed(1) : null;
            const bank = S.banks.find(b => b.id === acc.bankId);
            const bankName = bank ? bank.name : 'Банк';
            let iconColor = 'var(--text)';
            if (acc.type === 'credit') iconColor = '#a53b3b';
            else if (['debit', 'finu_wallet'].includes(acc.type)) iconColor = '#4d7fff';
            else if (acc.type === 'cash') iconColor = 'var(--green)';
            else if (['brokerage', 'iis', 'invest_kopilka'].includes(acc.type)) iconColor = '#a78bfa';
            else if (['deposit', 'savings'].includes(acc.type)) iconColor = '#00d2d3';

            const iconSvg = getSVG(acc.type);
            const valColor = val >= 0 ? 'var(--green)' : 'var(--muted)';
            const subText = pct !== null ? `${esc(bankName)} · ${pct}%` : `${esc(bankName)} · минус`;
            
            listHtml += `
                <div class="detail-account-row" role="button" tabindex="0" data-account-id="${acc.id}" title="Открыть карточку счёта" style="display:flex; justify-content:space-between; align-items:center; padding:12px 0; border-bottom:1px solid var(--border);">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <div class="custom-svg-icon" style="color:${iconColor}; width:24px; height:24px;">${iconSvg}</div>
                        <div>
                            <div style="font-weight:600; font-size:14px;">${esc(acc.name)}</div>
                            <div style="font-size:11px; color:var(--muted);">${subText}</div>
                        </div>
                    </div>
                    <div style="font-weight:700; color:${valColor};">${fmt(val)}</div>
                </div>`;
        });

        window.openModal(`
            <div class="modal-header"><h2>💰 Из чего состоит баланс</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>
            <div style="font-size: 24px; font-weight: 800; color: ${total >= 0 ? 'var(--green)' : 'var(--muted)'}; margin-bottom: 16px;">${fmt(total)}</div>
            <div style="font-size: 12px; color: var(--muted); margin-bottom: 10px;">Счета, из которых складывается баланс. Плюс — зелёным, минус — серым.<br>Нажмите на счёт, чтобы открыть его карточку.</div>
            <div style="max-height: 350px; overflow-y: auto;">${listHtml}</div>
            <button class="btn-secondary btn-block" style="margin-top: 16px;" onclick="closeModal()">Понятно</button>
        `);
        window._detailReturnFn = () => window.openTotalBalanceDetails();
    };

    window.openTotalDebtDetails = function() {
        if (typeof S === 'undefined') return;
        const totals = window.computeTotals();
        const totalDebt = totals.debt;
        let debtAccs = [];
        
        S.accounts.forEach(a => {
            if (a.archived || a.type !== 'credit' || a.ignoreBalance) return;
            const limit = a.creditLimit || 0;
            const val = window.accValue(a);
            const originalDebt = Math.max(0, limit - val);
            
            let hedgeAmount = 0;
            if (S.settings.hedgingEnabled) {
                const hedges = S.accounts.filter(x => x.hedgeFor === a.id && !x.archived);
                hedgeAmount = hedges.reduce((sum, h) => sum + window.accValue(h), 0);
            }

            let realDebt = Math.max(0, originalDebt - hedgeAmount);
            let hedgePercent = 0;
            if (originalDebt > 0 && hedgeAmount > 0) {
                hedgePercent = Math.min(100, Math.round((hedgeAmount / originalDebt) * 100));
            }
            
            if (realDebt > 0) {
                debtAccs.push({ acc: a, debt: realDebt, limit: limit, hedgePercent: hedgePercent });
            }
        });
        
        debtAccs.sort((a, b) => b.debt - a.debt);
        let listHtml = debtAccs.length === 0 ? '<div class="empty" style="padding: 20px 0;">У вас нет активных кредитных задолженностей</div>' : '';
        
        debtAccs.forEach(item => {
            const acc = item.acc;
            const debt = item.debt;
            const limit = item.limit;
            const hedgePercent = item.hedgePercent;
            const pct = totalDebt > 0 ? (debt / totalDebt * 100).toFixed(1) : 0;
            const bank = S.banks.find(b => b.id === acc.bankId);
            const bankName = bank ? bank.name : 'Банк';
            
            const iconColor = '#a53b3b';
            const iconSvg = getSVG('credit');
            const hedgeHtml = hedgePercent > 0 ? ` · <span>🛡️ Хеджирована на ${hedgePercent}%</span>` : '';

            listHtml += `
                <div class="detail-account-row" role="button" tabindex="0" data-account-id="${acc.id}" title="Открыть карточку счёта" style="display:flex; justify-content:space-between; align-items:center; padding:12px 0; border-bottom:1px solid var(--border);">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <div class="custom-svg-icon" style="color:${iconColor}; width:24px; height:24px;">${iconSvg}</div>
                        <div>
                            <div style="font-weight:600; font-size:14px;">${esc(acc.name)}</div>
                            <div style="font-size:11px; color:var(--muted);">${esc(bankName)} · Лимит: ${fmt(limit)}${hedgeHtml}</div>
                        </div>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-weight:700; color:var(--red);">${fmt(debt)}</div>
                        <div style="font-size:11px; color:var(--muted);">${pct}% от долга</div>
                    </div>
                </div>`;
        });

        window.openModal(`
            <div class="modal-header"><h2>💳 Из чего состоит долг</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>
            <div style="font-size: 24px; font-weight: 800; color: var(--red); margin-bottom: 16px;">${fmt(totalDebt)}</div>
            <div style="font-size: 12px; color: var(--muted); margin-bottom: 10px;">Нажмите на счёт, чтобы открыть его карточку.</div>
            <div style="max-height: 350px; overflow-y: auto;">${listHtml}</div>
            <button class="btn-secondary btn-block" style="margin-top: 16px;" onclick="closeModal()">Понятно</button>
        `);
        window._detailReturnFn = () => window.openTotalDebtDetails();
    };
})();
