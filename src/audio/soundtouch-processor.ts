import { SoundTouch, SimpleFilter, WebAudioBufferSource } from "soundtouchjs";

/**
 * Real-time audio processor using SoundTouch.js for independent
 * tempo (BPM) and pitch (key) control via ScriptProcessorNode.
 */
export class SoundTouchProcessor {
  private soundtouch: SoundTouch;
  private source: WebAudioBufferSource;
  private filter: SimpleFilter;
  private scriptNode: ScriptProcessorNode;
  private playing = false;
  private ended = false;
  private samples: Float32Array;

  onEnd?: () => void;

  constructor(audioBuffer: AudioBuffer, audioContext: AudioContext) {
    this.source = new WebAudioBufferSource(audioBuffer);
    this.soundtouch = new SoundTouch();
    this.filter = new SimpleFilter(this.source, this.soundtouch);

    const bufferSize = 4096;
    this.samples = new Float32Array(bufferSize * 2);
    this.scriptNode = audioContext.createScriptProcessor(bufferSize, 0, 2);
    this.scriptNode.onaudioprocess = this.process.bind(this);
  }

  private process(e: AudioProcessingEvent) {
    const left = e.outputBuffer.getChannelData(0);
    const right = e.outputBuffer.getChannelData(1);
    const bufferSize = e.outputBuffer.length;

    if (!this.playing || this.ended) {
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
