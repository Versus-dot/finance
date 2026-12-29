// ==========================================
// ФОРМАТИРОВАНИЕ ЧИСЛОВЫХ ПОЛЕЙ (mod-input-format.js) v2
// ==========================================
(function() {
    console.log("✅ Модуль форматирования числовых полей (mod-input-format.js) v2 загружен");

    const MONEY_INPUT_IDS = new Set([
        'txAmount', 'recNewBal', 'accBalance', 'accCreditLimit', 'accrueAmount',
        'budLimit', 'goalTarget', 'ccLimitInput', 'ccBalanceInput', 'cushionTargetInput'
    ]);
    const moneyDisplayByInput = new WeakMap();

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .money-input-wrap { position: relative; display: block; width: 100%; }
        .money-input-display {
            position: absolute;
            inset: 1px;
            padding: 14px 16px;
            display: none;
            align-items: center;
            font-family: inherit;
            font-size: 15px;
            color: var(--text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            pointer-events: none;
        }
        .money-input-wrap.money-input-filled:not(:focus-within) > input { color: transparent; caret-color: transparent; }
        .money-input-wrap.money-input-filled:not(:focus-within) > .money-input-display { display: flex; }
        .money-input-wrap > input::-webkit-outer-spin-button,
        .money-input-wrap > input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .money-input-wrap > input { -moz-appearance: textfield; }
    `;
    document.head.appendChild(styleEl);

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

    function formatMoneyForDisplay(value) {
        const n = Number(value);
        if (value === '' || value === null || value === undefined || !Number.isFinite(n)) return '';
        return typeof fmtPlain === 'function' ? fmtPlain(n) : n.toLocaleString('ru-RU') + ' ₽';
    }

    function syncMoneyInput(input) {
        const display = moneyDisplayByInput.get(input);
        if (!display) return;
        const raw = input.value;
        const filled = raw !== '' && Number.isFinite(Number(raw));
        display.wrap.classList.toggle('money-input-filled', filled);
        display.textNode.nodeValue = filled ? formatMoneyForDisplay(raw) : '';
    }

    function enhanceMoneyInput(input) {
        if (!input || input.dataset.moneyInputEnhanced === '1') return;
        if (!MONEY_INPUT_IDS.has(input.id) || input.type !== 'number' || !input.parentNode) return;

        const wrap = document.createElement('span');
        wrap.className = 'money-input-wrap';
        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);

        const display = document.createElement('span');
        display.className = 'money-input-display';
        display.setAttribute('aria-hidden', 'true');
        const textNode = document.createTextNode('');
        display.appendChild(textNode);
        wrap.appendChild(display);

        moneyDisplayByInput.set(input, { wrap, textNode });
        input.dataset.moneyInputEnhanced = '1';

        const valueDesc = typeof HTMLInputElement !== 'undefined'
            ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
            : null;
        if (valueDesc && valueDesc.get && valueDesc.set) {
            Object.defineProperty(input, 'value', {
                configurable: true,
                get() { return valueDesc.get.call(this); },
                set(value) {
                    valueDesc.set.call(this, value);
                    syncMoneyInput(this);
                }
            });
        }

        input.addEventListener('input', () => syncMoneyInput(input));
        syncMoneyInput(input);
    }

    function enhanceMoneyInputsIn(root) {
        if (!root || typeof root.querySelectorAll !== 'function') return 0;
        let count = 0;
        root.querySelectorAll('input[type="number"]').forEach(input => {
            if (MONEY_INPUT_IDS.has(input.id) && input.dataset.moneyInputEnhanced !== '1') {
                enhanceMoneyInput(input);
                count++;
            }
        });
        return count;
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
    window.enhanceMoneyInputsIn = enhanceMoneyInputsIn;

    function observeModalRoot(id) {
        const root = document.getElementById(id);
        if (!root) return;
        enhanceMoneyInputsIn(root);
        normalizeNumberInputsIn(root);
        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => {
                enhanceMoneyInputsIn(root);
                normalizeNumberInputsIn(root);
            });
            observer.observe(root, { childList: true, subtree: true });
        }
    }

    observeModalRoot('modalContent');
    observeModalRoot('modalContent2');

    document.addEventListener('focusout', e => {
        const target = e.target;
        if (target && target.tagName === 'INPUT' && target.type === 'number') {
            normalizeNumberInput(target);
            syncMoneyInput(target);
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
