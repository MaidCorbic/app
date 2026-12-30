(() => {
  'use strict';

  const GLOBAL_KEY = '__relayGlobalInputKeySoundsV2';
  if (window[GLOBAL_KEY]) return;
  window[GLOBAL_KEY] = true;

  let audioContext = null;
  let noiseBuffer = null;
  let resumePending = false;
  const pendingKeys = [];
  const MAX_PENDING_KEYS = 16;

  const getAudioContext = () => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext ||= new AudioContextClass();
    return audioContext;
  };

  const playOneKey = (isDelete) => {
    const context = audioContext;
    if (!context || context.state !== 'running') return;

    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const toneGain = context.createGain();

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(
      isDelete ? 690 : 1120 + Math.random() * 360,
      now
    );
    oscillator.frequency.exponentialRampToValueAtTime(
      isDelete ? 330 : 570,
      now + 0.032
    );

    // Audible on phone speakers while remaining a short, soft key click.
    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.exponentialRampToValueAtTime(0.045, now + 0.0015);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    oscillator.connect(toneGain);
    toneGain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.04);

    if (!noiseBuffer) {
      const length = Math.max(1, Math.floor(context.sampleRate * 0.014));
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        samples[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
    }

    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();
    noise.buffer = noiseBuffer;
    filter.type = 'highpass';
    filter.frequency.value = isDelete ? 1050 : 1750;
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.016, now + 0.001);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(context.destination);
    noise.start(now);
    noise.stop(now + 0.016);
  };

  const flushPendingKeys = () => {
    if (!audioContext || audioContext.state !== 'running') return;
    while (pendingKeys.length) playOneKey(pendingKeys.shift());
  };

  const unlockAudio = () => {
    let context;
    try {
      context = getAudioContext();
      if (!context || context.state === 'running' || resumePending) return;
      resumePending = true;
      const resumed = context.resume();
      Promise.resolve(resumed).then(() => {
        resumePending = false;
        flushPendingKeys();
      }).catch(() => {
        resumePending = false;
      });
    } catch {
      resumePending = false;
    }
  };

  const enqueueKey = (isDelete) => {
    try {
      const context = getAudioContext();
      if (!context) return;

      if (context.state === 'running') {
        playOneKey(isDelete);
        return;
      }

      if (pendingKeys.length < MAX_PENDING_KEYS) pendingKeys.push(isDelete);
      unlockAudio();
    } catch {
      // Audio must never interrupt text entry.
    }
  };

  const isEditableTextControl = (target) => {
    if (!(target instanceof Element)) return false;
    const field = target.closest(
      'input, textarea, [contenteditable="true"], [role="textbox"]'
    );
    if (!field || field.disabled || field.readOnly ||
        field.getAttribute('aria-disabled') === 'true') return false;

    if (field instanceof HTMLInputElement) {
      const type = (field.type || 'text').toLowerCase();
      return [
        'text', 'search', 'email', 'url', 'tel', 'password', 'number'
      ].includes(type);
    }

    return field instanceof HTMLTextAreaElement ||
      field.isContentEditable ||
      field.getAttribute('role') === 'textbox';
  };

  // Unlock Web Audio during a real user gesture, before the first input event.
  document.addEventListener('keydown', unlockAudio, true);
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });

  document.addEventListener('input', (event) => {
    if (!event.isTrusted || !isEditableTextControl(event.target)) return;

    const inputType = String(event.inputType || '');
    const isDelete = inputType.startsWith('delete');

    // A multi-character insertion (e.g. an IME commit) gets one click per
    // inserted character. Ordinary keyboard input has data length 1.
    const insertedCount = !isDelete && typeof event.data === 'string'
      ? Math.max(1, Math.min(event.data.length, 12))
      : 1;

    for (let i = 0; i < insertedCount; i += 1) enqueueKey(isDelete);
  }, true);
})();
