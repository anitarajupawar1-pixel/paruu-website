(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = {
    assistant: 'idle',
    stream: null,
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
    idle: { label: 'IDLE', mode: 'STANDBY', title: 'Ready when you are.', sub: 'Grok and the Android voice service aren’t connected to this dashboard.' },
    listening: { label: 'LISTENING', mode: 'INPUT ACTIVE', title: 'Microphone is active.', sub: 'Browser speech recognition is active. Text is not sent to Grok.' },
    muted: { label: 'MUTED', mode: 'INPUT PAUSED', title: 'Microphone is off.', sub: 'No audio is being captured. You can enable the browser mic when you choose.' },
    error: { label: 'ERROR', mode: 'CHECK INPUT', title: 'Microphone unavailable.', sub: 'Check browser permission or device availability, then try again.' },
    thinking: { label: 'THINKING', mode: 'AI PROCESSING', title: 'Working through it.', sub: 'This state appears when an AI service reports that it is processing.' },
    speaking: { label: 'SPEAKING', mode: 'VOICE OUTPUT', title: 'Speaking to you.', sub: 'Playing a sample with the browser speech engine.' },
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
    ui.assistantSubline.textContent = copy.sub;
    ui.stateDot.className = `state-dot ${next === 'error' ? 'is-error' : ''}`;
    const micActive = Boolean(state.stream || state.recognizing);
    ui.micToggle.setAttribute('aria-pressed', String(micActive));
    ui.micButtonText.textContent = micActive ? 'Stop listening' : 'Start speaking';
    const micStatus = state.recognizing ? 'Listening · speech'
      : state.stream ? 'Active · local'
      : state.micPermission === 'denied' ? 'Blocked'
        : state.micPermission === 'granted' ? 'Allowed · off'
          : next === 'error' ? 'Unavailable' : 'Off';
    ui.deviceMicValue.textContent = micStatus;
    ui.deviceMicValue.className = `metric-value${micActive ? ' is-good' : (state.micPermission === 'denied' || next === 'error') ? ' is-warn' : ''}`;
    ui.waveformBadge.classList.toggle('is-live', Boolean(state.stream));
    ui.waveformBadge.innerHTML = `<i></i> ${state.stream ? 'LIVE INPUT' : state.recognizing ? 'VOICE RECOGNITION' : next === 'error' ? 'UNAVAILABLE' : 'WAITING'}`;
    ui.waveformDescription.textContent = state.stream ? 'Measured from browser microphone' : state.recognizing ? 'Speech recognition active · level unavailable' : 'No microphone data';
    const navMic = $('[data-action="mic"]');
    if (navMic) navMic.setAttribute('aria-pressed', String(micActive));
    const copyLine = state.recognizing
      ? 'Browser speech recognition is active. Recognized text is not sent to Grok.'
      : next === 'listening'
      ? 'Microphone on · input is analyzed locally and is not recorded or sent.'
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

  async function startMicrophone() {
    if (state.microphoneStarting) return;
    if (state.recognizing) {
      state.recognition?.stop();
      state.recognizing = false;
      setState('muted');
      return;
    }
    if (state.stream) {
      stopMicrophone('muted');
      return;
    }
    if (window.SpeechRecognition || window.webkitSpeechRecognition) {
      startSpeechRecognition();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      showToast('Is browser mein speech recognition available nahi hai.');
      return;
    }
    state.microphoneStarting = true;
    ui.micToggle.disabled = true;
    ui.micButtonText.textContent = 'Requesting…';
    $$('[data-action="mic"]').forEach(button => { button.disabled = true; });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      state.stream = stream;
      if (document.hidden) {
        releaseAudio();
        setState('muted');
        return;
      }
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        stream.getTracks().forEach(track => track.stop());
        state.stream = null;
        setState('error');
        showToast('This browser cannot display microphone input levels.');
        return;
      }
      state.audioContext = new AudioContextClass();
      await state.audioContext.resume();
      state.analyser = state.audioContext.createAnalyser();
      state.analyser.fftSize = 256;
      state.analyser.smoothingTimeConstant = 0.72;
      state.source = state.audioContext.createMediaStreamSource(stream);
      state.source.connect(state.analyser);
      setState('listening');
      renderAudio();
      stream.getAudioTracks().forEach(track => track.addEventListener('ended', () => {
        if (state.stream === stream) stopMicrophone('muted');
      }, { once: true }));
    } catch (error) {
      releaseAudio();
      setState('error');
      const reason = error?.name === 'NotAllowedError' || error?.name === 'SecurityError'
        ? 'Microphone permission was denied. Allow it in your browser settings to try again.'
        : error?.name === 'NotFoundError'
          ? 'No microphone was found on this device.'
          : 'Microphone could not be started. Check browser permission and try again.';
      showToast(reason);
    } finally {
      state.microphoneStarting = false;
      ui.micToggle.disabled = false;
      $$('[data-action="mic"]').forEach(button => { button.disabled = false; });
    }
  }

  function selectedLanguage() {
    return $('#voiceLanguage', ui.dialogContent)?.value || 'hi-IN';
  }

  function startSpeechRecognition() {
    const API = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!API) return false;
    try {
      const recognition = new API();
      recognition.lang = selectedLanguage();
      recognition.continuous = false;
      recognition.interimResults = true;
      state.recognition = recognition;
      state.recognizing = true;
      state.transcript = '';
      setState('listening');
      recognition.onresult = event => {
        let text = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) text += event.results[i][0].transcript;
        state.transcript = text.trim();
        const preview = $('#transcriptPreview', ui.dialogContent);
        if (preview) preview.textContent = state.transcript || 'सुन रही हूँ…';
        if (event.results[event.results.length - 1]?.isFinal && state.transcript) showTranscript(state.transcript);
      };
      recognition.onerror = event => {
        state.recognizing = false;
        state.recognition = null;
        setState('error');
        showToast(event.error === 'not-allowed' ? 'Mic permission allow karke phir koshish karein.' : `Speech recognition: ${event.error}`);
      };
      recognition.onend = () => {
        state.recognizing = false;
        state.recognition = null;
        if (state.assistant === 'listening') setState('muted');
      };
      recognition.start();
      return true;
    } catch (error) {
      state.recognizing = false;
      state.recognition = null;
      setState('error');
      showToast(`Speech recognition start nahi ho saka: ${error.message || 'browser error'}`);
      return false;
    }
  }

  function showTranscript(text) {
    const empty = $('.conversation-empty');
    if (!empty) return;
    empty.replaceChildren();
    const copy = document.createElement('div');
    const label = document.createElement('strong');
    label.textContent = 'आपने कहा';
    const transcript = document.createElement('p');
    transcript.textContent = text;
    copy.append(label, transcript);
    empty.append(copy);
    const subline = $('#assistantSubline');
    if (subline) subline.textContent = 'आपकी आवाज़ browser ने text में बदली है। AI जवाब देने की सेवा अभी connect नहीं है।';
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
      if (status) status.textContent = 'इस browser में voice सूची उपलब्ध नहीं है। Default voice से नमूना आज़मा सकते हैं।';
      return;
    }
    state.speechVoices.slice().sort((a, b) => Number(b.lang.toLowerCase().startsWith('hi')) - Number(a.lang.toLowerCase().startsWith('hi')))
      .forEach(voice => select.add(new Option(`${voice.name} · ${voice.lang}`, voice.voiceURI)));
    if (state.speechVoices.some(voice => voice.voiceURI === selected)) select.value = selected;
    if (status) status.textContent = `${state.speechVoices.length} browser voice(s) उपलब्ध हैं। Hindi voices पहले दिखाई गई हैं।`;
  }

  function speakPreview() {
    if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
      showToast('Is browser mein speech output available nahi hai.');
      return;
    }
    window.speechSynthesis.cancel();
    const lang = selectedLanguage();
    const sample = lang === 'hi-IN' ? 'नमस्ते, मैं पारू हूँ। आज मैं आपकी किस तरह मदद कर सकती हूँ?'
      : lang === 'en-IN' ? 'Hello, I am Paruu. How can I help you today?'
        : 'Namaste, main Paruu hoon. Aaj main aapki kis tarah madad kar sakti hoon?';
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
    releaseAudio();
    setState(next);
  }

  function showToast(message) {
    window.clearTimeout(state.toastTimer);
    ui.toast.textContent = message;
    ui.toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => ui.toast.classList.remove('is-visible'), 3800);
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
          setState('error');
        } else {
          ui.deviceMicValue.textContent = permission.state === 'granted' ? 'Allowed · off' : 'Off';
          if (state.assistant === 'error' && permission.state !== 'denied') setState('idle');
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
    conversation: {
      title: 'Your conversation',
      lead: 'Conversation history is empty. This dashboard does not send your words anywhere or create AI replies.',
      body: `<div class="no-messages"><strong>No messages yet</strong>Connect an AI service in the Android application to enable conversations. No conversation is stored in this web preview.</div><div class="dialog-note">Grok is not configured here. API keys, backend routes, and Android project files are not part of this dashboard.</div>`,
    },
    voice: {
      title: 'Voice settings',
      lead: 'Choose Hindi or English input and preview a voice supplied by this browser.',
      body: `<div class="voice-controls">
        <div class="voice-capabilities"><p id="recognitionStatus" class="voice-help"></p><p id="speechStatus" class="voice-help"></p></div>
        <label class="voice-field"><span>Language</span><select id="voiceLanguage"><option value="hi-IN">Hindi · भारत</option><option value="en-IN">English · India</option><option value="en-US">English · US</option></select></label>
        <label class="voice-field"><span>Browser voice</span><select id="voiceChoice" aria-label="Browser speech voice"><option>Loading browser voices…</option></select></label>
        <p id="voiceStatus" class="voice-help" aria-live="polite">Checking browser voice support…</p>
        <div class="voice-actions"><button class="dialog-action" id="voiceListen" type="button">Start Hindi voice input</button><button class="dialog-action" id="voiceTest" type="button">Play voice sample</button></div>
        <p id="transcriptPreview" class="voice-transcript" aria-live="polite">बोले गए शब्द यहाँ दिखेंगे।</p>
        <section class="voice-reference" aria-label="Original reference recording">
          <div class="voice-reference-heading"><strong>Original reference recording</strong><span>VOICE + MUSIC</span></div>
          <p>मूल audio में दोनों speakers और background music साथ हैं। इसे केवल Play दबाने पर सुनें।</p>
          <audio id="voiceReference" controls preload="none" aria-label="Play the exact original recording with both speakers and music">
            <source src="/assets/paruu-voice-reference.m4a" type="audio/mp4">
            आपका browser audio playback support नहीं करता।
          </audio>
        </section>
      </div><div class="dialog-note">यह browser की built-in speech सुविधा है, Android provider नहीं। Reference player मूल recording चलाता है; यह voice cloning या लगातार background music नहीं है। Speech recognition browser के अपने service/privacy नियमों पर निर्भर हो सकती है; text Grok को नहीं भेजा जाता।</div>`,
    },
    settings: {
      title: 'Settings & privacy',
      lead: 'This page uses browser-local session state. Microphone audio is analyzed in memory only while the mic is on.',
      body: `<div class="dialog-status-list"><div class="dialog-status-row"><span>AI service</span><strong class="not-connected">Not configured</strong></div><div class="dialog-status-row"><span>Android app bridge</span><strong class="not-connected">Not attached</strong></div><div class="dialog-status-row"><span>Browser network</span><strong id="dialogNetwork">—</strong></div><div class="dialog-status-row"><span>Microphone permission</span><strong id="dialogMic">—</strong></div></div><label class="settings-toggle-row"><span><strong>Reduce motion</strong><small>Pause the orb and ambient interface animations.</small></span><input class="toggle" id="motionToggle" type="checkbox" aria-label="Reduce motion" /></label><div class="dialog-note">No API credentials, audio recordings, or conversation messages are stored by this page. Closing or refreshing the tab clears the session.</div>`,
    },
  };

  function openPanel(name, trigger) {
    const panel = panels[name];
    if (!panel) return;
    state.previousDialogFocus = trigger || document.activeElement;
    ui.dialogContent.innerHTML = `<h2 id="dialogTitle" class="dialog-title">${panel.title}</h2><p class="dialog-lead">${panel.lead}</p>${panel.body}`;
    if (name === 'voice') {
      const recognitionAvailable = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
      const synthAvailable = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
      $('#recognitionStatus', ui.dialogContent).textContent = `Speech input: ${recognitionAvailable ? 'इस browser में उपलब्ध' : 'इस browser में उपलब्ध नहीं'}`;
      $('#speechStatus', ui.dialogContent).textContent = `Speech output: ${synthAvailable ? 'इस browser में उपलब्ध' : 'इस browser में उपलब्ध नहीं'}`;
      $('#voiceListen', ui.dialogContent).disabled = !recognitionAvailable;
      $('#voiceTest', ui.dialogContent).disabled = !synthAvailable;
      $('#voiceListen', ui.dialogContent).addEventListener('click', () => {
        if (state.recognizing) {
          state.recognition?.stop();
          state.recognizing = false;
          setState('muted');
        } else {
          startSpeechRecognition();
        }
      });
      $('#voiceTest', ui.dialogContent).addEventListener('click', speakPreview);
      $('#voiceLanguage', ui.dialogContent).addEventListener('change', event => {
        const button = $('#voiceListen', ui.dialogContent);
        button.textContent = `Start ${event.target.value === 'hi-IN' ? 'Hindi' : 'English'} voice input`;
      });
      refreshSpeechVoices();
    }
    if (name === 'settings') {
      const motionToggle = $('#motionToggle', ui.dialogContent);
      motionToggle.checked = document.documentElement.classList.contains('no-motion');
      motionToggle.addEventListener('change', () => {
        document.documentElement.classList.toggle('no-motion', motionToggle.checked);
      });
      $('#dialogNetwork', ui.dialogContent).textContent = navigator.onLine ? 'Online' : 'Offline';
      $('#dialogMic', ui.dialogContent).textContent = state.stream ? 'Active · local'
        : state.micPermission === 'denied' ? 'Blocked'
          : state.micPermission === 'granted' ? 'Allowed · off' : 'Off';
    }
    if (!ui.dialog.open) ui.dialog.showModal();
    $('#closeDialog').focus();
  }

  function closePanel() {
    if (ui.dialog.open) ui.dialog.close();
  }

  ui.micToggle.addEventListener('click', startMicrophone);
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
  window.addEventListener('pagehide', () => releaseAudio());
  document.addEventListener('visibilitychange', () => {
    // Keep an explicitly enabled mic active in the foreground; stop immediately
    // when the page is backgrounded to avoid silent background capture.
    if (document.hidden && state.stream) stopMicrophone('muted');
  });

  updateNetworkStatus();
  updateBattery();
  updateSessionTimer();
  updateMicPermission();
  window.setInterval(updateSessionTimer, 1000);
})();
