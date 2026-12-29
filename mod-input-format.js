// ==========================================
// ФОРМАТИРОВАНИЕ ЧИСЛОВЫХ ПОЛЕЙ (mod-input-format.js) v1
// ==========================================
(function() {
    console.log("✅ Модуль форматирования числовых полей (mod-input-format.js) v1 загружен");

    function formatMoneyInputValue(value) {
        if (value === '' || value === null || value === undefined) return '';
        const n = Number(value);
        if (!Number.isFinite(n)) return String(value);
        return String(Number(n.toFixed(2)));
    }

    function roundMoney(value) {
        const n = Number(value);
        return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
    }

    function normalizeNumberInput(input) {
        if (!input || input.tagName !== 'INPUT' || input.type !== 'number') return false;
        if (input.value === '') return false;
        const before = input.value;
        const after = formatMoneyInputValue(before);
        if (!after || after === before) return false;
        input.value = after;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    }

    function normalizeNumberInputsIn(root) {
        if (!root || typeof root.querySelectorAll !== 'function') return 0;
        let count = 0;
        root.querySelectorAll('input[type="number"]').forEach(input => {
            if (normalizeNumberInput(input)) count++;
        });
        return count;
    }

    window.formatMoneyInputValue = formatMoneyInputValue;
    window.roundMoney = roundMoney;
    window.normalizeNumberInput = normalizeNumberInput;
    window.normalizeNumberInputsIn = normalizeNumberInputsIn;

    function observeModalRoot(id) {
        const root = document.getElementById(id);
        if (!root) return;
        normalizeNumberInputsIn(root);
        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => normalizeNumberInputsIn(root));
            observer.observe(root, { childList: true, subtree: true });
        }
    }

    observeModalRoot('modalContent');
    observeModalRoot('modalContent2');

    document.addEventListener('focusout', e => {
        const target = e.target;
        if (target && target.tagName === 'INPUT' && target.type === 'number') {
            normalizeNumberInput(target);
        }
    }, true);

    document.addEventListener('submit', e => {
        normalizeNumberInputsIn(e.target);
    }, true);

    document.addEventListener('keydown', e => {
        const target = e.target;
        if (e.key === 'Enter' && target && target.tagName === 'INPUT' && target.type === 'number') {
            normalizeNumberInput(target);
        }
    }, true);
})();
