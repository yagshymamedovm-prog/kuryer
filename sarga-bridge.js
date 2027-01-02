// Sarga Release Pack (2026-12-30)
/* =====================================================================
 * SARGA REALTIME BRIDGE v3 (sarga-bridge.js)
 * Tüm portallara (Müşteri, Dükkan, Kurye, Süper Admin) eklenir:
 * <script src="./sarga-bridge.js"></script>
 * ===================================================================== */
(function () {
  'use strict';

  const BRIDGE_VERSION = '3.4';
  const SUPABASE_URL = 'https://zkypuqmwovjuuplirzig.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_Rhlt7E7dYumty3PpE6Sp6Q_AzkHOp-l';

  const CACHE_KEY = 'sarga_bridge_cfg_cache_v3';
  const DISMISS_KEY = 'sarga_bridge_dismissed_v3';
  const FU_SEEN_KEY = 'sarga_fu_seen_v3';

  const KEY_MAP = {
    sarga_hq_flags_v4: 'flags',
    sarga_hq_legal_v4: 'legal',
    sarga_hq_closed_zones_v4: 'closed_zones',
    sarga_hq_cms_v4: 'cms',
    sarga_hq_pricing_v4: 'pricing',
    sarga_hq_flash_sched_v4: 'flash_sched',
    sarga_hq_cross_sell_v4: 'cross_sell',
    sarga_hq_couriers_v4: 'couriers_cfg',
    sarga_hq_maintenance_v4: 'maintenance',
    sarga_hq_direct_notice_v4: 'direct_notice',
    sarga_hq_store_status_v4: 'store_status',
    sarga_hq_guard_cfg_v5: 'guard_cfg',
    sarga_hq_fin_cfg_v5: 'fin_cfg',
    sarga_hq_mkt_growth_v5: 'mkt_growth',
    sarga_hq_cat_tree_v5: 'cat_tree',
    sarga_hq_synonyms_v5: 'synonyms',
    sarga_hq_diet_tags_v5: 'diet_tags',
    sarga_hq_i18n_prod_v5: 'prod_translations',
    sarga_hq_districts_v7: 'districts_cfg',
    sarga_hq_search_pins_v7: 'search_pins',
    sarga_hq_remote_cmd_v7: 'remote_cmd',
    sarga_hq_cms_pro_v8: 'cms_pro',
    sarga_hq_veh_rules_v8: 'vehicle_rules',
    sarga_hq_sanctions_v8: 'graduated_sanctions',
    sarga_hq_opt_pool_v8: 'ops_options',
    sarga_hq_pin_spots_v8: 'pin_blacklist',
    sarga_hq_sms_esc_v8: 'sms_escalation',
    sarga_hq_incidents_v8: 'incident_log',
    sarga_hq_live_chats_v5: 'live_chats',
    sarga_hq_chat_cfg_v5: 'chat_cfg',
    sarga_hq_comm_approvals_v5: 'comm_approvals',
    sarga_hq_promo_pol_v5: 'promo_policy',
    sarga_hq_cp_meta_v5: 'coupon_meta',
    sarga_hq_pc_meta_v5: 'plat_camp_meta',
    sarga_hq_st_cr_app_v5: 'store_courier_approvals',
    sarga_hq_paused_cities_v5: 'paused_cities',
    sarga_hq_ab_rec_v5: 'abandoned_recovery',
    sarga_hq_dispatch_cfg_v5: 'dispatch_cfg',
    sarga_hq_cr_meta_v5: 'courier_meta',
    sarga_hq_stores_meta_v4: 'stores_meta',
    sarga_hq_holidays_v4: 'holidays',
    sarga_hq_sms_v4: 'sms_tpl',
    sarga_hq_sec_cfg_v5: 'sec_cfg',
    sarga_hq_auto_rules_v6: 'auto_rules',
    sarga_hq_changelog_v6: 'changelog',
    sarga_hq_cash_handovers_v5: 'courier_cash_handovers',
    sarga_hq_handover_codes_v5: 'courier_handover_codes',
    sarga_hq_shift_zeros_v5: 'courier_shift_zeros',
    sm_kurye_bldg_notes_v5: 'building_notes'
  };

  function detectPortal() {
    const meta = document.querySelector('meta[name="sarga-portal"]');
    const mv = meta && meta.getAttribute('content') ? meta.getAttribute('content').trim().toLowerCase() : '';
    if (['admin', 'store', 'courier', 'customer'].includes(mv)) return mv;
    const raw = ((location.pathname || '') + ' ' + (document.title || '')).toLowerCase();
    if (/admin|\bhq\b|superadmin|yönetim merkezi/.test(raw)) return 'admin';
    if (/kurye|kurýer|courier/.test(raw)) return 'courier';
    if (/dukan|dükkan|işletme|isletme|\bpanel\b|\bstore\b/.test(raw)) return 'store';
    return 'customer';
  }

  const PORTAL = detectPortal();

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function simpleHash(str) {
    const s = String(str || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function loadJson(k, fallback) {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(k, val) {
    try {
      localStorage.setItem(k, JSON.stringify(val));
    } catch {}
  }

  function getStoreSession() {
    const ses = loadJson('sm_partner_session', null);
    if (ses && ses.storeId) {
      return {
        storeId: String(ses.storeId),
        name: String(ses.name || ses.storeId),
        email: String(ses.email || ''),
        role: String(ses.serverRole || 'Eýe')
      };
    }
    const legacySid = localStorage.getItem('sm_active_store_id') || localStorage.getItem('dukan_store_id') || '';
    if (legacySid) return { storeId: legacySid, name: legacySid, email: '', role: 'Eýe' };
    return null;
  }

  function getNetInfo() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    return {
      online: navigator.onLine !== false,
      effectiveType: c && c.effectiveType ? String(c.effectiveType) : '',
      downlink: c && typeof c.downlink === 'number' ? c.downlink : null,
      rtt: c && typeof c.rtt === 'number' ? c.rtt : null,
      saveData: !!(c && c.saveData)
    };
  }

  function getPanelVersion() {
    const meta = document.querySelector('meta[name="sarga-version"]');
    return (meta && meta.getAttribute('content')) || window.SARGA_PANEL_VERSION || ('bridge-' + BRIDGE_VERSION);
  }

  function safeRun(promiseLike) {
    return Promise.resolve(promiseLike).catch(() => null);
  }

  // ===== 3-LAYER DISMISSAL & ACCEPTANCE PERSISTENCE (LOCALSTORAGE + 365-DAY COOKIE + SUPABASE) =====
  const PORTAL_DISMISS_KEY = DISMISS_KEY + '_' + PORTAL;
  const COOKIE_ACK_NAME = 'sarga_ack_' + PORTAL;

  function readCookieMap() {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + COOKIE_ACK_NAME + '=([^;]*)'));
      if (!m || !m[1]) return {};
      const parsed = JSON.parse(decodeURIComponent(m[1]));
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeCookieMap(map) {
    try {
      const entries = Object.entries(map || {}).slice(-24);
      const compact = Object.fromEntries(entries);
      const enc = encodeURIComponent(JSON.stringify(compact));
      if (enc.length < 3600) {
        document.cookie = COOKIE_ACK_NAME + '=' + enc + '; path=/; max-age=31536000; SameSite=Lax';
      }
    } catch {}
  }

  function readAllDismissed() {
    const legacy = loadJson(DISMISS_KEY, {});
    const scoped = loadJson(PORTAL_DISMISS_KEY, {});
    const cMap = readCookieMap();
    return { ...legacy, ...scoped, ...cMap };
  }

  let dismissedMap = readAllDismissed();

  function isDismissed(id, token) {
    if (!id || !token) return false;
    const fresh = readAllDismissed();
    dismissedMap = { ...dismissedMap, ...fresh };
    const want = String(token).trim();
    const saved = dismissedMap[id];
    if (Array.isArray(saved)) return saved.includes(want);
    return String(saved || '').trim() === want;
  }

  function markDismissed(id, token) {
    if (!id) return;
    const val = String(token || '1').trim();
    const fresh = readAllDismissed();
    dismissedMap = { ...fresh, ...dismissedMap, [id]: val };
    saveJson(PORTAL_DISMISS_KEY, dismissedMap);
    saveJson(DISMISS_KEY, { ...loadJson(DISMISS_KEY, {}), [id]: val });
    writeCookieMap(dismissedMap);
  }

  function isLegalAccepted(docKey, ver) {
    const cleanVer = String(ver || '').trim();
    if (!docKey || !cleanVer) return false;
    const accKey = 'sarga_legal_ok_' + docKey;
    const scopedKey = 'sarga_legal_ok_' + PORTAL + '_' + docKey;
    try {
      if (String(localStorage.getItem(scopedKey) || '').trim() === cleanVer) return true;
      if (String(localStorage.getItem(accKey) || '').trim() === cleanVer) return true;
    } catch {}
    return isDismissed('legal_' + docKey, cleanVer);
  }

  function saveLegalAccepted(docKey, ver) {
    const cleanVer = String(ver || '').trim();
    if (!docKey || !cleanVer) return;
    const accKey = 'sarga_legal_ok_' + docKey;
    const scopedKey = 'sarga_legal_ok_' + PORTAL + '_' + docKey;
    try { localStorage.setItem(scopedKey, cleanVer); } catch {}
    try { localStorage.setItem(accKey, cleanVer); } catch {}
    markDismissed('legal_' + docKey, cleanVer);
  }

  // ===== BRIDGE STYLES (INJECTED ONCE) =====
  function injectStyles() {
    if (document.getElementById('sargaBridgeStyles')) return;
    const st = document.createElement('style');
    st.id = 'sargaBridgeStyles';
    st.textContent =
      '.main-area>.topbar{order:0}' +
      '.main-area>#mainContent{order:2}' +
      '.main-area>#sargaBridgeStack{order:1;max-width:1480px;width:100%;margin:0 auto;padding:10px 22px 0;display:flex;flex-direction:column;gap:7px;box-sizing:border-box}' +
      '.main-area>#sargaBridgeStack:empty{display:none}' +
      '#sargaBridgeStack.sb-float{position:fixed;right:16px;bottom:16px;z-index:9990;max-width:390px;width:calc(100vw - 32px);display:flex;flex-direction:column;gap:8px;pointer-events:none}' +
      '#sargaBridgeStack.sb-float:empty{display:none}' +
      '#sargaBridgeStack.sb-float>.sb-notice{pointer-events:auto;box-shadow:0 12px 32px rgba(15,23,42,.22)}' +
      '.sb-notice{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 13px;border-radius:11px;font-size:12.5px;line-height:1.4;font-weight:600;border:1px solid transparent;font-family:inherit;transition:opacity .15s ease}' +
      '.sb-notice.sb-info{background:#eff6ff;color:#1e3a8a;border-color:#bfdbfe}' +
      '.sb-notice.sb-accent{background:#eef2ff;color:#312e81;border-color:#c7d2fe}' +
      '.sb-notice.sb-ok{background:#ecfdf5;color:#065f46;border-color:#a7f3d0}' +
      '.sb-notice.sb-warn{background:#fffbeb;color:#92400e;border-color:#fde68a}' +
      '.sb-notice.sb-danger{background:#fef2f2;color:#991b1b;border-color:#fecaca}' +
      'body.theme-dark .sb-notice.sb-info{background:rgba(37,99,235,.18);color:#bfdbfe;border-color:rgba(96,165,250,.35)}' +
      'body.theme-dark .sb-notice.sb-accent{background:rgba(79,70,229,.22);color:#c7d2fe;border-color:rgba(129,140,248,.35)}' +
      'body.theme-dark .sb-notice.sb-ok{background:rgba(16,185,129,.18);color:#a7f3d0;border-color:rgba(52,211,153,.35)}' +
      'body.theme-dark .sb-notice.sb-warn{background:rgba(245,158,11,.20);color:#fde68a;border-color:rgba(251,191,36,.38)}' +
      'body.theme-dark .sb-notice.sb-danger{background:rgba(239,68,68,.22);color:#fecaca;border-color:rgba(248,113,113,.4)}' +
      '.sb-notice-body{display:flex;align-items:center;gap:8px;min-width:0;flex:1}' +
      '.sb-notice-tag{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;padding:2px 7px;border-radius:6px;background:rgba(15,23,42,.08);flex-shrink:0}' +
      'body.theme-dark .sb-notice-tag{background:rgba(255,255,255,.12)}' +
      '.sb-notice-txt{min-width:0;word-break:break-word}' +
      '.sb-notice-acts{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}' +
      '.sb-btn{border:1px solid currentColor;background:transparent;color:inherit;border-radius:8px;padding:4px 10px;font-size:11.5px;font-weight:750;cursor:pointer;white-space:nowrap;opacity:.9;transition:opacity .12s,background .12s}' +
      '.sb-btn:hover{opacity:1;background:rgba(15,23,42,.07)}' +
      '.sb-btn.sb-solid{background:#059669;border-color:#059669;color:#fff;opacity:1}' +
      '.sb-btn.sb-solid:hover{filter:brightness(1.06);background:#059669}' +
      '@media(max-width:920px){.main-area>#sargaBridgeStack{padding:10px 14px 0}}';
    document.head.appendChild(st);
  }

  // ===== NON-BLOCKING NOTICE STACK (MORPH-SAFE FOR STORE PANEL) =====
  const activeNotices = new Map();
  let stackEl = null;

  function ensureStackMounted() {
    injectStyles();
    if (!stackEl) {
      stackEl = document.createElement('div');
      stackEl.id = 'sargaBridgeStack';
    }
    if (PORTAL === 'store') {
      const mainArea = document.querySelector('.main-area');
      if (mainArea && document.getElementById('mainContent')) {
        stackEl.classList.remove('sb-float');
        if (stackEl.parentElement !== mainArea || mainArea.lastElementChild !== stackEl) {
          mainArea.appendChild(stackEl);
        }
        return stackEl;
      }
    }
    // Login screen or customer/courier portals -> unobtrusive corner card
    stackEl.classList.add('sb-float');
    if (stackEl.parentElement !== document.body) {
      document.body.appendChild(stackEl);
    }
    return stackEl;
  }

  function renderNoticeStack() {
    const host = ensureStackMounted();
    host.innerHTML = '';
    activeNotices.forEach(item => {
      const row = document.createElement('div');
      row.id = item.id;
      row.className = 'sb-notice sb-' + (item.tone || 'info');

      const body = document.createElement('div');
      body.className = 'sb-notice-body';
      if (item.tag) {
        const tg = document.createElement('span');
        tg.className = 'sb-notice-tag';
        tg.textContent = item.tag;
        body.appendChild(tg);
      }
      const txt = document.createElement('span');
      txt.className = 'sb-notice-txt';
      txt.textContent = item.text;
      body.appendChild(txt);
      row.appendChild(body);

      const acts = document.createElement('div');
      acts.className = 'sb-notice-acts';

      if (item.actionLabel && typeof item.onAction === 'function') {
        const ab = document.createElement('button');
        ab.type = 'button';
        ab.className = 'sb-btn sb-solid';
        ab.textContent = item.actionLabel;
        ab.addEventListener('click', () => item.onAction());
        acts.appendChild(ab);
      }

      if (item.dismissible !== false) {
        const db = document.createElement('button');
        db.type = 'button';
        db.className = 'sb-btn';
        db.textContent = item.dismissLabel || 'Okudum ✕';
        db.addEventListener('click', () => {
          markDismissed(item.id, item.token || simpleHash(item.text));
          activeNotices.delete(item.id);
          renderNoticeStack();
          if (typeof item.onDismiss === 'function') item.onDismiss();
        });
        acts.appendChild(db);
      }

      if (acts.childNodes.length) row.appendChild(acts);
      host.appendChild(row);
    });
  }

  function showNotice(opts) {
    if (!opts || !opts.id) return;
    if (!opts.text) {
      if (activeNotices.has(opts.id)) {
        activeNotices.delete(opts.id);
        renderNoticeStack();
      }
      return;
    }
    const token = String(opts.token || simpleHash(opts.text));
    if (opts.dismissible !== false && isDismissed(opts.id, token)) {
      if (activeNotices.has(opts.id)) {
        activeNotices.delete(opts.id);
        renderNoticeStack();
      }
      return;
    }
    activeNotices.set(opts.id, { ...opts, token });
    renderNoticeStack();
  }

  function removeNotice(id) {
    if (activeNotices.has(id)) {
      activeNotices.delete(id);
      renderNoticeStack();
    }
  }

  // Re-attach notice stack seamlessly after store panel render() / morphChildren()
  let lastBoundStoreId = '';
  let storeRowChannel = null;
  let triggerHeartbeatPing = null;

  function syncStoreSessionBinding(client) {
    if (PORTAL !== 'store') return;
    const ses = getStoreSession();
    const sid = ses ? ses.storeId : '';
    if (sid === lastBoundStoreId) return;
    lastBoundStoreId = sid;

    if (storeRowChannel && sbClient) {
      try { sbClient.removeChannel(storeRowChannel); } catch {}
      storeRowChannel = null;
    }

    if (!sid) {
      removeNotice('sargaDirectNotice');
      setStoreSuspendOverlay(false);
      removeNotice('sargaStoreStatusMsg');
      return;
    }

    // Re-evaluate store-scoped cached configs immediately upon login
    if (configStore.direct_notice) applyDirectNotice(configStore.direct_notice);
    if (configStore.store_status) applyStoreStatusConfig(configStore.store_status);
    if (typeof triggerHeartbeatPing === 'function') triggerHeartbeatPing();

    const c = client || sbClient;
    if (c) {
      try {
        storeRowChannel = c.channel('sarga_store_row_' + sid)
          .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'stores',
            filter: 'id=eq.' + sid
          }, handleLiveStoreRowChange)
          .subscribe();
      } catch {}
    }
  }

  function watchStoreMount() {
    if (PORTAL !== 'store') return;
    let pending = false;
    const schedule = () => {
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (activeNotices.size) ensureStackMounted();
        const ses = getStoreSession();
        const sid = ses ? ses.storeId : '';
        if (sid !== lastBoundStoreId) syncStoreSessionBinding();
      });
    };
    const rootEl = document.getElementById('root') || document.body;
    const obs = new MutationObserver(schedule);
    obs.observe(rootEl, { childList: true, subtree: true });
  }

  // ===== SUPABASE CLIENT =====
  let sbClient = null;
  function getClient() {
    if (sbClient) return Promise.resolve(sbClient);
    if (!navigator.onLine) return Promise.resolve(null);
    if (window.supabase) {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return Promise.resolve(sbClient);
    }
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/dist/umd/supabase.min.js';
      s.crossOrigin = 'anonymous';
      s.async = true;
      s.onload = () => {
        if (window.supabase && !sbClient) sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        resolve(sbClient);
      };
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
      setTimeout(() => resolve(sbClient), 7000);
    });
  }

  // ===== CONFIG STORE & EVENT BUS =====
  const configStore = loadJson(CACHE_KEY, {});
  const configJsonCache = {};
  Object.keys(configStore).forEach(k => {
    try { configJsonCache[k] = JSON.stringify(configStore[k]); } catch {}
  });

  function emitConfigUpdated(key, value, source) {
    try {
      window.dispatchEvent(new CustomEvent('sarga:config-updated', {
        detail: { key, value, all: { ...configStore }, portal: PORTAL, source: source || 'remote' }
      }));
    } catch {}
  }

  function publishConfig(key, value) {
    if (!key) return Promise.resolve(null);
    configStore[key] = value;
    try { configJsonCache[key] = JSON.stringify(value); } catch {}
    saveJson(CACHE_KEY, configStore);
    emitConfigUpdated(key, value, 'local');
    return getClient().then(c => {
      if (!c) return null;
      return safeRun(c.from('sarga_config').upsert([{ key, value, updated_at: new Date().toISOString() }], { onConflict: 'key' }));
    });
  }

  // ===== ADMIN DEBOUNCED SYNC =====
  if (PORTAL === 'admin') {
    const origSetItem = Storage.prototype.setItem;
    const debounceTimers = {};
    Storage.prototype.setItem = function (k, v) {
      origSetItem.apply(this, arguments);
      if (this === localStorage && KEY_MAP[k]) {
        const cfgKey = KEY_MAP[k];
        clearTimeout(debounceTimers[cfgKey]);
        debounceTimers[cfgKey] = setTimeout(() => {
          try {
            const parsed = JSON.parse(v);
            publishConfig(cfgKey, parsed);
          } catch {}
        }, 450);
      }
    };

    document.addEventListener('click', e => {
      if (e.target && e.target.closest && e.target.closest('#forceUpdateBtn')) {
        publishConfig('force_update', { version: 'v' + Date.now(), ts: Date.now() });
      }
    }, true);
  }

  // ===== LEGAL ACCEPTANCE (REAL STORE NAME & ID) =====
  function resolveActorLabel() {
    if (PORTAL === 'store') {
      const ses = getStoreSession();
      if (ses) {
        return ses.name + ' (#' + ses.storeId + ')' + (ses.email ? (' • ' + ses.email) : '');
      }
    }
    const raw = localStorage.getItem('sm_kurye_prof_v4') || localStorage.getItem('sm_profile_v1') || '{}';
    try {
      const p = JSON.parse(raw);
      if (p && (p.name || p.phone)) return (p.name || PORTAL) + (p.phone ? (' (' + p.phone + ')') : '');
    } catch {}
    return PORTAL;
  }

  function recordLegalAcceptance(docKey, ver) {
    getClient().then(c => {
      if (!c) return;
      safeRun(c.from('legal_acceptances').insert([{
        actor: resolveActorLabel(),
        portal: PORTAL,
        doc_key: docKey,
        version: ver
      }]));
    });
  }

  function checkMandatoryLegal(legalObj) {
    if (PORTAL === 'admin' || !legalObj) return;
    const docKey = PORTAL === 'store' ? 'merchantAgr' : 'userTerms';
    const doc = legalObj[docKey];
    const cleanVer = doc && doc.ver ? String(doc.ver).trim() : '';
    if (!doc || !cleanVer) {
      removeNotice('sargaLegalInfo');
      const g = document.getElementById('sargaLegalGate');
      if (g) g.remove();
      return;
    }
    if (isLegalAccepted(docKey, cleanVer)) {
      removeNotice('sargaLegalInfo');
      const g = document.getElementById('sargaLegalGate');
      if (g) g.remove();
      return;
    }

    if (!doc.mandatory) {
      const g = document.getElementById('sargaLegalGate');
      if (g) g.remove();
      showNotice({
        id: 'sargaLegalInfo',
        tag: 'Sözleşme ' + cleanVer,
        text: 'Sözleşme güncellendi: ' + String(doc.text || ''),
        tone: 'info',
        token: cleanVer + ':' + simpleHash(doc.text || ''),
        dismissible: true,
        dismissLabel: 'Okudum ✕',
        onDismiss: () => {
          saveLegalAccepted(docKey, cleanVer);
          recordLegalAcceptance(docKey, cleanVer);
        }
      });
      return;
    }

    removeNotice('sargaLegalInfo');
    if (document.getElementById('sargaLegalGate')) return;
    const ov = document.createElement('div');
    ov.id = 'sargaLegalGate';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,12,18,.78);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px;';
    ov.innerHTML =
      '<div style="width:100%;max-width:440px;background:#fff;color:#11141c;border-radius:20px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:12px;font-family:inherit;">' +
        '<div style="font-size:11px;font-weight:800;color:#dc2626;text-transform:uppercase;">Zorunlu Hukuki Güncelleme • ' + escHtml(cleanVer) + '</div>' +
        '<h3 style="margin:0;font-size:17px;font-weight:800;">Devam Etmek İçin Onaylayın</h3>' +
        '<div style="font-size:13px;line-height:1.5;background:#f4f6f9;padding:12px;border-radius:12px;max-height:190px;overflow:auto;">' + escHtml(doc.text || '') + '</div>' +
        '<button id="sargaLegalAcceptBtn" type="button" style="height:44px;border:none;border-radius:12px;background:#11141c;color:#fff;font-size:13.5px;font-weight:800;cursor:pointer;">Okudum ve Kabul Ediyorum</button>' +
      '</div>';
    document.body.appendChild(ov);
    document.getElementById('sargaLegalAcceptBtn').addEventListener('click', () => {
      ov.remove();
      saveLegalAccepted(docKey, cleanVer);
      recordLegalAcceptance(docKey, cleanVer);
    }, { once: true });
  }

  async function syncServerLegalAcceptance(client) {
    if (PORTAL === 'admin' || !client || !navigator.onLine) return;
    const legalObj = configStore.legal;
    const docKey = PORTAL === 'store' ? 'merchantAgr' : 'userTerms';
    const doc = legalObj && legalObj[docKey];
    const cleanVer = doc && doc.ver ? String(doc.ver).trim() : '';
    if (!cleanVer || isLegalAccepted(docKey, cleanVer)) return;
    const actor = resolveActorLabel();
    if (!actor || actor === PORTAL) return;
    try {
      const { data } = await client.from('legal_acceptances')
        .select('id')
        .eq('portal', PORTAL)
        .eq('doc_key', docKey)
        .eq('version', cleanVer)
        .eq('actor', actor)
        .limit(1);
      if (Array.isArray(data) && data.length > 0) {
        saveLegalAccepted(docKey, cleanVer);
        removeNotice('sargaLegalInfo');
        const g = document.getElementById('sargaLegalGate');
        if (g) g.remove();
      }
    } catch {}
  }

  // ===== PLANNED MAINTENANCE MODE =====
  function applyMaintenance(cfg) {
    const existingOv = document.getElementById('sargaMaintOverlay');
    if (PORTAL === 'admin' || !cfg || !cfg.enabled) {
      if (existingOv) existingOv.remove();
      removeNotice('sargaMaintNotice');
      return;
    }
    const targets = Array.isArray(cfg.portals) && cfg.portals.length ? cfg.portals : ['customer', 'store', 'courier'];
    if (!targets.includes(PORTAL)) {
      if (existingOv) existingOv.remove();
      removeNotice('sargaMaintNotice');
      return;
    }
    const msg = String(cfg.message || 'Planlı sistem bakımı devam ediyor. Kısa süre içinde yeniden hizmetinizdeyiz.');
    const eta = cfg.eta ? String(cfg.eta).trim() : '';
    const isBlocking = cfg.blocking === true || (PORTAL === 'customer' && cfg.blocking !== false);

    if (!isBlocking) {
      if (existingOv) existingOv.remove();
      showNotice({
        id: 'sargaMaintNotice',
        tag: 'Planlı Bakım',
        text: msg + (eta ? (' • Tahmini bitiş: ' + eta) : ''),
        tone: 'warn',
        token: simpleHash(msg + '|' + eta),
        dismissible: true,
        dismissLabel: 'Okudum ✕'
      });
      return;
    }

    removeNotice('sargaMaintNotice');
    if (existingOv) {
      const mEl = existingOv.querySelector('[data-maint-msg]');
      const eEl = existingOv.querySelector('[data-maint-eta]');
      if (mEl) mEl.textContent = msg;
      if (eEl) eEl.textContent = eta ? ('Tahmini Bitiş Saati: ' + eta) : '';
      return;
    }
    const ov = document.createElement('div');
    ov.id = 'sargaMaintOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(15,23,42,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:20px;';
    ov.innerHTML =
      '<div style="width:100%;max-width:430px;background:#fff;color:#0f172a;border-radius:20px;padding:26px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:12px;font-family:inherit;">' +
        '<div style="width:46px;height:46px;border-radius:13px;background:#fef3c7;color:#b45309;display:inline-flex;align-items:center;justify-content:center;margin:0 auto;font-size:20px;font-weight:900;">!</div>' +
        '<h3 style="margin:0;font-size:19px;font-weight:800;">Planlı Sistem Bakımı</h3>' +
        '<p data-maint-msg style="margin:0;font-size:13.5px;line-height:1.55;color:#475569;">' + escHtml(msg) + '</p>' +
        '<div data-maint-eta style="font-size:12.5px;font-weight:800;color:#059669;">' + (eta ? ('Tahmini Bitiş Saati: ' + escHtml(eta)) : '') + '</div>' +
        '<button type="button" id="sargaMaintReloadBtn" style="height:42px;border:none;border-radius:11px;background:#0f172a;color:#fff;font-size:13px;font-weight:750;cursor:pointer;margin-top:4px;">Durumu Kontrol Et</button>' +
      '</div>';
    document.body.appendChild(ov);
    document.getElementById('sargaMaintReloadBtn').addEventListener('click', () => location.reload());
  }

  // ===== DIRECT STORE NOTICE =====
  function applyDirectNotice(val) {
    if (PORTAL !== 'store') return;
    const ses = getStoreSession();
    const sid = ses ? ses.storeId : '';
    if (!sid || !val) {
      removeNotice('sargaDirectNotice');
      return;
    }
    let item = null;
    if (Array.isArray(val)) {
      item = val.find(x => x && (x.storeId === sid || x.store_id === sid || x.storeId === '*') && x.text && x.active !== false) || null;
    } else if (typeof val === 'object') {
      if (val[sid] && typeof val[sid] === 'object') item = val[sid];
      else if ((val.storeId === sid || val.store_id === sid || val.storeId === '*') && val.text) item = val;
    }
    if (!item || !item.text || item.active === false) {
      removeNotice('sargaDirectNotice');
      return;
    }
    const toneMap = { info: 'info', ok: 'ok', success: 'ok', warn: 'warn', warning: 'warn', danger: 'danger', error: 'danger' };
    showNotice({
      id: 'sargaDirectNotice',
      tag: item.title || 'Mağazanıza Mesaj',
      text: String(item.text),
      tone: toneMap[item.level || item.tone] || 'accent',
      token: String(item.id || simpleHash((item.title || '') + '|' + String(item.text || '').trim())),
      dismissible: item.dismissible !== false,
      dismissLabel: 'Okudum ✕'
    });
  }

  // ===== STORE HARD SUSPEND OVERLAY (SINGLE SOURCE OF TRUTH) =====
  function setStoreSuspendOverlay(isSuspended, reasonText) {
    if (PORTAL !== 'store') return;
    const existing = document.getElementById('sargaStoreSuspendOverlay');
    if (!isSuspended) {
      if (existing) existing.remove();
      removeNotice('sargaStoreSuspend');
      return;
    }
    const msg = String(reasonText || 'Mağazanız Sarga Yönetimi tarafından geçici olarak askıya alındı. Detay için Sarga Destek ile iletişime geçin.');
    if (existing) {
      const p = existing.querySelector('[data-susp-msg]');
      if (p) p.textContent = msg;
      return;
    }
    const ov = document.createElement('div');
    ov.id = 'sargaStoreSuspendOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99997;background:rgba(15,23,42,.90);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:24px;';
    ov.innerHTML =
      '<div style="max-width:450px;width:100%;background:var(--card,#fff);color:var(--ink,#0f172a);border-radius:18px;padding:26px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.4);font-family:inherit;">' +
        '<div style="width:46px;height:46px;border-radius:13px;background:#fee2e2;color:#dc2626;display:inline-flex;align-items:center;justify-content:center;margin:0 auto 10px;font-size:20px;font-weight:900;">!</div>' +
        '<h2 style="font-size:19px;font-weight:800;margin:0 0 8px;color:#dc2626;">Mağaza Hesabı Askıya Alındı</h2>' +
        '<p data-susp-msg style="font-size:13.5px;line-height:1.55;color:var(--ink2,#334155);margin:0;">' + escHtml(msg) + '</p>' +
      '</div>';
    document.body.appendChild(ov);
  }

  // ===== LIVE STORE STATUS / APPROVAL NOTICES =====
  function applyStoreStatusConfig(val) {
    if (PORTAL !== 'store') return;
    const ses = getStoreSession();
    const sid = ses ? ses.storeId : '';
    if (!sid || !val) {
      setStoreSuspendOverlay(false);
      return;
    }
    let rec = null;
    if (Array.isArray(val)) rec = val.find(x => x && (x.storeId === sid || x.store_id === sid)) || null;
    else if (typeof val === 'object') rec = val[sid] || ((val.storeId === sid || val.store_id === sid) ? val : null);
    if (!rec) {
      setStoreSuspendOverlay(false);
      return;
    }

    if (rec.suspended === true || rec.status === 'suspended' || rec.type === 'suspended') {
      setStoreSuspendOverlay(true, rec.text || rec.reason);
      return;
    }
    setStoreSuspendOverlay(false);

    if (rec.text && (rec.type === 'profile_approved' || rec.type === 'product_approved' || rec.type === 'active')) {
      showNotice({
        id: 'sargaStoreStatusMsg',
        tag: rec.type === 'product_approved' ? 'Ürün Onayı' : (rec.type === 'profile_approved' ? 'Profil Onayı' : 'Mağaza Durumu'),
        text: String(rec.text),
        tone: 'ok',
        token: String(rec.id || rec.ts || simpleHash(rec.text)),
        dismissible: true,
        dismissLabel: 'Okudum ✕'
      });
    }
  }

  // ===== COURIER SESSION, 3-PORTAL TELEMETRY, REMOTE CMD & COURIER GPS/BATTERY =====
  function getCourierSession() {
    const c = loadJson('sm_kurye_prof_v4', null) || loadJson('sm_courier_session', null) || loadJson('sarga_courier_sess', null);
    if (c && (c.id || c.name || c.phone)) {
      return { id: String(c.id || c.phone || c.name), name: String(c.name || 'Kurye'), phone: String(c.phone || '') };
    }
    const nm = localStorage.getItem('sm_courier_name') || '';
    return nm ? { id: nm, name: nm, phone: localStorage.getItem('sm_courier_phone') || '' } : null;
  }

  let lastErrSentTs = 0;
  function reportPortalError(source, msg) {
    if (PORTAL === 'admin') return;
    const now = Date.now();
    if (now - lastErrSentTs < 4000) return;
    lastErrSentTs = now;
    const net = getNetInfo();
    const rec = {
      id: 'pe_' + now + '_' + Math.floor(Math.random() * 999),
      portal: PORTAL,
      actor: resolveActorLabel(),
      source: String(source || 'runtime').slice(0, 60),
      msg: String(msg || 'Bilinmeyen hata').slice(0, 220),
      net: net.effectiveType || (net.online ? 'online' : 'offline'),
      path: (location.pathname || '').split('/').pop() || PORTAL,
      resolved: false,
      ts: now
    };
    getClient().then(async client => {
      if (!client || !navigator.onLine) return;
      try {
        const { data } = await client.from('sarga_config').select('value').eq('key', 'portal_telemetry_live').maybeSingle();
        const prev = Array.isArray(data && data.value) ? data.value : [];
        const next = [rec, ...prev].slice(0, 80);
        await safeRun(client.from('sarga_config').upsert([{ key: 'portal_telemetry_live', value: next, updated_at: new Date().toISOString() }]));
      } catch {}
    });
  }

  if (PORTAL !== 'admin') {
    window.addEventListener('error', ev => reportPortalError('window.error', ev.message || (ev.error && ev.error.message)));
    window.addEventListener('unhandledrejection', ev => reportPortalError('promise', ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason)));
  }

  function applyRemoteCommand(cmd) {
    if (!cmd || !cmd.ts || PORTAL === 'admin') return;
    const cmdTs = Number(cmd.ts);
    const seen = Number(localStorage.getItem('sarga_remote_cmd_seen_v7') || 0);
    if (cmdTs <= seen) return;
    // Ignore stale commands older than 2 minutes so fresh logins never loop
    if ((Date.now() - cmdTs) > 120000) {
      localStorage.setItem('sarga_remote_cmd_seen_v7', String(cmdTs));
      return;
    }
    if (cmd.targetPortal && cmd.targetPortal !== 'all' && cmd.targetPortal !== PORTAL) return;
    const ses = PORTAL === 'store' ? getStoreSession() : (PORTAL === 'courier' ? getCourierSession() : null);
    const myId = ses ? String(ses.storeId || ses.id || ses.name) : '*';
    const tidNorm = String(cmd.targetId || '').trim();
    const isWildcard = !tidNorm || tidNorm === '*' || tidNorm.toUpperCase() === 'ALL';
    if (!isWildcard && tidNorm !== myId && (!ses || tidNorm !== ses.name)) return;

    localStorage.setItem('sarga_remote_cmd_seen_v7', String(cmdTs));

    if (cmd.action === 'clear_cache' || cmd.action === 'force_logout') {
      try {
        Object.keys(localStorage).forEach(lk => {
          if (lk.startsWith('sm_db_') || lk === CACHE_KEY) localStorage.removeItem(lk);
        });
      } catch {}
    }
    if (cmd.action === 'force_logout') {
      try {
        [
          'sm_partner_session', 'sm_active_store_id', 'dukan_store_id',
          'sm_kurye_prof_v4', 'sm_courier_session', 'sarga_courier_sess',
          'sm_courier_name', 'sm_user_session'
        ].forEach(k => localStorage.removeItem(k));
        sessionStorage.clear();
      } catch {}
      alert('Yönetici tarafından oturumunuz uzaktan sonlandırıldı.');
      location.reload();
      return;
    }
    if (cmd.action === 'clear_cache') {
      location.reload();
    }
  }

  function startCourierTelemetry(client) {
    if (PORTAL !== 'courier') return;
    let lowBatWarned = false;
    const sendBeat = async () => {
      if (!navigator.onLine) return;
      const cr = getCourierSession();
      if (!cr) return;
      const net = getNetInfo();
      let batPct = null, charging = false;
      try {
        if (navigator.getBattery) {
          const b = await navigator.getBattery();
          batPct = Math.round(b.level * 100);
          charging = !!b.charging;
        }
      } catch {}
      if (batPct !== null && batPct < 15 && !charging && !lowBatWarned) {
        lowBatWarned = true;
        showNotice({
          id: 'sargaLowBat',
          tag: 'Düşük Şarj',
          text: 'Telefon şarjınız %' + batPct + ' seviyesine düştü! Teslimat kesintisi olmaması için şarja takın.',
          tone: 'danger',
          token: 'bat_' + batPct,
          dismissible: true,
          dismissLabel: 'Tamam'
        });
      }
      const sendWithCoords = async (lat, lng) => {
        const nowIso = new Date().toISOString();
        const patch = { last_ping_at: nowIso, net_status: net.effectiveType || 'online' };
        if (lat !== null && lng !== null) { patch.lat = lat; patch.lng = lng; }
        if (batPct !== null) patch.battery_pct = batPct;
        const r = await safeRun(client.from('couriers').update(patch).eq('name', cr.name));
        if (r && r.error && lat !== null) {
          await safeRun(client.from('couriers').update({ lat, lng }).eq('name', cr.name));
        }
        try {
          const { data } = await client.from('sarga_config').select('value').eq('key', 'courier_telemetry').maybeSingle();
          const map = (data && data.value && typeof data.value === 'object') ? data.value : {};
          map[cr.name] = {
            id: cr.id, name: cr.name, phone: cr.phone,
            lat, lng, batteryPct: batPct, charging,
            net: net.effectiveType || 'online', ts: Date.now()
          };
          await safeRun(client.from('sarga_config').upsert([{ key: 'courier_telemetry', value: map, updated_at: nowIso }]));
        } catch {}
      };
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          pos => sendWithCoords(pos.coords.latitude, pos.coords.longitude),
          () => sendWithCoords(null, null),
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 45000 }
        );
      } else {
        sendWithCoords(null, null);
      }
    };
    sendBeat();
    setInterval(sendBeat, 60000);
  }

  // ===== V3.2: ANTI-SPAM CHECKOUT FUNNEL, SLOW QUERY RADAR (>3s) & PRO HELPERS =====
  const checkoutErrCooldown = {};
  function reportCheckoutError(reason, district, detail) {
    if (PORTAL === 'admin') return;
    const rKey = String(reason || 'diger').slice(0, 40);
    const dist = String(district || '').trim().slice(0, 60);
    const dedupeKey = rKey + '|' + dist.toLowerCase();
    const now = Date.now();
    // Anti-spam: same device + same reason/district max once per 60 seconds
    if (checkoutErrCooldown[dedupeKey] && (now - checkoutErrCooldown[dedupeKey]) < 60000) return;
    checkoutErrCooldown[dedupeKey] = now;
    const net = getNetInfo();
    const rec = {
      id: 'ce_' + now + '_' + Math.floor(Math.random() * 999),
      reason: rKey,
      district: dist || (rKey === 'bolge_kapali' ? 'Belirtilmedi' : ''),
      detail: String(detail || '').slice(0, 140),
      portal: PORTAL,
      net: net.effectiveType || (net.online ? 'online' : 'offline'),
      ts: now
    };
    getClient().then(async client => {
      if (!client || !navigator.onLine) return;
      try {
        const { data } = await client.from('sarga_config').select('value').eq('key', 'checkout_errors').maybeSingle();
        const cur = (data && data.value && typeof data.value === 'object') ? data.value : { counts: {}, closedDistricts: {}, recent: [] };
        cur.counts = cur.counts || {};
        cur.closedDistricts = cur.closedDistricts || {};
        cur.counts[rKey] = Number(cur.counts[rKey] || 0) + 1;
        if (rKey === 'bolge_kapali' && dist) {
          cur.closedDistricts[dist] = Number(cur.closedDistricts[dist] || 0) + 1;
        }
        cur.recent = [rec, ...(Array.isArray(cur.recent) ? cur.recent : [])].slice(0, 50);
        await safeRun(client.from('sarga_config').upsert([{ key: 'checkout_errors', value: cur, updated_at: new Date().toISOString() }]));
      } catch {}
    });
  }

  let lastSlowReportTs = 0;
  function installSlowQueryRadar() {
    if (typeof window.fetch !== 'function' || window.__sargaSlowFetchWrapped) return;
    window.__sargaSlowFetchWrapped = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      const isSb = url.indexOf(SUPABASE_URL) === 0 && url.indexOf('slow_queries') === -1;
      if (!isSb) return origFetch(input, init);
      const t0 = performance.now();
      return origFetch(input, init).then(res => {
        const ms = Math.round(performance.now() - t0);
        if (ms >= 3000 && (Date.now() - lastSlowReportTs) > 30000) {
          lastSlowReportTs = Date.now();
          const m = url.match(/\/rest\/v1\/([a-zA-Z0-9_]+)/);
          const tbl = m ? m[1] : 'rpc/auth';
          const net = getNetInfo();
          const entry = {
            id: 'sq_' + Date.now(),
            portal: PORTAL,
            table: tbl,
            ms: ms,
            net: net.effectiveType || (net.online ? 'online' : 'offline'),
            ts: Date.now()
          };
          try {
            const loc = loadJson('sarga_hq_slow_queries_v8', []);
            loc.unshift(entry);
            saveJson('sarga_hq_slow_queries_v8', loc.slice(0, 60));
          } catch {}
          if (PORTAL !== 'admin') {
            getClient().then(async client => {
              if (!client || !navigator.onLine) return;
              try {
                const { data } = await client.from('sarga_config').select('value').eq('key', 'slow_queries').maybeSingle();
                const prev = Array.isArray(data && data.value) ? data.value : [];
                await safeRun(client.from('sarga_config').upsert([{ key: 'slow_queries', value: [entry, ...prev].slice(0, 60), updated_at: new Date().toISOString() }]));
              } catch {}
            });
          }
        }
        return res;
      });
    };
  }
  installSlowQueryRadar();

  function isSectorHiddenNow(sectorKey) {
    const cp = configStore.cms_pro;
    if (!cp || !cp.nightHideEnabled || !Array.isArray(cp.nightHideSectors)) return false;
    if (!cp.nightHideSectors.includes(sectorKey)) return false;
    const hr = new Date().getHours();
    const start = Number(cp.nightHideStart ?? 22);
    const end = Number(cp.nightHideEnd ?? 8);
    return start > end ? (hr >= start || hr < end) : (hr >= start && hr < end);
  }

  function getCustomerSanction(phone) {
    const clean = String(phone || '').replace(/[^\d]/g, '');
    if (!clean) return null;
    const list = Array.isArray(configStore.graduated_sanctions) ? configStore.graduated_sanctions : [];
    const now = Date.now();
    return list.find(x => x && String(x.phone || '').replace(/[^\d]/g, '') === clean && (!x.untilTs || Number(x.untilTs) > now)) || null;
  }

  function getVehicleRuleForCart(items) {
    const rules = Array.isArray(configStore.vehicle_rules) ? configStore.vehicle_rules : [];
    const arr = Array.isArray(items) ? items : [];
    for (const r of rules) {
      if (!r || r.active === false) continue;
      const kws = String(r.keywords || '').split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
      let matchedQty = 0;
      arr.forEach(it => {
        const t = String((it && (it.title || it.cat)) || '').toLowerCase();
        if (kws.some(w => t.includes(w))) matchedQty += Number(it.qty || 1);
      });
      if (matchedQty >= Number(r.minQty || 1)) return r.vehicle || 'Araba';
    }
    return null;
  }

  // ===== APPLY CONFIG ROW =====
  function applyConfigRow(row, source) {
    if (!row || !row.key) return;
    const k = row.key, val = row.value;
    let serialized = '';
    try { serialized = JSON.stringify(val); } catch {}
    const changed = configJsonCache[k] !== serialized;

    configStore[k] = val;
    if (changed) {
      configJsonCache[k] = serialized;
      saveJson(CACHE_KEY, configStore);
    }

    const reverseKey = Object.keys(KEY_MAP).find(lk => KEY_MAP[lk] === k);
    if (reverseKey && PORTAL !== 'admin' && (changed || source === 'cache')) {
      try { localStorage.setItem(reverseKey, serialized); } catch {}
    }

    if (k === 'cms' && val) {
      const exp = Number(val.noticeExpiresAt || 0);
      const expired = exp > 0 && Date.now() >= exp;
      if (PORTAL === 'courier') {
        showNotice({
          id: 'sargaFleetNotice',
          tag: 'Operasyon',
          text: (!expired && val.fleetNotice) ? String(val.fleetNotice) : '',
          tone: 'info',
          token: simpleHash(val.fleetNotice || ''),
          dismissible: true,
          dismissLabel: 'Okudum ✕'
        });
      }
      if (PORTAL === 'store') {
        showNotice({
          id: 'sargaStoreNotice',
          tag: 'Sarga Merkez',
          text: (!expired && val.storeNotice) ? String(val.storeNotice) : '',
          tone: 'accent',
          token: simpleHash(val.storeNotice || ''),
          dismissible: true,
          dismissLabel: 'Okudum ✕'
        });
      }
      if (PORTAL === 'customer') {
        showNotice({
          id: 'sargaCustNotice',
          tag: 'Duyuru',
          text: (!expired && val.customerNotice) ? String(val.customerNotice) : '',
          tone: 'info',
          token: simpleHash(val.customerNotice || ''),
          dismissible: true,
          dismissLabel: 'Okudum ✕'
        });
      }
    }

    if (k === 'legal') checkMandatoryLegal(val);
    if (k === 'maintenance') applyMaintenance(val);
    if (k === 'direct_notice') applyDirectNotice(val);
    if (k === 'store_status') applyStoreStatusConfig(val);
    if (k === 'remote_cmd') applyRemoteCommand(val);

    if ((k === 'force_update' || k === 'force_update_ts') && PORTAL !== 'admin') {
      const fuTs = Number((val && typeof val === 'object') ? val.ts : val) || 0;
      if (fuTs > 0) {
        const seenTs = Number(localStorage.getItem(FU_SEEN_KEY) || 0);
        if (!seenTs) {
          localStorage.setItem(FU_SEEN_KEY, String(fuTs));
        } else if (fuTs > seenTs) {
          showNotice({
            id: 'sargaForceUpd',
            tag: 'Güncelleme',
            text: 'Yeni Sarga sürümü hazır — aktif işleminiz bittiğinde yenileyebilirsiniz.',
            tone: 'ok',
            token: String(fuTs),
            dismissible: false,
            actionLabel: 'Şimdi Yenile',
            onAction: () => {
              localStorage.setItem(FU_SEEN_KEY, String(fuTs));
              location.reload();
            }
          });
        }
      }
    }

    if (changed || source === 'realtime') {
      emitConfigUpdated(k, val, source || 'remote');
    }
  }

  // ===== STORE HEARTBEAT+ (PAUSE WHEN HIDDEN, SCHEMA-SAFE) =====
  function startStoreHeartbeat(client) {
    if (PORTAL !== 'store') return;
    let extPingSupported = true;
    let lastPingAt = 0;

    const ping = async () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return;
      const ses = getStoreSession();
      if (!ses || !ses.storeId) return;
      lastPingAt = Date.now();
      const nowIso = new Date().toISOString();
      if (extPingSupported) {
        const net = getNetInfo();
        const res = await safeRun(
          client.from('stores').update({
            last_ping_at: nowIso,
            panel_version: getPanelVersion(),
            net_status: net.effectiveType || (net.online ? 'online' : 'offline')
          }).eq('id', ses.storeId)
        );
        if (res && res.error) {
          extPingSupported = false;
          await safeRun(client.from('stores').update({ last_ping_at: nowIso }).eq('id', ses.storeId));
        }
      } else {
        await safeRun(client.from('stores').update({ last_ping_at: nowIso }).eq('id', ses.storeId));
      }
    };

    triggerHeartbeatPing = ping;
    ping();
    setInterval(ping, 60000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (Date.now() - lastPingAt) > 20000) {
        ping();
      }
    });
  }

  // ===== STORE LIVE ROW LISTENER (SUSPENSION & APPROVAL) =====
  function handleLiveStoreRowChange(payload) {
    if (!payload || !payload.new) return;
    const nw = payload.new, od = payload.old || {};
    const ses = getStoreSession();
    if (!ses || nw.id !== ses.storeId) return;

    const nowSusp = nw.suspended === true || nw.is_suspended === true || nw.status === 'suspended' || nw.active === false;
    const wasSusp = od.suspended === true || od.is_suspended === true || od.status === 'suspended' || od.active === false;

    if (nowSusp) {
      setStoreSuspendOverlay(true, nw.suspend_reason);
    } else if (wasSusp && !nowSusp) {
      setStoreSuspendOverlay(false);
      showNotice({
        id: 'sargaStoreStatusMsg',
        tag: 'Mağaza Aktif',
        text: 'Mağazanız Sarga Yönetimi tarafından yeniden aktif edildi.',
        tone: 'ok',
        token: 'act:' + String(nw.updated_at || Date.now()),
        dismissible: true,
        dismissLabel: 'Okudum ✕'
      });
    }

    const hadPending = od.pending_profile_changes && Object.keys(od.pending_profile_changes).length > 0;
    const hasPending = nw.pending_profile_changes && Object.keys(nw.pending_profile_changes).length > 0;
    if (hadPending && !hasPending) {
      showNotice({
        id: 'sargaProfApproved',
        tag: 'Profil Onayı',
        text: 'Mağaza profil / görsel değişiklikleriniz Admin tarafından onaylandı ve vitrine yansıdı.',
        tone: 'ok',
        token: 'prof:' + String(nw.updated_at || Date.now()),
        dismissible: true,
        dismissLabel: 'Okudum ✕'
      });
    }

    try {
      window.dispatchEvent(new CustomEvent('sarga:store-updated', {
        detail: { storeId: nw.id, record: nw, oldRecord: od }
      }));
    } catch {}
  }

  // ===== STANDARD PUBLIC BRIDGE API =====
  async function refreshConfigs() {
    const client = await getClient();
    if (!client) return configStore;
    try {
      const { data } = await client.from('sarga_config').select('*');
      if (Array.isArray(data)) {
        data.forEach(r => applyConfigRow(r, 'remote'));
      }
    } catch {}
    return configStore;
  }

  window.SARGA_BRIDGE = {
    version: BRIDGE_VERSION,
    getPortal: () => PORTAL,
    getStoreSession,
    getConfig: key => (key ? configStore[key] : { ...configStore }),
    isFlagOn: (key, defaultVal) => {
      const fl = configStore.flags;
      if (fl && typeof fl === 'object' && fl[key] !== undefined) return !!fl[key];
      return !!defaultVal;
    },
    dismissNotice: (id, token) => {
      markDismissed(id, token || 'manual');
      removeNotice(id);
    },
    showNotice,
    removeNotice,
    publishConfig,
    refresh: refreshConfigs,
    getNetInfo,
    getCourierSession,
    reportError: reportPortalError,
    getMaxPrepExtra: () => {
      const g = configStore.guard_cfg;
      return (g && g.maxPrepExtraEnabled) ? Math.max(5, Number(g.maxPrepExtraMin || 20)) : 120;
    },
    reportCheckoutError,
    isSectorHiddenNow,
    getCustomerSanction,
    getVehicleRuleForCart,
    getWasteDealsConfig: () => (configStore.cms_pro && configStore.cms_pro.wasteDeals) || null,
    getWeatherPromoConfig: () => (configStore.cms_pro && configStore.cms_pro.weatherPromo) || null,
    getClient,
    isZoneClosed: zoneName => {
      const z = String(zoneName || '').trim().toLowerCase();
      if (!z) return false;
      const list = Array.isArray(configStore.closed_zones) ? configStore.closed_zones : [];
      return list.some(item => String(item || '').trim().toLowerCase() === z);
    },
    isCityPaused: cityName => {
      const c = String(cityName || '').trim().toLowerCase();
      if (!c) return false;
      const list = Array.isArray(configStore.paused_cities) ? configStore.paused_cities : [];
      return list.some(item => String(item || '').trim().toLowerCase() === c);
    },
    getSurgeMultiplier: () => {
      const p = configStore.pricing;
      const m = p && Number(p.surgeMult);
      return Number.isFinite(m) && m >= 1 ? m : 1;
    },
    appendLiveChatMessage: async (role, targetId, who, from, text, extraMeta) => {
      const r = String(role || '').trim().toLowerCase();
      const tid = String(targetId || '').trim();
      const clean = String(text || '').trim().slice(0, 500);
      const dir = from === 'me' ? 'me' : 'them';
      if (!['store', 'courier', 'customer'].includes(r) || !tid || !clean) return null;
      const cleanWho = s => String(s || '').replace(/\s*\((?:Dükkan|İşletme|Kurye|Müşteri)\)\s*$/i, '').trim() || tid;
      const dedupeChats = raw => {
        const arr = Array.isArray(raw) ? raw : [];
        const byKey = new Map();
        const order = [];
        arr.forEach(c => {
          if (!c || typeof c !== 'object') return;
          const cr = String(c.role || 'store').toLowerCase();
          const ctid = String(c.targetId || c.storeId || '').trim();
          const cname = cleanWho(c.who || ctid || c.id);
          const key = ctid ? (cr + ':' + ctid) : (cr + ':nm:' + cname.toLowerCase());
          if (!byKey.has(key)) {
            const canon = {
              id: ctid ? ('ch_' + cr + '_' + ctid) : (c.id || ('ch_' + cr + '_' + cname.toLowerCase().replace(/\W+/g, '_'))),
              who: cname,
              role: cr,
              targetId: ctid,
              storeId: cr === 'store' ? ctid : '',
              phone: String(c.phone || ''),
              unread: Number(c.unread || 0),
              msgs: []
            };
            byKey.set(key, canon);
            order.push(canon);
          }
          const dst = byKey.get(key);
          if (cname && (!dst.who || dst.who === dst.targetId)) dst.who = cname;
          if (!dst.phone && c.phone) dst.phone = String(c.phone);
          dst.unread = Math.max(Number(dst.unread || 0), Number(c.unread || 0));
          (Array.isArray(c.msgs) ? c.msgs : []).forEach(m => {
            if (!m || !m.text) return;
            const mFrom = m.from === 'me' ? 'me' : 'them';
            const mTs = Number(m.ts || 0);
            const dup = dst.msgs.some(x => x.from === mFrom && x.text === m.text && Math.abs(Number(x.ts || 0) - mTs) < 2500);
            if (!dup) dst.msgs.push({ from: mFrom, text: String(m.text), ts: mTs });
          });
        });
        order.forEach(c => {
          c.msgs.sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
          if (c.msgs.length > 100) c.msgs = c.msgs.slice(-100);
        });
        return order;
      };

      const client = await getClient();
      if (client && navigator.onLine) {
        try {
          const latest = await client.from('sarga_config').select('value').eq('key', 'live_chats').maybeSingle();
          if (latest && latest.data && Array.isArray(latest.data.value)) {
            configStore.live_chats = latest.data.value;
          }
        } catch {}
      }
      const list = dedupeChats(configStore.live_chats);
      const canonId = 'ch_' + r + '_' + tid;
      const nmClean = cleanWho(who);
      const metaPhone = String((extraMeta && extraMeta.phone) || '').trim();
      let idx = list.findIndex(c => c.role === r && String(c.targetId || c.storeId || '') === tid);
      if (idx < 0 && nmClean) {
        idx = list.findIndex(c => c.role === r && !c.targetId && cleanWho(c.who).toLowerCase() === nmClean.toLowerCase());
      }
      let rec;
      if (idx >= 0) {
        rec = list.splice(idx, 1)[0];
        rec.id = canonId;
        rec.targetId = tid;
        if (r === 'store') rec.storeId = tid;
        if (nmClean && nmClean !== tid) rec.who = nmClean;
        if (metaPhone) rec.phone = metaPhone;
      } else {
        rec = {
          id: canonId,
          who: nmClean.slice(0, 120),
          role: r,
          targetId: tid,
          storeId: r === 'store' ? tid : '',
          phone: metaPhone,
          unread: 0,
          msgs: []
        };
      }
      rec.msgs = Array.isArray(rec.msgs) ? rec.msgs : [];
      rec.msgs.push({ from: dir, text: clean, ts: Date.now() });
      if (rec.msgs.length > 100) rec.msgs = rec.msgs.slice(-100);
      rec.unread = dir === 'them' ? (Number(rec.unread || 0) + 1) : 0;
      list.unshift(rec);
      await publishConfig('live_chats', list);
      return list;
    }
  };
  window.SARGA_PORTAL = PORTAL;

  // ===== BOOT SEQUENCE (CACHE-FIRST FOR 256 KBIT/S) =====
  function boot() {
    watchStoreMount();
    // 1) Instantly apply cached config (zero network delay)
    Object.keys(configStore).forEach(k => {
      applyConfigRow({ key: k, value: configStore[k] }, 'cache');
    });

    // 2) Connect Supabase in background (single lightweight Realtime channel)
    getClient().then(async client => {
      if (!client) return;
      window.SARGA_SB = client;
      await refreshConfigs();
      syncServerLegalAcceptance(client);

      try {
        client.channel('sarga_global_bridge_' + PORTAL)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'sarga_config' }, payload => {
            if (payload && payload.new) applyConfigRow(payload.new, 'realtime');
          })
          .subscribe();
      } catch {}

      startStoreHeartbeat(client);
      startCourierTelemetry(client);
      syncStoreSessionBinding(client);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();