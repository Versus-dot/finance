// ==========================================
// МОДУЛЬ ЗАКРЫТИЯ СЧЕТОВ (mod-account-close.js) v2
// ==========================================
(function() {
    console.log("✅ Модуль закрытия счетов загружен (v2)");

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .account-more-actions {
            margin-top: 10px;
            padding-top: 8px;
            border-top: 1px solid var(--border);
        }
        .account-more-actions > summary {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 8px 4px;
            list-style: none;
            cursor: pointer;
            color: var(--muted);
            font-size: 12px;
            font-weight: 600;
            text-align: center;
            border-radius: 10px;
            user-select: none;
            transition: background 0.2s, color 0.2s;
        }
        .account-more-actions > summary::-webkit-details-marker { display: none; }
        .account-more-actions > summary::after { content: '▾'; font-size: 10px; }
        .account-more-actions[open] > summary::after { content: '▴'; }
        .account-more-actions > summary:hover { color: var(--text); background: var(--card2); }
        .account-more-actions-body {
            display: flex;
            flex-direction: column;
            gap: 6px;
            margin-top: 8px;
        }
        .account-more-action {
            width: 100%;
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            border: 1px solid rgba(239, 68, 68, 0.25);
            border-radius: 10px;
            background: transparent;
            color: var(--red);
            font-size: 12px;
            font-weight: 600;
            text-align: left;
            cursor: pointer;
            transition: background 0.2s, border-color 0.2s;
        }
        .account-more-action:hover { background: rgba(239, 68, 68, 0.1); }
        .account-more-action--delete { background: rgba(239, 68, 68, 0.08); }
        .account-more-action--delete:hover { background: rgba(239, 68, 68, 0.16); }
    `;
    document.head.appendChild(styleEl);

    function closeDateFromHistory(acc) {
        const dates = S.transactions
            .filter(t => t.accountId === acc.id || t.toAccountId === acc.id)
            .map(t => t.date)
            .filter(Boolean)
            .sort();
        return dates.length ? dates[dates.length - 1] : today();
    }

    // Одноразовая миграция старых архивных счетов в закрытые.
    // Они уже имеют нулевой остаток; датой закрытия считаем последнюю операцию.
    (function migrateArchivedToClosed() {
        if (typeof S === 'undefined' || !S.accounts) return;
        let changed = false;
        S.accounts.forEach(acc => {
            if (acc.archived && !acc.closedAt) {
                acc.closedAt = closeDateFromHistory(acc);
                acc._updatedAt = Date.now();
                changed = true;
            }
        });
        if (changed) {
            if (typeof save === 'function') save();
            console.log('✅ Архивные счета переведены в закрытые:', S.accounts.filter(a => a.closedAt).map(a => `${a.name} (${a.closedAt})`));
        }
    })();

    window.closeAccount = function(id) {
        const acc = getAcc(id);
        if (!acc || acc.closedAt) return;

        const val = window.accValue(acc);
        if (acc.type === 'credit') {
            const limit = acc.creditLimit || 0;
            const debt = Math.max(0, limit - val);
            const overpay = Math.max(0, val - limit);
            if (debt > 0.01) {
                alert(`Нельзя закрыть счёт «${acc.name}»: сначала погасите долг ${fmtPlain(debt)}.`);
                return;
            }
            if (overpay > 0.01) {
                alert(`Нельзя закрыть счёт «${acc.name}»: на нём есть переплата ${fmtPlain(overpay)}. Сначала выведите её.`);
                return;
            }
        } else if (Math.abs(val) >= 0.01) {
            alert(`Нельзя закрыть счёт «${acc.name}»: остаток ${fmtPlain(val)}. Сначала переведите остаток и оформите доход или убыток отдельной операцией.`);
            return;
        }

        if (!confirm(`Закрыть счёт «${acc.name}»?\n\nЗакрытие окончательное: счёт исчезнет из активных списков и выбора операций. История и прошлые балансы сохранятся. Вернуть счёт будет нельзя.`)) return;

        acc.archived = true;
        acc.closedAt = today();
        acc._updatedAt = Date.now();
        save();
        renderAll();
        closeModal();
        toast('Счёт закрыт');
    };

    window.confirmDeleteAccount = function(id) {
        const acc = getAcc(id);
        if (!acc) return;
        if (!confirm(`Удалить счёт «${acc.name}»?\n\nСчёт будет удалён. Сразу после удаления действие можно отменить кнопкой «Отменить».`)) return;
        if (typeof window.deleteAccount === 'function') window.deleteAccount(id);
    };

    window.openClosedAccountsModal = function() {
        const closed = S.accounts
            .filter(a => a.closedAt)
            .sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || '')));

        let html = `<div class="modal-header"><h2>Закрытые счета</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>`;
        if (!closed.length) {
            html += `<div class="empty">Закрытых счетов нет</div>`;
        } else {
            html += `<div style="font-size:12px; color:var(--muted); margin-bottom:10px;">Закрытых счетов: ${closed.length}. Они сохранены в истории, но недоступны для новых операций.</div>`;
            let lastBankId = null;
            closed.forEach(acc => {
                const bank = getBank(acc.bankId);
                if (acc.bankId !== lastBankId) {
                    lastBankId = acc.bankId;
                    html += `<div style="font-size:12px; color:var(--muted); font-weight:700; margin:12px 0 4px;">${esc(bank ? bank.name : 'Банк не указан')}</div>`;
                }
                const d = acc.closedAt ? new Date(acc.closedAt + 'T00:00:00').toLocaleDateString('ru-RU') : '—';
                const typeLabel = (typeof ACC_TYPES !== 'undefined' && ACC_TYPES[acc.type]) ? ACC_TYPES[acc.type] : acc.type;
                html += `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 0; border-bottom:1px solid var(--border);">
                        <div>
                            <div style="font-weight:600; font-size:14px;">${esc(acc.name)}</div>
                            <div style="font-size:11px; color:var(--muted);">${esc(typeLabel)} · Закрыт ${d}</div>
                        </div>
                        <div style="font-weight:700; color:var(--muted);">0 ₽</div>
                    </div>`;
            });
        }
        openModal(html);
    };
    window.openArchiveModal = window.openClosedAccountsModal;

    const prevOpenAccountModal = window.openAccountModal;
    if (typeof prevOpenAccountModal === 'function') {
        window.openAccountModal = function(id, bankId) {
            const result = prevOpenAccountModal.call(this, id, bankId);

            // Старый архивный чекбокс больше не нужен: архив заменён закрытием.
            const archCb = document.getElementById('accArchived');
            if (archCb) {
                const group = archCb.closest('.form-group');
                if (group) group.remove();
            }

            const acc = id ? getAcc(id) : null;
            const form = document.getElementById('accForm');
            if (acc && form) {
                const submitBtn = form.querySelector('button[type="submit"]');
                const oldCloseBtn = document.getElementById('closeAccountBtn');
                if (oldCloseBtn) oldCloseBtn.remove();
                Array.from(form.querySelectorAll('button')).forEach(btn => {
                    if ((btn.getAttribute('onclick') || '').includes('deleteAccount(')) btn.remove();
                });

                const moreActions = document.createElement('details');
                moreActions.id = 'accountMoreActions';
                moreActions.className = 'account-more-actions';
                moreActions.innerHTML = `
                    <summary>⋯ Дополнительные действия</summary>
                    <div class="account-more-actions-body">
                        <button type="button" id="closeAccountBtn" class="account-more-action" onclick="window.closeAccount('${acc.id}')">🔒 Закрыть счёт</button>
                        <button type="button" id="deleteAccountBtn" class="account-more-action account-more-action--delete" onclick="window.confirmDeleteAccount('${acc.id}')">🗑 Удалить счёт</button>
                    </div>`;
                if (submitBtn) submitBtn.insertAdjacentElement('afterend', moreActions);
                else form.appendChild(moreActions);
            }
            return result;
        };
    }
})();
