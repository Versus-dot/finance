// ==========================================
// МОДУЛЬ ГРАФИКА КАПИТАЛА (mod-capital-graph.js) v4
// ==========================================
(function() {
    console.log("✅ Модуль графика капитала загружен (v3)");

    let chartInstance = null;
    let currentFilter = 30;

    const MONTHS_SHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];

    function getThemeColors() {
        const cs = getComputedStyle(document.body);
        const v = (name, fallback) => {
            const val = (cs.getPropertyValue(name) || '').trim();
            return val || fallback;
        };
        return {
            text: v('--text', '#F8FAFC'),
            muted: v('--muted', '#94A3B8'),
            border: v('--border', '#2D3748'),
            card: v('--card', '#1A202C'),
            accent: v('--accent', '#6366F1'),
            accent2: v('--accent2', '#818CF8')
        };
    }

    function fullMoney(n) {
        return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(n);
    }

    function compactMoney(n) {
        try {
            return new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
        } catch (e) {
            return Math.round(n).toLocaleString('ru-RU');
        }
    }

    function niceStep(range) {
        const rough = range / 5;
        const pow = Math.pow(10, Math.floor(Math.log10(rough)));
        const frac = rough / pow;
        let nice = 1;
        if (frac > 1) nice = 2;
        if (frac > 2) nice = 5;
        if (frac > 5) nice = 10;
        return nice * pow;
    }

    function bucketKey(dateStr, mode) {
        const p = dateStr.split('-');
        const y = p[0], m = p[1], d = p[2];
        if (mode === 'day') return dateStr;
        if (mode === 'week') {
            const dt = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
            const dow = (dt.getDay() + 6) % 7;
            dt.setDate(dt.getDate() - dow);
            const yy = dt.getFullYear();
            const mm = String(dt.getMonth() + 1).padStart(2, '0');
            const dd = String(dt.getDate()).padStart(2, '0');
            return yy + '-' + mm + '-' + dd;
        }
        if (mode === 'month') return y + '-' + m;
        if (mode === 'year') return y;
        return dateStr;
    }

    function bucketize(points, mode) {
        const map = new Map();
        points.forEach(p => { map.set(bucketKey(p.date, mode), p); });
        return Array.from(map.entries())
            .map(([key, point]) => ({ key, point }))
            .sort((a, b) => a.key.localeCompare(b.key));
    }

    function pickMode(points, daysFilter) {
        const n = points.length;
        if (daysFilter === 'all') {
            if (n <= 45) return 'day';
            const years = new Set(points.map(p => (p.date || '').slice(0, 4)));
            return (years.size >= 3) ? 'year' : 'month';
        }
        if (n <= 45) return 'day';
        if (n <= 180) return 'week';
        return 'month';
    }

    window.renderCapitalChart = function(daysFilter) {
        const canvas = document.getElementById('capitalChart');
        if (!canvas) return;

        currentFilter = daysFilter;
        const now = new Date();
        const currentYear = now.getFullYear().toString();
        const colors = getThemeColors();

        const allPoints = (S.snapshots || [])
            .filter(s => s && s.date && s.total !== undefined && s.total !== null)
            .map(s => ({ date: s.date, total: s.total }))
            .sort((a, b) => a.date.localeCompare(b.date));

        let ranged = allPoints;
        if (daysFilter === 'year') {
            ranged = allPoints.filter(p => p.date.startsWith(currentYear));
        } else if (daysFilter !== 'all') {
            const days = parseInt(daysFilter, 10);
            const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
            const cutoffStr = cutoff.getFullYear() + '-' + String(cutoff.getMonth() + 1).padStart(2, '0') + '-' + String(cutoff.getDate()).padStart(2, '0');
            ranged = allPoints.filter(p => p.date >= cutoffStr);
        }

        const mode = pickMode(ranged, daysFilter);
        const buckets = bucketize(ranged, mode);

        const labels = [];
        const data = [];
        const pointDates = [];

        buckets.forEach((b, idx) => {
            data.push(b.point.total);
            pointDates.push(b.point.date);
            if (mode === 'day') {
                const d = b.point.date.split('-');
                labels.push(d[2] + '.' + d[1]);
            } else if (mode === 'week') {
                const d = b.key.split('-');
                labels.push(d[2] + '.' + d[1]);
            } else if (mode === 'month') {
                const d = b.key.split('-');
                const mi = parseInt(d[1], 10) - 1;
                let lbl = MONTHS_SHORT[mi] || d[1];
                if (mi === 0 || idx === 0) lbl = lbl + ' ' + d[0].slice(2);
                labels.push(lbl);
            } else {
                labels.push(b.key);
            }
        });

        if (!data.length) {
            if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            return;
        }

        let minVal = Math.min.apply(null, data);
        let maxVal = Math.max.apply(null, data);
        const span = maxVal - minVal;
        const pad = (span === 0) ? Math.max(Math.abs(maxVal) * 0.02, 1) : span * 0.15;
        let yMin = minVal - pad;
        let yMax = maxVal + pad;
        const step = niceStep(yMax - yMin);
        yMin = Math.floor(yMin / step) * step;
        yMax = Math.ceil(yMax / step) * step;
        if (!isFinite(yMin) || !isFinite(yMax) || yMax <= yMin) { yMin = Math.floor(minVal); yMax = Math.ceil(maxVal) + 1; }

        const narrow = (window.innerWidth || 0) < 600;

        const monthBands = {
            id: 'monthBands',
            beforeDatasetsDraw(chart) {
                if (mode !== 'day' && mode !== 'week') return;
                const area = chart.chartArea;
                if (!area) return;
                const x = chart.scales.x;
                const ctx = chart.ctx;
                const n = pointDates.length;
                let i = 0, band = 0;
                while (i < n) {
                    const key = pointDates[i] ? pointDates[i].slice(0, 7) : null;
                    let j = i;
                    while (j + 1 < n && pointDates[j + 1] && pointDates[j + 1].slice(0, 7) === key) j++;
                    if (key && (band % 2 === 1)) {
                        const left = (i === 0) ? area.left : (x.getPixelForValue(i - 1) + x.getPixelForValue(i)) / 2;
                        const right = (j === n - 1) ? area.right : (x.getPixelForValue(j) + x.getPixelForValue(j + 1)) / 2;
                        ctx.save();
                        ctx.fillStyle = 'rgba(127,127,127,0.07)';
                        ctx.fillRect(left, area.top, right - left, area.bottom - area.top);
                        ctx.restore();
                    }
                    i = j + 1; band++;
                }
            }
        };

        const monthDividers = {
            id: 'monthDividers',
            afterDatasetsDraw(chart) {
                if (mode !== 'day' && mode !== 'week') return;
                const area = chart.chartArea;
                if (!area) return;
                const x = chart.scales.x;
                const ctx = chart.ctx;
                ctx.save();
                ctx.strokeStyle = colors.border;
                ctx.globalAlpha = 0.6;
                ctx.lineWidth = 1;
                for (let i = 1; i < pointDates.length; i++) {
                    const a = pointDates[i - 1], b = pointDates[i];
                    if (!a || !b) continue;
                    if (a.slice(0, 7) !== b.slice(0, 7)) {
                        const px = (x.getPixelForValue(i - 1) + x.getPixelForValue(i)) / 2;
                        ctx.beginPath();
                        ctx.moveTo(px, area.top + 6);
                        ctx.lineTo(px, area.bottom - 6);
                        ctx.stroke();
                    }
                }
                ctx.restore();
            }
        };

        if (chartInstance) chartInstance.destroy();

        chartInstance = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Капитал',
                    data: data,
                    backgroundColor: colors.accent,
                    hoverBackgroundColor: colors.accent2,
                    borderRadius: 4,
                    maxBarThickness: mode === 'day' ? 22 : 40,
                    barPercentage: 0.85,
                    categoryPercentage: 0.95
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 6, right: 4, left: 4, bottom: 0 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        borderWidth: 1,
                        titleColor: colors.text,
                        bodyColor: colors.text,
                        displayColors: false,
                        callbacks: {
                            title: function(context) {
                                const idx = context[0].dataIndex;
                                const pDate = pointDates[idx];
                                if (!pDate) return '';
                                const d = pDate.split('-');
                                if (mode === 'month') {
                                    return new Date(parseInt(d[0], 10), parseInt(d[1], 10) - 1, 1)
                                        .toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
                                }
                                if (mode === 'year') {
                                    return d[0];
                                }
                                return new Date(parseInt(d[0], 10), parseInt(d[1], 10) - 1, parseInt(d[2], 10))
                                    .toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
                            },
                            label: function(context) {
                                return ' ' + fullMoney(context.raw);
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            display: true,
                            autoSkip: true,
                            maxTicksLimit: narrow ? 6 : 12,
                            maxRotation: 0,
                            minRotation: 0,
                            font: { size: narrow ? 10 : 11 },
                            color: colors.text
                        }
                    },
                    y: {
                        display: true,
                        beginAtZero: false,
                        min: yMin,
                        max: yMax,
                        grid: { color: 'rgba(127,127,127,0.15)', drawTicks: false },
                        border: { display: false },
                        ticks: {
                            color: colors.muted,
                            font: { size: narrow ? 9 : 10 },
                            maxTicksLimit: 5,
                            callback: function(value) { return compactMoney(value); }
                        }
                    }
                }
            },
            plugins: [monthBands, monthDividers]
        });

        document.querySelectorAll('.chart-filter-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.filter === String(daysFilter)) btn.classList.add('active');
        });
    };

    const originalRenderStats = window.renderStats;
    window.renderStats = function() {
        if (originalRenderStats) originalRenderStats();

        setTimeout(() => {
            const statsPage = document.getElementById('page-stats');
            if (!statsPage) return;

            if (document.getElementById('capitalChartContainer')) {
                window.renderCapitalChart(currentFilter);
                return;
            }

            const chartHtml = `
                <div class="card" id="capitalChartContainer" style="margin-top: 16px;">
                    <div style="font-weight: 700; margin-bottom: 12px;">Динамика капитала</div>
                    <div class="chart-container" style="height: clamp(260px, 42vh, 320px); position: relative;">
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

            const widgets = Array.from(statsPage.querySelectorAll('.fullwidth-widget'));
            const targetWidget = widgets.find(w => w.textContent.includes('Итог за период'));

            if (targetWidget) {
                targetWidget.insertAdjacentHTML('beforebegin', chartHtml);
            } else {
                statsPage.insertAdjacentHTML('afterbegin', chartHtml);
            }

            window.renderCapitalChart(currentFilter);
        }, 100);
    };
})();
