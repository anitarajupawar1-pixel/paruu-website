(() => {
  'use strict';

  const APP_VERSION = String(window.PARUU_CONFIG?.appVersion || '1.0.0');
  const RELEASES_API = 'https://paruu-update.anitarajupawar1.workers.dev/api/update';
  const AGENT_API_BASE = String(window.PARUU_CONFIG?.agentApiBase || '').replace(/\/$/, '');

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = {
    assistant: 'idle',
    stream: null,
    liveActive: false,
    micPermission: 'unknown',
    microphoneStarting: false,
    recognition: null,
    recognizing: false,
    transcript: '',
    speechVoices: [],
    audioContext: null,
    analyser: null,
    source: null,
    animationFrame: 0,
    startedAt: Date.now(),
    toastTimer: 0,
    previousDialogFocus: null,
    microphoneMessage: '',
    musicEnabled: false,
    elevenLabs: { apiKey: '', voiceId: '' },
    update: { downloadUrl: '', releaseUrl: '' },
    agentHistory: [],
  };

  const ui = {
    stage: $('#orbStage'),
    stateLabel: $('#stateLabel'),
    stateDot: $('#stateDot'),
    visualizerMode: $('#visualizerMode'),
    assistantHeadline: $('#assistantHeadline'),
    assistantSubline: $('#assistantSubline'),
    micToggle: $('#micToggle'),
    micButtonText: $('#micButtonText'),
    privacyNote: $('#privacyNote'),
    waveform: $('#waveform'),
    waveformBadge: $('#waveformBadge'),
    waveformDescription: $('#waveformDescription'),
    deviceMicValue: $('#deviceMicValue'),
    networkValue: $('#networkValue'),
    batteryValue: $('#batteryValue'),
    connectionDot: $('#connectionDot'),
    connectionLabel: $('#connectionLabel'),
    musicToggle: $('#musicToggle'),
    musicToggleText: $('#musicToggleText'),
    backgroundMusic: $('#backgroundMusic'),
    sessionTimer: $('#sessionTimer'),
    sessionTimerSide: $('#sessionTimerSide'),
    dialog: $('#controlDialog'),
    dialogContent: $('#dialogContent'),
    toast: $('#toast'),
  };

  // A neutral, static trace is a visual baseline only; it is replaced by actual
  // analyser readings after the user explicitly grants microphone access.
  const BAR_COUNT = 43;
  const bars = Array.from({ length: BAR_COUNT }, (_, index) => {
    const bar = document.createElement('span');
    bar.className = 'wave-bar';
    bar.style.height = `${2 + ((index * 7) % 4)}px`;
    bar.style.opacity = `${0.25 + ((index * 3) % 5) * 0.045}`;
    ui.waveform.append(bar);
    return bar;
  });

  const stateCopy = {
    idle: { label: 'IDLE', mode: 'STANDBY', title: 'Ready when you are.', sub: 'Gemini Live voice is ready when you want to talk.' },
    listening: { label: 'LISTENING', mode: 'INPUT ACTIVE', title: 'Microphone is active.', sub: 'Gemini Live is receiving microphone audio for real-time conversation.' },
    muted: { label: 'MUTED', mode: 'INPUT PAUSED', title: 'Microphone is off.', sub: 'Gemini Live microphone is off. Start voice input whenever you are ready.' },
    error: { label: 'ERROR', mode: 'CHECK INPUT', title: 'Microphone unavailable.', sub: 'Check browser permission or device availability, then try again.' },
    thinking: { label: 'THINKING', mode: 'AI PROCESSING', title: 'Working through it.', sub: 'This state appears when an AI service reports that it is processing.' },
    speaking: { label: 'SPEAKING', mode: 'VOICE OUTPUT', title: 'Speaking to you.', sub: 'MOON is speaking through the connected voice service.' },
  };

  function setState(next) {
    if (!Object.hasOwn(stateCopy, next)) return;
    state.assistant = next;
    const copy = stateCopy[next];
    ui.stage.dataset.state = next;
    ui.stage.setAttribute('aria-label', `Assistant state: ${copy.label.toLowerCase()}`);
    ui.stateLabel.textContent = copy.label;
    ui.visualizerMode.textContent = copy.mode;
    ui.assistantHeadline.textContent = copy.title;
    ui.assistantSubline.textContent = next === 'error' && state.microphoneMessage
      ? state.microphoneMessage
      : next === 'listening' && state.stream && !state.recognizing
        ? 'Microphone input is measured locally. Browser speech-to-text is unavailable or inactive.'
        : copy.sub;
    ui.stateDot.className = `state-dot ${next === 'error' ? 'is-error' : ''}`;
    window.setParuuHudState?.(next);
    const micActive = Boolean(state.liveActive || state.stream || state.recognizing);
    ui.micToggle.setAttribute('aria-pressed', String(micActive));
    ui.micButtonText.textContent = micActive ? 'Stop listening' : 'Start speaking';
    const micStatus = state.liveActive ? 'Active · Gemini Live'
      : state.recognizing ? 'Listening · speech'
      : state.stream ? 'Active · local'
      : state.micPermission === 'denied' ? 'Blocked'
        : next === 'error' ? 'Unavailable'
          : state.micPermission === 'granted' ? 'Allowed · off' : 'Off';
    ui.deviceMicValue.textContent = micStatus;
    ui.deviceMicValue.className = `metric-value${micActive ? ' is-good' : (state.micPermission === 'denied' || next === 'error') ? ' is-warn' : ''}`;
    ui.waveformBadge.classList.toggle('is-live', micActive);
    ui.waveformBadge.innerHTML = `<i></i> ${state.liveActive || state.stream ? 'GEMINI LIVE' : state.recognizing ? 'VOICE RECOGNITION' : next === 'error' ? 'UNAVAILABLE' : 'WAITING'}`;
    ui.waveformDescription.textContent = state.liveActive ? 'Microphone audio is streaming to Gemini Live.' : state.stream ? (state.analyser ? 'Measured from browser microphone' : 'Microphone active · level unavailable') : state.recognizing ? 'Speech recognition active · level unavailable' : 'No microphone data';
    const navMic = $('[data-action="mic"]');
    if (navMic) navMic.setAttribute('aria-pressed', String(micActive));
    const voiceListen = $('#voiceListen', ui.dialogContent);
    if (voiceListen) {
      voiceListen.textContent = micActive ? 'Stop microphone' : (voiceListen.dataset.idleLabel || 'Start speaking');
      voiceListen.setAttribute('aria-pressed', String(micActive));
    }
    const copyLine = state.liveActive
      ? 'Gemini Live is receiving microphone audio for real-time processing. Stop listening to end audio streaming.'
      : state.recognizing
      ? 'Speech recognition is active.'
      : next === 'listening'
      ? 'Microphone is active.'
      : next === 'error'
        ? 'Microphone access failed. No audio is being captured.'
        : 'Microphone off. No audio is being captured or sent.';
    ui.privacyNote.innerHTML = `<span class="privacy-lock" aria-hidden="true">◈</span> ${copyLine}`;
    if (!state.stream) resetWaveform();
  }

  function resetWaveform() {
    bars.forEach(bar => {
      bar.style.height = '2px';
      bar.style.opacity = '0.24';
    });
    ui.stage.style.setProperty('--input-level', '0');
  }

  function renderAudio() {
    if (!state.analyser || !state.stream) return;
    const timeData = new Uint8Array(state.analyser.fftSize);
    const frequencyData = new Uint8Array(state.analyser.frequencyBinCount);
    const draw = () => {
      if (!state.analyser || !state.stream) return;
      state.analyser.getByteTimeDomainData(timeData);
      state.analyser.getByteFrequencyData(frequencyData);
      let energy = 0;
      for (let i = 0; i < timeData.length; i += 1) {
        const sample = (timeData[i] - 128) / 128;
        energy += sample * sample;
      }
      const rms = Math.sqrt(energy / timeData.length);
      ui.stage.style.setProperty('--input-level', String(Math.min(1, rms * 5)));
      const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.72));
      bars.forEach((bar, index) => {
        const bin = Math.min(usableBins - 1, Math.floor((index / BAR_COUNT) * usableBins));
        const magnitude = frequencyData[bin] / 255;
        const height = 2 + Math.pow(magnitude, 0.8) * 36;
        bar.style.height = `${height.toFixed(1)}px`;
        bar.style.opacity = `${(0.35 + magnitude * 0.65).toFixed(2)}`;
      });
      state.animationFrame = requestAnimationFrame(draw);
    };
    cancelAnimationFrame(state.animationFrame);
    state.animationFrame = requestAnimationFrame(draw);
  }

  function hasMicrophoneInput() {
    return Boolean(document.getElementById('liveBtn') && navigator.mediaDevices?.getUserMedia);
  }

  function isSecureMicrophoneContext() {
    const localHost = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
    return typeof window.isSecureContext === 'boolean'
      ? window.isSecureContext || localHost
      : location.protocol === 'https:' || localHost;
  }

  function microphoneBlockedByPolicy() {
    const policy = document.permissionsPolicy || document.featurePolicy;
    return Boolean(policy?.allowsFeature && !policy.allowsFeature('microphone'));
  }

  function microphoneFailureMessage(error) {
    if (!isSecureMicrophoneContext()) return 'Microphone access requires a secure HTTPS page. Open the HTTPS MOON link and try again.';
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
      return microphoneBlockedByPolicy()
        ? 'This embedded view blocks microphone access. Open MOON directly in Chrome, allow the microphone for the site, and try again.'
        : 'Microphone permission is blocked. Set this site to Allow in browser permissions, then check Android Settings → Apps → your browser → Permissions → Microphone and reload.';
    }
    if (error?.name === 'NotFoundError') return 'No microphone was found. Connect or enable a microphone, then try again.';
    if (error?.name === 'NotReadableError' || error?.name === 'AbortError') return 'The microphone is busy or unavailable. Close other apps using it and try again.';
    if (error?.name === 'OverconstrainedError') return 'The browser could not use this microphone with its current settings. Try another microphone or browser.';
    return 'Microphone could not be started. Check browser and device microphone access, then try again.';
  }

  function setMicrophoneControlsDisabled(disabled) {
    ui.micToggle.disabled = disabled;
    $$('[data-action="mic"]').forEach(button => { button.disabled = disabled; });
    const voiceListen = $('#voiceListen', ui.dialogContent);
    if (voiceListen) voiceListen.disabled = disabled || !hasMicrophoneInput();
  }

  function startMicrophone() {
    const liveButton = document.getElementById('liveBtn');
    if (liveButton) {
      liveButton.click();
      return;
    }
    showToast('Gemini Live voice is not available. Reload MOON and try again.');
  }

  function appendConversationMessage(role, text) {
    document.dispatchEvent(new CustomEvent('paruu:chat-message', {
      detail: { role, text: String(text || '') }
    }));
    const card = $('#conversationCard');
    if (!card) return;
    let thread = $('#conversationThread', card);
    if (!thread) {
      thread = document.createElement('div');
      thread.id = 'conversationThread';
      thread.className = 'conversation-thread';
      $('.conversation-empty', card)?.replaceWith(thread);
    }
    const message = document.createElement('article');
    message.className = `conversation-message is-${role}`;
    const label = document.createElement('strong');
    label.textContent = role === 'user' ? 'You said' : 'MOON';
    const content = document.createElement('p');
    content.textContent = text;
    message.append(label, content);
    thread.append(message);

    const chatHistory = $('#agentHistory', ui.dialogContent);
    if (chatHistory) {
      chatHistory.querySelector('.no-messages')?.remove();
      chatHistory.append(message.cloneNode(true));
      chatHistory.scrollTop = chatHistory.scrollHeight;
    }
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function updateLiveChatMessage(event) {
    const detail = event.detail || {};
    const id = String(detail.id || '');
    const role = detail.role === 'user' ? 'user' : 'assistant';
    const text = String(detail.text || '');
    if (!id) return;

    const card = $('#conversationCard');
    let thread = card && $('#conversationThread', card);

    if (card && !thread) {
      thread = document.createElement('div');
      thread.id = 'conversationThread';
      thread.className = 'conversation-thread';
      $('.conversation-empty', card)?.replaceWith(thread);
      if (!thread.parentNode) card.append(thread);
    }

    const chatHistory = $('#agentHistory', ui.dialogContent);
    const targets = [thread, chatHistory].filter(Boolean);

    targets.forEach(target => {
      let message = Array.from(target.children).find(el => el.dataset.liveId === id);
      if (!message) {
        target.querySelector('.no-messages')?.remove();
        message = document.createElement('article');
        message.className = `conversation-message is-${role}`;
        message.dataset.liveId = id;
        const label = document.createElement('strong');
        label.textContent = role === 'user' ? 'You said' : 'MOON';
        const content = document.createElement('p');
        message.append(label, content);
        target.append(message);
      }

      const content = message.querySelector('p');
      if (content) content.textContent = text;
      target.scrollTop = target.scrollHeight;
    });

    const historyList = document.querySelector('#pnHistoryList');
    if (historyList) {
      let item = Array.from(historyList.children).find(el => el.dataset.liveId === id);
      if (!item) {
        item = document.createElement('div');
        item.className = 'pn-item';
        item.dataset.liveId = id;
        const label = document.createElement('strong');
        label.textContent = role === 'user' ? 'You said' : 'MOON';
        const content = document.createElement('p');
        item.append(label, content);
        historyList.append(item);
      }
      item.querySelector('p').textContent = text;
      const dialog = historyList.closest('.pn-dialog');
      if (dialog) dialog.scrollTop = dialog.scrollHeight;
    }

    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  document.addEventListener('paruu:chat-live', updateLiveChatMessage);
  document.addEventListener('paruu:chat-message', event => {
    if (event.detail?.id) updateLiveChatMessage(event);
  });

  async function playAgentAudio(audioPayload) {
    if (!audioPayload?.base64) return false;
    const binary = Uint8Array.from(atob(audioPayload.base64), character => character.charCodeAt(0));
    const audioUrl = URL.createObjectURL(new Blob([binary], { type: audioPayload.mimeType || 'audio/mpeg' }));
    const audio = new Audio(audioUrl);
    audio.onended = () => URL.revokeObjectURL(audioUrl);
    audio.onerror = () => URL.revokeObjectURL(audioUrl);
    await audio.play();
    return true;
  }

  function speakAgentFallback(text) {
    if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.92;
    utterance.onstart = () => setState('speaking');
    utterance.onend = () => setState('idle');
    utterance.onerror = () => setState('idle');
    window.speechSynthesis.speak(utterance);
  }

  async function sendAgentMessage(text) {
    const subline = $('#assistantSubline');
    if (subline) subline.textContent = 'MOON is thinking…';
    setState('thinking');
    try {
      const response = await fetch(`${AGENT_API_BASE}/api/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, history: state.agentHistory.slice(-10), speak: true }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Agent request failed (${response.status})`);
      state.agentHistory.push({ role: 'user', content: text }, { role: 'assistant', content: payload.reply });
      appendConversationMessage('assistant', payload.reply);
      if (subline) subline.textContent = payload.reply;
      const played = await playAgentAudio(payload.audio);
      if (!played) speakAgentFallback(payload.reply);
      else setState('idle');
    } catch (error) {
      setState('error');
      if (subline) subline.textContent = error.message.includes('OPENAI_API_KEY')
        ? 'OpenAI backend is not configured yet. Add OPENAI_API_KEY on the server.'
        : 'MOON could not reach the secure agent backend.';
      showToast(error.message);
    }
  }

  function refreshSpeechVoices() {
    if (!('speechSynthesis' in window)) return;
    const select = $('#voiceChoice', ui.dialogContent);
    const status = $('#voiceStatus', ui.dialogContent);
    if (!select) return;
    const selected = select.value;
    state.speechVoices = window.speechSynthesis.getVoices();
    select.replaceChildren();
    if (!state.speechVoices.length) {
      select.add(new Option('Browser default (no listed voices)', ''));
      if (status) status.textContent = 'Is browser mein voice list available nahi hai. Default voice se sample try kar sakte hain.';
      return;
    }
    state.speechVoices.slice().sort((a, b) => Number(b.lang.toLowerCase().startsWith('hi')) - Number(a.lang.toLowerCase().startsWith('hi')))
      .forEach(voice => select.add(new Option(`${voice.name} · ${voice.lang}`, voice.voiceURI)));
    if (state.speechVoices.some(voice => voice.voiceURI === selected)) select.value = selected;
    if (status) status.textContent = `${state.speechVoices.length} browser voice(s) available hain. Hindi voices pehle dikhayi gayi hain.`;
  }

  function speakPreview() {
    const elevenLabs = getElevenLabsSettings();
    if (elevenLabs.apiKey && elevenLabs.voiceId) {
      const lang = selectedLanguage();
      const sample = lang === 'hi-IN' ? 'Namaste, main MOON hoon. Aaj main aapki kis tarah madad kar sakti hoon?'
        : lang === 'en-IN' ? 'Hello, I am Moon. How can I help you today?'
          : 'Hello, main Moon hoon. Aaj main aapki kis tarah madad kar sakti hoon?';
      speakWithElevenLabs(sample);
      return;
    }
    if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
      showToast('Is browser mein speech output available nahi hai.');
      return;
    }
    window.speechSynthesis.cancel();
    const lang = selectedLanguage();
    const sample = lang === 'hi-IN' ? 'Namaste, main MOON hoon. Aaj main aapki kis tarah madad kar sakti hoon?'
      : lang === 'en-IN' ? 'Hello, I am Moon. How can I help you today?'
        : 'Hello, main Moon hoon. Aaj main aapki kis tarah madad kar sakti hoon?';
    const utterance = new SpeechSynthesisUtterance(sample);
    utterance.lang = lang;
    utterance.rate = 0.92;
    const voiceUri = $('#voiceChoice', ui.dialogContent)?.value;
    utterance.voice = state.speechVoices.find(voice => voice.voiceURI === voiceUri)
      || state.speechVoices.find(voice => voice.lang.toLowerCase().startsWith(lang.slice(0, 2))) || null;
    utterance.onstart = () => setState('speaking');
    utterance.onend = () => setState('idle');
    utterance.onerror = event => { setState('idle'); showToast(`Voice preview unavailable: ${event.error}`); };
    window.speechSynthesis.speak(utterance);
  }

  function getElevenLabsSettings() {
    return { ...state.elevenLabs };
  }

  function loadElevenLabsSettings() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('paruu.elevenlabs') || '{}');
      state.elevenLabs = { apiKey: saved.apiKey || '', voiceId: saved.voiceId || '' };
    } catch (_) {
      state.elevenLabs = { apiKey: '', voiceId: '' };
    }
    renderProviderCard();
  }

  function renderProviderCard() {
    const status = $('#voiceProviderStatus');
    if (!status) return;
    const linked = Boolean(state.elevenLabs.apiKey && state.elevenLabs.voiceId);
    status.innerHTML = `<i class="status-dot ${linked ? 'dot-online' : 'dot-muted'}"></i><span>${linked ? 'ElevenLabs linked' : 'Not linked'}</span>`;
  }

  function setElevenLabsStatus(message, tone = '') {
    const status = $('#elevenLabsStatus', ui.dialogContent);
    if (status) {
      status.textContent = message;
      status.className = `voice-help${tone ? ` is-${tone}` : ''}`;
    }
  }

  function updateElevenLabsForm() {
    const apiKey = $('#elevenLabsApiKey', ui.dialogContent);
    const voiceId = $('#elevenLabsVoiceId', ui.dialogContent);
    if (apiKey) apiKey.value = state.elevenLabs.apiKey;
    if (voiceId) voiceId.value = state.elevenLabs.voiceId;
    setElevenLabsStatus(state.elevenLabs.apiKey && state.elevenLabs.voiceId
      ? 'Ready for a voice preview in this tab.'
      : 'Add your ElevenLabs API key and Palak M Voice ID to connect.');
  }

  function saveElevenLabsSettings() {
    const apiKey = $('#elevenLabsApiKey', ui.dialogContent)?.value.trim() || '';
    const voiceId = $('#elevenLabsVoiceId', ui.dialogContent)?.value.trim() || '';
    if (!apiKey || !voiceId) {
      setElevenLabsStatus('API key and Voice ID are both required.', 'warn');
      showToast('ElevenLabs API key aur Voice ID dono add karein.');
      return;
    }
    state.elevenLabs = { apiKey, voiceId };
    sessionStorage.setItem('paruu.elevenlabs', JSON.stringify(state.elevenLabs));
    renderProviderCard();
    updateElevenLabsForm();
    showToast('ElevenLabs connection saved for this tab.');
  }

  function clearElevenLabsSettings() {
    state.elevenLabs = { apiKey: '', voiceId: '' };
    sessionStorage.removeItem('paruu.elevenlabs');
    renderProviderCard();
    updateElevenLabsForm();
    showToast('ElevenLabs connection cleared.');
  }

  function versionParts(version) {
    return String(version || '').replace(/^v/i, '').split('.').map(part => Number.parseInt(part, 10) || 0);
  }

  function isNewerVersion(candidate, current) {
    const next = versionParts(candidate);
    const installed = versionParts(current);
    for (let index = 0; index < Math.max(next.length, installed.length); index += 1) {
      if ((next[index] || 0) !== (installed[index] || 0)) return (next[index] || 0) > (installed[index] || 0);
    }
    return false;
  }

  function setUpdateStatus(message, tone = '') {
    const status = $('#updateStatus', ui.dialogContent);
    if (status) {
      status.textContent = message;
      status.className = `voice-help${tone ? ` is-${tone}` : ''}`;
    }
  }

  function setUpdateButtonState({ checking = false, available = false } = {}) {
    const checkButton = $('#checkForUpdates', ui.dialogContent);
    const downloadButton = $('#downloadUpdate', ui.dialogContent);
    if (checkButton) {
      checkButton.disabled = checking;
      checkButton.textContent = checking ? 'Checking…' : 'Check for updates';
    }
    if (downloadButton) downloadButton.disabled = !available;
  }

  async function checkForUpdates() {
    setUpdateButtonState({ checking: true });
    setUpdateStatus('Checking GitHub Releases…');
    try {
      const response = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (response.status === 404) {
        setUpdateStatus(`You’re on MOON v${APP_VERSION}. No APK release has been published yet.`);
        return;
      }
      if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
      const release = await response.json();
      const latestVersion = String(release.tag_name || '').replace(/^v/i, '');
      const apkAsset = Array.isArray(release.assets)
        ? release.assets.find(asset => String(asset.name || '').toLowerCase().endsWith('.apk'))
        : null;
      state.update.downloadUrl = apkAsset?.browser_download_url || '';
      state.update.releaseUrl = release.html_url || '';
      const newer = isNewerVersion(latestVersion, APP_VERSION);
      if (!newer) {
        setUpdateStatus(`You’re on the latest MOON version (v${APP_VERSION}).`);
        return;
      }
      setUpdateStatus(`Update v${latestVersion} is available${apkAsset ? '.' : ' on GitHub Releases.'}`, 'good');
      setUpdateButtonState({ available: Boolean(state.update.downloadUrl || state.update.releaseUrl) });
    } catch (error) {
      setUpdateStatus(`Update check failed: ${error.message}`, 'warn');
    } finally {
      const checkButton = $('#checkForUpdates', ui.dialogContent);
      if (checkButton) {
        checkButton.disabled = false;
        checkButton.textContent = 'Check for updates';
      }
    }
  }

  function downloadUpdate() {
    const url = state.update.downloadUrl || state.update.releaseUrl;
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function speakWithElevenLabs(text) {
    const { apiKey, voiceId } = getElevenLabsSettings();
    if (!apiKey || !voiceId) return;
    setState('speaking');
    setElevenLabsStatus('Generating audio from ElevenLabs…');
    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
      });
      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try { detail = (await response.json()).detail?.message || detail; } catch (_) { /* non-JSON error */ }
        throw new Error(detail);
      }
      const audioUrl = URL.createObjectURL(await response.blob());
      const audio = new Audio(audioUrl);
      audio.onended = () => { URL.revokeObjectURL(audioUrl); setState('idle'); setElevenLabsStatus('ElevenLabs voice is ready.'); };
      audio.onerror = () => { URL.revokeObjectURL(audioUrl); setState('idle'); setElevenLabsStatus('Generated audio could not be played.', 'warn'); };
      await audio.play();
    } catch (error) {
      setState('idle');
      setElevenLabsStatus(`ElevenLabs error: ${error.message}`, 'warn');
      showToast('ElevenLabs request failed. API key, Voice ID aur network check karein.');
    }
  }

  function releaseAudio() {
    cancelAnimationFrame(state.animationFrame);
    state.animationFrame = 0;
    if (state.source) {
      try { state.source.disconnect(); } catch (_) { /* already disconnected */ }
      state.source = null;
    }
    if (state.stream) {
      state.stream.getTracks().forEach(track => track.stop());
      state.stream = null;
    }
    state.analyser = null;
    if (state.audioContext) {
      const context = state.audioContext;
      state.audioContext = null;
      context.close().catch(() => {});
    }
  }

  function stopMicrophone(next = 'muted') {
    document.dispatchEvent(new CustomEvent('paruu:live-stop'));
    state.liveActive = false;
    state.recognition = null;
    state.recognizing = false;
    releaseAudio();
    setState(next);
  }

  function showToast(message) {
    window.clearTimeout(state.toastTimer);
    ui.toast.textContent = message;
    ui.toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => ui.toast.classList.remove('is-visible'), 3800);
  }

  function renderMusicState() {
    const playing = state.musicEnabled && !ui.backgroundMusic.paused;
    ui.musicToggle.setAttribute('aria-pressed', String(playing));
    ui.musicToggle.setAttribute('aria-label', playing ? 'Pause MOON ambience' : 'Start MOON ambience');
    ui.musicToggleText.textContent = playing ? 'Ambience on' : 'Ambience off';
    ui.musicToggle.classList.toggle('is-playing', playing);
  }

  async function startMusic({ showError = false } = {}) {
    try {
      ui.backgroundMusic.volume = 0.2;
      await ui.backgroundMusic.play();
      state.musicEnabled = true;
      renderMusicState();
    } catch (_) {
      state.musicEnabled = false;
      renderMusicState();
      if (showError) showToast('Tap the ambience button to start the music.');
    }
  }

  function stopMusic() {
    ui.backgroundMusic.pause();
    state.musicEnabled = false;
    renderMusicState();
  }

  function toggleMusic() {
    if (state.musicEnabled && !ui.backgroundMusic.paused) stopMusic();
    else startMusic({ showError: true });
  }

  function elapsedTime() {
    const seconds = Math.floor((Date.now() - state.startedAt) / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function updateSessionTimer() {
    const value = elapsedTime();
    ui.sessionTimer.textContent = value;
    ui.sessionTimerSide.textContent = value;
  }

  function updateNetworkStatus() {
    const online = navigator.onLine;
    ui.networkValue.textContent = online ? 'Online' : 'Offline';
    ui.networkValue.className = `metric-value ${online ? 'is-good' : 'is-warn'}`;
    ui.connectionDot.className = `status-dot ${online ? 'dot-warn' : 'dot-muted'}`;
    ui.connectionLabel.textContent = online ? 'AI link unavailable' : 'Device offline';
  }

  async function updateBattery() {
    if (!navigator.getBattery) {
      ui.batteryValue.textContent = 'Unavailable';
      return;
    }
    try {
      const battery = await navigator.getBattery();
      const render = () => {
        const charge = `${Math.round(battery.level * 100)}%`;
        ui.batteryValue.textContent = battery.charging ? `${charge} · charging` : charge;
      };
      render();
      battery.addEventListener('levelchange', render);
      battery.addEventListener('chargingchange', render);
    } catch (_) {
      ui.batteryValue.textContent = 'Unavailable';
    }
  }

  async function updateMicPermission() {
    if (!navigator.permissions?.query) return;
    try {
      const permission = await navigator.permissions.query({ name: 'microphone' });
      const update = () => {
        state.micPermission = permission.state;
        if (state.stream) return;
        if (permission.state === 'denied') {
          state.microphoneMessage = microphoneFailureMessage({ name: 'NotAllowedError' });
          setState('error');
        } else {
          ui.deviceMicValue.textContent = permission.state === 'granted' ? 'Allowed · off' : 'Off';
          if (state.assistant === 'error' && permission.state !== 'denied') {
            state.microphoneMessage = '';
            setState('idle');
          }
        }
      };
      update();
      permission.addEventListener?.('change', () => {
        update();
        if (permission.state === 'denied' && !state.stream) setState('error');
      });
    } catch (_) {
      // The Permissions API is optional; the browser may not expose microphone state.
    }
  }

  const panels = {
    memory: {

      title: 'Memory',
      lead: 'MOON ki important preferences is device ke browser mein locally save hoti hain.',
      body: `<div class="provider-setup"><label class="voice-field"><span>Save a memory</span><input id="memoryInput" maxlength="240" placeholder="Mujhe Hindi mein jawab dena pasand hai…" /></label><div class="voice-actions"><button class="dialog-action" id="saveMemory" type="button">Save memory</button><button class="dialog-action" id="clearMemories" type="button">Clear memories</button></div><p id="memoryStatus" class="voice-help" aria-live="polite"></p><div id="memoryList" class="dialog-status-list"></div></div><div class="dialog-note">Memory browser-local hai. API key ya private credential yahan save nahi kiye jaate.</div>`,
    },
    skills: {
      title: 'Skills',
      lead: 'MOON ke connected safe tools ko yahan se test karein.',
      body: `<div class="provider-setup"><p class="voice-help">Gemini agent currently time aur app-status tools use kar sakta hai.</p><div class="voice-actions"><button class="dialog-action" id="runTimeSkill" type="button">Get current time</button><button class="dialog-action" id="runStatusSkill" type="button">Check app status</button></div><p id="skillStatus" class="voice-help" aria-live="polite">Ready.</p></div><div class="dialog-note">Sensitive actions ke liye future tools confirmation maangenge.</div>`,
    },
    character: {
      title: 'Character',
      lead: 'MOON ka naam aur conversation personality set karein.',
      body: `<div class="provider-setup"><label class="voice-field"><span>Assistant name</span><input id="personaNameInput" maxlength="32" placeholder="MOON" /></label><button class="dialog-action" id="savePersona" type="button">Save character</button><p id="personaStatus" class="voice-help" aria-live="polite"></p></div><div class="dialog-note">Name HUD status line aur future voice replies mein use hoga.</div>`,
    },
    conversation: {
      title: 'Your conversation',
      lead: 'Ask MOON by voice or type a message below. The browser calls the secure agent backend; provider API keys stay on the server.',
      body: `<div class="conversation-thread dialog-chat-history" id="agentHistory" aria-live="polite"><div class="no-messages"><strong>Start a conversation</strong><p>Use the microphone or type a message. MOON will answer here.</p></div></div><form class="agent-compose" id="agentCompose"><input id="agentInput" type="text" maxlength="4000" placeholder="MOON, aaj ka plan batao…" autocomplete="off" /><button class="dialog-action" type="submit">Send</button></form><div class="dialog-note">The agent backend executes only the safe tools configured on the server. API keys are never sent from this browser.</div>`,

    },
    voice: {
      title: 'Voice settings',
      lead: 'Choose Hindi or English input and preview a voice supplied by this browser.',
      body: `<div class="voice-controls">
        <div class="voice-capabilities"><p id="recognitionStatus" class="voice-help"></p><p id="speechStatus" class="voice-help"></p></div>
        <label class="voice-field"><span>Language</span><select id="voiceLanguage"><option value="hi-IN">Hindi · India</option><option value="en-IN">English · India</option><option value="en-US">English · US</option></select></label>
        <label class="voice-field"><span>Browser voice</span><select id="voiceChoice" aria-label="Browser speech voice"><option>Loading browser voices…</option></select></label>
        <p id="voiceStatus" class="voice-help" aria-live="polite">Checking browser voice support…</p>
        <div class="voice-actions"><button class="dialog-action" id="voiceListen" type="button">Start Hindi voice input</button><button class="dialog-action" id="voiceTest" type="button">Play voice sample</button></div>
        <section class="voice-reference" aria-label="Original reference recording">
          <div class="voice-reference-heading"><strong>Original reference recording</strong><span>VOICE + MUSIC</span></div>
          <p>Original audio mein dono speakers aur background music saath hain. Ise sirf Play dabane par sunein.</p>
          <audio id="voiceReference" controls preload="none" aria-label="Play the exact original recording with both speakers and music">
            <source src="/assets/paruu-voice-reference.m4a" type="audio/mp4">
            Aapka browser audio playback support nahi karta.
          </audio>
        </section>
      </div><div class="dialog-note">Yeh browser ki built-in speech facility hai, Android provider nahi. Reference player original recording chalata hai; yeh voice cloning ya continuous background music nahi hai. Speech recognition browser ke apne service aur privacy rules par depend kar sakti hai.</div>`,
    },
    settings: {
      title: '',
      lead: '',
      body: `<div class="settings-icon-nav" data-settings-view="menu" role="group" aria-label="Settings menu">
        <button type="button" class="pn-node pn-settings" data-settings-open="privacy"><span class="pn-symbol">⚙</span><span><b>SETTINGS &amp; PRIVACY</b><small>PRIVACY &amp; CONTROLS</small></span></button>
        <button type="button" class="pn-node appearance-menu-node" data-settings-open="appearance"><span class="pn-symbol">◉</span><span><b>APPEARANCE</b><small>THEMES &amp; AVATAR</small></span></button>
        <button type="button" class="pn-node" style="--c:#39eaff" data-settings-open="provider"><span class="pn-symbol">♫</span><span><b>VOICE PROVIDER</b><small>ELEVENLABS &amp; VOICE SETUP</small></span></button>
        <button type="button" class="pn-node pn-skills" data-settings-open="maintenance"><span class="pn-symbol">⟳</span><span><b>APP MAINTENANCE</b><small>UPDATES &amp; APP STATUS</small></span></button>
        <button type="button" class="pn-node pn-character" data-settings-action="voice"><span class="pn-symbol">🎙</span><span><b>VOICE</b><small>VOICE CONTROLS</small></span></button>
        <button type="button" class="pn-node" style="--c:#ffc15c" data-settings-action="history"><span class="pn-symbol">◷</span><span><b>HISTORY</b><small>PAST CONVERSATIONS</small></span></button>
        <button type="button" class="pn-node" style="--c:#b69aff" data-settings-action="notes"><span class="pn-symbol">▤</span><span><b>NOTES</b><small>PERSONAL NOTES</small></span></button>
      </div>

      <section class="settings-view" data-settings-view="privacy" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <div class="settings-status-grid">
          <button type="button" class="pn-node" style="--c:#39eaff" data-settings-open="ai-service"><span class="pn-symbol">✧</span><span><b>AI SERVICE</b><small id="dialogAIStatus">NOT CONFIGURED</small></span></button>
          <button type="button" class="pn-node" style="--c:#ffbd59" data-settings-open="android-bridge"><span class="pn-symbol">▣</span><span><b>ANDROID APP BRIDGE</b><small id="dialogBridgeStatus">NOT ATTACHED</small></span></button>
          <button type="button" class="pn-node" style="--c:#55f5b1" data-settings-open="browser-network"><span class="pn-symbol">◎</span><span><b>BROWSER NETWORK</b><small id="dialogNetwork">—</small></span></button>
          <button type="button" class="pn-node pn-character" data-settings-open="microphone-permission"><span class="pn-symbol">🎙</span><span><b>MICROPHONE PERMISSION</b><small id="dialogMic">—</small></span></button>
        </div>
        <label class="settings-toggle-row"><span><strong>Reduce motion</strong><small>Pause the orb and ambient interface animations.</small></span><input class="toggle" id="motionToggle" type="checkbox" aria-label="Reduce motion" /></label>
      </section>

      <section class="settings-view appearance-settings" data-settings-view="appearance" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK TO SETTINGS</button>
        <h3 class="settings-section-title">APPEARANCE</h3>
        <p class="appearance-intro">A calm, premium look in MOON’s signature deep teal and midnight palette.</p>
        <div class="appearance-stage">
          <div class="appearance-orb-scene" aria-label="Animated 3D orb character preview" role="img">
            <div class="appearance-orb"><span class="appearance-orb-core"></span><i class="appearance-orb-ring appearance-ring-one"></i><i class="appearance-orb-ring appearance-ring-two"></i></div>
          </div>
          <div class="appearance-identity"><span class="appearance-avatar" data-avatar-preview>✦</span><span><strong>MOON</strong><small>YOUR 3D ORB COMPANION</small></span><span class="appearance-online"><i></i> READY</span></div>
        </div>
        <div class="appearance-block"><div class="appearance-heading"><strong>THEME</strong><small>Choose your atmosphere</small></div>
          <div class="appearance-theme-grid" role="group" aria-label="Appearance theme">
            <button class="appearance-theme-card" type="button" data-theme-choice="midnight" aria-pressed="false"><span class="appearance-theme-art theme-art-midnight"><i></i></span><strong>Midnight</strong><small>Quiet teal · signature</small></button>
            <button class="appearance-theme-card" type="button" data-theme-choice="aurora" aria-pressed="false"><span class="appearance-theme-art theme-art-aurora"><i></i></span><strong>Aurora</strong><small>Soft jade · luminous</small></button>
            <button class="appearance-theme-card" type="button" data-theme-choice="glacier" aria-pressed="false"><span class="appearance-theme-art theme-art-glacier"><i></i></span><strong>Glacier</strong><small>Cool cyan · minimal</small></button>
          </div>
        </div>
        <div class="appearance-block"><div class="appearance-heading"><strong>AVATAR</strong><small>Keep the orb, choose its character style</small></div>
          <div class="appearance-avatar-grid" role="group" aria-label="Orb avatar style">
            <button class="appearance-avatar-option" type="button" data-avatar-choice="orb" aria-pressed="false"><span class="appearance-avatar avatar-orb">✦</span><span><strong>Core</strong><small>Classic orb</small></span></button>
            <button class="appearance-avatar-option" type="button" data-avatar-choice="halo" aria-pressed="false"><span class="appearance-avatar avatar-halo">◌</span><span><strong>Halo</strong><small>Soft companion</small></span></button>
            <button class="appearance-avatar-option" type="button" data-avatar-choice="prism" aria-pressed="false"><span class="appearance-avatar avatar-prism">◇</span><span><strong>Prism</strong><small>Facet glow</small></span></button>
          </div>
        </div>
        <p class="appearance-saved" id="appearanceStatus" aria-live="polite">Your selections are saved on this device.</p>
      </section>

      <section class="settings-view" data-settings-view="ai-service" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">AI SERVICE</h3>
        <div class="provider-setup"><p class="voice-help">Current status: <strong id="dialogAIStatusDetail">Not configured</strong></p><p class="provider-security-note">AI service connection is not configured yet. Future AI provider connection settings can be added here.</p></div>
      </section>

      <section class="settings-view" data-settings-view="android-bridge" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">ANDROID APP BRIDGE</h3>
        <div class="provider-setup"><p class="voice-help">Current status: <strong id="dialogBridgeStatusDetail">Not attached</strong></p><p class="provider-security-note">The Android app bridge is not attached. Future Android connection and permission controls can be added here.</p></div>
      </section>

      <section class="settings-view" data-settings-view="browser-network" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">BROWSER NETWORK</h3>
        <div class="provider-setup"><p class="voice-help">Current status: <strong id="dialogNetworkDetail">—</strong></p><p class="provider-security-note">This status reflects the browser's current network connection.</p></div>
      </section>

      <section class="settings-view" data-settings-view="microphone-permission" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">MICROPHONE PERMISSION</h3>
        <div class="provider-setup"><p class="voice-help">Current status: <strong id="dialogMicDetail">—</strong></p><p class="provider-security-note">This shows the browser microphone permission and whether the microphone is currently active.</p></div>
      </section>

      <section class="settings-view" data-settings-view="provider" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">VOICE PROVIDER</h3>
        <section class="provider-setup" aria-labelledby="elevenLabsHeading">
          <div class="provider-setup-heading"><div><h3 id="elevenLabsHeading">ElevenLabs · Palak M</h3></div><span class="provider-badge">OPTIONAL</span></div>
          <label class="voice-field"><span>API key</span><input id="elevenLabsApiKey" type="password" autocomplete="off" placeholder="xi-api-key…" /></label>
          <label class="voice-field"><span>Voice ID</span><input id="elevenLabsVoiceId" type="text" autocomplete="off" placeholder="Paste Palak M Voice ID" /></label>
          <p id="elevenLabsStatus" class="voice-help" aria-live="polite"></p>
          <div class="voice-actions"><button class="dialog-action" id="saveElevenLabs" type="button">Save connection</button><button class="dialog-action" id="testElevenLabs" type="button">Test Palak M</button><button class="dialog-action" id="clearElevenLabs" type="button">Clear</button></div>
          <p class="provider-security-note">Key is kept only in this browser tab’s session storage and is sent directly to ElevenLabs for preview. For a public production app, use a server-side proxy instead of exposing an API key in the browser.</p>
        </section>
      </section>

      <section class="settings-view" data-settings-view="maintenance" hidden>
        <button type="button" class="settings-back" data-settings-back>← BACK</button>
        <h3 class="settings-section-title">APP MAINTENANCE</h3>
        <section class="provider-setup update-setup" aria-labelledby="updateHeading">
          <div class="provider-setup-heading"><div><h3 id="updateHeading">MOON updates</h3></div><span class="provider-badge">v${APP_VERSION}</span></div>
          <p id="updateStatus" class="voice-help">Check GitHub Releases for a newer APK.</p>
          <div class="voice-actions"><button class="dialog-action" id="checkForUpdates" type="button">Check for updates</button><button class="dialog-action" id="downloadUpdate" type="button" disabled>Download update</button></div>
          <p class="provider-security-note">An update can install over the old app only when the APK keeps the same app ID and signing key and has a higher Android versionCode. Uninstalling is not required in that case.</p>
        </section>
      </section>`,
    },
  };

  function openPanel(name, trigger) {
    const panel = panels[name];
    if (!panel) return;
    state.previousDialogFocus = trigger || document.activeElement;
    ui.dialogContent.innerHTML = `${panel.title ? `<h2 id="dialogTitle" class="dialog-title">${panel.title}</h2>` : ""}<p class="dialog-lead">${panel.lead}</p>${panel.body}`;
    if (name === 'voice') {
      const microphoneAvailable = Boolean(navigator.mediaDevices?.getUserMedia);
      const synthAvailable = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
      $('#recognitionStatus', ui.dialogContent).textContent = `Gemini Live microphone: ${microphoneAvailable ? 'Available; tap karne par permission maangi jayegi' : 'Is browser mein available nahi'}`;
      $('#speechStatus', ui.dialogContent).textContent = `Speech output: ${synthAvailable ? 'Is browser mein available' : 'Is browser mein available nahi'}`;
      const voiceListen = $('#voiceListen', ui.dialogContent);
      voiceListen.dataset.idleLabel = `Start ${selectedLanguage() === 'hi-IN' ? 'Hindi' : 'English'} voice input`;
      voiceListen.textContent = state.liveActive ? 'Stop Gemini Live' : voiceListen.dataset.idleLabel;
      voiceListen.disabled = !microphoneAvailable;
      $('#voiceTest', ui.dialogContent).disabled = !synthAvailable && !(state.elevenLabs.apiKey && state.elevenLabs.voiceId);
      $('#voiceTest', ui.dialogContent).textContent = state.elevenLabs.apiKey && state.elevenLabs.voiceId ? 'Play ElevenLabs sample' : 'Play voice sample';
      voiceListen.addEventListener('click', startMicrophone);
      $('#voiceTest', ui.dialogContent).addEventListener('click', speakPreview);
      $('#voiceLanguage', ui.dialogContent).addEventListener('change', event => {
        const button = $('#voiceListen', ui.dialogContent);
        button.dataset.idleLabel = `Start ${event.target.value === 'hi-IN' ? 'Hindi' : 'English'} voice input`;
        if (!state.liveActive) button.textContent = button.dataset.idleLabel;
      });
      refreshSpeechVoices();
    }
    if (name === 'memory') {
      const readMemories = () => { try { return JSON.parse(localStorage.getItem('paruu.memories') || '[]'); } catch (_) { return []; } };
      const renderMemories = () => {
        const list = $('#memoryList', ui.dialogContent); if (!list) return;
        const memories = readMemories();
        list.replaceChildren();
        if (!memories.length) { list.innerHTML = '<div class="dialog-status-row"><span>No memories saved</span><strong>—</strong></div>'; return; }
        memories.forEach((memory, index) => { const row = document.createElement('div'); row.className = 'dialog-status-row'; row.innerHTML = `<span>${memory}</span><button class="dialog-action" data-memory-index="${index}" type="button">Remove</button>`; list.append(row); });
        list.querySelectorAll('[data-memory-index]').forEach(button => button.addEventListener('click', () => { const memories = readMemories(); memories.splice(Number(button.dataset.memoryIndex), 1); localStorage.setItem('paruu.memories', JSON.stringify(memories)); renderMemories(); }));
      };
      renderMemories();
      $('#saveMemory', ui.dialogContent)?.addEventListener('click', () => { const input = $('#memoryInput', ui.dialogContent); const value = input?.value.trim(); if (!value) return; const memories = readMemories(); memories.unshift(value); localStorage.setItem('paruu.memories', JSON.stringify(memories.slice(0, 20))); input.value = ''; $('#memoryStatus', ui.dialogContent).textContent = 'Memory saved on this device.'; renderMemories(); });
      $('#clearMemories', ui.dialogContent)?.addEventListener('click', () => { localStorage.removeItem('paruu.memories'); $('#memoryStatus', ui.dialogContent).textContent = 'Memories cleared.'; renderMemories(); });
    }
    if (name === 'skills') {
      const runSkill = prompt => { $('#skillStatus', ui.dialogContent).textContent = 'MOON is working…'; appendConversationMessage('user', prompt); sendAgentMessage(prompt); $('#skillStatus', ui.dialogContent).textContent = 'Request sent to Gemini agent.'; };
      $('#runTimeSkill', ui.dialogContent)?.addEventListener('click', () => runSkill('MOON, current time aur date batao.'));
      $('#runStatusSkill', ui.dialogContent)?.addEventListener('click', () => runSkill('MOON, app status check karke batao.'));
    }
    if (name === 'character') {
      const input = $('#personaNameInput', ui.dialogContent); if (input) input.value = localStorage.getItem('paruu.personaName') || 'MOON';
      $('#savePersona', ui.dialogContent)?.addEventListener('click', () => { const name = input?.value.trim() || 'MOON'; localStorage.setItem('paruu.personaName', name); window.setParuuHudPersonaName?.(name); $('#personaStatus', ui.dialogContent).textContent = `${name} character saved.`; });
    }
    if (name === 'conversation') {
      const chatHistory = $('#agentHistory', ui.dialogContent);
      const savedThread = $('#conversationThread', $('#conversationCard'));
      if (chatHistory) {
        let saved = [];
        try { saved = JSON.parse(localStorage.getItem('paruuChatHistory') || '[]'); } catch (_) {}
        if (saved.length) {
          chatHistory.replaceChildren();
          saved.forEach(entry => {
            const message = document.createElement('article');
            message.className = `conversation-message is-${entry.role === 'user' ? 'user' : 'assistant'}`;
            if (entry.id) message.dataset.liveId = entry.id;
            const label = document.createElement('strong');
            label.textContent = entry.role === 'user' ? 'You said' : 'MOON';
            const content = document.createElement('p');
            content.textContent = entry.text || '';
            message.append(label, content);
            chatHistory.append(message);
          });
        } else if (savedThread?.children.length) {
          chatHistory.replaceChildren(...Array.from(savedThread.children, message => message.cloneNode(true)));
        }
        chatHistory.scrollTop = chatHistory.scrollHeight;
      }
      const composer = $('#agentCompose', ui.dialogContent);
      composer?.addEventListener('submit', event => {
        event.preventDefault();
        const input = $('#agentInput', ui.dialogContent);
        const text = input?.value.trim();
        if (!text) return;
        input.value = '';
        appendConversationMessage('user', text);
        sendAgentMessage(text);
      });
    }
    if (name === 'settings') {
      const settingsViews = $$('[data-settings-view]', ui.dialogContent);
      const showSettingsView = view => {
        settingsViews.forEach(section => {
          section.hidden = section.dataset.settingsView !== view;
        });
      };
      ui.dialogContent.querySelectorAll('[data-settings-open]').forEach(button => {
        button.addEventListener('click', () => showSettingsView(button.dataset.settingsOpen));
      });
      ui.dialogContent.querySelectorAll('[data-settings-back]').forEach(button => {
        button.addEventListener('click', () => showSettingsView(
          button.closest('[data-settings-view]')?.dataset.settingsView === 'privacy' ? 'menu' :
          button.closest('[data-settings-view]')?.dataset.settingsView === 'menu' ? 'menu' :
          button.closest('[data-settings-view]')?.dataset.settingsView === 'privacy' ? 'menu' :
          button.closest('[data-settings-view]')?.dataset.settingsView === 'provider' ||
          button.closest('[data-settings-view]')?.dataset.settingsView === 'maintenance' ||
          button.closest('[data-settings-view]')?.dataset.settingsView === 'ai-service' ||
          button.closest('[data-settings-view]')?.dataset.settingsView === 'android-bridge' ||
          button.closest('[data-settings-view]')?.dataset.settingsView === 'browser-network' ||
          button.closest('[data-settings-view]')?.dataset.settingsView === 'microphone-permission'
            ? (button.closest('[data-settings-view]')?.dataset.settingsView === 'privacy' ? 'menu' : 'privacy')
            : 'menu'
        ));
      });
      showSettingsView('menu');
      const themeNames = { midnight: 'Midnight', aurora: 'Aurora', glacier: 'Glacier' };
      const avatarGlyphs = { orb: '✦', halo: '◌', prism: '◇' };
      const applyAppearance = (theme, avatar, announce = false) => {
        const safeTheme = Object.hasOwn(themeNames, theme) ? theme : 'midnight';
        const safeAvatar = Object.hasOwn(avatarGlyphs, avatar) ? avatar : 'orb';
        document.documentElement.dataset.paruuTheme = safeTheme;
        document.documentElement.dataset.paruuAvatar = safeAvatar;
        localStorage.setItem('paruu.appearance.theme', safeTheme);
        localStorage.setItem('paruu.appearance.avatar', safeAvatar);
        $$('[data-theme-choice]', ui.dialogContent).forEach(button => {
          button.setAttribute('aria-pressed', String(button.dataset.themeChoice === safeTheme));
        });
        $$('[data-avatar-choice]', ui.dialogContent).forEach(button => {
          button.setAttribute('aria-pressed', String(button.dataset.avatarChoice === safeAvatar));
        });
        const preview = $('[data-avatar-preview]', ui.dialogContent);
        if (preview) preview.textContent = avatarGlyphs[safeAvatar];
        const status = $('#appearanceStatus', ui.dialogContent);
        if (status && announce) status.textContent = `${themeNames[safeTheme]} theme · ${safeAvatar} orb avatar selected. Saved on this device.`;
      };
      const savedTheme = localStorage.getItem('paruu.appearance.theme') || 'midnight';
      const savedAvatar = localStorage.getItem('paruu.appearance.avatar') || 'orb';
      applyAppearance(savedTheme, savedAvatar);
      $$('[data-theme-choice]', ui.dialogContent).forEach(button => {
        button.addEventListener('click', () => applyAppearance(button.dataset.themeChoice, localStorage.getItem('paruu.appearance.avatar') || 'orb', true));
      });
      $$('[data-avatar-choice]', ui.dialogContent).forEach(button => {
        button.addEventListener('click', () => applyAppearance(localStorage.getItem('paruu.appearance.theme') || 'midnight', button.dataset.avatarChoice, true));
      });
      const motionToggle = $('#motionToggle', ui.dialogContent);
      motionToggle.checked = document.documentElement.classList.contains('no-motion');
      motionToggle.addEventListener('change', () => {
        document.documentElement.classList.toggle('no-motion', motionToggle.checked);
      });
      const networkStatus = navigator.onLine ? 'Online' : 'Offline';
      $('#dialogNetwork', ui.dialogContent).textContent = networkStatus;
      $('#dialogNetworkDetail', ui.dialogContent).textContent = networkStatus;
      const micStatus = state.stream ? 'Active · local'
        : state.micPermission === 'denied' ? 'Blocked'
          : state.micPermission === 'granted' ? 'Allowed · off' : 'Off';
      $('#dialogMic', ui.dialogContent).textContent = micStatus;
      $('#dialogMicDetail', ui.dialogContent).textContent = micStatus;
      updateElevenLabsForm();
      $('#saveElevenLabs', ui.dialogContent).addEventListener('click', saveElevenLabsSettings);
      $('#clearElevenLabs', ui.dialogContent).addEventListener('click', clearElevenLabsSettings);
      $('#testElevenLabs', ui.dialogContent).addEventListener('click', () => {
        const apiKey = $('#elevenLabsApiKey', ui.dialogContent)?.value.trim() || state.elevenLabs.apiKey;
        const voiceId = $('#elevenLabsVoiceId', ui.dialogContent)?.value.trim() || state.elevenLabs.voiceId;
        if (!apiKey || !voiceId) {
          setElevenLabsStatus('Enter API key and Voice ID first.', 'warn');
          return;
        }
        state.elevenLabs = { apiKey, voiceId };
        speakWithElevenLabs('Namaste, main MOON hoon. Yeh female voice ka test hai.');
      });
      $('#checkForUpdates', ui.dialogContent).addEventListener('click', checkForUpdates);
      $('#downloadUpdate', ui.dialogContent).addEventListener('click', downloadUpdate);
    }
    if (!ui.dialog.open) ui.dialog.showModal();
    $('#closeDialog').focus();
  }

  function closePanel() {
    if (ui.dialog.open) ui.dialog.close();
  }

  document.addEventListener('paruu:live-state', event => {
    state.liveActive = Boolean(event.detail?.active);
    if (state.liveActive) state.micPermission = 'granted';
    setState(state.liveActive ? 'listening' : 'muted');
  });

  ui.micToggle.addEventListener('click', startMicrophone);
  document.querySelectorAll('[data-node]').forEach(button => button.addEventListener('click', () => {
    const node = button.dataset.node;
    window.onNodeTap?.(node);
    openPanel(node, button);
  }));
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-mode]').forEach(item => item.classList.toggle('is-active', item === button));
    window.onModeChange?.(button.dataset.mode);
    showToast(`${button.dataset.mode} mode active.`);
  }));
  $('#terminateButton')?.addEventListener('click', () => {
    stopMicrophone('muted');
    window.onTerminate?.();
    window.setParuuHudState?.('idle');
    showToast('MOON session terminated.');
  });
  ui.musicToggle.addEventListener('click', toggleMusic);
  ui.backgroundMusic.addEventListener('play', renderMusicState);
  ui.backgroundMusic.addEventListener('pause', renderMusicState);
  ['pointerdown', 'keydown'].forEach(eventName => {
    document.addEventListener(eventName, event => {
      if (!state.musicEnabled && event.target !== ui.musicToggle && !ui.musicToggle.contains(event.target)) startMusic();
    }, { once: true, passive: true });
  });
  $('#closeDialog').addEventListener('click', closePanel);
  ui.dialog.addEventListener('close', () => state.previousDialogFocus?.focus?.());
  ui.dialog.addEventListener('click', event => {
    if (event.target === ui.dialog) closePanel();
  });
  $$('[data-action="home"]').forEach(button => button.addEventListener('click', () => {
    closePanel();
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $$('.nav-item').forEach(item => { item.classList.remove('is-active'); item.removeAttribute('aria-current'); });
    button.classList.add('is-active');
    button.setAttribute('aria-current', 'page');
  }));
  $$('[data-action="mic"]').forEach(button => button.addEventListener('click', startMicrophone));
  $$('[data-panel]').filter(button => !button.classList.contains('nav-item')).forEach(button => button.addEventListener('click', () => openPanel(button.dataset.panel, button)));
  $$('.nav-item').filter(button => !button.hasAttribute('data-action')).forEach(button => button.addEventListener('click', () => {
    $$('.nav-item').forEach(item => { item.classList.remove('is-active'); item.removeAttribute('aria-current'); });
    button.classList.add('is-active');
    button.setAttribute('aria-current', 'page');
    openPanel(button.dataset.panel, button);
  }));
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  window.addEventListener('pagehide', () => stopMicrophone('muted'));
  document.addEventListener('visibilitychange', () => {
    // Keep an explicitly enabled mic active in the foreground; stop immediately
    // when the page is backgrounded to avoid silent background capture.
    if (document.hidden && (state.liveActive || state.stream || state.recognizing)) stopMicrophone('muted');
  });

  updateNetworkStatus();
  updateBattery();
  updateSessionTimer();
  updateMicPermission();
  loadElevenLabsSettings();
  renderMusicState();
  window.setInterval(updateSessionTimer, 1000);
})();
