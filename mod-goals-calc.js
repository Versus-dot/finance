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
                if (acc && acc.type === 'credit') {
                    const currentDebt = Math.max(0, (acc.creditLimit || 0) - accValue(acc));
                    total += currentDebt;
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

    // 6. Перехват renderGoals для правильного расчета прогресса кредитов
    window.renderGoals = function() {
        const el = document.getElementById('page-goals');
        if(!el) return;
        
        if (!S.goals || S.goals.length === 0) {
            el.innerHTML = `
                <div class="card" style="text-align:center; padding: 40px 20px;">
                    <div style="font-size:48px; margin-bottom:16px;">🎯</div>
                    <h2 style="margin-bottom:8px;">У вас пока нет целей</h2>
                    <p style="color:var(--muted); font-size:14px; margin-bottom:20px;">Создавайте цели, чтобы копить на мечты или гасить кредиты.</p>
                    <button class="btn-primary btn-block" onclick="openGoalModal()">+ Создать цель</button>
                </div>
            `;
            return;
        }

        let html = `<button class="btn-primary btn-block" style="margin-bottom:12px" onclick="openGoalModal()">+ Создать цель</button>`;
        html += `<div style="display:flex; flex-direction:column; gap:12px;">`;

        S.goals.forEach(goal => {
            let currentAmount = 0;
            const ids = goal.linkedAccountIds || (goal.linkedAccountId ? [goal.linkedAccountId] : []);

            if (goal.type === 'savings' || goal.type === 'cushion') {
                ids.forEach(id => {
                    const acc = S.accounts.find(a => a.id === id);
                    if (acc) currentAmount += accValue(acc);
                });
            } else if (goal.type === 'debt') {
                let realDebt = 0;
                ids.forEach(id => {
                    const acc = S.accounts.find(a => a.id === id);
                    if (acc && acc.type === 'credit') {
                        const limit = acc.creditLimit || 0;
                        const val = accValue(acc);
                        const originalDebt = Math.max(0, limit - val);
                        const hedges = S.accounts.filter(x => x.hedgeFor === acc.id && !x.archived);
                        const hedgeAmount = hedges.reduce((sum, h) => sum + accValue(h), 0);
                        realDebt += Math.max(0, originalDebt - hedgeAmount);
                    }
                });
                currentAmount = Math.max(0, goal.targetAmount - realDebt);
            } else if (goal.type === 'counterparty') {
                let totalDebt = 0;
                ids.forEach(id => {
                    if (typeof window.getCounterpartyDebtInfo === 'function') {
                        totalDebt += window.getCounterpartyDebtInfo(id).borrowed;
                    }
                });
                currentAmount = Math.max(0, goal.targetAmount - totalDebt);
            }

            const percent = goal.targetAmount > 0 ? Math.min(100, Math.round((currentAmount / goal.targetAmount) * 100)) : 0;
            let color = percent >= 100 ? 'var(--green)' : 'var(--accent)';
            
            const isDebtType = goal.type === 'debt' || goal.type === 'counterparty';
            const labelCurrent = isDebtType ? 'Выплачено' : 'Собрано';

            html += `
                <div class="card" style="padding:16px; position:relative; cursor:pointer;" onclick="openGoalModal('${goal.id}')">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
                        <div style="font-weight:700; font-size:16px;">${esc(goal.title)}</div>
                        ${goal.deadline ? `<div style="font-size:12px; color:var(--muted);">до ${new Date(goal.deadline).toLocaleDateString('ru-RU')}</div>` : ''}
                    </div>
                    <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:6px;">
                        <span>${labelCurrent} <strong>${fmt(currentAmount)}</strong></span>
                        <span>Цель <strong>${fmt(goal.targetAmount)}</strong></span>
                    </div>
                    ${isDebtType ? `<div style="font-size:13px; color:var(--red); font-weight:700; margin-bottom:8px;">Осталось выплатить: ${fmt(goal.targetAmount - currentAmount)}</div>` : ''}
                    <div class="progress" style="height:10px; border-radius:5px; background:var(--card2); overflow:hidden;">
                        <div style="width:${percent}%; height:100%; background:${color}; transition:width 0.3s;"></div>
                    </div>
                    <div style="text-align:right; font-size:11px; font-weight:bold; margin-top:6px; color:${color};">${percent}%</div>
                </div>
            `;
        });

        html += `</div>`;
        el.innerHTML = html;
    };
})();
