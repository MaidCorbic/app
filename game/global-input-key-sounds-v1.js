(() => {
  'use strict';

  const GLOBAL_KEY = '__relayGlobalInputKeySoundsV1';
  if (window[GLOBAL_KEY]) return;
  window[GLOBAL_KEY] = true;

  let audioContext = null;
  let noiseBuffer = null;

  const getAudioContext = () => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext ||= new AudioContextClass();
    return audioContext;
  };

  const playKeySound = (isDelete) => {
    try {
      const context = getAudioContext();
      if (!context) return;

      const play = () => {
        if (context.state !== 'running') return;

        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const toneGain = context.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(
          isDelete ? 760 : 1180 + Math.random() * 260,
          now
        );
        oscillator.frequency.exponentialRampToValueAtTime(
          isDelete ? 390 : 620,
          now + 0.022
        );
        toneGain.gain.setValueAtTime(0.0001, now);
        toneGain.gain.exponentialRampToValueAtTime(0.012, now + 0.001);
        toneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
        oscillator.connect(toneGain);
        toneGain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.028);

        if (!noiseBuffer) {
          const length = Math.max(1, Math.floor(context.sampleRate * 0.012));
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
        filter.frequency.value = isDelete ? 1250 : 1900;
        noiseGain.gain.setValueAtTime(0.0001, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.007, now + 0.001);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(context.destination);
        noise.start(now);
        noise.stop(now + 0.014);
      };

      if (context.state === 'running') {
        play();
      } else {
        const resumed = context.resume();
        if (resumed && typeof resumed.then === 'function') {
          void resumed.then(play).catch(() => {});
        }
      }
    } catch {
      // Audio is optional; never interrupt text entry when unavailable.
    }
  };

  const isEditableTextControl = (target) => {
    if (!(target instanceof Element)) return false;
    const field = target.closest('input, textarea, [contenteditable="true"], [role="textbox"]');
    if (!field || field.disabled || field.readOnly || field.getAttribute('aria-disabled') === 'true') {
      return false;
    }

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

  document.addEventListener('input', (event) => {
    if (!event.isTrusted || !isEditableTextControl(event.target)) return;

    const inputType = String(event.inputType || '');
    const isDelete = inputType.startsWith('delete');
    playKeySound(isDelete);
  }, true);
})();
