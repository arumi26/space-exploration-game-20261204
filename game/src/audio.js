// Every sound in the game is synthesized with WebAudio: no audio files, no network, just
// oscillators and filtered noise. The context is created on the first user gesture, so a
// page that only ever stages screenshots stays silent.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let thrustNodes = null;

  /** Build the graph lazily: browsers refuse audio before a gesture. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return true;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.35;
    master.connect(context.destination);
    return true;
  }

  function tone(freq, dur, type, gainValue, when = 0, slideTo = null) {
    if (!context || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, gainValue, filterFreq) {
    if (!context || muted) return;
    const t0 = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.value = gainValue;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    /** Call from any user gesture; safe to call often. */
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    click() { if (ensure()) tone(660, 0.07, 'triangle', 0.25); },
    scanPing(progress) {
      if (!ensure()) return;
      tone(880 + progress * 440, 0.12, 'sine', 0.3);
    },
    scanDone() {
      if (!ensure()) return;
      tone(523, 0.14, 'sine', 0.35);
      tone(784, 0.2, 'sine', 0.35, 0.1);
    },
    discovery() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.32, i * 0.09));
    },
    alarm() { if (ensure()) tone(220, 0.25, 'square', 0.18, 0, 180); },
    win() {
      if (!ensure()) return;
      [392, 523, 659, 784, 1047, 1319].forEach((freq, i) => tone(freq, 0.3, 'triangle', 0.3, i * 0.11));
    },
    crash() { noiseBurst(0.3, 0.5, 900); },
    /** A looping filtered-noise hum while the engine burns; call every frame. */
    thrust(on) {
      if (!ensure()) return;
      if (on && !thrustNodes) {
        const length = context.sampleRate;
        const buffer = context.createBuffer(1, length, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        const gain = context.createGain();
        gain.gain.value = 0.0;
        gain.gain.linearRampToValueAtTime(0.12, context.currentTime + 0.1);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start();
        thrustNodes = { source, gain };
      } else if (!on && thrustNodes) {
        const { source, gain } = thrustNodes;
        gain.gain.linearRampToValueAtTime(0.0, context.currentTime + 0.15);
        source.stop(context.currentTime + 0.2);
        thrustNodes = null;
      }
    },
  };
}
