// Sarga Release Pack (2026-12-30)
/* ============================================================================
 * SARGA PANEL SOHBET v2.0 (sarga-panel-chat.js)
 * Dükkan (Desktop) ve Kurye (Mobile-Only) için Admin HQ "Anlık Mesajlaşma"
 * (live_chats / chat_cfg) ile çift yönlü, atomik ve canlı senkronize modül.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CFG_KEY = 'live_chats';
  const CFG_CHAT_CFG = 'chat_cfg';
  const BRIDGE_CACHE_KEY = 'sarga_bridge_cfg_cache_v3';
  const MAX_LEN = 500;

  function detectPortal() {
    if (global.SARGA_BRIDGE && typeof global.SARGA_BRIDGE.getPortal === 'function') {
      const p = global.SARGA_BRIDGE.getPortal();
      if (p === 'store' || p === 'courier') return p;
    }
    const meta = document.querySelector('meta[name="sarga-portal"]');
    const mv = meta && meta.getAttribute('content') ? meta.getAttribute('content').trim().toLowerCase() : '';
    if (mv === 'courier' || mv === 'store') return mv;
    if (global.__DUKAN && global.__DUKAN.state) return 'store';
    if (/kurye|courier/i.test(location.pathname + ' ' + document.title)) return 'courier';
    return 'store';
  }

  function getIdentity(portal) {
    if (portal === 'store') {
      if (global.__DUKAN && global.__DUKAN.state) {
        if (!global.__DUKAN.state.session) return null;
        const ctx = global.__DUKAN;
        const id = ctx.sid ? String(ctx.sid() || '').trim() : '';
        if (!id) return null;
        const st = ctx.currentStore ? ctx.currentStore() : null;
        return {
          id,
          name: (st && st.name) || id,
          role: 'store',
          enabledKey: 'store',
          tagLabel: 'İşletme',
          subLabel: 'Sarga Merkez · Canlı destek hattı',
          routeLabel: 'Admin paneline canlı bildirim olarak düşer'
        };
      }
      // Fallback only if __DUKAN is not mounted; strictly require active sm_partner_session
      let ses = null;
      try { ses = JSON.parse(localStorage.getItem('sm_partner_session') || 'null'); } catch {}
      if (ses && ses.storeId) {
        return {
          id: String(ses.storeId),
          name: String(ses.name || ses.storeId),
          role: 'store',
          enabledKey: 'store',
          tagLabel: 'İşletme',
          subLabel: 'Sarga Merkez · Canlı destek hattı',
          routeLabel: 'Admin paneline canlı bildirim olarak düşer'
        };
      }
      return null;
    }

    // Courier portal identity (strictly require authenticated courier session)
    let prof = null;
    try {
      prof = JSON.parse(localStorage.getItem('sm_kurye_prof_v4') || 'null');
    } catch {}
    if (!prof || prof.authOk !== true || !prof.name || !prof.phone) return null;
    const id = String(prof.id || prof.phone || prof.name).trim();
    const name = String(prof.name || id).trim();
    const phone = String(prof.phone || '').trim();
    return {
      id,
      name,
      phone,
      role: 'courier',
      enabledKey: 'courier',
      tagLabel: 'Kurye',
      subLabel: 'Sarga Merkez · Dispatch & saha hattı',
      routeLabel: 'Admin Dispatch paneline canlı düşer'
    };
  }

  function readCfg(key, fallback) {
    try {
      if (global.SARGA_BRIDGE && typeof global.SARGA_BRIDGE.getConfig === 'function') {
        const v = global.SARGA_BRIDGE.getConfig(key);
        if (v !== undefined && v !== null) return v;
      }
      const raw = localStorage.getItem(BRIDGE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed[key] !== undefined && parsed[key] !== null) return parsed[key];
      }
    } catch {}
    return fallback;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function fmtTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) + ' ' +
           d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }

  const QUICK_REPLIES = {
    store: [
      'Sipariş hazır, kurye bekleniyor.',
      'Mutfakta yoğunluk var, +10 dk eklendi.',
      'Eksik ürün için bilgi veriyoruz.'
    ],
    courier: [
      'Siparişi teslim aldım, yoldayım.',
      'Adrese ulaştım, müşteriye ulaşılamıyor.',
      'Teslimat tamamlandı.'
    ]
  };

  const state = {
    open: false,
    sending: false,
    lastSig: ''
  };

  function ensureStyles() {
    if (document.getElementById('sargaPanelChatStyles')) return;
    const st = document.createElement('style');
    st.id = 'sargaPanelChatStyles';
    st.textContent = `
      /* === SOHBET MODALI — SARGA v6 ESTETİK === */
      .spc-modal{
        position:fixed;inset:0;z-index:145;background:rgba(15,23,42,.48);
        backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
        display:none;align-items:center;justify-content:center;padding:20px
      }
      .spc-modal.open{display:flex}
      .spc-shell{
        width:min(880px,94vw);height:min(580px,85vh);
        background:var(--card,#ffffff);color:var(--ink,#0f172a);
        border:1px solid var(--border-hi,rgba(15,23,42,.12));border-radius:20px;
        box-shadow:0 28px 70px rgba(15,23,42,.22);
        display:flex;flex-direction:column;overflow:hidden;font-family:inherit
      }
      .spc-top{
        padding:16px 20px;border-bottom:1px solid var(--border,rgba(15,23,42,.08));
        display:flex;align-items:center;justify-content:space-between;gap:12px
      }
      .spc-close{
        width:34px;height:34px;border-radius:10px;border:1px solid var(--border,rgba(15,23,42,.1));
        background:var(--soft,#f1f5f9);color:var(--ink2,#334155);
        font-size:14px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center
      }
      .spc-close:hover{background:var(--soft2,#e2e8f0);color:var(--ink,#0f172a)}
      .spc-body{flex:1;min-height:0;display:grid;grid-template-columns:256px minmax(0,1fr)}
      .spc-list{
        border-right:1px solid var(--border,rgba(15,23,42,.08));padding:14px;
        display:flex;flex-direction:column;gap:8px;overflow-y:auto;background:var(--surface,#f8fafc)
      }
      .spc-thread{
        border:1px solid rgba(5,150,105,.28);background:rgba(5,150,105,.07);border-radius:13px;
        padding:12px 13px;text-align:left;display:flex;flex-direction:column;gap:4px;cursor:default
      }
      .spc-tag{
        font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;
        background:rgba(5,150,105,.14);color:#047857;display:inline-block;width:fit-content
      }
      .spc-main{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-height:0}
      .spc-head{
        display:flex;align-items:flex-start;justify-content:space-between;gap:10px;
        padding-bottom:11px;border-bottom:1px solid var(--border,rgba(15,23,42,.08))
      }
      .spc-pill{
        font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;white-space:nowrap
      }
      .spc-pill.ok{background:rgba(5,150,105,.12);color:#047857}
      .spc-pill.off{background:rgba(220,38,38,.10);color:#dc2626}
      .spc-msgs{
        flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;
        gap:9px;padding:4px 4px 4px 0
      }
      .spc-msg{
        max-width:74%;padding:10px 14px;border-radius:14px;font-size:13px;line-height:1.48;
        display:flex;flex-direction:column;gap:4px;word-break:break-word
      }
      .spc-msg.me{align-self:flex-end;background:#0f172a;color:#f8fafc;border-bottom-right-radius:5px}
      .spc-msg.them{
        align-self:flex-start;background:var(--soft,#f1f5f9);color:var(--ink,#0f172a);
        border:1px solid var(--border,rgba(15,23,42,.08));border-bottom-left-radius:5px
      }
      .spc-msg time{font-size:10px;opacity:.68}
      .spc-quick{display:flex;gap:6px;flex-wrap:wrap}
      .spc-quick button{
        min-height:31px;padding:4px 12px;border-radius:999px;
        border:1px solid var(--border-hi,rgba(15,23,42,.14));background:var(--card,#fff);
        color:var(--ink2,#334155);font-size:11.5px;font-weight:600;cursor:pointer
      }
      .spc-quick button:hover:not(:disabled){border-color:#059669;color:#047857;background:rgba(5,150,105,.06)}
      .spc-quick button:disabled{opacity:.45;cursor:not-allowed}
      .spc-form{display:flex;gap:8px}
      .spc-inp{
        flex:1;min-width:0;height:42px;padding:0 14px;border-radius:11px;
        border:1px solid var(--border-hi,rgba(15,23,42,.16));
        background:var(--input,#fff);color:var(--ink,#0f172a);font-size:13px;outline:none
      }
      .spc-inp:focus{border-color:#059669;box-shadow:0 0 0 3px rgba(5,150,105,.14)}
      .spc-send{
        height:42px;padding:0 20px;border-radius:11px;border:none;
        background:#0f172a;color:#fff;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap
      }
      .spc-send:hover:not(:disabled){background:#1e293b}
      .spc-send:disabled{opacity:.45;cursor:not-allowed}

      /* === KURYE PANELİ — MOBILE-ONLY ALT ÇEKMECE (ONE-HANDED) === */
      .spc-modal.is-courier{
        align-items:flex-end;justify-content:center;padding:0
      }
      .spc-modal.is-courier .spc-shell{
        width:100%;max-width:520px;height:84vh;max-height:84vh;
        border-radius:24px 24px 0 0;border:none;border-top:1px solid var(--border,rgba(15,23,42,.12));
        padding-bottom:env(safe-area-inset-bottom)
      }
      .spc-handle{
        width:40px;height:4px;border-radius:999px;background:var(--soft2,#cbd5e1);
        margin:9px auto 0;flex-shrink:0
      }
      .spc-modal.is-courier .spc-top{padding:10px 16px 12px}
      .spc-modal.is-courier .spc-close{width:38px;height:38px;border-radius:12px}
      .spc-modal.is-courier .spc-body{display:flex;flex-direction:column}
      .spc-modal.is-courier .spc-list{display:none}
      .spc-modal.is-courier .spc-main{flex:1;padding:12px 14px 14px;gap:10px}
      .spc-modal.is-courier .spc-head{padding-bottom:8px}
      .spc-modal.is-courier .spc-msg{max-width:85%;font-size:13.5px;padding:10px 13px}
      .spc-modal.is-courier .spc-quick{
        flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px
      }
      .spc-modal.is-courier .spc-quick::-webkit-scrollbar{display:none}
      .spc-modal.is-courier .spc-quick button{
        flex-shrink:0;min-height:36px;padding:0 12px;font-size:12px;border-radius:999px
      }
      .spc-modal.is-courier .spc-inp{height:46px;font-size:16px;border-radius:13px}
      .spc-modal.is-courier .spc-send{height:46px;padding:0 18px;font-size:13.5px;border-radius:13px}
    `;
    document.head.appendChild(st);
  }

  function cleanPh(s) {
    return String(s || '').replace(/\D+/g, '');
  }

  function findMyChats(ident) {
    const raw = readCfg(CFG_KEY, []);
    const list = Array.isArray(raw) ? raw : [];
    const myId = String(ident.id || '').trim();
    const myPh = cleanPh(ident.phone || '');
    const myName = String(ident.name || '').trim().toLowerCase();
    return list.filter(c => {
      if (!c || c.role !== ident.role) return false;
      const tid = String(c.targetId || c.storeId || '').trim();
      if (tid && myId && tid === myId) return true;
      if (ident.role === 'courier' && myPh.length >= 6) {
        const cPh = cleanPh(c.phone || tid || '');
        if (cPh.length >= 6 && (cPh === myPh || cPh.endsWith(myPh.slice(-8)) || myPh.endsWith(cPh.slice(-8)))) return true;
      }
      if (!tid && myName && String(c.who || '').replace(/\s*\((?:Dükkan|İşletme|Kurye|Müşteri)\)\s*$/i, '').trim().toLowerCase() === myName) return true;
      return false;
    });
  }

  function computeUnread(ident, chats) {
    const seen = Number(localStorage.getItem('spc_seen_' + ident.role + '_' + ident.id) || 0);
    let cnt = 0;
    chats.forEach(c => {
      (c.msgs || []).forEach(m => {
        if (m && m.from === 'me' && Number(m.ts || 0) > seen) cnt++;
      });
    });
    return cnt;
  }

  function markSeen(ident) {
    if (!ident) return;
    try { localStorage.setItem('spc_seen_' + ident.role + '_' + ident.id, String(Date.now())); } catch {}
  }

  async function sendMessage(text) {
    const clean = String(text || '').trim().slice(0, MAX_LEN);
    if (!clean || state.sending) return;
    const portal = detectPortal();
    const ident = getIdentity(portal);
    if (!ident) return;

    const chatCfg = readCfg(CFG_CHAT_CFG, { store: true, courier: true, customer: false }) || {};
    if (chatCfg[ident.enabledKey] === false) return;

    state.sending = true;
    markSeen(ident);
    try {
      const whoLabel = ident.name;
      if (global.SARGA_BRIDGE && typeof global.SARGA_BRIDGE.appendLiveChatMessage === 'function') {
        await global.SARGA_BRIDGE.appendLiveChatMessage(ident.role, ident.id, whoLabel, 'them', clean, { phone: ident.phone || '' });
      } else {
        const all = Array.isArray(readCfg(CFG_KEY, [])) ? JSON.parse(JSON.stringify(readCfg(CFG_KEY, []))) : [];
        let rec = all.find(c => c && c.role === ident.role && String(c.targetId || c.storeId || '') === String(ident.id));
        if (!rec) {
          rec = { id: 'ch_' + ident.role + '_' + ident.id, who: whoLabel, role: ident.role, targetId: ident.id, storeId: portal === 'store' ? ident.id : '', phone: ident.phone || '', unread: 0, msgs: [] };
          all.unshift(rec);
        }
        rec.msgs = Array.isArray(rec.msgs) ? rec.msgs : [];
        rec.msgs.push({ from: 'them', text: clean, ts: Date.now() });
        rec.unread = Number(rec.unread || 0) + 1;
        rec.who = whoLabel;
        if (global.SARGA_BRIDGE && typeof global.SARGA_BRIDGE.publishConfig === 'function') {
          await global.SARGA_BRIDGE.publishConfig(CFG_KEY, all);
        }
      }
    } finally {
      state.sending = false;
      render(true);
    }
  }

  let lastUnread = 0;
  let lastChannelOn = true;

  function emitChatStatus(portal, unread, channelOn, authenticated) {
    lastUnread = unread;
    lastChannelOn = channelOn;
    try {
      window.dispatchEvent(new CustomEvent('sarga:chat-updated', {
        detail: { portal, unread, channelOn, authenticated }
      }));
    } catch {}
  }

  function removeWidgets() {
    state.open = false;
    state.lastSig = '';
    document.getElementById('spcFab')?.remove();
    document.getElementById('spcModal')?.remove();
    emitChatStatus(detectPortal(), 0, false, false);
  }

  function render(force) {
    const portal = detectPortal();
    const ident = getIdentity(portal);
    if (!ident) {
      removeWidgets();
      return;
    }

    ensureStyles();
    const chatCfg = readCfg(CFG_CHAT_CFG, { store: true, courier: true, customer: false }) || {};
    const channelOn = chatCfg[ident.enabledKey] !== false;
    const chats = findMyChats(ident);
    const unread = state.open ? 0 : computeUnread(ident, chats);
    if (state.open) markSeen(ident);

    const mergedMsgs = [];
    chats.forEach(c => (c.msgs || []).forEach(m => { if (m && m.text) mergedMsgs.push(m); }));
    mergedMsgs.sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));

    const sig = [portal, ident.id, ident.name, state.open ? '1' : '0', channelOn ? '1' : '0', unread, mergedMsgs.length, mergedMsgs[mergedMsgs.length - 1]?.ts || 0].join('|');
    if (!force && sig === state.lastSig) return;
    state.lastSig = sig;
    emitChatStatus(portal, unread, channelOn, true);

    // Yüzen "Anlık Mesajlaşma" butonu hem Dükkan hem Kurye panelinde kaldırıldı;
    // sohbet üst çubuktaki mesaj ikonundan ve Destek/Araçlar menüsünden açılır.
    document.getElementById('spcFab')?.remove();

    let modal = document.getElementById('spcModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'spcModal';
      document.body.appendChild(modal);
      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-spc-close]')) {
          state.open = false;
          render(true);
          return;
        }
        const qBtn = e.target.closest('[data-spc-quick]');
        if (qBtn && !qBtn.disabled) {
          sendMessage(qBtn.getAttribute('data-spc-quick'));
        }
      });
      modal.addEventListener('submit', e => {
        if (e.target.id !== 'spcForm') return;
        e.preventDefault();
        const inp = document.getElementById('spcInput');
        const val = (inp && inp.value ? inp.value : '').trim();
        if (!val) return;
        if (inp) inp.value = '';
        sendMessage(val);
      });
    }
    modal.className = 'spc-modal' + (portal === 'courier' ? ' is-courier' : '') + (state.open ? ' open' : '');
    if (!state.open) return;

    const lastMsg = mergedMsgs[mergedMsgs.length - 1];
    const quicks = QUICK_REPLIES[portal] || QUICK_REPLIES.store;
    const msgsHtml = mergedMsgs.length
      ? mergedMsgs.map(m => {
          const isMe = m.from === 'them';
          const cls = isMe ? 'me' : 'them';
          const senderLbl = isMe ? 'Sen' : 'Sarga Merkez';
          return '<div class="spc-msg ' + cls + '"><span style="font-size:10px;font-weight:700;opacity:.72;margin-bottom:1px;">' + esc(senderLbl) + '</span><span>' + esc(m.text) + '</span><time>' + esc(fmtTime(m.ts)) + '</time></div>';
        }).join('')
      : '<div style="margin:auto;font-size:12.5px;color:var(--sub);text-align:center;padding:16px;">Merkez ekibiyle yazışmaya başlamak için aşağıdan mesaj gönderin.</div>';

    // If modal shell is already built for this identity, update ONLY messages & status in-place so the input draft NEVER disappears!
    const existingMsgs = document.getElementById('spcMsgs');
    const existingInp = document.getElementById('spcInput');
    if (existingMsgs && existingInp && modal.dataset.spcIdent === (portal + ':' + ident.id)) {
      const wasAtBottom = (existingMsgs.scrollHeight - existingMsgs.scrollTop - existingMsgs.clientHeight) < 60;
      existingMsgs.innerHTML = msgsHtml;
      if (wasAtBottom) existingMsgs.scrollTop = existingMsgs.scrollHeight;
      const prevEl = document.getElementById('spcThreadPrev');
      if (prevEl) prevEl.textContent = lastMsg ? lastMsg.text : 'Henüz mesaj yok';
      const pillEl = document.getElementById('spcStatusPill');
      if (pillEl) {
        pillEl.className = 'spc-pill ' + (channelOn ? 'ok' : 'off');
        pillEl.textContent = channelOn ? 'Etkin' : 'Kapalı';
      }
      existingInp.disabled = !channelOn;
      existingInp.placeholder = channelOn ? 'Yanıtınızı yazın ve gönderin...' : 'Canlı sohbet kanalı merkez tarafından kapatıldı';
      const sendBtn = modal.querySelector('.spc-send');
      if (sendBtn) sendBtn.disabled = !channelOn;
      modal.querySelectorAll('[data-spc-quick]').forEach(b => { b.disabled = !channelOn; });
      return;
    }

    modal.dataset.spcIdent = portal + ':' + ident.id;
    modal.innerHTML =
      '<div class="spc-shell" role="dialog" aria-modal="true" aria-label="Anlık Mesajlaşma">' +
        (portal === 'courier' ? '<div class="spc-handle" aria-hidden="true"></div>' : '') +
        '<div class="spc-top">' +
          '<div><b style="font-size:15px;display:block;">Anlık Mesajlaşma</b><div style="font-size:11.5px;color:var(--sub);">' + esc(ident.subLabel) + '</div></div>' +
          '<button type="button" class="spc-close" data-spc-close="1" aria-label="Kapat">✕</button>' +
        '</div>' +
        '<div class="spc-body">' +
          '<div class="spc-list">' +
            '<div class="spc-thread">' +
              '<span class="spc-tag">' + esc(ident.tagLabel) + '</span>' +
              '<b style="font-size:13px;">Sarga Merkez</b>' +
              '<span id="spcThreadPrev" style="font-size:11.5px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(lastMsg ? lastMsg.text : 'Henüz mesaj yok') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="spc-main">' +
            '<div class="spc-head">' +
              '<div><b style="font-size:14px;display:block;">Sarga Merkez</b><div style="font-size:11.5px;color:var(--sub);">' + esc(ident.name) + ' · ' + esc(ident.routeLabel) + '</div></div>' +
              '<span id="spcStatusPill" class="spc-pill ' + (channelOn ? 'ok' : 'off') + '">' + (channelOn ? 'Etkin' : 'Kapalı') + '</span>' +
            '</div>' +
            '<div class="spc-msgs" id="spcMsgs">' + msgsHtml + '</div>' +
            '<div class="spc-quick">' +
              quicks.map(q => '<button type="button" data-spc-quick="' + esc(q) + '"' + (channelOn ? '' : ' disabled') + '>' + esc(q) + '</button>').join('') +
            '</div>' +
            '<form class="spc-form" id="spcForm">' +
              '<input id="spcInput" class="spc-inp" maxlength="' + MAX_LEN + '" placeholder="' + (channelOn ? 'Yanıtınızı yazın ve gönderin...' : 'Canlı sohbet kanalı merkez tarafından kapatıldı') + '" autocomplete="off"' + (channelOn ? '' : ' disabled') + ' />' +
              '<button type="submit" class="spc-send"' + (channelOn ? '' : ' disabled') + '>Gönder</button>' +
            '</form>' +
          '</div>' +
        '</div>' +
      '</div>';

    const msgsEl = document.getElementById('spcMsgs');
    if (msgsEl) msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.open) {
      state.open = false;
      render(true);
    }
  });

  window.addEventListener('sarga:config-updated', ev => {
    const k = ev && ev.detail && ev.detail.key;
    if (!k || k === CFG_KEY || k === CFG_CHAT_CFG) render(false);
  });

  window.addEventListener('storage', e => {
    if (e.key === BRIDGE_CACHE_KEY || e.key === 'sm_partner_session' || e.key === 'sm_kurye_prof_v4') {
      render(false);
    }
  });

  global.SARGA_PANEL_CHAT = {
    open() {
      const ident = getIdentity(detectPortal());
      if (!ident) return false;
      state.open = true;
      markSeen(ident);
      render(true);
      setTimeout(() => document.getElementById('spcInput')?.focus(), 50);
      return true;
    },
    close() {
      state.open = false;
      render(true);
    },
    toggle() {
      if (state.open) this.close();
      else this.open();
    },
    refresh() {
      render(true);
    },
    getUnread() {
      return lastUnread;
    },
    isChannelOn() {
      return lastChannelOn;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => render(true), { once: true });
  } else {
    render(true);
  }
  setInterval(() => render(false), 4000);
})(window);
