import { useState, useEffect, useRef, useCallback } from "react";
import WaveSurfer from "wavesurfer.js";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useAudioStore } from "../../store/useAudioStore";
import { useAppStore } from "../../store/useAppStore";
import { formatDuration, NOTE_NAMES } from "../../types";
import { SoundTouchProcessor } from "../../audio/soundtouch-processor";

// Semitone offset between two keys (root note only, ±6 semitone range)
function getSemitoneOffset(sampleKey: string, targetKey: string): number {
  const rootOf = (k: string) => (k.endsWith("m") ? k.slice(0, -1) : k);
  const si = NOTE_NAMES.indexOf(rootOf(sampleKey));
  const ti = NOTE_NAMES.indexOf(rootOf(targetKey));
  if (si === -1 || ti === -1) return 0;
  let diff = ti - si;
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  return diff;
}

export function AudioPlayer() {
  const waveformRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const pendingPlayRef = useRef(false);
  const loadedSampleIdRef = useRef<number | null>(null);
  const stProcessorRef = useRef<SoundTouchProcessor | null>(null);
  const stActiveRef = useRef(false);
  const stSampleIdRef = useRef<number | null>(null);
  const [audioReady, setAudioReady] = useState(0);

  const {
    currentSample, isPlaying, volume, isLooping, duration, currentTime, seekPosition,
    playbackBpm, playbackBpmEnabled,
    playbackKey, playbackKeyEnabled,
    pause, setVolume, toggleLoop, setDuration, setCurrentTime, setIsPlaying,
  } = useAudioStore();

  // Track currentSample via ref so restart effect can read it without it as a dep
  const currentSampleRef = useRef(currentSample);
  useEffect(() => { currentSampleRef.current = currentSample; });

  const { updateWaveformCache, incrementPlayCount, missingIds } = useAppStore();

  // Init WaveSurfer once
  useEffect(() => {
    if (!waveformRef.current) return;

    const ws = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: "#333",
      progressColor: "#e5e5e5",
      cursorColor: "#666",
      cursorWidth: 1,
      height: 40,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
      interact: true,
      backend: "WebAudio",
    });

    // Patch WebAudioPlayer._play/_pause to route audio through SoundTouch when active.
    // When SoundTouch is active: disconnect native bufferNode audio (mute it),
    // connect SoundTouch output to gainNode, and sync position.
    const media = ws.getMediaElement() as any;
    if (media && typeof media._play === "function") {
      const origPlay = media._play.bind(media);
      media._play = function (this: any) {
        origPlay();
        if (stActiveRef.current && stProcessorRef.current && this.bufferNode) {
          // Mute native audio (bufferNode still runs for WaveSurfer time tracking)
          this.bufferNode.disconnect();
          // Sync SoundTouch position with WaveSurfer's current position
          // Use audioContext.sampleRate since SoundTouch buffer is resampled to match it
          const currentPos = this.playedDuration * this._playbackRate;
          const sampleRate = this.audioContext?.sampleRate ?? 48000;
          stProcessorRef.current.seekTo(Math.floor(currentPos * sampleRate));
          stProcessorRef.current.connect(this.gainNode);
          stProcessorRef.current.play();
        }
      };
      const origPause = media._pause.bind(media);
      media._pause = function (this: any) {
        if (stActiveRef.current && stProcessorRef.current) {
          stProcessorRef.current.pause();
          stProcessorRef.current.disconnect();
        }
        origPause();
      };
    }

    ws.on("ready", () => {
      setDuration(ws.getDuration());
      setAudioReady((c) => c + 1);
      // Auto-play when ready if play was requested
      if (pendingPlayRef.current) {
        pendingPlayRef.current = false;
        ws.seekTo(0);
        ws.play();
        setIsPlaying(true);
      }
      // Cache peaks and duration
      if (currentSample) {
        const dur = ws.getDuration();
        if (!currentSample.waveform_peaks) {
          try {
            const peaks = ws.exportPeaks();
            updateWaveformCache(currentSample.id, JSON.stringify(peaks), dur);
          } catch { /* ignore */ }
        } else if (!currentSample.duration && dur > 0) {
          updateWaveformCache(currentSample.id, currentSample.waveform_peaks, dur);
        }
      }
    });

    ws.on("audioprocess", (time) => setCurrentTime(time));
    ws.on("seeking", (time) => setCurrentTime(time));

    ws.on("finish", () => {
      if (stActiveRef.current) return; // SoundTouch onEnd handles end-of-audio
      const looping = useAudioStore.getState().isLooping;
      if (looping) {
        ws.seekTo(0);
        ws.play();
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    });

    wsRef.current = ws;
    return () => {
      ws.destroy();
      wsRef.current = null;
      stProcessorRef.current?.destroy();
      stProcessorRef.current = null;
      stActiveRef.current = false;
    };
  }, []);

  // Stop audio on window close to prevent sound glitch
  useEffect(() => {
    const handleBeforeUnload = () => {
      wsRef.current?.pause();
      wsRef.current?.setVolume(0);
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Volume sync
  useEffect(() => { wsRef.current?.setVolume(volume); }, [volume]);

  // Load sample when it changes
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !currentSample) return;

    // Skip loading if file is missing
    if (missingIds.has(currentSample.id)) {
      try { ws.stop(); } catch { /* ignore */ }
      setIsPlaying(false);
      return;
    }

    if (loadedSampleIdRef.current === currentSample.id) {
      // Same sample — just play/pause
      if (isPlaying && !ws.isPlaying()) {
        ws.seekTo(0);
        ws.play();
      }
      return;
    }

    // Always stop and reset before loading new sample
    try { ws.stop(); } catch { /* ignore */ }

    loadedSampleIdRef.current = currentSample.id;
    pendingPlayRef.current = true; // will auto-play on ready
    const url = convertFileSrc(currentSample.path);

    if (currentSample.waveform_peaks) {
      try {
        ws.load(url, JSON.parse(currentSample.waveform_peaks));
      } catch { ws.load(url); }
    } else {
      ws.load(url);
    }

    incrementPlayCount(currentSample.id);
  }, [currentSample?.id, missingIds]);

  // Sync play/pause state (for manual toggle)
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !currentSample) return;
    if (loadedSampleIdRef.current !== currentSample.id) return; // Different sample loading
    if (pendingPlayRef.current) return; // Skip if waiting for new sample to load

    if (isPlaying && !ws.isPlaying()) {
      try { ws.play(); } catch { /* not ready yet */ }
    } else if (!isPlaying && ws.isPlaying()) {
      ws.pause();
    }
  }, [isPlaying]);

  // Seek to position
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || seekPosition === null || !currentSample) return;
    if (loadedSampleIdRef.current === currentSample.id) {
      ws.seekTo(seekPosition);
      if (!ws.isPlaying()) ws.play();
      setIsPlaying(true);
    }
    useAudioStore.setState({ seekPosition: null });
  }, [seekPosition]);

  // Manage SoundTouch processor for independent BPM/key control.
  // Also handles restart from beginning when BPM/key settings change.
  // audioReady (not read directly) is a dep so this re-runs after audio decodes.
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;

    const canStretchBpm =
      playbackBpmEnabled &&
      playbackBpm !== null &&
      currentSample?.bpm != null &&
      currentSample.sample_type === "loop";

    const canShiftKey =
      playbackKeyEnabled &&
      playbackKey !== null &&
      currentSample?.key_note != null;

    const needsSoundTouch = canStretchBpm || canShiftKey;

    const bpmRate = canStretchBpm
      ? Math.max(0.25, Math.min(4.0, playbackBpm! / currentSample!.bpm!))
      : 1;

    const semitones = canShiftKey
      ? getSemitoneOffset(currentSample!.key_note!, playbackKey!)
      : 0;

    if (needsSoundTouch) {
      // Set playbackRate for WaveSurfer time tracking (cursor moves at correct speed)
      ws.setPlaybackRate(bpmRate, false);

      // Create SoundTouch processor if needed (new sample or first activation)
      const decodedData = ws.getDecodedData();
      const media = ws.getMediaElement() as any;
      if (decodedData && media?.audioContext) {
        if (!stProcessorRef.current || stSampleIdRef.current !== currentSample?.id) {
          stProcessorRef.current?.destroy();
          stProcessorRef.current = new SoundTouchProcessor(decodedData, media.audioContext);
          stSampleIdRef.current = currentSample?.id ?? null;
          // Handle end-of-audio from SoundTouch
          stProcessorRef.current.onEnd = () => {
            const state = useAudioStore.getState();
            if (state.isLooping) {
              ws.seekTo(0);
              ws.play();
            } else {
              setIsPlaying(false);
              setCurrentTime(0);
            }
          };
        }
        stProcessorRef.current.setTempo(bpmRate);
        stProcessorRef.current.setPitchSemitones(semitones);
        stActiveRef.current = true;

        // Restart playback to apply SoundTouch routing via patched _play
        if (ws.isPlaying()) {
          try { ws.stop(); } catch { /* ignore */ }
          try { ws.play(); } catch { /* ignore */ }
          setIsPlaying(true);
        }
      }
    } else {
      // Disable SoundTouch mode
      const wasActive = stActiveRef.current;
      if (stProcessorRef.current) {
        stProcessorRef.current.pause();
        stProcessorRef.current.disconnect();
      }
      stActiveRef.current = false;
      ws.setPlaybackRate(1, false);

      // Restart to re-route through native audio if SoundTouch was active
      if (wasActive && ws.isPlaying()) {
        try { ws.stop(); } catch { /* ignore */ }
        try { ws.play(); } catch { /* ignore */ }
        setIsPlaying(true);
      }
    }
  }, [playbackBpm, playbackBpmEnabled, playbackKey, playbackKeyEnabled, currentSample?.id, audioReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clean up SoundTouch processor when sample changes
  useEffect(() => {
    return () => {
      if (stProcessorRef.current) {
        stProcessorRef.current.destroy();
        stProcessorRef.current = null;
        stActiveRef.current = false;
        stSampleIdRef.current = null;
      }
    };
  }, [currentSample?.id]);

  const handlePlayPause = useCallback(() => {
    if (!currentSample) return;
    if (isPlaying) { wsRef.current?.pause(); pause(); }
    else { wsRef.current?.play(); setIsPlaying(true); }
  }, [isPlaying, currentSample, pause, setIsPlaying]);

  const handleStop = useCallback(() => {
    wsRef.current?.stop();
    setIsPlaying(false);
    setCurrentTime(0);
  }, [setIsPlaying, setCurrentTime]);

  const stemName = currentSample?.name.replace(/\.(wav|mp3|aiff?|flac|ogg|m4a)$/i, "") ?? "";

  return (
    <div className="flex items-center gap-5 shrink-0 px-8"
      style={{ height: "72px", background: "var(--color-bg-1)", borderTop: "1px solid var(--color-border)" }}>

      {/* Controls */}
      <div className="flex items-center gap-3 shrink-0">
        <button onClick={handlePlayPause} disabled={!currentSample}
          className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-100"
          style={{
            background: currentSample ? "var(--color-text-0)" : "var(--color-bg-3)",
            color: currentSample ? "var(--color-bg-0)" : "var(--color-text-2)",
          }}>
          {isPlaying ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 3l14 9-14 9V3z" />
            </svg>
          )}
        </button>

        <button onClick={handleStop} disabled={!currentSample}
          className="w-7 h-7 rounded-full flex items-center justify-center transition-all duration-100"
          style={{ background: "var(--color-bg-3)", color: "var(--color-text-2)" }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--color-text-0)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = "var(--color-text-2)"; }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
            <rect x="4" y="4" width="16" height="16" rx="2" />
          </svg>
        </button>

        <button onClick={toggleLoop}
          className="w-7 h-7 rounded-full flex items-center justify-center transition-all duration-100"
          style={{ background: "var(--color-bg-3)", color: isLooping ? "var(--color-text-0)" : "var(--color-text-2)" }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--color-text-0)"; }}
          onMouseLeave={(e) => { if (!isLooping) e.currentTarget.style.color = "var(--color-text-2)"; }}
          title="Loop">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="17 1 21 5 17 9" />
            <path d="M3 11V9a4 4 0 014-4h14" />
            <polyline points="7 23 3 19 7 15" />
            <path d="M21 13v2a4 4 0 01-4 4H3" />
          </svg>
        </button>
      </div>

      {/* Track info */}
      <div className="w-32 shrink-0">
        {currentSample ? (
          <div>
            <p className="text-[13px] truncate" style={{ color: "var(--color-text-0)", fontWeight: 600 }} title={currentSample.name}>
              {stemName}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              {currentSample.bpm && (() => {
                const isStretching = playbackBpmEnabled && playbackBpm !== null && currentSample.sample_type === "loop";
                return (
                  <span className="text-[10px]" style={{ color: isStretching ? "var(--color-text-0)" : "var(--color-text-2)" }}>
                    {isStretching
                      ? `${Math.round(currentSample.bpm)}→${playbackBpm} BPM`
                      : `${Math.round(currentSample.bpm)} BPM`}
                  </span>
                );
              })()}
              {currentSample.key_note && (() => {
                const isShifting = playbackKeyEnabled && playbackKey !== null;
                return (
                  <span className="text-[10px]" style={{ color: isShifting ? "var(--color-text-0)" : "var(--color-text-2)" }}>
                    {isShifting
                      ? `${currentSample.key_note}→${playbackKey}`
                      : currentSample.key_note}
                  </span>
                );
              })()}
            </div>
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--color-text-2)" }}>No selection</p>
        )}
      </div>

      {/* Waveform */}
      <div className="flex-1 flex flex-col gap-1 min-w-0" style={{ maxWidth: "calc(100% - 340px)" }}>
        <div ref={waveformRef} className="w-full rounded-lg overflow-hidden" style={{ height: "40px" }} />
        <div className="flex items-center justify-between">
          <span className="text-[9px] tabular-nums" style={{ color: "var(--color-text-2)" }}>{formatDuration(currentTime)}</span>
          <span className="text-[9px] tabular-nums" style={{ color: "var(--color-text-2)" }}>{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Volume */}
      <div className="flex items-center gap-2 shrink-0">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          style={{ color: "var(--color-text-2)", flexShrink: 0 }}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          {volume > 0.3 && <path d="M15.54 8.46a5 5 0 010 7.07" />}
        </svg>
        <input type="range" min={0} max={1} step={0.01} value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          style={{ width: "80px", "--range-pct": `${volume * 100}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}
