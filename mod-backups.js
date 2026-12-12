// ==========================================
// МОДУЛЬ ТОЧЕК ВОССТАНОВЛЕНИЯ (mod-backups.js) v7
// ==========================================
(function() {
    if (typeof S !== 'undefined') {
        if (!S.settings.backupPoints) S.settings.backupPoints = [];
        if (!S.meta) S.meta = { deletedIds: [] };
        if (!S.meta.deletedBackupPoints) S.meta.deletedBackupPoints = [];
    }

    const PROXY = 'https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm';

    // 1. Функция создания точки (глобальная)
    window.createBackupPoint = async function(isManual) {
        const token = S.settings.yandexToken;
        if (!token) { if (isManual) toast('❌ Укажите токен в настройках'); return; }

        const now = new Date();
        const todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        
        // ПРОВЕРКА ЛИМИТОВ
        if (isManual) {
            const manualCount = S.settings.backupPoints.filter(p => p.date === todayStr && p.type === 'manual').length;
            if (manualCount >= 3) {
                toast('❌ Лимит ручных точек на сегодня (3)');
                return;
            }
        } else {
            const hasAutoToday = S.settings.backupPoints.some(p => p.date === todayStr && p.type === 'auto');
            if (hasAutoToday) return;
        }

        const timeStr = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const timeForFile = now.toTimeString().slice(0, 5).replace(':', '-');
        const typePrefix = isManual ? 'man' : 'auto';
        const fileName = `FinanceApp/${isManual ? 'manual' : 'auto'}/backup-${typePrefix}-${todayStr}_${timeForFile}.json`;

        const isEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0);
        if (isEmpty) { if (isManual) toast('Отправка пустых данных заблокирована'); return; }

        try {
            if (isManual) toast('⏳ Создание точки...');
            
            const cloudS = JSON.parse(JSON.stringify(S));
            const localSettings = ['theme', 'badgeStyle', 'pinCode', 'yandexToken', 'tInvestToken', 'appTitle'];
            localSettings.forEach(k => delete cloudS.settings[k]);

            const res = await fetch(PROXY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'yandex_upload',
                    token: token,
                    fileContent: JSON.stringify(cloudS, null, 2),
                    fileName: fileName
                })
            });

            if (!res.ok) throw new Error('Ошибка облака');

            const custom = window.getCustomCapital();
            const newPoint = { 
                date: todayStr, 
                time: timeStr,
                timestamp: now.getTime(),
                type: isManual ? 'manual' : 'auto',
                fileName: fileName, 
                balance: custom.net,
                debt: custom.debt 
            };
            
            if (!S.meta) S.meta = { deletedIds: [] };
            if (!S.meta.deletedBackupPoints) S.meta.deletedBackupPoints = [];
            S.meta.deletedBackupPoints = S.meta.deletedBackupPoints.filter(f => f !== fileName);
            S.settings.backupPoints.push(newPoint);

            S.settings.backupPoints.sort((a, b) => b.timestamp - a.timestamp);
            if (S.settings.backupPoints.length > 7) {
                S.settings.backupPoints = S.settings.backupPoints.slice(0, 365);
            }
            
            save(false);
            if (isManual) {
                toast('✅ Точка создана');
                window.openRestorePointsModal(); // Обновляем модалку, если она открыта
            }
        } catch (e) {
            console.error(e);
            if (isManual) toast('❌ Ошибка создания точки');
        }
    };

    // 2. Автоматическая проверка (после 6:00 утра)
    setTimeout(() => {
        const now = new Date();
        if (now.getHours() >= 6) {
            window.createBackupPoint(false);
        }
    }, 5000);

    // 3. Окно со списком точек
    window.openRestorePointsModal = function() {
        const points = S.settings.backupPoints || [];
        let html = `<div class="modal-header"><h2>Точки восстановления</h2><button class="btn-icon" onclick="closeModal()">✕</button></div>`;
        
        // НОВАЯ КНОПКА ВВЕРХУ
        html += `<button class="btn-primary btn-block" style="margin-bottom: 20px;" onclick="window.createBackupPoint(true)">📸 Создать точку сейчас</button>`;
        
        if (points.length === 0) {
            html += `<div class="empty">У вас пока нет сохраненных точек.</div>`;
        } else {
            html += `<div style="font-size:12px; color:var(--muted); margin-bottom:16px;">Выберите дату и время для отката. (Хранится 7 последних)</div>`;
            points.forEach(p => {
                const d = new Date(p.date);
                const dateStr = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
                const timeHtml = p.time ? `, <span style="color:var(--accent); font-weight:700;">${p.time}</span>` : '';
                
                const isAuto = p.type === 'auto';
                const badgeText = isAuto ? 'Авто' : 'Ручная';
                const badgeColor = isAuto ? 'var(--accent)' : 'var(--green)';
                const badgeBg = isAuto ? 'rgba(99,102,241,0.1)' : 'rgba(16,185,129,0.1)';
                
                const debtHtml = (p.debt !== undefined) ? ` | Кредиты: <span style="color:var(--red); font-weight:700;">${fmt(p.debt)}</span>` : '';

                html += `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:var(--card2); border-radius:12px; margin-bottom:8px; border:1px solid var(--border);">
                        <div>
                            <div style="display:flex; align-items:center; gap:8px;">
                                <span style="font-weight:600; font-size:14px;">${dateStr}${timeHtml}</span>
                                <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:${badgeBg}; color:${badgeColor}; font-weight:700;">${badgeText}</span>
                            </div>
                            <div style="font-size:12px; color:var(--muted); margin-top:4px;">Капитал: ${fmt(p.balance)}${debtHtml}</div>
                        </div>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-icon" style="color:var(--red); background:rgba(239,68,68,0.1); padding:6px; border-radius:8px;" onclick="window.deleteBackupPoint('${p.fileName}')" title="Удалить точку">🗑</button>
                            <button class="btn-secondary btn-small" onclick="window.restoreFromPoint('${p.fileName}')">Откат</button>
                        </div>
                    </div>
                `;
            });
        }
        openModal(html);
    };

    // 4. Логика удаления
    window.deleteBackupPoint = function(fileName) {
        if (!confirm('Удалить эту точку из списка восстановления?\n(Файл останется в облаке, но здесь его больше не будет)')) return;
        if (!S.meta) S.meta = { deletedIds: [] };
        if (!S.meta.deletedBackupPoints) S.meta.deletedBackupPoints = [];
        if (!S.meta.deletedBackupPoints.includes(fileName)) S.meta.deletedBackupPoints.push(fileName);
        S.settings.backupPoints = S.settings.backupPoints.filter(p => p.fileName !== fileName);
        save(false);
        window.openRestorePointsModal();
        toast('Точка удалена');
    };

    // 5. Логика восстановления
    window.restoreFromPoint = async function(fileName) {
        const localDeletedPoints = (S.meta && S.meta.deletedBackupPoints) ? S.meta.deletedBackupPoints.slice() : [];
        if (!confirm('Вы уверены? Текущие данные будут заменены версией из этой точки.')) return;
        
        const token = S.settings.yandexToken;
        if (!token) { toast('❌ Укажите токен'); return; }

        try {
            toast('⏳ Скачивание...');
            const res = await fetch(PROXY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'yandex_download', token: token, fileName: fileName })
            });
            
            if (!res.ok) throw new Error('Ошибка скачивания');
            const text = await res.text();
            const data = JSON.parse(text);

            const localVisual = {
                theme: S.settings.theme,
                badgeStyle: S.settings.badgeStyle,
                pinCode: S.settings.pinCode,
                yandexToken: token,
                tInvestToken: S.settings.tInvestToken,
                appTitle: S.settings.appTitle,
                graceYellowDays: S.settings.graceYellowDays,
                graceRedDays: S.settings.graceRedDays,
                graceGlowIntensity: S.settings.graceGlowIntensity,
                backupPoints: S.settings.backupPoints
            };

            S = Object.assign(defaultState(), data);
            if (!S.meta) S.meta = { deletedIds: [] };
            S.meta.deletedBackupPoints = localDeletedPoints;
            S.settings = { ...S.settings, ...localVisual };

            save(false);
            location.reload();
        } catch(e) {
            console.error(e);
            toast('❌ Ошибка восстановления');
        }
    };

    // 6. Создание текстового файла-инструкции в облаке
    window.createCloudReadme = async function() {
        const token = S.settings.yandexToken;
        if (!token) return;
        
        const readmeText = `
========================================
🏦 ФИНАНСОВОЕ ПРИЛОЖЕНИЕ - ОБЛАЧНОЕ ХРАНИЛИЩЕ
========================================

Эта папка создана автоматически для хранения ваших финансовых данных.

📂 СТРУКТУРА ПАПОК:

1. /sync/
   Здесь лежит файл main-backup.json.
   Это ваш ГЛАВНЫЙ файл. Именно с ним работает кнопка «Синхронизация» (зеленая круглая стрелочка вверху приложения).
   Если вы вносите изменения, они сохраняются сюда. Не удаляйте этот файл, иначе приложение потеряет все ваши текущие данные.

2. /auto/
   Здесь лежат ежедневные автоматические точки восстановления (backup-auto-...).
   Создаются один раз в день. Позволяют откатиться на состояние на утро.

3. /manual/
   Здесь лежат ваши ручные точки восстановления (backup-man-...).
   Создаются, когда вы нажимаете «Создать точку сейчас» в меню приложения (лимит 3 в день).

⚠️ ВАЖНО:
- В корне вашего Яндекс.Диска остался старый файл finance-backup.json. Он больше не используется приложением (это архив). Можете удалить его вручную.
- Если приложение перестало синхронизироваться, проверьте, на месте ли файл /sync/main-backup.json и не истек ли срок действия токена.
        `.trim();

        try {
            const checkRes = await fetch(PROXY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'yandex_meta', token: token, fileName: 'FinanceApp/README.txt' })
            });
            
            if (checkRes.status === 404) {
                await fetch(PROXY, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'yandex_upload',
                        token: token,
                        fileName: 'FinanceApp/README.txt',
                        fileContent: readmeText
                    })
                });
                console.log('✅ Инструкция README.txt загружена в облако');
            }
        } catch(e) {
            console.warn('Не удалось создать README.txt в облаке', e);
        }
    };

    setTimeout(() => { if (typeof window.createCloudReadme === 'function') window.createCloudReadme(); }, 3000);
})();
