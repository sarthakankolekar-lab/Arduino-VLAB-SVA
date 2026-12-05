let sharedAudioCtx: AudioContext | null = null;
let activeOsc: OscillatorNode | null = null;
let activeGain: GainNode | null = null;

export function stopBuzzerAudio(): void {
  try {
    if (activeGain && sharedAudioCtx) {
      activeGain.gain.setTargetAtTime(0, sharedAudioCtx.currentTime, 0.015);
    }
    if (activeOsc) {
      activeOsc.stop();
      activeOsc.disconnect();
    }
    if (activeGain) {
      activeGain.disconnect();
    }
  } catch {
    // Ignore cleanup errors when audio context was never started or already closed
  }
  activeOsc = null;
  activeGain = null;
}

export function syncBuzzerAudio(
  shouldPlay: boolean,
  frequencyHz: number,
  muted: boolean,
): void {
  if (muted || !shouldPlay || frequencyHz <= 0 || typeof window === 'undefined') {
    stopBuzzerAudio();
    return;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    if (!activeOsc || !activeGain) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(frequencyHz, sharedAudioCtx.currentTime);
      gain.gain.setValueAtTime(0.035, sharedAudioCtx.currentTime);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start();
      activeOsc = osc;
      activeGain = gain;
    } else {
      activeOsc.frequency.setTargetAtTime(frequencyHz, sharedAudioCtx.currentTime, 0.02);
    }
  } catch {
    stopBuzzerAudio();
  }
}
