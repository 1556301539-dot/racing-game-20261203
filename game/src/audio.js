// Sound, synthesised with WebAudio: no audio files, no network. The engine is two detuned
// oscillators whose pitch follows the car's speed; skids, pickups, countdown beeps, bumps and
// the finish fanfare are short envelopes on oscillators and filtered noise. Everything stays
// silent until the first gesture, so the page never needs autoplay permission.
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = noise;
      skidSource.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    ensure,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = value ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    /** speedRatio 0..1, boosting, and whether the car is sliding or off the road. */
    engine(speedRatio, boosting, skidding) {
      if (!ctx || muted) return;
      const base = 52 + speedRatio * 165 + (boosting ? 42 : 0);
      engineOsc1.frequency.setTargetAtTime(base, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(base * 1.494, ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 2600, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.075, ctx.currentTime, 0.09);
      skidGain.gain.setTargetAtTime(skidding ? 0.06 : 0, ctx.currentTime, 0.05);
    },
    engineOff() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    beep(final) {
      tone(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.16);
    },
    pickup() {
      tone(660, 0.1, 'sine', 0.2);
      tone(990, 0.14, 'sine', 0.2, 0.07);
    },
    thud() {
      noiseBurst(0.16, 0.35, 320);
    },
    overtake() {
      tone(1180, 0.09, 'triangle', 0.14);
    },
    lap() {
      tone(523, 0.12, 'triangle', 0.2);
      tone(784, 0.2, 'triangle', 0.2, 0.1);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.34, 'triangle', 0.22, i * 0.13));
      tone(1319, 0.6, 'triangle', 0.2, 0.55);
    },
  };
}
