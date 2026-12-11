(() => {
  'use strict';
  if (document.getElementById('paruuMagicalHub')) return;

  const css = document.createElement('style');
  css.textContent = `
  #paruuMagicalHub{min-height:0;padding:18px 12px 28px;box-sizing:border-box;background:radial-gradient(ellipse at 50% 35%,#071c30 0%,#020812 58%,#01040a 100%);color:#e7faff;font-family:inherit}
  #paruuMagicalHub *{box-sizing:border-box}
  .pn-wrap{width:min(100%,1100px);margin:auto}
  .pn-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:10px}
  .pn-brand{font-size:20px;font-weight:800;letter-spacing:5px;color:#dffcff;text-shadow:0 0 18px #00cfff}
  .pn-brand small{display:block;font-size:8px;letter-spacing:3px;color:#5e9eaf;margin-top:4px}
  .pn-head-actions{display:flex;gap:8px}
  .pn-btn{border:1px solid #17647c;background:#061725;color:#bdf7ff;border-radius:8px;padding:9px 13px;font-size:10px;letter-spacing:1px;cursor:pointer}
  .pn-btn:active,.pn-node:active{transform:scale(.97)}
  .pn-layout{display:grid;grid-template-columns:160px minmax(180px,1fr) 185px;gap:14px;align-items:stretch}
  .pn-panel{position:relative;border:1px solid #12445b;background:linear-gradient(145deg,#071725eF,#030b16f5);border-radius:13px;box-shadow:0 0 22px #00bce812,inset 0 0 24px #087b9b0b;padding:14px}
  .pn-left{display:flex;flex-direction:column;justify-content:center;gap:12px}
  .pn-kicker{font-size:9px;letter-spacing:2px;color:#6395a8;margin-bottom:3px}
  .settings-icon-nav{display:flex;flex-direction:column;gap:8px;width:100%;margin:0 0 14px}
  .settings-view[hidden]{display:none!important}
  .settings-status-grid{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}
  .settings-back{display:block;width:100%;margin:0 0 12px;padding:9px 11px;border:1px solid #245267;border-radius:8px;background:#061725;color:#55dfff;text-align:left;font:700 10px inherit;letter-spacing:1px;cursor:pointer}
  .settings-section-title{margin:4px 0 12px;color:#dffaff;font-size:12px;letter-spacing:1px}

  .pn-node{display:flex;align-items:center;gap:10px;width:100%;min-height:58px;padding:9px;border-radius:9px;background:#061725;color:#dffaff;text-align:left;border:1px solid var(--c);box-shadow:inset 0 0 15px color-mix(in srgb,var(--c) 10%,transparent),0 0 12px color-mix(in srgb,var(--c) 15%,transparent);cursor:pointer}
  .pn-node .pn-symbol{width:34px;height:34px;display:grid;place-items:center;border:1px solid var(--c);border-radius:8px;color:var(--c);font-size:19px;text-shadow:0 0 10px var(--c);flex-shrink:0}
  .pn-node b{font-size:10px;letter-spacing:1px}
  .pn-node small{display:block;color:#789cac;font-size:8px;margin-top:4px;letter-spacing:.5px}
  .pn-memory{--c:#39eaff}.pn-skills{--c:#55f5b1}.pn-character{--c:#ff68a8}.pn-settings{--c:#7aaeff}
  .pn-core{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:320px;overflow:hidden;background:radial-gradient(ellipse at center,#06334a66,transparent 65%),linear-gradient(145deg,#061827,#020812)}
  .pn-core:before{content:"";position:absolute;inset:10px;border:1px solid #0d526b;border-radius:9px;pointer-events:none}
  .pn-orb{width:clamp(125px,24vw,205px);aspect-ratio:1;border-radius:50%;position:relative;display:grid;place-items:center;margin:14px auto 20px;background:radial-gradient(circle at 38% 32%,#c7ffff 0%,#3beaff 7%,#087cae 23%,#062b56 48%,#020b1a 70%);box-shadow:0 0 18px #00dfff,0 0 55px #008bff88,inset 0 0 35px #7affff77;animation:pnPulse 4s ease-in-out infinite}
  .pn-orb:before,.pn-orb:after{content:"";position:absolute;inset:-13px;border:1px solid #27dfff88;border-radius:50%;transform:rotateX(68deg);box-shadow:0 0 15px #00cfff55}
  .pn-orb:after{inset:-23px;transform:rotateY(68deg);border-color:#6d9dff66}
  .pn-orb-core{width:35%;height:35%;border-radius:50%;background:#dfffff;box-shadow:0 0 20px 8px #28eaff,0 0 55px #008dff}
  @keyframes pnPulse{50%{filter:brightness(1.3);transform:scale(1.035)}}
  .pn-core-title{font-size:15px;letter-spacing:5px;color:#d8fbff;text-shadow:0 0 14px #00dfff}
  .pn-status{font-size:9px;color:#74a9bb;letter-spacing:2px;margin:8px 0 17px}
  .pn-status i{display:inline-block;width:7px;height:7px;background:#4dffc3;border-radius:50%;box-shadow:0 0 10px #4dffc3;margin-right:7px}
  .pn-core-actions{display:flex;gap:10px;align-items:center}
  .pn-start{border:1px solid #24d9ed;background:#073448;color:#cfffff;padding:11px 23px;border-radius:7px;letter-spacing:2px;font-size:10px;font-weight:bold;box-shadow:0 0 17px #00dfff33;cursor:pointer}
  .pn-mic{width:42px;height:42px;border-radius:50%;border:1px solid #42eaff;background:#06263a;color:#bfffff;font-size:18px;box-shadow:0 0 15px #00dfff55;cursor:pointer}
  .pn-right{display:flex;flex-direction:column;gap:10px}
  .pn-tool{display:flex;align-items:center;gap:10px;width:100%;padding:12px 10px;border:1px solid #174c64;border-radius:9px;background:#061725;color:#d9faff;text-align:left;cursor:pointer}
  .pn-tool span{font-size:19px;color:#55dfff;width:25px;text-align:center}
  .pn-tool b{font-size:10px;letter-spacing:1px}
  .pn-tool small{display:block;font-size:8px;color:#7195a6;margin-top:4px}
  .pn-visual{margin-top:14px;min-height:145px;padding:15px;border:1px solid #176078;border-radius:12px;background:linear-gradient(120deg,#061725,#04101e);box-shadow:inset 0 0 30px #00bfff0d}
  .pn-visual-head{display:flex;justify-content:space-between;align-items:center}
  .pn-visual-title{font-size:11px;letter-spacing:3px;color:#b9f5ff}
  .pn-live{font-size:8px;color:#5fffc5;letter-spacing:1px}
  .pn-visual-content{margin-top:18px;min-height:65px;display:flex;align-items:center;justify-content:center;gap:8px;color:#557f91;font-size:10px;letter-spacing:1px;text-align:center}
  .pn-bars{height:45px;display:flex;align-items:center;gap:4px}
  .pn-bars i{display:block;width:3px;height:var(--h);border-radius:5px;background:#21dfff;box-shadow:0 0 8px #00cfff}
  .pn-foot{text-align:center;color:#456c7d;font-size:8px;letter-spacing:3px;margin-top:15px}
  .pn-modal{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;padding:18px;background:#010710dd;backdrop-filter:blur(10px)}
  .pn-modal.open{display:flex}
  .pn-dialog{width:min(100%,410px);max-height:82vh;overflow:auto;border:1px solid #28cfe8;border-radius:14px;padding:20px;background:linear-gradient(145deg,#092333,#020b16);box-shadow:0 0 35px #00cfff44}
  .pn-dialog h3{font-size:14px;letter-spacing:2px;color:#bafaff}
  .pn-dialog p{font-size:12px;line-height:1.6;color:#a1c3d0}
  .pn-close{float:right;border:0;background:none;color:#caffff;font-size:24px}
  .pn-input{width:100%;padding:12px;border:1px solid #24677c;border-radius:8px;background:#03131f;color:white;margin:8px 0}
  .pn-save{padding:10px 15px;border:1px solid #24d9ed;border-radius:7px;background:#073448;color:white}
  .pn-item{padding:10px;margin:7px 0;border:1px solid #245568;border-radius:8px;color:#d8faff;font-size:12px;overflow-wrap:anywhere}
  #paruuMagicalHub~.unused{display:none}
  .main-content,.bottom-nav{display:none!important}
  @media(max-width:650px){
    #paruuMagicalHub{padding:12px 9px 25px}
    .pn-layout{grid-template-columns:1fr 1fr;gap:9px}
    .pn-left{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .pn-left .pn-kicker{grid-column:1/-1}
    .pn-node{min-height:49px;padding:7px}
    .pn-node .pn-symbol{width:29px;height:29px;font-size:16px}
    .pn-node b{font-size:9px}
    .pn-core{grid-column:1/-1;grid-row:2;min-height:270px}
    .pn-right{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
    .pn-tool{padding:10px 5px;flex-direction:column;text-align:center;gap:5px}
    .pn-tool b{font-size:8px}
    .pn-tool small{font-size:7px}
    .pn-visual{margin-top:10px;min-height:125px}
    .pn-brand{font-size:17px}
  }
  `;
  document.head.appendChild(css);

  const screen = document.createElement('section');
  screen.id = 'paruuMagicalHub';
  screen.innerHTML = `
    <div class="pn-wrap">
      <header class="pn-head">
        <div class="pn-brand">PARUU<small>PERSONAL AI INTELLIGENCE</small></div>
        <div class="pn-head-actions">
          <button class="pn-btn" data-ph="classic">CHAT</button>
          <button class="pn-btn" data-ph="settings">⚙</button>
        </div>
      </header>
      <div class="pn-layout">
        <nav class="pn-panel pn-left">
          <div class="pn-kicker">CONTROL MATRIX</div>
          <button class="pn-node pn-memory" data-ph="memory"><span class="pn-symbol">✧</span><span><b>MEMORY</b><small>PERSONAL DATA</small></span></button>
          <button class="pn-node pn-skills" data-ph="skills"><span class="pn-symbol">⌘</span><span><b>SKILLS</b><small>AI CAPABILITIES</small></span></button>
          <button class="pn-node pn-character" data-ph="character"><span class="pn-symbol">◇</span><span><b>CHARACTER</b><small>VOICE & PERSONALITY</small></span></button>
          <button class="pn-node pn-settings" data-ph="settings"><span class="pn-symbol">⚙</span><span><b>SETTINGS</b><small>SYSTEM CONTROL</small></span></button>
        </nav>
        <section class="pn-panel pn-core">
          <div class="pn-kicker">NEURAL INTERFACE / ONLINE</div>
          <div class="pn-orb"><div class="pn-orb-core"></div></div>
          <div class="pn-core-title">PARUU AI CORE</div>
          <div class="pn-status"><i></i>SYSTEM READY</div>
          <div class="pn-core-actions">
            <button class="pn-start" data-ph="mic">START CONVERSATION</button>
            <button class="pn-mic" data-ph="mic" aria-label="Microphone">♩</button>
          </div>
        </section>
        <aside class="pn-panel pn-right">
          <div class="pn-kicker">QUICK ACCESS</div>
        </aside>
      </div>
      <section class="pn-visual">
        <div class="pn-visual-head"><div class="pn-visual-title">▦ &nbsp; VISUAL HUB</div><div class="pn-live">● LIVE INTERFACE</div></div>
        <div class="pn-visual-content" id="pnVisualContent">
          <div class="pn-bars">${[12,25,38,19,31,44,22,35,15,28,40,18,33,12,25,38,19,31,44,22,35,15,28,40].map(h=>`<i style="--h:${h}px"></i>`).join('')}</div>
          <span>PARUU VISUAL SYSTEM STANDBY</span>
        </div>
      </section>
      <footer class="pn-foot">✦ &nbsp; PARUU / YOUR INTELLIGENT COMPANION &nbsp; ✦</footer>
    </div>`;
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.insertAdjacentElement('afterend', screen);
  else document.body.prepend(screen);

  const modal = document.createElement('div');
  modal.className = 'pn-modal';
  modal.innerHTML = '<div class="pn-dialog"><button class="pn-close" aria-label="Close">×</button><div class="pn-content"></div></div>';
  document.body.appendChild(modal);
  const content = modal.querySelector('.pn-content');
  const close = () => modal.classList.remove('open');
  const open = (title, body) => {
    content.innerHTML = `<h3>${title}</h3>${body}`;
    modal.classList.add('open');
  };
  modal.querySelector('.pn-close').addEventListener('click', close);
  modal.addEventListener('click', e => { if(e.target===modal) close(); });
  const clickExisting = selector => {
    const el = document.querySelector(selector);
    if(el){ close(); el.click(); return true; }
    return false;
  };
  function showHistory(){
    if (clickExisting('[data-panel="conversation"]')) return;
    open('◷ HISTORY', '<p>Your conversations with PARUU appear here.</p><div id="pnHistoryList"></div>');
    const list = content.querySelector('#pnHistoryList');
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem('paruuChatHistory') || '[]'); } catch (_) {}
    saved.forEach(entry => {
      const item = document.createElement('div');
      item.className = 'pn-item';
      if (entry.id) item.dataset.liveId = entry.id;
      const label = document.createElement('strong');
      label.textContent = entry.role === 'user' ? 'आपने कहा' : 'PARUU';
      const message = document.createElement('p');
      message.textContent = entry.text || '';
      item.append(label, message);
      list.appendChild(item);
    });
    if (!saved.length) list.innerHTML = '<p class="pn-history-empty">No conversations yet. Start talking to PARUU.</p>';
  }

  function handleChatEvent(event, final = false) {
    const role = event.detail?.role === 'user' ? 'user' : 'assistant';
    const text = String(event.detail?.text || '');
    const id = event.detail?.id ? String(event.detail.id) : '';

    let saved = [];
    try { saved = JSON.parse(localStorage.getItem('paruuChatHistory') || '[]'); } catch (_) {}

    let entry = id ? saved.find(item => item.id === id) : null;
    if (entry) {
      entry.text = text;
      entry.time = Date.now();
      if (final) delete entry.live;
    } else {
      entry = { role, text, time: Date.now() };
      if (id) entry.id = id;
      if (id && !final) entry.live = true;
      saved.push(entry);
    }

    try { localStorage.setItem('paruuChatHistory', JSON.stringify(saved.slice(-200))); } catch (_) {}

    const list = content.querySelector('#pnHistoryList');
    if (!list) return;
    list.querySelector('.pn-history-empty')?.remove();

    let item = id ? Array.from(list.children).find(el => el.dataset.liveId === id) : null;
    if (!item) {
      item = document.createElement('div');
      item.className = 'pn-item';
      if (id) item.dataset.liveId = id;
      const label = document.createElement('strong');
      label.textContent = role === 'user' ? 'आपने कहा' : 'PARUU';
      const message = document.createElement('p');
      item.append(label, message);
      list.appendChild(item);
    }

    item.querySelector('p').textContent = text;
    list.scrollIntoView({ block: 'nearest' });
  }

  document.addEventListener('paruu:chat-live', event => handleChatEvent(event, false));
  document.addEventListener('paruu:chat-message', event => handleChatEvent(event, true));

  function showMemory(){
    open('✧ MEMORY', '<p>Save your personal notes on this device.</p><input class="pn-input" id="pnMemoryInput" placeholder="Write a memory..."><button class="pn-save" id="pnMemorySave">SAVE MEMORY</button><div id="pnMemoryList"></div>');
    const list=content.querySelector('#pnMemoryList');
    const render=()=>{
      list.replaceChildren();
      const items=JSON.parse(localStorage.getItem('paruu_hub_memory')||'[]');
      items.forEach((v,i)=>{
        const el=document.createElement('div');el.className='pn-item';el.textContent=v;el.title='Tap to delete';
        el.onclick=()=>{items.splice(i,1);localStorage.setItem('paruu_hub_memory',JSON.stringify(items));render();};
        list.appendChild(el);
      });
      if(!items.length)list.textContent='No saved memories yet.';
    };
    content.querySelector('#pnMemorySave').onclick=()=>{
      const input=content.querySelector('#pnMemoryInput');const value=input.value.trim();if(!value)return;
      const items=JSON.parse(localStorage.getItem('paruu_hub_memory')||'[]');items.push(value);
      localStorage.setItem('paruu_hub_memory',JSON.stringify(items));input.value='';render();
    };
    render();
  }
  function showNotes(){
    open('▤ NOTES','<p>Your private notes are stored in this browser.</p><textarea class="pn-input" id="pnNotes" rows="5" placeholder="Write your notes..."></textarea><button class="pn-save" id="pnNotesSave">SAVE NOTES</button><p id="pnNotesStatus"></p>');
    const area=content.querySelector('#pnNotes');area.value=localStorage.getItem('paruu_hub_notes')||'';
    content.querySelector('#pnNotesSave').onclick=()=>{localStorage.setItem('paruu_hub_notes',area.value);content.querySelector('#pnNotesStatus').textContent='Notes saved on this device.';};
  }
  function showSkills(){
    open('⌘ SKILLS','<p>Choose an existing PARUU capability.</p><button class="pn-item" data-skill="mic">🎙 Voice input</button><button class="pn-item" data-skill="chat">◉ AI conversation</button><button class="pn-item" data-skill="voice">♫ Voice settings</button><button class="pn-item" data-skill="music">♪ Background ambience</button>');
    content.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>runAction(b.dataset.skill));
  }
  function runAction(action){
    if(action==='mic'){close();return clickExisting('#micToggle')||clickExisting('[data-action="mic"]');}
    if(action==='music')return clickExisting('.music-toggle');
    if(action==='history'){close();showHistory();return true;}
    if(action==='chat'||action==='classic')return clickExisting('[data-panel="conversation"]');
    if(action==='voice')return clickExisting('[data-panel="voice"]');
    if(action==='settings')return clickExisting('[data-panel="settings"]');
    if(action==='terminate'){close();return clickExisting('#micToggle')||clickExisting('[data-action="mic"]');}
  }
  screen.addEventListener('click',e=>{
    const b=e.target.closest('[data-ph]');if(!b)return;
    const a=b.dataset.ph;
    if(a==='memory')showMemory();
    else if(a==='skills')showSkills();
    else if(a==='notes')showNotes();
    else if(a==='character')open('◇ CHARACTER','<p><strong>PARUU</strong> — Hindi-first personal AI companion.</p><p>Warm, friendly and natural conversation.</p>');
    else runAction(a);
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-settings-action]');
    if (!button) return;
    const action = button.dataset.settingsAction;
    if (action === 'voice') {
      clickExisting('[data-panel="voice"]');
    } else if (action === 'history' || action === 'notes') {
      document.querySelector('#closeDialog')?.click();
      if (action === 'history') showHistory();
      else showNotes();
    }
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});

  const syncPanelHeights = () => {
    const left = screen.querySelector('.pn-left');
    const right = screen.querySelector('.pn-right');
    if (!left || !right) return;

    if (window.innerWidth <= 650) {
      right.style.minHeight = '0';
      right.style.height = `${left.getBoundingClientRect().height}px`;
    } else {
      right.style.height = '';
      right.style.minHeight = '';
    }
  };

  requestAnimationFrame(syncPanelHeights);
  window.addEventListener('resize', syncPanelHeights, { passive: true });

  if (window.ResizeObserver) {
    const panelObserver = new ResizeObserver(syncPanelHeights);
    const leftPanel = screen.querySelector('.pn-left');
    if (leftPanel) panelObserver.observe(leftPanel);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncPanelHeights);
  }
})();
