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
})();
