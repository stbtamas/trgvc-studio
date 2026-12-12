import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Clapperboard,
  Disc3,
  Download,
  FileBadge2,
  Music2,
  Pause,
  Play,
  Repeat,
  Scissors,
  SkipBack,
  Sliders,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioMetrics, VisualizerConfig } from '../types';
import { formatTimecode } from '../utils/lyrics';
import { createDefaultReleaseMetadata } from '../utils/audioReleaseMetadata';
import { AudioReleaseMetadataPanel } from './audio/AudioReleaseMetadataPanel';
import { AudioMasteringSection } from './inspector/AudioMasteringSection';
import { AudioTrimSection, type ResolvedAudioTrimView } from './inspector/AudioTrimSection';
import { FrequencyBarGraph } from './FrequencyBarGraph';
import { LiveAudioMeterStrip } from './LiveAudioMeterStrip';
import { PanelResizeHandle } from './PanelResizeHandle';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import { AudioGenreMasterPanel } from './audio/AudioGenreMasterPanel';
import { AudioAlbumCreatorPanel } from './audio/AudioAlbumCreatorPanel';
import { AudioMasteringAdvisorBar } from './audio/AudioMasteringAdvisorBar';
import { AutoAudioTuneBar } from './audio/AutoAudioTuneBar';
import type { DecodedAudioData } from '../utils/bpmAnalyzer';
import {
  applyAudioGenrePreset,
  type AudioGenrePresetId,
} from '../utils/studioCrossSuitePro';
import { DEFAULT_AUDIO_MASTER } from '../utils/audioMaster';

export type AudioStudioMenuSectionId = 'mastering' | 'album' | 'presets' | 'trim' | 'metadata';

export interface AudioMasteringWorkspaceProps {
  config: VisualizerConfig;
  hasAudio: boolean;
  hasLyrics?: boolean;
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
  decodedAudio?: DecodedAudioData | null;
  resolvedTrim: ResolvedAudioTrimView;
  palettePrimary: string;
  paletteSecondary: string;
  subscribeFrequencyData: (
    listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void
  ) => () => void;
  subscribeBeatMetrics: (listener: (metrics: AudioMetrics) => void) => () => void;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
  onTriggerUploadAudio: () => void;
  onLoadDemoAudio?: () => void;
  onLoadAudioFileToMastering?: (file: File) => void;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onChangePlaybackRate: (rate: 0.5 | 0.75 | 1 | 1.25 | 1.5) => void;
  onOpenAudioExport: () => void;
  onOpenAlbumBatch: () => void;
  onSendToVideoVisualizer: () => void;
  lyricsPanelSlot: ReactNode;
  initialMenuSection?: AudioStudioMenuSectionId;
  initialMenuRequestKey?: number;
}

/**
 * Clean, dedicated Audio Studio workstation organized into focused menu sections:
 * Mastering Console | Trim & Loops | Official Release Metadata, paired with Synced Lyrics.
 */
