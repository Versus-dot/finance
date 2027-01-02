// ==========================================
// ЕДИНАЯ КАРТОЧКА СЧЁТА (mod-account-layout.js) v3
// ==========================================
(function() {
    console.log("✅ Модуль единой карточки счёта (mod-account-layout.js) v3 загружен");

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .account-top-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
        .account-top-actions > button { flex: 1 1 auto; margin: 0; padding: 10px 12px; font-size: 13px; white-space: nowrap; }
    `;
    document.head.appendChild(styleEl);

    function syncTransactionFilterInputs() {
        const search = document.getElementById('txSearchInp');
        if (search) search.value = txSearch;
        const start = document.getElementById('txDateStart');
        if (start) start.value = txDateStart;
        const end = document.getElementById('txDateEnd');
        if (end) end.value = txDateEnd;
    }

    // По умолчанию «Операции» показывают только уже совершённые операции.
    if (typeof txDateEnd !== 'undefined' && !txDateEnd) txDateEnd = today();

    window.openAccountHistory = function(accId) {
        const acc = getAcc(accId);
        if (!acc) return;

        window.txAccFilter = accId;
        txFilter = 'all';
        txSearch = '';
        txDateStart = '';
        txDateEnd = today();
        window._detailReturnPending = null;

        if (typeof closeModal === 'function') closeModal();

        let attempts = 0;
        const openOperations = () => {
            const backdrop = document.getElementById('modalBackdrop');
            if (backdrop && backdrop.classList.contains('visible') && attempts < 30) {
                attempts++;
                setTimeout(openOperations, 30);
                return;
            }
            if (typeof window.setActiveTab === 'function') window.setActiveTab('transactions');
            syncTransactionFilterInputs();
        };
        setTimeout(openOperations, 30);
    };

    function applyAccountLayout(id) {
        const modal = document.getElementById('modalContent');
        const form = document.getElementById('accForm');
        if (!modal || !form) return;

        // Банк и тип счёта — в одной строке.
        const bankSel = document.getElementById('accBank');
        const typeSel = document.getElementById('accType');
        if (bankSel && typeSel) {
            const bankGroup = bankSel.closest('.form-group');
            const typeGroup = typeSel.closest('.form-group');
            if (bankGroup && typeGroup) {
                const parent = bankGroup.parentNode;
                const alreadyInRow = parent && parent.classList && parent.classList.contains('form-row') && parent.contains(typeGroup);
                if (!alreadyInRow) {
                    const row = document.createElement('div');
                    row.className = 'form-row account-bank-type-row';
                    bankGroup.parentNode.insertBefore(row, bankGroup);
                    row.appendChild(bankGroup);
                    row.appendChild(typeGroup);
                }
            }
        }

        // Верхний блок баланса — единый для всех типов счетов.
        const reconcileBtn = modal.querySelector('button[onclick^="openReconcileModal"]');
        const topBalanceBlock = reconcileBtn ? reconcileBtn.closest('div[style*="background:var(--card2)"]') : null;
        if (topBalanceBlock) {
            topBalanceBlock.style.display = 'flex';
            const label = Array.from(topBalanceBlock.querySelectorAll('div')).find(el =>
                el.children.length === 0 &&
                (el.textContent.trim() === 'Доступный остаток' || el.textContent.trim() === 'Текущий баланс')
            );
            if (label && (label.textContent.includes('Доступный остаток') || label.textContent.includes('Текущий баланс'))) {
                label.textContent = 'Текущий баланс';
            }
        }

        const acc = id ? getAcc(id) : null;
        const actions = modal.querySelector('.account-import-actions');
        if (!actions || !acc) return;

        actions.classList.add('account-top-actions');
        const accrueBtn = modal.querySelector('button[onclick^="window.openAccrueInterestModalSafe"]');

        if (!document.getElementById('accountHistoryBtn')) {
            const historyBtn = document.createElement('button');
            historyBtn.type = 'button';
            historyBtn.id = 'accountHistoryBtn';
            historyBtn.className = 'btn-secondary';
            historyBtn.title = 'Открыть историю операций по счёту';
            historyBtn.textContent = '📜 История операций';
            historyBtn.onclick = function(e) {
                if (e) e.stopPropagation();
                window.openAccountHistory(acc.id);
            };
            actions.insertBefore(historyBtn, actions.firstChild);
        }

        if (accrueBtn) {
            actions.insertBefore(accrueBtn, document.getElementById('accountHistoryBtn').nextSibling);
        }

        actions.querySelectorAll('button').forEach(btn => {
            btn.classList.remove('btn-block');
            btn.style.margin = '0';
            btn.style.padding = '10px 12px';
            btn.style.fontSize = '13px';
            btn.style.whiteSpace = 'nowrap';
            btn.style.flex = '1 1 auto';
        });
    }

    const prevOpenAccountModal = window.openAccountModal;
    window.openAccountModal = function(id, bankId) {
        const result = prevOpenAccountModal ? prevOpenAccountModal.call(this, id, bankId) : undefined;
        try {
            applyAccountLayout(id);
        } catch (err) {
            console.error('Ошибка раскладки карточки счёта:', err);
        }
        return result;
    };
})();
