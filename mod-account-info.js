// ==========================================
// МОДУЛЬ КОНТЕКСТА СЧЁТА В ВЫБОРЕ (mod-account-info.js) v6
// ==========================================
(function() {
    console.log("✅ Модуль информации о счёте в списках выбора загружен (v6)");

    const styleEl = document.createElement('style');
    styleEl.innerHTML = `
        .acc-ctx-label {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 3px;
            min-width: 0;
        }
        .acc-ctx-name {
            font-size: 15px;
            line-height: 1.3;
            overflow-wrap: anywhere;
        }
        .acc-ctx-meta {
            font-size: 11px;
            line-height: 1.35;
            font-weight: 500;
            color: var(--muted);
            overflow-wrap: anywhere;
        }
        .acc-ctx-val {
            color: var(--text);
            font-weight: 700;
        }
        .acc-ctx-debt {
            color: var(--red);
            font-weight: 700;
        }
        .goal-chip .acc-ctx-name { font-size: 12px; }
        .goal-chip .acc-ctx-meta { font-size: 10px; }
        .goal-chip .acc-ctx-label { min-width: 0; }
        .acc-filter-group-heading {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 34px;
            padding: 8px 10px;
            border-radius: 14px;
            background: var(--card2);
            color: var(--text);
            cursor: pointer;
            transition: background 0.2s, color 0.2s;
        }
        .acc-filter-group-heading:hover { background: var(--card); }
        .acc-filter-group-heading.is-selected { background: var(--accent); color: #fff; }
        .acc-filter-group-heading .acc-filter-group-hint {
            font-size: 10px;
            font-weight: 600;
            color: var(--muted);
            white-space: nowrap;
        }
        .acc-filter-group-heading.is-selected .acc-filter-group-hint { color: #fff; opacity: 0.9; }
        .acc-filter-group-heading--top { margin: 12px -4px 4px; font-size: 12px; font-weight: 700; }
        .acc-filter-group-heading--sub { margin: 6px 0 4px 10px; font-size: 11px; font-weight: 600; }
    `;
    document.head.appendChild(styleEl);

    function getAccountBankPath(acc) {
        if (!acc) return 'Банк не указан';
        const bank = getBank(acc.bankId);
        if (!bank) return 'Банк не указан';
        const parent = bank.parentId ? getBank(bank.parentId) : null;
        return parent ? `${parent.name} / ${bank.name}` : bank.name;
    }

    function getAccountMetaHtml(acc) {
        const bankName = esc(getAccountBankPath(acc));
        const val = window.accValue(acc);
        if (acc.type === 'credit') {
            const debt = Math.max(0, (acc.creditLimit || 0) - val);
            return `${bankName} · Доступно: <span class="acc-ctx-val">${fmt(val)}</span> · Долг: <span class="acc-ctx-debt">${fmt(debt)}</span>`;
        }
        return `${bankName} · Баланс: <span class="acc-ctx-val">${fmt(val)}</span>`;
    }

    function getAccountLabelHtml(acc) {
        return `<span class="acc-ctx-label"><span class="acc-ctx-name">${esc(acc.name)}</span><span class="acc-ctx-meta">${getAccountMetaHtml(acc)}</span></span>`;
    }

    function getAccountBalanceText(acc) {
        const valNum = window.accValue(acc);
        if (acc.type === 'credit') {
            const debt = Math.max(0, (acc.creditLimit || 0) - valNum);
            return `доступно ${fmtPlain(valNum)}, долг ${fmtPlain(debt)}`;
        }
        return `баланс ${fmtPlain(valNum)}`;
    }

    function getAccountOptionText(acc) {
        return `${getAccountBankPath(acc)} · ${acc.name} — ${getAccountBalanceText(acc)}`;
    }

    function getGroupedOptionText(acc, subBank) {
        const prefix = subBank ? `↳ ${subBank.name}: ` : '';
        return `${prefix}${acc.name} — ${getAccountBalanceText(acc)}`;
    }
    window.getAccountOptionText = getAccountOptionText;

    // Выбранный счёт в форме операции (основной счёт и счёт-получатель).
    const prevUpdateAccDisplay = window.updateAccDisplay;
    window.updateAccDisplay = function(accId, nameElId, badgeElId) {
        if (typeof prevUpdateAccDisplay === 'function') prevUpdateAccDisplay(accId, nameElId, badgeElId);
        const acc = getAcc(accId);
        const nameEl = document.getElementById(nameElId);
        if (!acc || !nameEl) return;
        nameEl.innerHTML = getAccountLabelHtml(acc);
    };

    const prevSelectAcc = window.selectAcc;
    window.selectAcc = function(targetInputId, targetBadgeId, accId) {
        if (typeof prevSelectAcc === 'function') prevSelectAcc(targetInputId, targetBadgeId, accId);
        if (getAcc(accId) && typeof window.updateAccDisplay === 'function') {
            window.updateAccDisplay(accId, targetInputId + 'Name', targetBadgeId);
        }
        if (targetInputId === 'txFilterPickInput') {
            window.txAccFilter = accId;
            if (typeof renderTransactions === 'function') renderTransactions();
        }
    };

    function getTransactionFilterLabelHtml() {
        const current = window.txAccFilter || 'all';
        if (current === 'all') {
            return '<span class="acc-ctx-label"><span class="acc-ctx-name">🏦 Все счета</span><span class="acc-ctx-meta">Показать операции по всем счетам</span></span>';
        }
        if (current === 'archived') {
            return '<span class="acc-ctx-label"><span class="acc-ctx-name">🗂 Закрытые счета</span><span class="acc-ctx-meta">Операции по закрытым счетам</span></span>';
        }
        if (String(current).startsWith(TX_BANK_FILTER_PREFIX)) {
            const bankId = String(current).slice(TX_BANK_FILTER_PREFIX.length);
            const bank = getBank(bankId);
            if (bank) {
                const parent = bank.parentId ? getBank(bank.parentId) : null;
                const bankPath = parent ? `${parent.name} / ${bank.name}` : bank.name;
                const count = getTxBankFilterAccountIds(bankId).length;
                return `<span class="acc-ctx-label"><span class="acc-ctx-name">🏦 ${esc(bankPath)} · все счета</span><span class="acc-ctx-meta">Группа банка · счетов: ${count}</span></span>`;
            }
        }
        const acc = getAcc(current);
        return acc ? getAccountLabelHtml(acc) : '<span class="acc-ctx-label"><span class="acc-ctx-name">🏦 Все счета</span><span class="acc-ctx-meta">Показать операции по всем счетам</span></span>';
    }

    const TX_BANK_FILTER_PREFIX = 'bank:';

    window.getTxBankFilterAccountIds = function(bankId) {
        const rootBank = getBank(bankId);
        if (!rootBank) return [];
        const bankIds = new Set([rootBank.id]);
        let changed = true;
        while (changed) {
            changed = false;
            S.banks.forEach(bank => {
                if (bank.parentId && bankIds.has(bank.parentId) && !bankIds.has(bank.id)) {
                    bankIds.add(bank.id);
                    changed = true;
                }
            });
        }
        return filterAccountsForDisplay(S.accounts.filter(a => !a.archived && bankIds.has(a.bankId))).map(a => a.id);
    };

    function updateTransactionAccountFilterButton() {
        const label = document.getElementById('txAccFilterLabel');
        if (!label) return;
        const current = window.txAccFilter || 'all';
        if (current !== 'all' && current !== 'archived') {
            if (String(current).startsWith(TX_BANK_FILTER_PREFIX)) {
                const bankId = String(current).slice(TX_BANK_FILTER_PREFIX.length);
                if (!getBank(bankId) || getTxBankFilterAccountIds(bankId).length === 0) {
                    window.txAccFilter = 'all';
                }
            } else {
                const currentAcc = getAcc(current);
                const available = currentAcc && !currentAcc.archived && filterAccountsForDisplay([currentAcc]).length > 0;
                if (!available) window.txAccFilter = 'all';
            }
        }
        label.innerHTML = getTransactionFilterLabelHtml();
    }

    window.setTransactionAccountFilter = function(value) {
        window.txAccFilter = value || 'all';
        if (typeof closePicker === 'function') closePicker();
        if (typeof renderTransactions === 'function') renderTransactions();
    };

    function makeFilterSpecialRow(value, iconSvg, title, subtitle, iconColor) {
        const current = window.txAccFilter || 'all';
        const isSelected = value === 'all' ? current === 'all' : current === value;
        const rowStyle = isSelected ? 'background:var(--accent); color:#fff;' : '';
        const subColor = isSelected ? '#e2e8f0' : 'var(--muted)';
        const finalIconColor = isSelected ? '#fff' : iconColor;
        return `<div class="acc-option" style="padding:12px 16px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; cursor:pointer; ${rowStyle}" onclick="window.setTransactionAccountFilter('${value}')">
            <div style="display:flex; align-items:center; gap:10px;">
                <div class="custom-svg-icon" style="color:${finalIconColor};">${iconSvg}</div>
                <div>
                    <div style="font-weight:600; font-size:14px;">${title}</div>
                    <div style="font-size:11px; color:${subColor};">${subtitle}</div>
                </div>
            </div>
        </div>`;
    }

    function decorateTransactionFilterBankGroups(content) {
        const activeAccs = filterAccountsForDisplay(S.accounts.filter(a => !a.archived));
        const topBanks = filterBanksForDisplay(S.banks.filter(b => !b.parentId));
        const groups = [];
        topBanks.forEach(bank => {
            const subBanks = filterBanksForDisplay(S.banks.filter(sb => sb.parentId === bank.id));
            const hasAny = activeAccs.some(a => a.bankId === bank.id) || subBanks.some(sb => activeAccs.some(a => a.bankId === sb.id));
            if (!hasAny) return;
            groups.push({ id: bank.id, level: 'top', name: bank.name });
            subBanks.forEach(sb => {
                if (activeAccs.some(a => a.bankId === sb.id)) groups.push({ id: sb.id, level: 'sub', name: sb.name });
            });
        });

        const headingEls = Array.from(content.children).filter(el =>
            el.tagName === 'DIV' && !el.classList.contains('acc-option') && !el.classList.contains('modal-header') && !el.classList.contains('empty')
        );
        headingEls.forEach((el, i) => {
            const group = groups[i];
            if (!group) return;
            const value = TX_BANK_FILTER_PREFIX + group.id;
            const selected = window.txAccFilter === value;
            el.className = `acc-filter-group-heading acc-filter-group-heading--${group.level}${selected ? ' is-selected' : ''}`;
            el.removeAttribute('style');
            el.setAttribute('role', 'button');
            el.tabIndex = 0;
            const prefix = group.level === 'sub' ? '↳ ' : '';
            el.innerHTML = `<span>${prefix}${esc(group.name)}</span><span class="acc-filter-group-hint">${selected ? '✓ выбрано' : 'все счета →'}</span>`;
            el.onclick = function() { window.setTransactionAccountFilter(value); };
            el.onkeydown = function(e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    window.setTransactionAccountFilter(value);
                }
            };
        });
    }

    window.openTransactionAccountFilter = function() {
        let pickInput = document.getElementById('txFilterPickInput');
        if (!pickInput) {
            const holder = document.createElement('div');
            holder.style.display = 'none';
            holder.innerHTML = '<input type="hidden" id="txFilterPickInput" value=""><span id="txFilterPickInputName"></span><span id="txFilterPickBadge"></span>';
            document.body.appendChild(holder);
            pickInput = document.getElementById('txFilterPickInput');
        }

        const current = window.txAccFilter || 'all';
        const currentAcc = (current !== 'all' && current !== 'archived') ? getAcc(current) : null;
        pickInput.value = currentAcc ? current : '';

        if (typeof window.openAccountPicker !== 'function') return;
        window.openAccountPicker('txFilterPickInput', 'txFilterPickBadge');

        const content = document.getElementById('modalContent2');
        if (!content) return;
        const header = content.querySelector('.modal-header');
        const title = header ? header.querySelector('h2') : null;
        if (title) title.textContent = 'Фильтр по счёту';
        decorateTransactionFilterBankGroups(content);

        const allIcon = '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6"/><path d="M5 10v8h14v-8"/><path d="M9 18v-5h6v5"/></svg>';
        const closedIcon = '<svg viewBox="0 0 24 24"><path d="M4 7h16v4H4z"/><path d="M6 11v8h12v-8"/><path d="M10 15h4"/></svg>';
        let specialHtml = makeFilterSpecialRow('all', allIcon, 'Все счета', 'Показать операции по всем счетам', 'var(--accent)');
        if (S.accounts.some(a => a.archived)) {
            specialHtml += makeFilterSpecialRow('archived', closedIcon, 'Закрытые счета', 'Операции по закрытым счетам', 'var(--muted)');
        }
        if (header) header.insertAdjacentHTML('afterend', specialHtml);
        else content.insertAdjacentHTML('afterbegin', specialHtml);
    };

    const prevRenderTransactions = window.renderTransactions;
    if (typeof prevRenderTransactions === 'function') {
        window.renderTransactions = function() {
            prevRenderTransactions.apply(this, arguments);
            try {
                updateTransactionAccountFilterButton();
            } catch (e) {
                console.error('Ошибка подписи счёта в фильтре операций:', e);
            }
        };
    }

    function enhanceOpenAccountPicker() {
        const content = document.getElementById('modalContent2');
        if (!content) return;

        content.querySelectorAll('.acc-option').forEach(row => {
            const onclick = row.getAttribute('onclick') || '';
            const match = onclick.match(/selectAcc\('[^']*','[^']*','([^']+)'\)/);
            if (!match) return;
            const acc = getAcc(match[1]);
            if (!acc) return;
            const right = row.lastElementChild;
            if (!right) return;

            const isSelected = (row.getAttribute('style') || '').includes('background:var(--accent)');
            const mutedColor = isSelected ? '#e2e8f0' : 'var(--muted)';
            const valueColor = isSelected ? '#ffffff' : 'var(--text)';
            const val = window.accValue(acc);

            if (acc.type === 'credit') {
                const debt = Math.max(0, (acc.creditLimit || 0) - val);
                right.innerHTML = `
                    <div style="font-size:11px; font-weight:600; color:${mutedColor};">Доступно: <span style="font-weight:700; color:${valueColor};">${fmt(val)}</span></div>
                    <div style="font-size:11px; font-weight:600; color:${mutedColor}; margin-top:3px;">Долг: <span style="font-weight:700; color:${isSelected ? '#ffffff' : 'var(--red)'};">${fmt(debt)}</span></div>`;
            } else {
                right.innerHTML = `<div style="font-size:11px; font-weight:600; color:${mutedColor};">Баланс: <span style="font-weight:700; color:${valueColor};">${fmt(val)}</span></div>`;
            }
            right.style.textAlign = 'right';
            right.style.flexShrink = '0';
            right.style.marginLeft = '8px';
        });
    }

    const prevOpenAccountPicker = window.openAccountPicker;
    if (typeof prevOpenAccountPicker === 'function') {
        window.openAccountPicker = function() {
            const result = prevOpenAccountPicker.apply(this, arguments);
            try {
                enhanceOpenAccountPicker();
            } catch (e) {
                console.error('Ошибка подписи счёта в списке выбора:', e);
            }
            return result;
        };
    }

    // Выбор счетов в целях: показываем доступный остаток и долг для кредиток.
    function enhanceGoalAccountRows() {
        const content = document.getElementById('modalContent2');
        if (!content) return;

        content.querySelectorAll('.acc-option').forEach(row => {
            const onclick = row.getAttribute('onclick') || '';
            const match = onclick.match(/toggleMultiSelect\('([^']+)'\)/);
            if (!match) return;
            const acc = getAcc(match[1]);
            if (!acc) return;
            const right = row.lastElementChild;
            if (!right) return;
            const info = row.firstElementChild && row.firstElementChild.lastElementChild;
            const subtext = info && info.children && info.children[1];
            if (subtext) subtext.textContent = getAccountBankPath(acc);

            const isSelected = (row.getAttribute('style') || '').includes('background:var(--accent)');
            const mutedColor = isSelected ? '#ddd' : 'var(--muted)';
            const oldHtml = right.innerHTML.trim();
            const oldText = right.textContent.trim();

            if (acc.type === 'credit') {
                right.innerHTML = `
                    <div style="font-size:11px; font-weight:600; color:${mutedColor};">Доступно: <span style="color:${isSelected ? '#fff' : 'var(--text)'}; font-weight:700;">${fmt(window.accValue(acc))}</span></div>
                    <div style="margin-top:3px; font-weight:700; color:${isSelected ? '#fff' : 'var(--red)'};">Долг: ${oldText}</div>`;
            } else if (oldHtml) {
                right.innerHTML = `<div style="font-size:11px; font-weight:600; color:${mutedColor};">Баланс: <span style="font-weight:700;">${oldHtml}</span></div>`;
            }
        });
    }

    const prevOpenMultiSelectModal = window.openMultiSelectModal;
    if (typeof prevOpenMultiSelectModal === 'function') {
        window.openMultiSelectModal = function() {
            const result = prevOpenMultiSelectModal.apply(this, arguments);
            try {
                enhanceGoalAccountRows();
            } catch (e) {
                console.error('Ошибка подписи счёта в выборе для цели:', e);
            }
            return result;
        };
    }

    // Плашки уже выбранных счетов в модалке цели.
    function enhanceGoalTags() {
        const container = document.getElementById('goalTagsContainer');
        if (!container) return;

        Array.from(container.children).forEach(chip => {
            if (chip.tagName !== 'SPAN') return;
            const removeBtn = chip.querySelector('[onclick*="removeGoalTag"]');
            if (!removeBtn) return;
            const onclick = removeBtn.getAttribute('onclick') || '';
            const match = onclick.match(/removeGoalTag\('([^']+)'\)/);
            if (!match) return;
            const acc = getAcc(match[1]);
            if (!acc) return;

            const removeHtml = removeBtn.outerHTML;
            chip.classList.add('goal-chip');
            chip.innerHTML = getAccountLabelHtml(acc) + removeHtml;
        });
    }

    const prevRenderGoalTags = window.renderGoalTags;
    if (typeof prevRenderGoalTags === 'function') {
        window.renderGoalTags = function() {
            const result = prevRenderGoalTags.apply(this, arguments);
            try {
                enhanceGoalTags();
            } catch (e) {
                console.error('Ошибка подписи выбранного счёта в цели:', e);
            }
            return result;
        };
    }

    // Поля «Связанная карта» и «Хедж для кредитной карты» в модалке счёта.
    function enhanceAccountModalSelects() {
        ['accLinkedCard', 'accHedgeFor'].forEach(selectId => {
            const select = document.getElementById(selectId);
            if (!select) return;
            Array.from(select.options).forEach(opt => {
                if (!opt.value) return;
                const acc = getAcc(opt.value);
                if (acc) opt.textContent = getAccountOptionText(acc);
            });
        });
    }

    const prevOpenAccountModal = window.openAccountModal;
    if (typeof prevOpenAccountModal === 'function') {
        window.openAccountModal = function(id, bankId) {
            const result = prevOpenAccountModal.call(this, id, bankId);
            try {
                enhanceAccountModalSelects();
            } catch (e) {
                console.error('Ошибка подписи счёта в модалке счёта:', e);
            }
            return result;
        };
    }

    try {
        updateTransactionAccountFilterButton();
    } catch (e) {
        console.error('Ошибка начального обновления фильтра счетов:', e);
    }
})();
