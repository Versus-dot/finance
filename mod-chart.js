// ==========================================
// МОДУЛЬ КРУГОВОЙ ДИАГРАММЫ КАПИТАЛА (mod-chart.js) v136
// ==========================================
(function() {
    console.log("✅ Модуль круговой диаграммы (mod-chart.js) загружен (v136)");

    let myChart = null;
    window._chartDrillDownPath = [];

    function hexToHsl(H) {
        let r = 0, g = 0, b = 0;
        if (H.length == 7) { r = parseInt(H.substring(1, 3), 16); g = parseInt(H.substring(3, 5), 16); b = parseInt(H.substring(5, 7), 16); }
        else if (H.length == 4) { r = parseInt("0" + H[1] + H[1], 16); g = parseInt("0" + H[2] + H[2], 16); b = parseInt("0" + H[3] + H[3], 16); }
        r /= 255; g /= 255; b /= 255;
        let cmin = Math.min(r, g, b), cmax = Math.max(r, g, b), delta = cmax - cmin, h = 0, s = 0, l = 0;
        if (delta == 0) h = 0;
        else if (cmax == r) h = ((g - b) / delta) % 6;
        else if (cmax == g) h = (b - r) / delta + 2;
        else h = (r - g) / delta + 4;
        h = Math.round(h * 60); if (h < 0) h += 360;
        l = (cmax + cmin) / 2; s = delta == 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
        return { h, s: +(s * 100).toFixed(1), l: +(l * 100).toFixed(1) };
    }
    
    function hslToHex(h, s, l) {
        s /= 100; l /= 100;
        const k = n => (n + h / 30) % 12;
        const a = s * Math.min(l, 1 - l);
        const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        const toHex = x => { const hex = Math.round(x * 255).toString(16); return hex.length === 1 ? "0" + hex : hex; };
        return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
    }
    
    function generateShades(baseHex, count) {
        if (count <= 1) return [baseHex];
        const hsl = hexToHsl(baseHex);
        const shades = [baseHex];
        let step = 12; 
        for (let i = 1; i < count; i++) {
            let newL = hsl.l;
            let offset = Math.ceil(i / 2) * step * (i % 2 === 1 ? 1 : -1);
            newL = Math.max(25, Math.min(80, hsl.l + offset));
            shades.push(hslToHex(hsl.h, hsl.s, newL));
        }
        return shades;
    }

    // Снимок за сегодня — «живая» точка: всегда соответствует текущему getCustomCapital().net.
    window.refreshTodaySnapshot = function() {
        if (typeof S === 'undefined' || !S.snapshots || typeof window.getCustomCapital !== 'function') return false;

        const c = window.getCustomCapital();
        const fresh = {
            date: today(),
            total: c.net,
            breakdown: {
                cushion: c.cushion,
                pds: c.pds,
                stocks: c.investments,
                savings: c.savings,
                crypto: c.crypto,
                other: c.other,
                debt: c.debt
            },
            composition: Array.isArray(c.composition) ? c.composition : [],
            _updatedAt: Date.now()
        };
        const idx = S.snapshots.findIndex(s => s.date === fresh.date);
        const approxEqual = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
        const fields = ['cushion', 'pds', 'stocks', 'savings', 'crypto', 'other', 'debt'];
        const compositionSame = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
            a.every((x, i) => x && b[i] && x.accountId === b[i].accountId && x.group === b[i].group && approxEqual(x.amount, b[i].amount));

        if (idx === -1) {
            S.snapshots.push(fresh);
            if (typeof save === 'function') save(false);
            return true;
        }

        const existing = S.snapshots[idx];
        const dataSame = approxEqual(existing.total, fresh.total) &&
            existing.breakdown &&
            fields.every(k => existing.breakdown[k] !== undefined && approxEqual(existing.breakdown[k], fresh.breakdown[k])) &&
            compositionSame(existing.composition, fresh.composition);

        if (dataSame) {
            if (!existing._updatedAt) {
                existing._updatedAt = Date.now();
                if (typeof save === 'function') save(false);
            }
            return false;
        }

        S.snapshots[idx] = fresh;
        if (typeof save === 'function') save(false);
        return true;
    };

    const originalRenderAll = window.renderAll;
    window.renderAll = function() {
        if (typeof window.refreshTodaySnapshot === 'function') window.refreshTodaySnapshot();
        if (originalRenderAll) return originalRenderAll.apply(this, arguments);
    };

    // ФИКС: пересчёт снимка за сегодня при старте и перед каждой перерисовкой
    setTimeout(() => {
        if (typeof S !== 'undefined' && S.snapshots) {
            window.refreshTodaySnapshot();
            if (typeof window.renderStats === 'function') window.renderStats();
        }
    }, 1000);

    const originalMaybeSnapshot = window.maybeSnapshot;
    window.maybeSnapshot = function() {
        if (typeof S === 'undefined') return;
        const now = new Date();
        const freq = S.settings.snapshotFreq;
        let shouldSnap = false;
        if (freq === 'monthly') {
            const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            if (now.getDate() === last.getDate()) shouldSnap = true;
        } else if (freq === 'weekly') {
            if (now.getDay() === 0) shouldSnap = true;
        } else if (freq === 'daily') {
            shouldSnap = true;
        }
        if (!shouldSnap) return;
        const dateStr = today();
        if (S.snapshots.some(s => s.date === dateStr)) return;
        
        const c = window.getCustomCapital ? window.getCustomCapital() : { net: 0, cushion:0, pds:0, investments:0, savings:0, crypto:0, other:0, debt:0 };
        S.snapshots.push({ 
            date: dateStr, 
            total: c.net,
            _updatedAt: Date.now(),
            breakdown: {
                cushion: c.cushion,
                pds: c.pds,
                stocks: c.investments,
                savings: c.savings,
                crypto: c.crypto,
                other: c.other,
                debt: c.debt
            },
            composition: Array.isArray(c.composition) ? c.composition : []
        });
        if (typeof save === 'function') save(false);
    };

    const centerTextPlugin = {
        id: 'centerText',
        afterDatasetsDraw: (chart) => {
            const { ctx, chartArea: { top, bottom, left, right, width, height } } = chart;
            ctx.save();
            const centerX = left + width / 2;
            const centerY = top + height / 2;
            const isPrivacyMode = (typeof S !== 'undefined' && S.ui && S.ui.globalHideBalances);
            const customData = chart.config._centerText || { val: 0, label: 'Чистый капитал' };
            const valStr = isPrivacyMode ? '*** ₽' : fmtPlain(customData.val);
            ctx.font = 'bold 20px -apple-system, system-ui, sans-serif';
            ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text').trim() || '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(valStr, centerX, centerY - 8);
            ctx.font = '11px -apple-system, system-ui, sans-serif';
            ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--muted').trim() || '#888';
            ctx.fillText(customData.label, centerX, centerY + 14);
            ctx.restore();
        }
    };

    const sectorLabelPlugin = {
        id: 'sectorLabels',
        afterDatasetsDraw: (chart) => {
            const { ctx } = chart;
            const meta = chart.getDatasetMeta(0);
            const data = chart.data.datasets[0].data;
            const total = data.reduce((a, b) => a + b, 0);
            if (total === 0) return;
            ctx.save();
            meta.data.forEach((arc, index) => {
                const value = data[index];
                const pct = (value / total) * 100;
                if (pct > 5) {
                    const midAngle = (arc.startAngle + arc.endAngle) / 2;
                    const midRadius = (arc.innerRadius + arc.outerRadius) / 2;
                    const centerX = arc.x + Math.cos(midAngle) * midRadius;
                    const centerY = arc.y + Math.sin(midAngle) * midRadius;
                    ctx.font = 'bold 12px -apple-system, system-ui, sans-serif';
                    ctx.fillStyle = '#ffffff'; 
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(Math.round(pct) + '%', centerX, centerY);
                }
            });
            ctx.restore();
        }
    };

    window.updateDonutChartTheme = function() {
        if (myChart) myChart.update();
    };

    window.resetChartDrillDown = function() {
        window._chartDrillDownPath = [];
        window.renderDonutChart();
    };
    window.chartGoBack = function() {
        if (window._chartDrillDownPath && window._chartDrillDownPath.length > 0) {
            window._chartDrillDownPath.pop();
            window.renderDonutChart();
        }
    };

    window.renderDonutChart = function() {
        const container = document.getElementById('donutChartContainer');
        if (!container) return;

        const path = window._chartDrillDownPath || [];
        const isDrillDown = path.length > 0;

        let chartData = [];
        let totalSum = 0;
        let centerVal = 0;
        let centerLabel = 'Чистый капитал';
        let headerTitle = 'Структура капитала';

        if (isDrillDown) {
            const currentNode = path[path.length - 1];
            headerTitle = `Структура: ${currentNode.label}`;
            centerVal = currentNode.value;
            centerLabel = currentNode.label;

            if (currentNode.children && currentNode.children.length > 0) {
                chartData = currentNode.children;
            } else {
                const sortedAccs = [...currentNode.accounts].sort((a, b) => b._chartContribution - a._chartContribution);
                const shades = generateShades(currentNode.color, sortedAccs.length);
                chartData = sortedAccs.map((acc, idx) => ({
                    label: acc.name,
                    value: acc._chartContribution,
                    color: shades[idx],
                    bankName: (S.banks.find(b => b.id === acc.bankId) || {}).name || 'Банк'
                }));
            }
        } else {
            chartData = getChartHierarchy();
            const c = window.getCustomCapital ? window.getCustomCapital() : { net: 0 };
            centerVal = c.net;
        }

        totalSum = chartData.reduce((sum, item) => sum + item.value, 0);
        if (totalSum <= 0) {
            container.innerHTML = '';
            return;
        }

        const backBtn = isDrillDown 
            ? `<button class="btn-secondary btn-small" style="margin-right:8px; padding:4px 8px; font-size:12px;" onclick="window.chartGoBack()">⬅️ Назад</button>` 
            : '';

        container.innerHTML = `
            <div style="display:flex; align-items:center; margin-bottom:12px;">
                ${backBtn}
                <div style="font-weight:700; font-size:16px;">${headerTitle}</div>
            </div>
            <div style="position:relative; height:220px; width:100%;">
                <canvas id="capitalDonutChart"></canvas>
            </div>
        `;

        const ctx = document.getElementById('capitalDonutChart').getContext('2d');
        if (myChart) myChart.destroy();

        myChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: chartData.map(d => d.label),
                datasets: [{ data: chartData.map(d => d.value), backgroundColor: chartData.map(d => d.color), borderWidth: 0, hoverOffset: 4 }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, cutout: '60%', 
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            boxWidth: 12,
                            font: { size: 11 },
                            color: () => getComputedStyle(document.documentElement).getPropertyValue('--text').trim()
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(30, 37, 50, 1)', titleColor: '#ffffff', bodyColor: '#ffffff',
                        borderColor: '#4d7fff', borderWidth: 2, padding: 12, cornerRadius: 8, displayColors: true,
                        callbacks: {
                            label: function(context) {
                                if (typeof S !== 'undefined' && S.ui && S.ui.globalHideBalances) return ' *** ₽';
                                const val = context.raw;
                                const pct = ((val / totalSum) * 100).toFixed(1);
                                const prefix = context.label.includes('Долги') ? ' -' : ' ';
                                return `${prefix}${fmtPlain(val)} (${pct}%)`;
                            }
                        }
                    }
                },
                onClick: (event, elements) => {
                    if (elements.length > 0) {
                        const index = elements[0].index;
                        const clickedItem = chartData[index];
                        
                        if (clickedItem.children && clickedItem.children.length > 0) {
                            window._chartDrillDownPath.push(clickedItem);
                            window.renderDonutChart();
                        } else if (clickedItem.accounts && clickedItem.accounts.length > 0) {
                            window._chartDrillDownPath.push(clickedItem);
                            window.renderDonutChart();
                        } else if (isDrillDown) {
                            openCategoryDetails(path[path.length - 1]);
                        }
                    }
                }
            },
            plugins: [centerTextPlugin, sectorLabelPlugin] 
        });
        
        myChart.config._centerText = { val: centerVal, label: centerLabel };
    }

    function getChartHierarchy() {
        const sectors = {
            cushion: { label: '🛡️ Подушка', value: 0, color: '#10B981', accounts: [] },
            pds: { label: '🏦 ПДС', value: 0, color: '#8B5CF6', accounts: [] },
            brokerage: { label: '📊 Брокерские', value: 0, color: '#2563EB', accounts: [] },
            iis: { label: '📈 ИИС', value: 0, color: '#3B82F6', accounts: [] },
            kopilka: { label: '🐷 Инвесткопилка', value: 0, color: '#60A5FA', accounts: [] },
            deposit: { label: '🏛️ Вклады', value: 0, color: '#F59E0B', accounts: [] },
            savings_acc: { label: '💰 Накопительные', value: 0, color: '#D97706', accounts: [] },
            finu: { label: '🏦 Финуслуги', value: 0, color: '#B45309', accounts: [] },
            debits: { label: '💳 Карты и нал.', value: 0, color: '#6366F1', accounts: [] },
            crypto: { label: '🪙 Крипта', value: 0, color: '#FF9F43', accounts: [] },
            debts: { label: '🔴 Долги', value: 0, color: '#EF4444', accounts: [] }
        };

        const hedgesByCard = {};
        if (S.settings.hedgingEnabled) {
            S.accounts.filter(a => a.hedgeFor && !a.archived && !a.inCushion).forEach(h => {
                if (!hedgesByCard[h.hedgeFor]) hedgesByCard[h.hedgeFor] = 0;
                hedgesByCard[h.hedgeFor] += accValue(h);
            });
        }

        S.accounts.filter(a => a.type === 'credit' && !a.archived).forEach(a => {
            const limit = a.creditLimit || 0;
            const val = accValue(a);
            let debt = Math.max(0, limit - val);
            let overpay = Math.max(0, val - limit);
            
            if (overpay > 0) {
                sectors.savings_acc.value += overpay;
                sectors.savings_acc.accounts.push({ id: a.id + '_overpay', name: 'Переплата по карте ' + a.name, bankId: a.bankId, _chartContribution: overpay });
            }
            
            let hedgeTotal = 0;
            if (S.settings.hedgingEnabled && hedgesByCard[a.id]) {
                hedgeTotal = hedgesByCard[a.id];
            }
            
            const covered = Math.min(debt, hedgeTotal);
            const surplus = Math.max(0, hedgeTotal - debt);

            if (surplus > 0) {
                sectors.savings_acc.value += surplus;
                sectors.savings_acc.accounts.push({ id: a.id + '_surplus', name: 'Свободный остаток хеджа', bankId: a.bankId, _chartContribution: surplus });
            }
            
            const unhedgedDebt = Math.max(0, debt - covered);
            if (unhedgedDebt > 0) {
                sectors.debts.value += unhedgedDebt;
                sectors.debts.accounts.push({ ...a, _chartContribution: unhedgedDebt });
            }
        });

        S.accounts.filter(a => a.type !== 'credit' && !a.archived).forEach(a => {
            if (S.settings.hedgingEnabled && a.hedgeFor && !a.inCushion) return;
            
            const val = accValue(a);
            if (val <= 0) return;

            let target = null;
            if (a.inCushion) target = sectors.cushion;
            else if (a.type === 'pds') target = sectors.pds;
            else if (a.type === 'brokerage') target = sectors.brokerage;
            else if (a.type === 'iis') target = sectors.iis;
            else if (a.type === 'invest_kopilka') target = sectors.kopilka;
            else if (a.type === 'deposit') target = sectors.deposit;
            else if (a.type === 'savings') target = sectors.savings_acc;
            else if (a.type === 'finu_wallet') target = sectors.finu;
            else if (['debit', 'cash'].includes(a.type)) target = sectors.debits;
            else if (['crypto_wallet', 'crypto_exchange'].includes(a.type)) target = sectors.crypto;
            
            if (target) {
                target.value += val;
                target.accounts.push({ ...a, _chartContribution: val });
            }
        });

        const investGroup = {
            label: '📈 Инвестиции', value: 0, color: '#4d7fff',
            children: [sectors.brokerage, sectors.iis, sectors.kopilka, sectors.crypto].filter(s => s.value > 0)
        };
        const savingsGroup = {
            label: '💰 Накопления', value: 0, color: '#10B981',
            children: [sectors.cushion, sectors.pds, sectors.deposit, sectors.savings_acc, sectors.finu, sectors.debits].filter(s => s.value > 0)
        };
        const debtsGroup = {
            label: '🔴 Долги', value: 0, color: '#EF4444',
            children: [], accounts: sectors.debts.accounts
        };

        investGroup.value = investGroup.children.reduce((s, c) => s + c.value, 0);
        savingsGroup.value = savingsGroup.children.reduce((s, c) => s + c.value, 0);
        debtsGroup.value = sectors.debts.value;

        return [investGroup, savingsGroup, debtsGroup].filter(g => g.value > 0);
    }

    function openCategoryDetails(category) {
        let listHtml = '';
        category.accounts.sort((a, b) => b._chartContribution - a._chartContribution).forEach(acc => {
            const val = acc._chartContribution;
            const bank = S.banks.find(b => b.id === acc.bankId);
            const bankName = bank ? bank.name : 'Банк';
            
            listHtml += `
                <div class="detail-account-row" role="button" tabindex="0" data-account-id="${acc.id}" title="Открыть карточку счёта" style="display:flex; justify-content:space-between; align-items:center; padding:12px 0; border-bottom:1px solid var(--border);">
                    <div>
                        <div style="font-weight:600; font-size:14px;">${esc(acc.name)}</div>
                        <div style="font-size:11px; color:var(--muted);">${esc(bankName)}</div>
                    </div>
                    <div style="font-weight:700; color:${category.label.includes('Долги') ? 'var(--red)' : 'inherit'};">${fmt(val)}</div>
                </div>
            `;
        });

        let extraBtnHtml = '';
        if (category.label.includes('Фондовый рынок')) {
            extraBtnHtml = `<button class="btn-secondary btn-block" style="margin-top: 12px;" onclick="window.openPortfolioBreakdown()">📊 Показать состав портфеля</button>`;
        }

        window.openModal(`
            <div class="modal-header">
                <h2>${category.label}</h2>
                <button class="btn-icon" onclick="closeModal()">✕</button>
            </div>
            <div style="font-size: 24px; font-weight: 800; color: ${category.color}; margin-bottom: 16px;">
                ${fmt(category.value)}
            </div>
            <div style="font-size: 12px; color: var(--muted); margin-bottom: 10px;">Нажмите на счёт, чтобы открыть его карточку.</div>
            <div style="max-height: 300px; overflow-y: auto;">
                ${listHtml}
            </div>
            ${extraBtnHtml}
            <button class="btn-secondary btn-block" style="margin-top: 12px;" onclick="closeModal()">Закрыть</button>
        `);
        window._detailReturnFn = () => openCategoryDetails(category);
    }

    window.openPortfolioBreakdown = function() {
        let stocksSum = 0, bondsSum = 0, etfSum = 0, cashSum = 0;
        let hasBreakdown = false;

        S.accounts.filter(a => (a.type === 'brokerage' || a.type === 'iis') && !a.inCushion && !a.archived).forEach(a => {
            if (a.portfolioBreakdown) {
                hasBreakdown = true;
                stocksSum += a.portfolioBreakdown.stocks || 0;
                bondsSum += a.portfolioBreakdown.bonds || 0;
                etfSum += a.portfolioBreakdown.etf || 0;
                cashSum += a.portfolioBreakdown.cash || 0;
            }
        });

        if (!hasBreakdown) {
            window.openModal(`
                <div class="modal-header"><h2>Состав портфеля</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>
                <div class="empty">Нет данных о составе портфеля. Синхронизируйте с Т-Инвестом.</div>
                <button class="btn-secondary btn-block" style="margin-top: 16px;" onclick="closeModal()">Понятно</button>
            `);
            return;
        }

        const total = stocksSum + bondsSum + etfSum + cashSum;

        function getRow(label, value, color) {
            if (value <= 0) return '';
            const pct = total > 0 ? (value / total * 100).toFixed(1) : 0;
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid var(--border);">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <div style="width:12px; height:12px; border-radius:50%; background:${color};"></div>
                        <span>${label}</span>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-weight:600;">${fmt(value)}</div>
                        <div style="font-size:11px; color:var(--muted);">${pct}%</div>
                    </div>
                </div>
            `;
        }

        let html = getRow('Акции', stocksSum, '#2ecc71') + 
                   getRow('Облигации', bondsSum, '#4d7fff') + 
                   getRow('Фонды (ETF)', etfSum, '#f5b945') + 
                   getRow('Денежные средства', cashSum, '#8a94a6');

        window.openModal(`
            <div class="modal-header"><h2>Состав портфеля</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>
            <div style="font-size: 20px; font-weight: 800; color: var(--accent); margin-bottom: 16px;">${fmt(total)}</div>
            <div style="max-height: 300px; overflow-y: auto;">${html}</div>
            <button class="btn-secondary btn-block" style="margin-top: 16px;" onclick="closeModal()">Понятно</button>
        `);
    };

    document.addEventListener('click', (e) => {
        if (e.target.closest('#globalPrivacyBtn')) {
            setTimeout(() => { if (myChart) myChart.update(); }, 100);
        }
    });
})();
