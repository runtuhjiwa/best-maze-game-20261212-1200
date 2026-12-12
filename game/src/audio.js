// Synthesised sound: no audio files, just WebAudio oscillators and noise.
// Footsteps on flagstone, a key's chime, an iron gate's creak, the lantern
// sputtering as oil runs low, and a soft night-wind bed under it all.

export class GameAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
  }

  /** Browsers only allow audio after a gesture; call from any click or key. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startWind();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.context) return;
    const at = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + seconds);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(at);
    osc.stop(at + seconds + 0.05);
  }

  noise(seconds, { gain = 0.1, freq = 800, delay = 0, q = 0.8 } = {}) {
    if (!this.context) return;
    const at = this.context.currentTime + delay;
    const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = this.context.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(this.master);
    source.start(at);
  }

  startWind() {
    const length = this.context.sampleRate * 3;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = last * 0.98 + (Math.random() * 2 - 1) * 0.02;
      data[i] = last * 3.2;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const amp = this.context.createGain();
    amp.gain.value = 0.05;
    const lfo = this.context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.context.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(amp.gain);
    source.connect(filter).connect(amp).connect(this.master);
    source.start();
    lfo.start();
  }

  /** One game event, one sound. */
  play(event) {
    if (!this.context || this.muted) return;
    switch (event) {
      case 'step':
        this.noise(0.07, { gain: 0.045, freq: 320 + Math.random() * 160, q: 0.6 });
        break;
      case 'bump':
        this.tone(92, 0.1, { type: 'triangle', gain: 0.12, slideTo: 64 });
        this.noise(0.06, { gain: 0.05, freq: 240 });
        break;
      case 'key':
        this.tone(1318, 0.22, { gain: 0.14 });
        this.tone(1760, 0.34, { gain: 0.12, delay: 0.09 });
        this.tone(2637, 0.4, { gain: 0.06, delay: 0.18 });
        break;
      case 'flask':
        this.tone(392, 0.16, { type: 'triangle', gain: 0.14, slideTo: 587 });
        this.noise(0.18, { gain: 0.05, freq: 900, delay: 0.05 });
        break;
      case 'gate':
        this.tone(196, 0.5, { type: 'sawtooth', gain: 0.05, slideTo: 147 });
        this.noise(0.55, { gain: 0.09, freq: 520, q: 2.4 });
        this.tone(1046, 0.3, { gain: 0.1, delay: 0.42 });
        break;
      case 'locked':
        this.tone(220, 0.12, { type: 'square', gain: 0.05 });
        this.tone(185, 0.16, { type: 'square', gain: 0.05, delay: 0.11 });
        break;
      case 'chalk':
        this.noise(0.12, { gain: 0.08, freq: 2400, q: 1.6 });
        break;
      case 'chalk-off':
        this.noise(0.1, { gain: 0.05, freq: 1600, q: 1.4 });
        break;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((freq, i) =>
          this.tone(freq, 0.55, { type: 'triangle', gain: 0.15, delay: i * 0.13 }));
        this.noise(0.8, { gain: 0.03, freq: 5200, q: 0.5, delay: 0.2 });
        break;
      case 'dark':
        this.tone(330, 1.4, { type: 'triangle', gain: 0.16, slideTo: 55 });
        this.noise(0.7, { gain: 0.07, freq: 300, delay: 0.1 });
        break;
      case 'click':
        this.tone(880, 0.07, { gain: 0.08 });
        break;
      default:
        break;
    }
  }
}
