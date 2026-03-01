/// <reference types="vite/client" />

declare module "soundtouchjs" {
  export class SoundTouch {
    tempo: number;
    pitch: number;
    rate: number;
    pitchSemitones: number;
    pitchOctaves: number;
    clear(): void;
  }

  export class SimpleFilter {
    constructor(sourceSound: WebAudioBufferSource, pipe: SoundTouch, callback?: () => void);
    get sourcePosition(): number;
    set sourcePosition(value: number);
    extract(target: Float32Array, numFrames: number): number;
    clear(): void;
    onEnd(): void;
  }

  export class WebAudioBufferSource {
    constructor(buffer: AudioBuffer);
    get position(): number;
    set position(value: number);
    extract(target: Float32Array, numFrames: number, position: number): number;
  }

  export function getWebAudioNode(
    context: AudioContext,
    filter: SimpleFilter,
    sourcePositionCallback?: (pos: number) => void,
    bufferSize?: number,
  ): ScriptProcessorNode;
}
