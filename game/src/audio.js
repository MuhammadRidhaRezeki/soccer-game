// Harbor Lights FC — every sound is synthesized with WebAudio at play time.
// No audio files ship with the game, so there is nothing to download.

export class SoundBoard {
  constructor() {
    this.context = null;
    this.master = null;
    this.cheerGain = null;
    this.muted = false;
  }

  // Browsers only let audio start after a gesture; call this from input handlers.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freqFrom, freqTo, seconds, type, volume, when = 0) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  // A boot striking the ball: a quick low thump.
  kick(power = 1) {
    this.tone(150, 55, 0.12, 'sine', 0.5 * power);
    this.tone(900, 300, 0.05, 'triangle', 0.12 * power);
  }

  // A referee's whistle: two short blasts, or one long one for full time.
  whistle(blasts = 2) {
    for (let i = 0; i < blasts; i++) {
      this.tone(2350, 2350, 0.22, 'square', 0.10, i * 0.30);
      this.tone(2480, 2480, 0.22, 'square', 0.06, i * 0.30);
    }
  }

  whistleLong() {
    this.tone(2350, 2350, 0.9, 'square', 0.10);
    this.tone(2480, 2480, 0.9, 'square', 0.06);
  }

  // The crowd: filtered noise that swells, holds, then fades.
  cheer(seconds = 2.6) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime;
    const length = Math.floor(this.context.sampleRate * seconds);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.25);
    gain.gain.setValueAtTime(0.35, start + seconds * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
  }

  click() {
    this.tone(660, 520, 0.06, 'triangle', 0.12);
  }
}
