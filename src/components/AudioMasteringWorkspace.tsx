import type { ReactNode } from 'react';
import {
  Clapperboard,
  Disc3,
  Download,
  Music2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioMetrics, VisualizerConfig } from '../types';
import { formatTimecode } from '../utils/lyrics';
import { AudioMasteringSection } from './inspector/AudioMasteringSection';
import { AudioTrimSection, type ResolvedAudioTrimView } from './inspector/AudioTrimSection';
import { FrequencyBarGraph } from './FrequencyBarGraph';
import { LiveAudioMeterStrip } from './LiveAudioMeterStrip';

export interface AudioMasteringWorkspaceProps {
  config: VisualizerConfig;
  hasAudio: boolean;
  fileName: string;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  isLooping: boolean;
  playbackRate: number;
  bpm: number;
  keyLabel: string | null;
  fullTrackPeaks: number[];
  resolvedTrim: ResolvedAudioTrimView;
  palettePrimary: string;
  paletteSecondary: string;
  subscribeFrequencyData: (
    listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void
  ) => () => void;
  subscribeBeatMetrics: (listener: (metrics: AudioMetrics) => void) => () => void;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
  onTriggerUploadAudio: () => void;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onChangePlaybackRate: (rate: 0.5 | 0.75 | 1 | 1.25 | 1.5) => void;
  onOpenAudioExport: () => void;
  onOpenAlbumBatch: () => void;
  onSendToVideoVisualizer: () => void;
  lyricsPanelSlot: ReactNode;
}

/**
 * Clean, dedicated Audio Studio workstation — separated from Video visualizers.
 * Houses Audio Track Deck, Waveform & Trim, Live Spectrum, Pro Mastering Console,
 * and Full-Song Synced Lyrics in a focused 3-zone DAW layout.
 */
