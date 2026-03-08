import { SoundTouch, SimpleFilter, WebAudioBufferSource } from "soundtouchjs";

/**
 * Resample an AudioBuffer to the target sample rate using OfflineAudioContext.
 */
async function resampleBuffer(
  buffer: AudioBuffer,
  targetRate: number,
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetRate) return buffer;

  const duration = buffer.length / buffer.sampleRate;
  const targetLength = Math.ceil(duration * targetRate);
  const offlineCtx = new OfflineAudioContext(
    buffer.numberOfChannels,
    targetLength,
    targetRate,
  );
  const source = offlineCtx.createBufferSource();
  source.buffer = buffer;
  source.connect(offlineCtx.destination);
  source.start(0);
  return offlineCtx.startRendering();
}

/**
 * Real-time audio processor using SoundTouch.js for independent
 * tempo (BPM) and pitch (key) control via ScriptProcessorNode.
 */
export class SoundTouchProcessor {
  private soundtouch: SoundTouch;
  private source!: WebAudioBufferSource;
  private filter!: SimpleFilter;
  private scriptNode: ScriptProcessorNode;
  private playing = false;
  private ended = false;
  private samples: Float32Array;
  private ready = false;

  onEnd?: () => void;

  constructor(audioBuffer: AudioBuffer, audioContext: AudioContext) {
    this.soundtouch = new SoundTouch();

    const bufferSize = 4096;
    this.samples = new Float32Array(bufferSize * 2);
    this.scriptNode = audioContext.createScriptProcessor(bufferSize, 0, 2);
    this.scriptNode.onaudioprocess = this.process.bind(this);

    // Resample if needed, then initialize SoundTouch source
    resampleBuffer(audioBuffer, audioContext.sampleRate).then((resampled) => {
      console.log(
        "[SoundTouch] Resampled:",
        audioBuffer.sampleRate,
        "→",
        resampled.sampleRate,
        "| length:",
        audioBuffer.length,
        "→",
        resampled.length,
      );
      this.source = new WebAudioBufferSource(resampled);
      this.filter = new SimpleFilter(this.source, this.soundtouch);
      this.ready = true;
    });
  }

  private process(e: AudioProcessingEvent) {
    const left = e.outputBuffer.getChannelData(0);
    const right = e.outputBuffer.getChannelData(1);
    const bufferSize = e.outputBuffer.length;

    if (!this.playing || this.ended || !this.ready) {
      left.fill(0);
      right.fill(0);
      return;
    }

    const framesExtracted = this.filter.extract(this.samples, bufferSize);

    for (let i = 0; i < framesExtracted; i++) {
      left[i] = this.samples[i * 2];
      right[i] = this.samples[i * 2 + 1];
    }
    for (let i = framesExtracted; i < bufferSize; i++) {
      left[i] = 0;
      right[i] = 0;
    }

    if (framesExtracted === 0 && !this.ended) {
      this.ended = true;
      this.playing = false;
      this.onEnd?.();
    }
  }

  setTempo(tempo: number) {
    this.soundtouch.tempo = tempo;
  }

  setPitchSemitones(semitones: number) {
    this.soundtouch.pitchSemitones = semitones;
  }

  play() {
    this.playing = true;
    this.ended = false;
  }

  pause() {
    this.playing = false;
  }

  /** Reset source position (in frames) and flush internal buffers. */
  seekTo(positionInFrames: number) {
    if (!this.ready) return;
    this.filter.sourcePosition = Math.max(0, positionInFrames);
    this.ended = false;
  }

  connect(destination: AudioNode) {
    this.scriptNode.connect(destination);
  }

  disconnect() {
    try {
      this.scriptNode.disconnect();
    } catch {
      /* already disconnected */
    }
  }

  destroy() {
    this.playing = false;
    this.disconnect();
  }
}
