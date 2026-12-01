import {
  Aperture,
  ArrowRight,
  Clapperboard,
  Disc3,
  FileText,
  FolderOpen,
  KeyRound,
  Keyboard,
  Moon,
  Music2,
  Sliders,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import type { StudioThemeMode } from '../types';
import { TrgvcBrandMark } from './TrgvcBrandMark';

export type StudioLaunchTarget =
  | { section: 'audio' }
  | { section: 'video'; videoSubMode: 'editor' | 'visualizer' }
  | { section: 'picture' }
  | { section: 'ai' };

export interface StudioHomeLauncherProps {
  onLaunch: (target: StudioLaunchTarget) => void;
  onOpenProjectManager: () => void;
  onOpenAlbumBatch: () => void;
  onOpenApiKeySettings: () => void;
  onToggleShortcuts: () => void;
  onOpenOverviewGuide: () => void;
  studioTheme: StudioThemeMode;
  onToggleStudioTheme: () => void;
  savedProjectsCount: number;
  hasActiveAudio: boolean;
  activeTrackTitle?: string | null;
}

/**
 * Clean, distraction-free TRGVC Studio Starting Page.
 * Lets creators choose directly between Audio, Video (Editor or Music Visualizer),
 * Photo, and AI Lab without landing on an overloaded multi-panel workspace.
 */
export function StudioHomeLauncher({
  onLaunch,
  onOpenProjectManager,
  onOpenAlbumBatch,
  onOpenApiKeySettings,
  onToggleShortcuts,
  onOpenOverviewGuide,
  studioTheme,
  onToggleStudioTheme,
  savedProjectsCount,
  hasActiveAudio,
  activeTrackTitle,
}: StudioHomeLauncherProps) {
  return (
    <div
      data-testid="studio-home-launcher"
      className="flex-1 min-h-0 flex flex-col bg-[var(--studio-bg)] text-[var(--studio-ink)] overflow-y-auto studio-scroll"
    >
      {/* Top Bar: Brand Mark + Minimal Utility Controls */}
      <header className="h-14 px-6 sm:px-10 border-b border-[var(--studio-border)] flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <TrgvcBrandMark size="md" showWordmark />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenApiKeySettings}
            data-testid="home-api-key-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span className="hidden sm:inline">API Key</span>
          </button>

          <button
            type="button"
            onClick={onToggleStudioTheme}
            aria-label={studioTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-[5px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors shrink-0"
          >
            {studioTheme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProjectManager}
            data-testid="home-projects-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span>
              Projects{savedProjectsCount > 0 ? ` (${savedProjectsCount})` : ''}
            </span>
          </button>
        </div>
      </header>

      {/* Main Centered Studio Chooser */}
      <main className="flex-1 flex flex-col justify-center px-6 sm:px-10 py-6 max-w-5xl w-full mx-auto">
        <div className="mb-5 space-y-1.5">
          <p className="text-xs font-medium text-[var(--studio-ink-muted)]">
            TRGVC Creative Suite
            {hasActiveAudio && activeTrackTitle ? ` · Active Track: ${activeTrackTitle}` : ''}
          </p>
          <h1
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--studio-ink)]"
            style={{ textWrap: 'balance' }}
          >
            Choose a studio to start creating.
          </h1>
          <p className="text-sm sm:text-[15px] text-[var(--studio-ink-secondary)] max-w-2xl leading-relaxed">
            Each workspace is cleanly separated for its craft—switch studios anytime from the top navigation bar.
          </p>
        </div>

        {/* 4 Clean Dedicated Studio Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. VIDEO STUDIO (Video Editor NLE + Music Visualizer & Song Video) */}
          <article
            data-testid="home-card-video"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Clapperboard className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+2</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Video Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Multi-Track NLE · Separated Effects Studio · Song &amp; Visualizer
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-1">
                  Edit video with clean menu sections for Motion, Chroma Key &amp; Masks, Lens FX, Transitions, Color Scopes, and Audio Mix—or craft beat-reactive song visualizers.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-video-editor"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Video Editor</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="home-launch-video-visualizer"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'visualizer' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Song &amp; Visualizer</span>
              </button>
            </div>
          </article>

          {/* 2. AUDIO STUDIO (Pure Audio Mastering, Trim, Lyrics & Album Batch) */}
          <article
            data-testid="home-card-audio"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Music2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+1</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Audio Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Mastering &amp; LUFS · Official Release Metadata (ISRC/UPC) · Lyrics
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-1">
                  Master tracks with EQ, dynamics, stereo width, and streaming LUFS targets, manage full official release metadata (ISRC, UPC, ℗/©, credits, DDEX), and sync full-song lyrics.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-audio"
                onClick={() => onLaunch({ section: 'audio' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Open Audio Studio</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="home-launch-album-batch"
                onClick={onOpenAlbumBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[5px] text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Album Batch</span>
              </button>
            </div>
          </article>

          {/* 3. PHOTO STUDIO (Darkroom, HSL Mixer, Tone Curves, Retouch, 4K AI Upscale) */}
          <article
            data-testid="home-card-photo"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Aperture className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+3</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Photo Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  8-Band HSL · Tone Curves · Retouch &amp; Layers · 4K Upscale
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-1">
                  Develop cover art and photos with interactive curves, selective HSL color mixer, tilt-shift blur, lens geometry, healing brushes, frames, and 4K AI upscaling.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-photo"
                onClick={() => onLaunch({ section: 'picture' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Photo Studio</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* 4. AI LAB (Lyria Music, 4K Image, Omni Video, Voice) */}
          <article
            data-testid="home-card-ai"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Wand2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+4</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">AI Creative Lab</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Music Composer · 4K Image Gen · Video Gen · Official Release Kit
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-1">
                  Compose songs with Lyria 3, generate 4K cover art, synthesize video clips, transcribe vocals, and build ready-to-paste Spotify pitches and promo kits.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-ai"
                onClick={() => onLaunch({ section: 'ai' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open AI Lab</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>

        {/* Quiet Footer Actions Row */}
        <div className="mt-5 pt-4 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--studio-ink-muted)]">
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onToggleShortcuts}
              className="inline-flex items-center gap-1.5 hover:text-[var(--studio-ink)] transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keyboard Shortcuts</span>
            </button>
            <button
              type="button"
              onClick={onOpenOverviewGuide}
              className="inline-flex items-center gap-1.5 hover:text-[var(--studio-ink)] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Documentation &amp; Desktop Guide</span>
            </button>
          </div>
          <span>TRGVC Studio</span>
        </div>
      </main>
    </div>
  );
}