export function AudioMasteringWorkspace({
  config,
  hasAudio,
  fileName,
  duration,
  currentTime,
  isPlaying,
  isMuted,
  isLooping,
  playbackRate,
  bpm,
  keyLabel,
  fullTrackPeaks,
  resolvedTrim,
  palettePrimary,
  paletteSecondary,
  subscribeFrequencyData,
  subscribeBeatMetrics,
  onUpdateConfig,
  onTriggerUploadAudio,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onToggleLoop,
  onChangePlaybackRate,
  onOpenAudioExport,
  onOpenAlbumBatch,
  onSendToVideoVisualizer,
  lyricsPanelSlot,
}: AudioMasteringWorkspaceProps) {
  const safeDuration = Math.max(0.01, duration);
  const progressPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / safeDuration) * 100)) : 0;
  const trimStartPct = duration > 0 ? (resolvedTrim.startSec / safeDuration) * 100 : 0;
  const trimEndPct = duration > 0 ? (resolvedTrim.endSec / safeDuration) * 100 : 100;

  return (
    <div
      data-testid="audio-mastering-workspace"
      className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row gap-[2px] bg-[var(--studio-frame)] overflow-hidden"
    >
      {/* LEFT + CENTER: Dedicated Audio Deck & Pro Mastering Console */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--studio-panel)] overflow-hidden">
        {/* Clean Audio Studio Sub-Header */}
        <div className="h-10 px-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music2 className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <h1 className="text-xs font-semibold text-[var(--studio-ink)] whitespace-nowrap">
              Audio Mastering &amp; Lyrics
            </h1>
            {hasAudio && (
              <>
                <span aria-hidden="true" className="text-[var(--studio-ink-muted)] opacity-50">·</span>
                <span className="text-xs text-[var(--studio-ink-secondary)] truncate">
                  {config.trackTitle || fileName || 'Loaded Audio'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTriggerUploadAudio}
              data-testid="audio-studio-import-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>{hasAudio ? 'Replace Audio' : 'Import Audio'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAlbumBatch}
              data-testid="audio-studio-batch-btn"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Album Batch</span>
            </button>

            <button
              type="button"
              onClick={onSendToVideoVisualizer}
              data-testid="audio-send-to-visualizer-btn"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Open in Video Visualizer</span>
            </button>

            <button
              type="button"
              disabled={!hasAudio}
              onClick={onOpenAudioExport}
              data-testid="audio-studio-export-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Audio</span>
            </button>
          </div>
        </div>

        {/* Scrollable Audio Workspace Body */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 sm:p-5 space-y-5">
          {!hasAudio ? (
            /* Clean Empty Audio State */
            <div
              data-testid="audio-studio-empty-state"
              className="rounded-[8px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-bg)]/60 p-8 sm:p-10 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-[8px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center mx-auto text-[var(--studio-accent-strong)]">
                <Music2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-base font-semibold text-[var(--studio-ink)]">
                  Import an audio track to begin mastering
                </h2>
                <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
                  Drop an MP3, WAV, FLAC, M4A, or OGG file anywhere, or browse from your computer to adjust EQ, compression, trim bounds, and full-song lyrics.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onTriggerUploadAudio}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Import Audio File</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAlbumBatch}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                >
                  <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Batch Master Multiple Tracks</span>
                </button>
              </div>
            </div>
          ) : (
            /* Loaded Audio Deck: Waveform Scrubber, Live Spectrum & Transport */
            <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-4">
              {/* Track Title / Artist + BPM / Key Telemetry */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <input
                    type="text"
                    value={config.trackTitle}
                    onChange={(e) => onUpdateConfig({ trackTitle: e.target.value })}
                    placeholder="Track Title"
                    aria-label="Track title"
                    className="px-2.5 py-1 text-xs font-semibold rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)] min-w-[160px]"
                  />
                  <input
                    type="text"
                    value={config.artistName}
                    onChange={(e) => onUpdateConfig({ artistName: e.target.value })}
                    placeholder="Artist Name"
                    aria-label="Artist name"
                    className="px-2.5 py-1 text-xs rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] focus:outline-none focus:border-[var(--studio-accent)] min-w-[140px]"
                  />
                </div>

                <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                  <span>{Math.round(bpm)} BPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{keyLabel || 'Key —'}</span>
                  <span aria-hidden="true">·</span>
                  <LiveAudioMeterStrip subscribeBeatMetrics={subscribeBeatMetrics} isPlaying={isPlaying} />
                </div>
              </div>

              {/* Interactive Full-Track Waveform Scrubber */}
              <div className="space-y-2">
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Audio track playhead scrubber"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration)}
                  aria-valuenow={Math.round(currentTime)}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    onSeek(ratio * duration);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 5));
                    if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
                  }}
                  className="relative h-24 rounded-[5px] bg-[#0a0c12] border border-[var(--studio-border)] overflow-hidden cursor-pointer select-none px-1 flex items-center gap-[2px]"
                >
                  {/* Dimmed Outside-Trim Regions */}
                  {resolvedTrim.isTrimmed && (
                    <>
                      <div
                        className="absolute inset-y-0 left-0 bg-black/65 pointer-events-none z-10"
                        style={{ width: `${trimStartPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 right-0 bg-black/65 pointer-events-none z-10"
                        style={{ width: `${Math.max(0, 100 - trimEndPct)}%` }}
                      />
                    </>
                  )}

                  {/* Waveform Bars */}
                  {(fullTrackPeaks.length > 0 ? fullTrackPeaks : Array.from({ length: 72 }, () => 0.2)).map(
                    (peak, idx, arr) => {
                      const barPct = (idx / Math.max(1, arr.length - 1)) * 100;
                      const played = barPct <= progressPct;
                      const hPct = Math.max(8, Math.min(92, Math.round(peak * 92)));
                      return (
                        <div
                          key={idx}
                          className="flex-1 rounded-[1px] transition-colors"
                          style={{
                            height: `${hPct}%`,
                            backgroundColor: played ? palettePrimary : 'rgba(148, 163, 184, 0.28)',
                          }}
                        />
                      );
                    }
                  )}

                  {/* Playhead Line */}
                  <div
                    className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] pointer-events-none z-20"
                    style={{ left: `${progressPct}%` }}
                  />
                </div>

                {/* Transport Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSeek(resolvedTrim.isTrimmed ? resolvedTrim.startSec : 0)}
                      aria-label="Jump to start"
                      className="p-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
                    >
                      <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      data-testid="audio-studio-play-btn"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-semibold transition-colors"
                    >
                      {isPlaying ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="p-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
                    >
                      {isMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleLoop}
                      aria-pressed={isLooping}
                      aria-label="Loop playback"
                      className={`p-1.5 rounded-[4px] border transition-colors ${
                        isLooping
                          ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                          : 'bg-[var(--studio-elevated)] border-transparent text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[var(--studio-ink-secondary)]">
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[10.5px] text-[var(--studio-ink-muted)] font-sans">Speed</span>
                      <select
                        aria-label="Audio playback speed"
                        value={playbackRate}
                        onChange={(e) =>
                          onChangePlaybackRate(Number(e.target.value) as 0.5 | 0.75 | 1 | 1.25 | 1.5)
                        }
                        className="px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[11px]"
                      >
                        <option value={0.5}>0.5×</option>
                        <option value={0.75}>0.75×</option>
                        <option value={1}>1.0×</option>
                        <option value={1.25}>1.25×</option>
                        <option value={1.5}>1.5×</option>
                      </select>
                    </label>
                    <span>
                      {formatTimecode(currentTime)} / {formatTimecode(duration)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live 32-Band Frequency Analyzer */}
              <div className="pt-2 border-t border-[var(--studio-border)]">
                <FrequencyBarGraph
                  subscribeFrequencyData={subscribeFrequencyData}
                  primaryColor={palettePrimary}
                  secondaryColor={paletteSecondary}
                  isPlaying={isPlaying}
                />
              </div>
            </section>
          )}

          {/* 2-Column Mastering & Trim Workbench */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
                  Pro Mastering Console (EQ, Dynamics &amp; Loudness)
                </h2>
              </div>
              <AudioMasteringSection
                audioMaster={config.audioMaster}
                onUpdateConfig={onUpdateConfig}
              />
            </section>

            <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
                    Audio Trim &amp; Visualizer Handoff
                  </h2>
                </div>
              </div>

              <AudioTrimSection
                audioTrim={config.audioTrim}
                resolvedTrim={resolvedTrim}
                trimStartPct={trimStartPct}
                trimEndPct={trimEndPct}
                duration={duration}
                fullTrackPeaks={fullTrackPeaks}
                isPlaying={isPlaying}
                palettePrimary={palettePrimary}
                paletteSecondary={paletteSecondary}
                subscribeFrequencyData={subscribeFrequencyData}
                onUpdateConfig={onUpdateConfig}
              />

              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2">
                <p className="text-[11.5px] text-[var(--studio-ink-secondary)] leading-relaxed">
                  Ready to turn this mastered track and its synced lyrics into a beat-reactive music video?
                </p>
                <button
                  type="button"
                  onClick={onSendToVideoVisualizer}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                >
                  <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Open Song &amp; Visualizer under Video Studio</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Essential Lyrics & Full-Song AI Transcription */}
      <div className="w-full lg:w-[340px] xl:w-[360px] shrink-0 min-h-0 flex flex-col">
        {lyricsPanelSlot}
      </div>
    </div>
  );
}
