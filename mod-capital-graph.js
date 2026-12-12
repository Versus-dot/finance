// ==========================================
// МОДУЛЬ ГРАФИКА КАПИТАЛА (mod-capital-graph.js) v2
// ==========================================
(function() {
    console.log("✅ Модуль графика капитала загружен");

    let chartInstance = null;

    window.renderCapitalChart = function(daysFilter) {
        const canvas = document.getElementById('capitalChart');
        if (!canvas) return;

        const now = new Date();
        const currentYear = now.getFullYear().toString();
        
    const points = (S.snapshots || [])
        .filter(s => s && s.date && s.total !== undefined && s.total !== null)
        .map(s => ({ date: s.date, balance: s.total, total: s.total, timestamp: new Date(s.date).getTime() }));

    const dailyPointsMap = {};
    points.forEach(p => {
        if (!dailyPointsMap[p.date] || (p.timestamp && p.timestamp > (dailyPointsMap[p.date].timestamp || 0))) {
            dailyPointsMap[p.date] = p;
        }
    });

    let filteredPoints = Object.values(dailyPointsMap).sort((a, b) => a.date.localeCompare(b.date));

    let limit = 0;
    let addPadding = true;
    if (daysFilter === 'all') {
        limit = filteredPoints.length;
        addPadding = false;
    } else if (daysFilter === 'year') {
        filteredPoints = filteredPoints.filter(p => p.date.startsWith(currentYear));
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        limit = Math.floor((now - startOfYear) / 86400000) + 1;
    } else {
        limit = parseInt(daysFilter);
        filteredPoints = filteredPoints.slice(-limit);
    }

    const labels = [];
    const data = [];
    const pointDates = [];

    const paddingCount = addPadding ? Math.max(0, limit - filteredPoints.length) : 0;
        if (paddingCount > 0) {
            for (let i = 0; i < paddingCount; i++) {
                labels.push('');
                data.push(null);
                pointDates.push(null);
            }
        }

        // Добавляем реальные данные
        filteredPoints.forEach(p => {
            const [y, m, d] = p.date.split('-');
            labels.push(`${d}.${m}`);
            data.push(p.balance !== undefined ? p.balance : 0);
            pointDates.push(p.date);
        });

        if (chartInstance) chartInstance.destroy();

        chartInstance = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Капитал',
                    data: data,
                    backgroundColor: '#6366F1', // Синий цвет (не зависит от темы)
                    borderRadius: 4,
                    maxBarThickness: 40,
                    barPercentage: 0.95,
                    categoryPercentage: 1.0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: function(context) {
                                const idx = context[0].dataIndex;
                                const pDate = pointDates[idx];
                                if (!pDate) return '';
                                return new Date(pDate).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
                            },
                            label: function(context) {
                                return ' ' + new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(context.raw);
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { display: true, maxTicksLimit: 7, font: { size: 10 }, color: 'var(--muted)' }
                    },
                    y: { display: false, beginAtZero: true }
                }
            }
        });

        document.querySelectorAll('.chart-filter-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.filter === daysFilter.toString()) btn.classList.add('active');
        });
    };

    const originalRenderStats = window.renderStats;
    window.renderStats = function() {
        if (originalRenderStats) originalRenderStats();

        setTimeout(() => {
            const statsPage = document.getElementById('page-stats');
            if (!statsPage) return;

            if (document.getElementById('capitalChartContainer')) {
                window.renderCapitalChart(30);
                return;
            }

            const chartHtml = `
                <div class="card" id="capitalChartContainer" style="margin-top: 16px;">
                    <div style="font-weight: 700; margin-bottom: 12px;">Динамика капитала</div>
                    <div class="chart-container" style="height: 200px; position: relative;">
                        <canvas id="capitalChart"></canvas>
                    </div>
                    <div style="display: flex; gap: 8px; overflow-x: auto; margin-top: 12px; padding-bottom: 4px;" id="chartFilters">
                        <button class="chip chart-filter-btn" data-filter="7" onclick="window.renderCapitalChart(7)">7</button>
                        <button class="chip chart-filter-btn" data-filter="30" onclick="window.renderCapitalChart(30)">30</button>
                        <button class="chip chart-filter-btn" data-filter="90" onclick="window.renderCapitalChart(90)">90</button>
                        <button class="chip chart-filter-btn" data-filter="180" onclick="window.renderCapitalChart(180)">180</button>
                        <button class="chip chart-filter-btn" data-filter="365" onclick="window.renderCapitalChart(365)">365</button>
                        <button class="chip chart-filter-btn" data-filter="year" onclick="window.renderCapitalChart('year')">${new Date().getFullYear()}</button>
                        <button class="chip chart-filter-btn" data-filter="all" onclick="window.renderCapitalChart('all')">Всё</button>
                    </div>
                </div>
            `;

            // Ищем виджет «Итог за период», чтобы вставить график ПЕРЕД ним
            const widgets = Array.from(statsPage.querySelectorAll('.fullwidth-widget'));
            const targetWidget = widgets.find(w => w.textContent.includes('Итог за период'));
            
            if (targetWidget) {
                targetWidget.insertAdjacentHTML('beforebegin', chartHtml);
            } else {
                // Если не нашли, вставляем в самое начало (под круговую)
                statsPage.insertAdjacentHTML('afterbegin', chartHtml);
            }

            window.renderCapitalChart(30);
        }, 100);
    };
})();
