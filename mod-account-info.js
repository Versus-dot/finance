// ==========================================
// МОДУЛЬ КОНТЕКСТА СЧЁТА В ВЫБОРЕ (mod-account-info.js) v3
// ==========================================
(function() {
    console.log("✅ Модуль информации о счёте в списках выбора загружен (v3)");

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
    };

    // Фильтр по счетам на странице операций: обновляем подписи при каждом рендере.
    function refreshTransactionAccountFilter() {
        const select = document.getElementById('txAccSelect');
        if (!select || typeof S === 'undefined' || !S.accounts) return;

        const current = window.txAccFilter || 'all';
        const activeAccs = filterAccountsForDisplay(S.accounts.filter(a => !a.archived));
        const archivedAccs = S.accounts.filter(a => a.archived);
        let optionsHtml = '<option value="all">🏦 Все счета</option>';
        const groupedIds = new Set();
        const topBanks = filterBanksForDisplay(S.banks.filter(b => !b.parentId));

        topBanks.forEach(bank => {
            const directAccs = activeAccs.filter(a => a.bankId === bank.id);
            const subBanks = filterBanksForDisplay(S.banks.filter(sb => sb.parentId === bank.id));
            let groupHtml = '';

            subBanks.forEach(subBank => {
                activeAccs.filter(a => a.bankId === subBank.id).forEach(a => {
                    groupedIds.add(a.id);
                    groupHtml += `<option value="${esc(a.id)}">${esc(getGroupedOptionText(a, subBank))}</option>`;
                });
            });

            directAccs.forEach(a => {
                groupedIds.add(a.id);
                groupHtml += `<option value="${esc(a.id)}">${esc(getGroupedOptionText(a, null))}</option>`;
            });

            if (groupHtml) {
                optionsHtml += `<optgroup label="${esc(bank.name)}">${groupHtml}</optgroup>`;
            }
        });

        const ungroupedAccs = activeAccs.filter(a => !groupedIds.has(a.id));
        if (ungroupedAccs.length > 0) {
            let ungroupedHtml = '';
            ungroupedAccs.forEach(a => {
                ungroupedHtml += `<option value="${esc(a.id)}">${esc(getGroupedOptionText(a, null))}</option>`;
            });
            optionsHtml += `<optgroup label="Банк не указан">${ungroupedHtml}</optgroup>`;
        }

        if (archivedAccs.length > 0) {
            optionsHtml += '<option value="archived">🗂 Закрытые счета</option>';
        }

        select.innerHTML = optionsHtml;
        const hasCurrent = Array.from(select.options).some(opt => opt.value === current);
        if (hasCurrent) {
            select.value = current;
        } else {
            window.txAccFilter = 'all';
            select.value = 'all';
        }
    }

    const prevRenderTransactions = window.renderTransactions;
    if (typeof prevRenderTransactions === 'function') {
        window.renderTransactions = function() {
            prevRenderTransactions.apply(this, arguments);
            try {
                refreshTransactionAccountFilter();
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
        refreshTransactionAccountFilter();
    } catch (e) {
        console.error('Ошибка начального обновления фильтра счетов:', e);
    }
})();
