// ==========================================
// МОДУЛЬ АВТОРАСЧЕТА ЦЕЛЕЙ (mod-goals-calc.js)
// ==========================================
(function() {
    console.log("✅ Модуль авторасчета целей загружен");

    // 1. Убираем атрибут required при открытии модалки
    const observer = new MutationObserver((mutations) => {
        const targetInput = document.getElementById('goalTarget');
        if (targetInput && targetInput.hasAttribute('required')) {
            targetInput.removeAttribute('required');
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // 2. Функция авторасчета
    window.autoCalculateGoalTarget = function() {
        const typeEl = document.getElementById('goalType');
        const targetInput = document.getElementById('goalTarget');
        
        if (!typeEl || !targetInput) return;

        const type = typeEl.value;
        const ids = window._tempSelectedIds || [];
        if (ids.length === 0) return;

        let total = 0;
        if (type === 'cushion') {
            total = S.settings.cushionTarget || 300000;
        } else if (type === 'debt') {
            ids.forEach(id => {
                const acc = S.accounts.find(a => a.id === id);
                if (acc && typeof getAccountDebtInfo === 'function') {
                    const info = getAccountDebtInfo(acc);
                    if (info) total += info.debt;
                }
            });
        } else if (type === 'counterparty') {
            ids.forEach(id => {
                if (typeof window.getCounterpartyDebtInfo === 'function') {
                    total += window.getCounterpartyDebtInfo(id).borrowed;
                }
            });
        } else {
            return; // Для накоплений не считаем
        }

        if (total > 0) {
            targetInput.value = Math.round(total);
        }
    };

    // 3. Перехватываем подтверждение выбора счетов
    const originalConfirm = window.confirmMultiSelect;
    window.confirmMultiSelect = function() {
        if (originalConfirm) originalConfirm();
        setTimeout(() => { window.autoCalculateGoalTarget(); }, 100);
    };

    // 4. Перехватываем удаление плашки
    const originalRemove = window.removeGoalTag;
    window.removeGoalTag = function(id) {
        if (originalRemove) originalRemove(id);
        setTimeout(() => { window.autoCalculateGoalTarget(); }, 100);
    };

    // 5. Перехватываем openMultiSelectModal для правильного фильтра долгов
    window.openMultiSelectModal = function(targetType) {
        const curIds = window._tempSelectedIds || [];
        let html = `<div class="modal-header"><h2>Выберите ${targetType === 'counterparty' ? 'контрагентов' : 'счета'}</h2><button class="btn-icon" onclick="closePicker()">✕</button></div>`;
        html += `<div style="max-height:50vh; overflow-y:auto; margin-bottom:80px;">`;
        
        const renderRow = (id, name, subtext, amountText, iconHtml) => {
            const isSel = curIds.includes(id);
            const bg = isSel ? 'background:var(--accent); color:#fff;' : '';
            return `<div class="acc-option" style="${bg} padding:12px 16px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; cursor:pointer;" onclick="window.toggleMultiSelect('${id}')">
                <div style="display:flex; align-items:center; gap:10px;">
                    ${iconHtml}
                    <div>
                        <div style="font-weight:600; font-size:14px;">${esc(name)}</div>
                        <div style="font-size:11px; ${isSel?'color:#ddd':'color:var(--muted);'}">${esc(subtext)}</div>
                    </div>
                </div>
                <div style="font-weight:700;">${amountText}</div>
            </div>`;
        };

        if (targetType === 'counterparty') {
            const cps = S.counterparties || [];
            let hasDebts = false;
            cps.forEach(cp => {
                const debtInfo = window.getCounterpartyDebtInfo(cp.id);
                if (debtInfo.borrowed > 0) {
                    hasDebts = true;
                    html += renderRow(cp.id, cp.name, 'Долг человеку', `<span style="color:var(--red);">${fmt(debtInfo.borrowed)}</span>`, '🤝');
                }
            });
            if (!hasDebts) {
                html += `<div class="empty" style="padding:20px; text-align:center; color:var(--muted);">У вас нет активных долгов людям</div>`;
            }
        } else {
            let accs = S.accounts.filter(a => !a.archived);
            
            if (targetType === 'cushion') {
                accs = accs.filter(a => a.inCushion);
            } else if (targetType === 'debt') {
                accs = accs.filter(a => {
                    if (a.type !== 'credit') return false;
                    const limit = a.creditLimit || 0;
                    const val = accValue(a);
                    const originalDebt = Math.max(0, limit - val);
                    const hedges = S.accounts.filter(x => x.hedgeFor === a.id && !x.archived);
                    const hedgeAmount = hedges.reduce((sum, h) => sum + accValue(h), 0);
                    const realDebt = Math.max(0, originalDebt - hedgeAmount);
                    return realDebt > 0;
                });
            }
            
            accs.forEach(a => {
                const bank = S.banks.find(b => b.id === a.bankId);
                const bankName = bank ? bank.name : 'Банк';
                let amountStr = '';
                let icon = '💼';
                
                if (a.type === 'credit') {
                    icon = '💳';
                    const limit = a.creditLimit || 0;
                    const val = accValue(a);
                    const originalDebt = Math.max(0, limit - val);
                    const hedges = S.accounts.filter(x => x.hedgeFor === a.id && !x.archived);
                    const hedgeAmount = hedges.reduce((sum, h) => sum + accValue(h), 0);
                    const realDebt = Math.max(0, originalDebt - hedgeAmount);
                    amountStr = `<span style="color:var(--red);">${fmt(realDebt)}</span>`;
                } else {
                    if (a.type === 'cash') icon = '💵';
                    else if (a.type === 'deposit' || a.type === 'savings') icon = '🏦';
                    amountStr = fmt(accValue(a));
                }
                html += renderRow(a.id, a.name, bankName, amountStr, `<span style="font-size:20px;">${icon}</span>`);
            });
        }
        html += `</div>`;
        
        html += `<div style="position:sticky; bottom:0; background:var(--card); padding:12px; border-top:1px solid var(--border);">
            <button class="btn-primary btn-block" onclick="window.confirmMultiSelect()">Готово (Выбрано: ${curIds.length})</button>
        </div>`;

        document.getElementById('modalContent2').innerHTML = html;
        document.getElementById('modalBackdrop2').classList.add('active');
    };
})();
