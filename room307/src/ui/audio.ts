"use client";
/**
 * Sound architecture. Everything is synthesised with WebAudio (no assets to
 * license, ~0 bytes). Three buses — ambience, sfx, voice — feed a master gain.
 * The voice bus is the future attachment point for TTS / speech-to-speech
 * (see ARCHITECTURE.md §Voice).
 */

type Ambience = "rain" | "room" | "none";

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambienceBus!: GainNode;
  private sfxBus!: GainNode;
  voiceBus!: GainNode;
  private ambienceNodes: AudioNode[] = [];
  private current: Ambience = "none";
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  enabled = false;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = 0.35;
      this.ambienceBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.6;
      this.sfxBus.connect(this.master);
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.connect(this.master);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    try { localStorage.setItem("r307_sound", on ? "1" : "0"); } catch {}
    if (!on) {
      this.stopAmbience();
      this.heartbeat(false);
    } else {
      this.ensure();
      const a = this.current;
      this.current = "none";
      this.ambience(a === "none" ? "rain" : a);
    }
  }

  loadPreference(): boolean {
    try { return localStorage.getItem("r307_sound") === "1"; } catch { return false; }
  }

  private noiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.5 + white * 0.15;
    }
    return buf;
  }

  private stopAmbience() {
    for (const n of this.ambienceNodes) {
      try { (n as AudioScheduledSourceNode).stop?.(); } catch {}
      try { n.disconnect(); } catch {}
    }
    this.ambienceNodes = [];
  }

  ambience(kind: Ambience) {
    if (kind === this.current) return;
    this.current = kind;
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.stopAmbience();
    if (kind === "none") return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = kind === "rain" ? "bandpass" : "lowpass";
    filter.frequency.value = kind === "rain" ? 1400 : 300;
    filter.Q.value = kind === "rain" ? 0.4 : 0.7;
    const g = ctx.createGain();
    g.gain.value = kind === "rain" ? 0.5 : 0.25;
    src.connect(filter).connect(g).connect(this.ambienceBus);
    src.start();
    this.ambienceNodes.push(src, filter, g);
    // fluorescent hum
    const hum = ctx.createOscillator();
    hum.frequency.value = 60;
    const hg = ctx.createGain();
    hg.gain.value = kind === "room" ? 0.04 : 0.012;
    hum.connect(hg).connect(this.ambienceBus);
    hum.start();
    this.ambienceNodes.push(hum, hg);
  }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.2, when = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, gain = 0.4) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, dur + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  sfx(kind: "click" | "stamp" | "reveal" | "type" | "paper" | "door" | "error" | "verdict") {
    if (!this.enabled) return;
    switch (kind) {
      case "click": return this.tone(880, 0.05, "square", 0.04);
      case "type": return this.tone(1800 + Math.random() * 400, 0.02, "square", 0.015);
      case "paper": return this.burst(0.25, 3000, 0.15);
      case "stamp": this.burst(0.12, 600, 0.6); return this.tone(70, 0.3, "sine", 0.5);
      case "door": this.burst(0.5, 400, 0.4); return this.tone(55, 0.6, "triangle", 0.3);
      case "error": return this.tone(140, 0.25, "sawtooth", 0.08);
      case "reveal":
        this.tone(220, 1.6, "sine", 0.12);
        this.tone(261.6, 1.6, "sine", 0.1, 0.08);
        return this.tone(329.6, 1.8, "sine", 0.08, 0.16);
      case "verdict":
        this.tone(110, 2.5, "triangle", 0.2);
        return this.tone(164.8, 2.5, "sine", 0.12, 0.3);
    }
  }

  /** Heartbeat under high-stress interrogations. */
  heartbeat(on: boolean, bpm = 80) {
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
    if (!on || !this.enabled) return;
    const beat = () => { this.tone(55, 0.18, "sine", 0.35); this.tone(50, 0.16, "sine", 0.25, 0.22); };
    beat();
    this.heartbeatTimer = setInterval(beat, 60000 / bpm);
  }
}

export const audio = new AudioEngine();
