// Original procedural ambient loop. No recordings, artist imitations, or external assets.
export class OfficeAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  enabled = false;

  async toggle() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.065;
      this.master.connect(this.context.destination);
    }
    await this.context.resume();
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.playStep();
      this.timer = setInterval(() => this.playStep(), 420);
    } else if (this.timer) { clearInterval(this.timer); this.timer = null; }
    return this.enabled;
  }
  private note(frequency: number, duration: number, volume: number, type: OscillatorType = 'sine') {
    if (!this.context || !this.master) return;
    const osc = this.context.createOscillator(), gain = this.context.createGain(), now = this.context.currentTime;
    osc.type = type; osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(volume, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain); gain.connect(this.master); osc.start(now); osc.stop(now + duration + 0.05);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  private playStep() {
    if (document.hidden) return;
    const progression = [[146.83, 174.61, 220, 261.63], [130.81, 164.81, 196, 246.94], [116.54, 146.83, 174.61, 220], [130.81, 164.81, 196, 293.66]];
    const chord = progression[Math.floor(this.step / 16) % progression.length];
    if (this.step % 8 === 0) chord.forEach(f => this.note(f, 3.1, 0.16, 'triangle'));
    if (this.step % 4 === 0) this.note(chord[0] / 2, 0.7, 0.5);
    if (this.step % 2 === 0) this.note(chord[(this.step / 2) % 4] * 2, 1.2, 0.12);
    this.step++;
  }
}
