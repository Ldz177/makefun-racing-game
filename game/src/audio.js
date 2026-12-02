// All sound is synthesised with WebAudio: an engine hum that follows speed, a skid
// hiss, countdown beeps and a finish fanfare. No audio files, no network.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;
  let lastScrape = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      src.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    engine(speed, offTrack) {
      if (!ensure() || muted) return;
      const rpm = 0.25 + Math.abs(speed) / 58;
      const freq = 55 + rpm * 165 + (offTrack ? 14 : 0);
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.045 + rpm * 0.05, ctx.currentTime, 0.08);
    },
    skid(amount) {
      if (!ctx || muted) return;
      skidGain.gain.setTargetAtTime(amount * 0.12, ctx.currentTime, 0.06);
    },
    scrape() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      if (now - lastScrape < 0.25) return;
      lastScrape = now;
      this.beep(160, 0.07, 0.2, 'square');
    },
    beep(freq, dur, vol = 0.16, type = 'sine') {
      if (!ensure() || muted) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    },
    fanfare() {
      if (!ensure() || muted) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        setTimeout(() => this.beep(freq, 0.22, 0.18, 'triangle'), i * 130);
      });
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
      }
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