export function AudioMasteringWorkspace({
  config,
  hasAudio,
  hasLyrics = false,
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
  decodedAudio = null,
  resolvedTrim,
  palettePrimary,
  paletteSecondary,
  subscribeFrequencyData,
  subscribeBeatMetrics,
  onUpdateConfig,
  onTriggerUploadAudio,
  onLoadDemoAudio,
  onLoadAudioFileToMastering,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onToggleLoop,
  onChangePlaybackRate,
  onOpenAudioExport,
  onOpenAlbumBatch,
  onSendToVideoVisualizer,
  lyricsPanelSlot,
  initialMenuSection,
  initialMenuRequestKey,
}: AudioMasteringWorkspaceProps) {
  const [activeMenu, setActiveMenu] = useState<AudioStudioMenuSectionId>(
    initialMenuSection ?? 'mastering'
  );
  useEffect(() => {
    if (initialMenuSection) {
      setActiveMenu(initialMenuSection);
    }
  }, [initialMenuSection, initialMenuRequestKey]);
  const [activeGenreId, setActiveGenreId] = useState<AudioGenrePresetId | null>(null);
  const [rightLyricsPx, setRightLyricsPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.audioRightLyricsPx
  );
  const [topDeckPx, setTopDeckPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.audioTopDeckPx
  );
  const [spectrumPx, setSpectrumPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.audioSpectrumPx
  );
  const [emptyCardPx, setEmptyCardPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.audioEmptyCardPx
  );
  const lyricsDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.audioRightLyricsPx);
  const deckDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.audioTopDeckPx);
  const spectrumDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.audioSpectrumPx);
  const emptyCardDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.audioEmptyCardPx);

  useEffect(() => {
    const handleReset = () => {
      setRightLyricsPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioRightLyricsPx);
      setTopDeckPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioTopDeckPx);
      setSpectrumPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioSpectrumPx);
      setEmptyCardPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioEmptyCardPx);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const safeDuration = Math.max(0.01, duration);
  const progressPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / safeDuration) * 100)) : 0;
  const trimStartPct = duration > 0 ? (resolvedTrim.startSec / safeDuration) * 100 : 0;
  const trimEndPct = duration > 0 ? (resolvedTrim.endSec / safeDuration) * 100 : 100;

  const releaseMeta = config.releaseMetadata ?? createDefaultReleaseMetadata({
    trackTitle: config.trackTitle,
    primaryArtist: config.artistName,
    bpm: bpm > 0 ? Math.round(bpm) : null,
    musicalKey: keyLabel || '',
  });

  const showResizableDeck = activeMenu !== 'metadata' && activeMenu !== 'album' && hasAudio;

  return (
    <div
      data-testid="audio-mastering-workspace"
      className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row bg-[var(--studio-frame)] overflow-hidden"
    >
      {/* LEFT + CENTER: Dedicated Audio Workstation with Clean Section Menu */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--studio-panel)] overflow-hidden">
        {/* Clean Audio Studio Sub-Header with Segmented Menu */}
        <div className="min-h-10 py-1.5 px-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <Music2 className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <h1 className="text-xs font-semibold text-[var(--studio-ink)] whitespace-nowrap">
                Audio Studio
              </h1>
            </div>

            {/* Clean Segmented Audio Menu */}
            <nav
              aria-label="Audio studio sections"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
            >
              {(
                [
                  { id: 'mastering', label: 'Mastering', icon: Sliders },
                  { id: 'album', label: 'Album Creator', icon: Disc3 },
                  { id: 'presets', label: 'Genre & Targets', icon: Music2 },
                  { id: 'trim', label: 'Trim & Loops', icon: Scissors },
                  { id: 'metadata', label: 'Release Metadata', icon: FileBadge2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeMenu === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`audio-menu-${tab.id}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveMenu(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold shadow-sm'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="audio-master-bypass-btn"
              onClick={() => {
                const cur = config.audioMaster ?? DEFAULT_AUDIO_MASTER;
                onUpdateConfig({
                  audioMaster: { ...cur, bypass: !cur.bypass },
                });
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium border transition-colors whitespace-nowrap ${
                config.audioMaster?.bypass
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                  : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
              title="Compare dry original audio against your active mastering chain"
            >
              <span>{config.audioMaster?.bypass ? 'Dry Bypass' : 'Master ON'}</span>
            </button>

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
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Open in Visualizer</span>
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

        {/* Resizable Top Audio Waveform Deck (when audio loaded in Mastering or Trim) */}
        {showResizableDeck && (
          <>
            <div
              data-testid="audio-deck-pane"
              style={{ '--audio-deck-px': `${topDeckPx}px` } as React.CSSProperties}
              className="shrink-0 lg:h-[var(--audio-deck-px)] p-4 sm:p-5 pb-2.5 flex flex-col min-h-0 overflow-hidden"
            >
              <section className="flex-1 min-h-0 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-3.5 sm:p-4 flex flex-col gap-3 overflow-hidden">
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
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
                <div className="flex-1 min-h-[76px] flex flex-col gap-2">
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
                    className="relative flex-1 min-h-[48px] h-20 rounded-[5px] bg-[#0a0c12] border border-[var(--studio-border)] overflow-hidden cursor-pointer select-none px-1 flex items-center gap-[2px]"
                  >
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

                    <div
                      className="absolute inset-y-0 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] pointer-events-none z-20"
                      style={{ left: `${progressPct}%` }}
                    />
                  </div>

                  {/* Transport Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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

                <PanelResizeHandle
                  orientation="horizontal"
                  ariaLabel="Resize waveform scrubber and 32-band spectrum analyzer"
                  testId="audio-resize-spectrum"
                  valueNow={spectrumPx}
                  valueMin={52}
                  valueMax={220}
                  onDragStart={() => {
                    spectrumDragStartRef.current = spectrumPx;
                  }}
                  onDragDelta={(deltaPx) => {
                    setSpectrumPx(applyPaneDelta(spectrumDragStartRef.current, deltaPx, -1, 52, 220));
                  }}
                  onReset={() => setSpectrumPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioSpectrumPx)}
                  onKeyboardStep={(stepPx) =>
                    setSpectrumPx((prev) => applyPaneDelta(prev, stepPx, -1, 52, 220))
                  }
                  className="-mx-1"
                />

                {/* Live 32-Band Frequency Analyzer (Independently Resizable Height) */}
                <div
                  data-testid="audio-spectrum-pane"
                  style={{ height: `${spectrumPx}px` }}
                  className="shrink-0 overflow-hidden flex flex-col justify-center"
                >
                  <FrequencyBarGraph
                    subscribeFrequencyData={subscribeFrequencyData}
                    primaryColor={palettePrimary}
                    secondaryColor={paletteSecondary}
                    isPlaying={isPlaying}
                  />
                </div>
              </section>
            </div>

            <PanelResizeHandle
              orientation="horizontal"
              ariaLabel="Resize audio waveform deck and mastering console"
              testId="audio-resize-deck"
              valueNow={topDeckPx}
              valueMin={190}
              valueMax={540}
              onDragStart={() => {
                deckDragStartRef.current = topDeckPx;
              }}
              onDragDelta={(deltaPx) => {
                setTopDeckPx(applyPaneDelta(deckDragStartRef.current, deltaPx, 1, 190, 540));
              }}
              onReset={() => setTopDeckPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioTopDeckPx)}
              onKeyboardStep={(stepPx) =>
                setTopDeckPx((prev) => applyPaneDelta(prev, stepPx, 1, 190, 540))
              }
              className="hidden lg:flex"
            />
          </>
        )}

        {/* Scrollable Audio Workspace Body */}
        <div
          data-testid="audio-console-pane"
          className={`flex-1 min-h-0 overflow-y-auto studio-scroll p-4 sm:p-5 ${
            showResizableDeck ? 'pt-3' : ''
          } space-y-5`}
        >
          {activeMenu !== 'metadata' && activeMenu !== 'album' && !hasAudio && (
            <div className="space-y-0">
              <div
                data-testid="audio-studio-empty-state"
                style={{ minHeight: `${emptyCardPx}px` }}
                className="rounded-[8px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-bg)]/60 p-6 text-center flex flex-col items-center justify-center space-y-3.5 overflow-hidden"
              >
                <div className="w-11 h-11 rounded-[8px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center mx-auto text-[var(--studio-accent-strong)]">
                  <Music2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h2 className="text-base font-semibold text-[var(--studio-ink)]">
                    Import an audio track to begin mastering
                  </h2>
                  <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
                    Drop an MP3, WAV, FLAC, M4A, or OGG file anywhere, or open Album Creator to import a full album, scrub existing AI/software metadata, and export clean tagged masters.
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
                    data-testid="audio-empty-open-album-btn"
                    onClick={() => setActiveMenu('album')}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                  >
                    <Disc3 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <span>Open Album Creator</span>
                  </button>
                  {onLoadDemoAudio && (
                    <button
                      type="button"
                      data-testid="audio-load-demo-btn"
                      onClick={onLoadDemoAudio}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                    >
                      <Music2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Load Demo Track</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveMenu('metadata')}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                  >
                    <FileBadge2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <span>Prepare Release Metadata</span>
                  </button>
                </div>
              </div>
              <PanelResizeHandle
                orientation="horizontal"
                ariaLabel="Resize audio import block and mastering console"
                testId="audio-resize-empty-deck"
                valueNow={emptyCardPx}
                valueMin={150}
                valueMax={440}
                onDragStart={() => {
                  emptyCardDragStartRef.current = emptyCardPx;
                }}
                onDragDelta={(deltaPx) => {
                  setEmptyCardPx(applyPaneDelta(emptyCardDragStartRef.current, deltaPx, 1, 150, 440));
                }}
                onReset={() => setEmptyCardPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioEmptyCardPx)}
                onKeyboardStep={(stepPx) =>
                  setEmptyCardPx((prev) => applyPaneDelta(prev, stepPx, 1, 150, 440))
                }
                className="mt-1.5 rounded-full"
              />
            </div>
          )}

          {/* SECTION 1: PRO MASTERING CONSOLE */}
          {activeMenu === 'mastering' && (
            <section
              data-testid="audio-section-mastering"
              className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
                    Pro Mastering Console (EQ, Dynamics, Loudness &amp; Stereo Imaging)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMenu('metadata')}
                  className="text-[11px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                >
                  Release Metadata →
                </button>
              </div>
              <AutoAudioTuneBar
                hasAudio={hasAudio}
                decodedAudio={decodedAudio}
                onApplyAutoTune={(patch) => {
                  const cur = config.audioMaster ?? DEFAULT_AUDIO_MASTER;
                  onUpdateConfig({
                    audioMaster: {
                      ...cur,
                      ...patch,
                      bypass: false,
                    },
                  });
                }}
                onResetMaster={() => {
                  onUpdateConfig({
                    audioMaster: { ...DEFAULT_AUDIO_MASTER },
                  });
                }}
              />
              <AudioMasteringAdvisorBar
                audioMaster={config.audioMaster ?? DEFAULT_AUDIO_MASTER}
                durationSec={duration}
                onApplySafeMasteringFix={(patch) => {
                  const cur = config.audioMaster ?? DEFAULT_AUDIO_MASTER;
                  onUpdateConfig({
                    audioMaster: {
                      ...cur,
                      ...patch,
                    },
                  });
                }}
              />
              <AudioMasteringSection
                audioMaster={config.audioMaster}
                onUpdateConfig={onUpdateConfig}
                showExtendedDsp
              />
            </section>
          )}

          {/* SECTION 1A: DEDICATED ALBUM CREATOR & DEEP METADATA SCRUBBER (mounted persistently so switching to Mastering keeps album tracks) */}
          <div className={activeMenu === 'album' ? 'block' : 'hidden'}>
            <AudioAlbumCreatorPanel
              onSendTrackToMastering={
                onLoadAudioFileToMastering
                  ? (file) => {
                      onLoadAudioFileToMastering(file);
                      setActiveMenu('mastering');
                    }
                  : undefined
              }
            />
          </div>

          {/* SECTION 1B: GENRE MASTERING CHAINS & STREAMING LOUDNESS PREVIEW */}
          {activeMenu === 'presets' && (
            <AudioGenreMasterPanel
              audioMaster={config.audioMaster ?? DEFAULT_AUDIO_MASTER}
              activeGenreId={activeGenreId}
              onApplyGenre={(presetId) => {
                setActiveGenreId(presetId);
                const cur = config.audioMaster ?? DEFAULT_AUDIO_MASTER;
                onUpdateConfig({
                  audioMaster: applyAudioGenrePreset(cur, presetId),
                });
              }}
              onResetTransparent={() => {
                setActiveGenreId('transparent');
                const cur = config.audioMaster ?? DEFAULT_AUDIO_MASTER;
                onUpdateConfig({
                  audioMaster: applyAudioGenrePreset(cur, 'transparent'),
                });
              }}
            />
          )}

          {/* SECTION 2: TRIM, LOOPS & VISUALIZER HANDOFF */}
          {activeMenu === 'trim' && (
            <section
              data-testid="audio-section-trim"
              className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Scissors className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
                  Audio Trim Bounds, Loop Preview &amp; Video Handoff
                </h2>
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

              <div className="pt-3 border-t border-[var(--studio-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
                  Ready to pair this mastered track and its synced lyrics with a beat-reactive music visualizer?
                </p>
                <button
                  type="button"
                  onClick={onSendToVideoVisualizer}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
                >
                  <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Open Song &amp; Visualizer</span>
                </button>
              </div>
            </section>
          )}

          {/* SECTION 3: OFFICIAL AUDIO RELEASE METADATA */}
          {activeMenu === 'metadata' && (
            <AudioReleaseMetadataPanel
              metadata={releaseMeta}
              trackTitle={config.trackTitle || fileName}
              artistName={config.artistName}
              durationSec={duration}
              bpm={bpm}
              keyLabel={keyLabel}
              hasAudio={hasAudio}
              loudnessNormalized={Boolean(config.audioMaster?.normalizePeak)}
              loudnessTargetLufs={config.audioMaster?.loudnessTargetLufs ?? -14}
              hasLyrics={hasLyrics}
              onChangeMetadata={(next) => onUpdateConfig({ releaseMetadata: next })}
              onSyncTrackTitleArtist={(nextTitle, nextArtist) =>
                onUpdateConfig({ trackTitle: nextTitle, artistName: nextArtist })
              }
            />
          )}
        </div>
      </div>

      {activeMenu !== 'album' && (
        <>
          <PanelResizeHandle
            orientation="vertical"
            ariaLabel="Resize audio workstation and synced lyrics panel"
            testId="audio-resize-lyrics"
            valueNow={rightLyricsPx}
            valueMin={240}
            valueMax={600}
            onDragStart={() => {
              lyricsDragStartRef.current = rightLyricsPx;
            }}
            onDragDelta={(deltaPx) => {
              setRightLyricsPx(applyPaneDelta(lyricsDragStartRef.current, deltaPx, -1, 240, 600));
            }}
            onReset={() => setRightLyricsPx(DEFAULT_STUDIO_PANEL_LAYOUT.audioRightLyricsPx)}
            onKeyboardStep={(stepPx) =>
              setRightLyricsPx((prev) => applyPaneDelta(prev, stepPx, -1, 240, 600))
            }
            className="hidden lg:flex"
          />

          {/* RIGHT COLUMN: Essential Lyrics & Full-Song Transcription */}
          <div
            data-testid="audio-lyrics-pane"
            style={{ '--audio-right-px': `${rightLyricsPx}px` } as React.CSSProperties}
            className="w-full lg:w-[var(--audio-right-px)] shrink-0 min-h-0 flex flex-col"
          >
            {lyricsPanelSlot}
          </div>
        </>
      )}
    </div>
  );
}
