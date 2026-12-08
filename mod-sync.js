// ==========================================
// МОДУЛЬ СИНХРОНИЗАЦИИ (mod-sync.js) v4 (Manual + Delete Log)
// ==========================================
(function() {
    console.log("✅ Модуль синхронизации (mod-sync.js) v4 загружен");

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

    setTimeout(() => { 
        if (localStorage.getItem('financeApp_isReset') === 'true') { 
            const banner = document.createElement('div'); 
            banner.id = 'restoreBanner'; 
            banner.innerHTML = `<span>Данные очищены. Восстановить из облака?</span><button onclick="window.syncSmart(true)">Восстановить</button>`; 
            const main = document.querySelector('main'); 
            if (main) main.prepend(banner); 
        } 
    }, 1000);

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
            if (typeof window.triggerBackgroundUpload === 'function') window.triggerBackgroundUpload();
        }

        if (originalSave) originalSave.call(this, isUserAction);
        if (typeof applyBadgeStyle === 'function') applyBadgeStyle();
    };

    setTimeout(() => { if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge(); }, 500);

    window.syncSmart = async function(isManual = true) {
        if (typeof S === 'undefined') return;
        const token = S.settings.yandexToken;
        if (!token) { if (isManual && typeof toast === 'function') toast('Укажите токен в Безопасности'); return; }

        const PROXY = 'https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm';
        if (isManual && typeof toast === 'function') toast('⏳ Синхронизация...');

        const syncBtn = document.getElementById('syncBtn');
        if (syncBtn) syncBtn.style.pointerEvents = 'none'; 

        try {
            const metaRes = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'yandex_meta', token: token, fileName: 'FinanceApp/sync/main-backup.json' }) });
            
            if (metaRes.status === 404) {
                await uploadToCloud(token);
                if (isManual && typeof toast === 'function') toast('✅ Данные отправлены в облако');
                return;
            }

            const metaData = await metaRes.json();
            
            const downRes = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'yandex_download', token: token, fileName: 'FinanceApp/sync/main-backup.json' }) });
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

    async function uploadToCloud(token) {
        if (typeof S === 'undefined') return;
        const isLocalEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0);
        if (isLocalEmpty) throw new Error('Попытка загрузить пустую базу заблокирована');

        const PROXY = 'https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm';
        
        const cloudS = JSON.parse(JSON.stringify(S));
        const localSettings = ['theme', 'badgeStyle', 'pinCode', 'yandexToken', 'tInvestToken', 'appTitle'];
        localSettings.forEach(k => delete cloudS.settings[k]);

        const res = await fetch(PROXY, { 
            method: 'POST', headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ action: 'yandex_upload', token: token, fileName: 'FinanceApp/sync/main-backup.json', fileContent: JSON.stringify(cloudS, null, 2) }) 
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
        
        if (cloudData.snapshots) {
            const snapMap = new Map();
            (S.snapshots || []).forEach(s => snapMap.set(s.date, s));
            cloudData.snapshots.forEach(s => {
                const existing = snapMap.get(s.date);
                if (!existing || s.total > existing.total) {
                    snapMap.set(s.date, s);
                }
            });
            S.snapshots = Array.from(snapMap.values()).sort((a,b) => a.date.localeCompare(b.date));
        }

        S.settings = { ...cloudData.settings, ...localVisualSettings };
        S.meta = { deletedIds: allDeleted, _updatedAt: Date.now() };
    }

    function sendBeaconUpload() {
        if (typeof S === 'undefined') return;
        const token = S.settings.yandexToken;
        if (!token) return;
        
        // Отправляем только если есть локальные изменения, которые еще не улетели
        const lastSync = parseInt(localStorage.getItem('financeApp_lastSync') || '0');
        const localChange = parseInt(localStorage.getItem('financeApp_localChange') || '0');
        if (localChange <= lastSync) return;

        const isLocalEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0);
        if (isLocalEmpty) return; 

        const cloudS = JSON.parse(JSON.stringify(S));
        const localSettings = ['theme', 'badgeStyle', 'pinCode', 'yandexToken', 'tInvestToken', 'appTitle'];
        localSettings.forEach(k => delete cloudS.settings[k]);

        const payload = JSON.stringify({ action: 'yandex_upload', token: token, fileName: 'FinanceApp/sync/main-backup.json', fileContent: JSON.stringify(cloudS) });
        const blob = new Blob([payload], { type: 'text/plain' });
        
        // sendBeacon не дает гарантий доставки, но это лучший способ для PWA при закрытии
        navigator.sendBeacon('https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm', blob);
        
        // Оптимистично обновляем lastSync, чтобы не спамить отправку при каждом сворачивании
        localStorage.setItem('financeApp_lastSync', Date.now());
    }

    window.addEventListener('pagehide', sendBeaconUpload);
    document.addEventListener('visibilitychange', () => { 
        if (document.visibilityState === 'hidden') {
            sendBeaconUpload();
        }
    });

    let bgUploadTimeout;
    window.triggerBackgroundUpload = function() {
        clearTimeout(bgUploadTimeout);
        bgUploadTimeout = setTimeout(async () => {
            if (typeof S === 'undefined') return;
            const token = S.settings.yandexToken;
            if (!token) return;
            
            const isLocalEmpty = (!S.accounts || S.accounts.length === 0) && (!S.transactions || S.transactions.length === 0);
            if (isLocalEmpty) return;
            
            // Тихо отправляем в облако (без уведомлений и спиннеров)
            try {
                const PROXY = 'https://functions.yandexcloud.net/d4ef6t7rvpthq7cihjtm';
                const cloudS = JSON.parse(JSON.stringify(S));
                const localSettings = ['theme', 'badgeStyle', 'pinCode', 'yandexToken', 'tInvestToken', 'appTitle'];
                localSettings.forEach(k => delete cloudS.settings[k]);

                const res = await fetch(PROXY, { 
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, 
                    body: JSON.stringify({ action: 'yandex_upload', token: token, fileName: 'FinanceApp/sync/main-backup.json', fileContent: JSON.stringify(cloudS, null, 2) }) 
                });
                
                if (res.ok) {
                    localStorage.setItem('financeApp_lastSync', Date.now());
                    localStorage.setItem('financeApp_localChange', Date.now());
                    if (typeof window.updateSyncBadge === 'function') window.updateSyncBadge();
                    console.log('✅ Фоновый авто-аплоад успешен');
                }
            } catch (e) {
                console.warn('Фоновый авто-аплоад не удался (возможно нет сети):', e);
            }
        }, 1500); // Ждем 1.5 секунды после последнего изменения
    }