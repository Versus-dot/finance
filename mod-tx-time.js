// ==========================================
// ВРЕМЯ ОПЕРАЦИИ (mod-tx-time.js) v1
// ==========================================
(function() {
    console.log("✅ Модуль времени операций (mod-tx-time.js) v1 загружен");

    function nowTime() {
        const d = new Date();
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

    function enhanceTransactionForm(id) {
        const form = document.getElementById('txForm');
        if (!form) return;
        if (form._txTimeHooked) return;

        const dateInput = document.getElementById('txDate');
        if (!dateInput) return;
        const tx = id ? S.transactions.find(t => t.id === id) : null;

        let timeInput = document.getElementById('txTime');
        if (!timeInput) {
            const dateGroup = dateInput.closest('.form-group');
            if (!dateGroup) return;
            const originalRow = dateGroup.parentNode;

            const timeGroup = document.createElement('div');
            timeGroup.className = 'form-group';
            const timeLabel = document.createElement('label');
            timeLabel.textContent = 'Время';
            timeLabel.htmlFor = 'txTime';
            timeInput = document.createElement('input');
            timeInput.type = 'time';
            timeInput.id = 'txTime';
            timeInput.value = tx && tx.time ? tx.time : (id ? '' : nowTime());
            timeGroup.appendChild(timeLabel);
            timeGroup.appendChild(timeInput);

            if (originalRow && originalRow.classList && originalRow.classList.contains('form-row')) {
                const dateTimeRow = document.createElement('div');
                dateTimeRow.className = 'form-row';
                originalRow.parentNode.insertBefore(dateTimeRow, originalRow.nextSibling);
                originalRow.style.gridTemplateColumns = '1fr';
                dateTimeRow.appendChild(dateGroup);
                dateTimeRow.appendChild(timeGroup);
            } else {
                dateGroup.parentNode.insertBefore(timeGroup, dateGroup.nextSibling);
            }
        }

        const originalSubmit = form.onsubmit;
        if (typeof originalSubmit !== 'function') return;
        form._txTimeHooked = true;

        form.onsubmit = function(e) {
            const timeValue = String(timeInput.value || '').slice(0, 5);
            const beforeRef = id ? S.transactions.find(t => t.id === id) : null;
            const beforeLength = S.transactions.length;

            originalSubmit.call(this, e);

            let savedTx = null;
            if (id) {
                const after = S.transactions.find(t => t.id === id);
                if (after && after !== beforeRef) savedTx = after;
            } else if (S.transactions.length > beforeLength) {
                savedTx = S.transactions[S.transactions.length - 1];
            }
            if (!savedTx) return;

            if (timeValue) savedTx.time = timeValue;
            else delete savedTx.time;

            save();
            if (typeof renderAll === 'function') renderAll();
        };
    }

    const prevOpenTxModal = window.openTxModal;
    if (typeof prevOpenTxModal === 'function') {
        window.openTxModal = function(id) {
            const result = prevOpenTxModal.apply(this, arguments);
            try {
                enhanceTransactionForm(id || null);
            } catch (err) {
                console.error('Ошибка добавления поля времени операции:', err);
            }
            return result;
        };
    }

    function hookAutoTransactionForm(formId) {
        const form = document.getElementById(formId);
        if (!form || form._timeHooked) return;
        const originalSubmit = form.onsubmit;
        if (typeof originalSubmit !== 'function') return;
        form._timeHooked = true;

        form.onsubmit = function(e) {
            const beforeLength = S.transactions.length;
            originalSubmit.call(this, e);
            if (S.transactions.length <= beforeLength) return;
            for (let i = beforeLength; i < S.transactions.length; i++) {
                const tx = S.transactions[i];
                if (tx && !tx.time) tx.time = nowTime();
            }
            save();
            if (typeof renderAll === 'function') renderAll();
        };
    }

    function wrapTransactionModalOpener(name, formId) {
        const original = window[name];
        if (typeof original !== 'function') return;
        window[name] = function() {
            const result = original.apply(this, arguments);
            try {
                hookAutoTransactionForm(formId);
            } catch (err) {
                console.error('Ошибка добавления времени автоматической операции:', err);
            }
            return result;
        };
    }

    wrapTransactionModalOpener('openAccrueInterestModal', 'accrueForm');
    wrapTransactionModalOpener('openReconcileModal', 'reconcileForm');
})();
