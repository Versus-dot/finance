// ==========================================
// МОДУЛЬ СИНХРОНИЗАЦИИ (mod-sync.js) v8 (FinanceApp paths)
// ==========================================
(function() {
    console.log("✅ Модуль синхронизации (mod-sync.js) v8 загружен");

    const originalFetch = window.fetch;
    window.fetch = function(url, options) {
        if (typeof url === 'string' && url.includes('cloud-api.yandex.net')) {
            return Promise.resolve(new Response(JSON.stringify({ message: "Not Found" }), {
                status: 404, headers: { 'Content-Type': 'application/json' }
            }));
        }
        return originalFetch.apply(this, arguments);
    };

    window.checkDailyBackup = async function() {};
    window.queueSmartSync = function() {}; 
    window.performSmartSync = function() {};
    window.checkCloudSync = function() {};
    window.silentAutoSave = function() {};

    const PROXY = 'https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm';
    const SYNC_FILE_PATH = 'FinanceApp/sync/main-backup.json';

    const originalBackup = window.backupToYandexDisk; 
    window.backupToYandexDisk = async function(silent = false) { 
        if (typeof S !== 'undefined') { 
            const isEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0); 
            const isReset = localStorage.getItem('financeApp_isReset') === 'true'; 
            if (isEmpty && isReset) { 
                if (!silent && typeof toast === 'function') toast('Отправка пустых данных заблокирована'); 
                return; 
            } 
        } 
        if (typeof window.syncSmart === 'function') {
            await window.syncSmart(true);
        }
    };

    if (!window._prevState && typeof S !== 'undefined') {
        window._prevState = JSON.parse(JSON.stringify(S));
    }

    window.updateSyncBadge = function() {
        const syncBtn = document.getElementById('syncBtn');
        if (!syncBtn) return;
        const lastSync = parseInt(localStorage.getItem('financeApp_lastSync') || '0');
        const localChange = parseInt(localStorage.getItem('financeApp_localChange') || '0');
        
        if (localChange > lastSync) {
            syncBtn.style.color = 'var(--yellow)'; 
            syncBtn.title = "Есть локальные изменения. Нажмите для синхронизации.";
        } else {
            syncBtn.style.color = 'var(--text)';
            syncBtn.title = "Все данные сохранены";
        }
    };

    const originalSave = window.save;
    window.save = function(isUserAction = true) {
        if (isUserAction && typeof S !== 'undefined' && window._prevState) {
            ['accounts', 'transactions', 'banks', 'categories', 'budgets', 'debts', 'goals'].forEach(key => {
                if (!S[key] || !window._prevState[key]) return;
                S[key].forEach(newItem => {
                    const oldItem = window._prevState[key].find(x => x.id === newItem.id);
                    if (!oldItem) {
                        newItem._updatedAt = Date.now();
                    } else {
                        const cleanNew = { ...newItem }; delete cleanNew._updatedAt;
                        const cleanOld = { ...oldItem }; delete cleanOld._updatedAt;
                        if (JSON.stringify(cleanNew) !== JSON.stringify(cleanOld)) {
                            newItem._updatedAt = Date.now();
                        }
                    }
                });
            });
            window._prevState = JSON.parse(JSON.stringify(S));
            localStorage.setItem('financeApp_localChange', Date.now()); 
            if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge();
        }

        if (originalSave) originalSave.call(this, isUserAction);
        if (typeof applyBadgeStyle === 'function') applyBadgeStyle();
    };

    setTimeout(() => { if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge(); }, 500);

    window.syncSmart = async function(isManual = true) {
        if (typeof S === 'undefined') return;
        const token = S.settings.yandexToken;
        if (!token) { if (isManual && typeof toast === 'function') toast('Укажите токен в Безопасности'); return; }

        if (isManual && typeof toast === 'function') toast('⏳ Синхронизация...');

        const syncBtn = document.getElementById('syncBtn');
        if (syncBtn) syncBtn.style.pointerEvents = 'none'; 

        try {
            const metaRes = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'yandex_meta', token: token, fileName: SYNC_FILE_PATH }) });
            
            if (metaRes.status === 404) {
                await uploadToCloud(token);
                if (isManual && typeof toast === 'function') toast('✅ Данные отправлены в облако');
                return;
            }

            const metaData = await metaRes.json();
            
            const downRes = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'yandex_download', token: token, fileName: SYNC_FILE_PATH }) });
            if (!downRes.ok) throw new Error('Ошибка скачивания');
            const cloudText = await downRes.text();
            let cloudData;
            try { cloudData = JSON.parse(cloudText); } catch(e) { throw new Error('Битый файл в облаке'); }

            mergeData(cloudData);
            
            if (typeof S !== 'undefined') {
                window._prevState = JSON.parse(JSON.stringify(S));
            }

            await uploadToCloud(token);

            if (typeof save === 'function') save(false); 
            if (typeof renderAll === 'function') renderAll();
            if (isManual && typeof toast === 'function') toast('✅ Синхронизация завершена');

        } catch (e) {
            console.error('Sync error:', e);
            if (isManual && typeof toast === 'function') toast('❌ Ошибка синхронизации: ' + e.message);
        } finally {
            if (syncBtn) syncBtn.style.pointerEvents = 'auto'; 
            if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge();
        }
    };

    window.restoreFromCloud = async function() {
        if (typeof S === 'undefined') return;
        const token = S.settings.yandexToken;
        if (!token) { if (typeof toast === 'function') toast('❌ Укажите токен в Безопасности'); return; }

        if (!confirm('Заменить текущие данные данными из облака?\n\nВсе локальные изменения будут потеряны. Настройки оформления, токен и список точек восстановления сохранятся.')) return;

        if (typeof toast === 'function') toast('⏳ Загрузка из облака...');
        try {
            const res = await fetch(PROXY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'yandex_download', token: token, fileName: SYNC_FILE_PATH })
            });

            if (res.status === 404) { if (typeof toast === 'function') toast('❌ В облаке нет данных'); return; }
            if (!res.ok) throw new Error('Ошибка скачивания');

            const text = await res.text();
            let data;
            try { data = JSON.parse(text); } catch (e) { throw new Error('Битый файл в облаке'); }

            const localVisual = {
                theme: S.settings.theme,
                badgeStyle: S.settings.badgeStyle,
                pinCode: S.settings.pinCode,
                yandexToken: token,
                tInvestToken: S.settings.tInvestToken,
                appTitle: S.settings.appTitle,
                backupPoints: S.settings.backupPoints
            };
            const localDeletedPoints = (S.meta && S.meta.deletedBackupPoints) ? S.meta.deletedBackupPoints.slice() : [];

            S = Object.assign(defaultState(), data);
            S.settings = { ...S.settings, ...localVisual };
            if (!S.meta) S.meta = { deletedIds: [] };
            if (!S.meta.deletedIds) S.meta.deletedIds = [];
            if (!S.meta.deletedSnapshotDates) S.meta.deletedSnapshotDates = [];
            S.meta.deletedBackupPoints = localDeletedPoints;
            if (typeof window.refreshTodaySnapshot === 'function') window.refreshTodaySnapshot();

            if (typeof save === 'function') save(false);
            if (typeof applySettings === 'function') applySettings();
            if (typeof renderAll === 'function') renderAll();
            if (typeof closeModal === 'function') closeModal();

            window._prevState = JSON.parse(JSON.stringify(S));
            localStorage.setItem('financeApp_lastSync', Date.now());
            localStorage.setItem('financeApp_localChange', Date.now());
            if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge();

            if (typeof toast === 'function') toast('✅ Данные восстановлены из облака');
        } catch (e) {
            console.error('Restore from cloud error:', e);
            if (typeof toast === 'function') toast('❌ Ошибка восстановления: ' + e.message);
        }
    };

    async function uploadToCloud(token) {
        if (typeof S === 'undefined') return;
        const isLocalEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0);
        if (isLocalEmpty) throw new Error('Попытка загрузить пустую базу заблокирована');
        if (typeof window.refreshTodaySnapshot === 'function') window.refreshTodaySnapshot();

        const cloudS = JSON.parse(JSON.stringify(S));
        const localSettings = ['theme', 'badgeStyle', 'pinCode', 'yandexToken', 'tInvestToken', 'appTitle'];
        localSettings.forEach(k => delete cloudS.settings[k]);

        const res = await fetch(PROXY, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ action: 'yandex_upload', token: token, fileName: SYNC_FILE_PATH, fileContent: JSON.stringify(cloudS, null, 2) }) 
        });
        
        if (res.ok) {
            localStorage.setItem('financeApp_lastSync', Date.now());
            localStorage.setItem('financeApp_localChange', Date.now()); 
        } else {
            throw new Error('Ошибка загрузки');
        }
    }

    function mergeData(cloudData) {
        if (typeof S === 'undefined') return;

        const localVisualSettings = {
            theme: S.settings.theme,
            badgeStyle: S.settings.badgeStyle,
            pinCode: S.settings.pinCode,
            yandexToken: S.settings.yandexToken,
            tInvestToken: S.settings.tInvestToken,
            appTitle: S.settings.appTitle
        };

        if (!S.meta) S.meta = { deletedIds: [] };
        if (!cloudData.meta) cloudData.meta = { deletedIds: [] };

        const allDeleted = [...new Set([...S.meta.deletedIds, ...cloudData.meta.deletedIds])];

        const localPoints = (S.settings && S.settings.backupPoints) || [];
        const cloudPoints = (cloudData.settings && cloudData.settings.backupPoints) || [];
        const localDeletedPoints = (S.meta && S.meta.deletedBackupPoints) || [];
        const cloudDeletedPoints = (cloudData.meta && cloudData.meta.deletedBackupPoints) || [];
        const allDeletedPoints = [...new Set([...localDeletedPoints, ...cloudDeletedPoints])];

        const pointKey = p => p.fileName || (p.date + '|' + p.type + '|' + (p.timestamp || ''));
        const pointsMap = new Map();
        localPoints.forEach(p => {
            if (allDeletedPoints.includes(p.fileName)) return;
            pointsMap.set(pointKey(p), p);
        });
        cloudPoints.forEach(p => {
            if (allDeletedPoints.includes(p.fileName)) return;
            const k = pointKey(p);
            const existing = pointsMap.get(k);
            if (!existing || (p.timestamp || 0) > (existing.timestamp || 0)) pointsMap.set(k, p);
        });
        const mergedPoints = Array.from(pointsMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        const mergeArray = (localArr, cloudArr) => {
            if (!localArr) localArr = [];
            if (!cloudArr) cloudArr = [];
            const map = new Map();
            localArr.forEach(item => { if(!allDeleted.includes(item.id)) map.set(item.id, item); });
            cloudArr.forEach(cItem => {
                if(allDeleted.includes(cItem.id)) return; 
                const lItem = map.get(cItem.id);
                if (!lItem) {
                    map.set(cItem.id, cItem);
                } else {
                    const lTime = lItem._updatedAt || 0;
                    const cTime = cItem._updatedAt || 0;
                    if (cTime > lTime) map.set(cItem.id, cItem); 
                }
            });
            return Array.from(map.values());
        };

        S.accounts = mergeArray(S.accounts, cloudData.accounts);
        S.transactions = mergeArray(S.transactions, cloudData.transactions);
        S.banks = mergeArray(S.banks, cloudData.banks);
        S.categories = mergeArray(S.categories, cloudData.categories);
        S.budgets = mergeArray(S.budgets, cloudData.budgets);
        S.debts = mergeArray(S.debts, cloudData.debts);
        S.counterparties = mergeArray(S.counterparties, cloudData.counterparties);
        S.goals = mergeArray(S.goals, cloudData.goals);
        
        const localSnaps = S.snapshots || [];
        const cloudSnaps = cloudData.snapshots || [];
        const localDeletedSnaps = (S.meta && S.meta.deletedSnapshotDates) || [];
        const cloudDeletedSnaps = (cloudData.meta && cloudData.meta.deletedSnapshotDates) || [];
        const allDeletedSnaps = [...new Set([...localDeletedSnaps, ...cloudDeletedSnaps])];
        const snapMap = new Map();
        localSnaps.forEach(s => { if (!allDeletedSnaps.includes(s.date)) snapMap.set(s.date, s); });
        cloudSnaps.forEach(s => {
            if (allDeletedSnaps.includes(s.date)) return;
            const existing = snapMap.get(s.date);
            if (!existing) { snapMap.set(s.date, s); return; }
            const localTime = Number(existing._updatedAt) || 0;
            const cloudTime = Number(s._updatedAt) || 0;
            if (cloudTime > localTime) snapMap.set(s.date, s);
        });
        S.snapshots = Array.from(snapMap.values()).sort((a, b) => a.date.localeCompare(b.date));

        S.settings = { ...cloudData.settings, ...localVisualSettings };
        S.settings.backupPoints = mergedPoints;
        S.meta = { deletedIds: allDeleted, deletedBackupPoints: allDeletedPoints, deletedSnapshotDates: allDeletedSnaps, _updatedAt: Date.now() };
        if (typeof window.refreshTodaySnapshot === 'function') window.refreshTodaySnapshot();
    }
})();
