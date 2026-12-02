import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Copy, FileText, Image as ImageIcon, Sparkles } from 'lucide-react';
import {
  generateOfficialReleaseKit,
  type GeneratedReleaseKit,
} from '../../utils/releaseKitGenerator';
import { PRIMARY_GENRE_OPTIONS } from '../../utils/audioReleaseMetadata';
import { PanelResizeHandle } from '../PanelResizeHandle';
import {
  applySplitRatioDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../../utils/panelLayout';

export interface ReleaseKitPanelProps {
  onSendCoverPromptToImageLab: (prompt: string) => void;
  onNotify: (message: string) => void;
}

export function ReleaseKitPanel({
  onSendCoverPromptToImageLab,
  onNotify,
}: ReleaseKitPanelProps) {
  const [trackTitle, setTrackTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [genre, setGenre] = useState('Electronic');
  const [mood, setMood] = useState('nocturnal, atmospheric, driving');
  const [releaseDate, setReleaseDate] = useState('');
  const [bpm, setBpm] = useState('122');
  const [musicalKey, setMusicalKey] = useState('A Minor');
  const [highlights, setHighlights] = useState('');
  const [kit, setKit] = useState<GeneratedReleaseKit | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [leftPct, setLeftPct] = useState<number>(DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStartPctRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct);

  useEffect(() => {
    const handleReset = () => setLeftPct(DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct);
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const handleGenerate = () => {
    const generated = generateOfficialReleaseKit({
      trackTitle,
      artistName,
      genre,
      mood,
      releaseDate,
      bpm: bpm ? Number(bpm) : null,
      musicalKey,
      highlights,
    });
    setKit(generated);
    onNotify('Generated Official Release Promo Kit.');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify('Copy unavailable in this browser context.');
    }
  };

  const inputCls =
    'w-full px-2.5 py-1.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)]/70 focus:outline-none focus:border-[var(--studio-accent)]';

  return (
    <div data-testid="ai-panel-release-kit" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--studio-border)]">
        <div>
          <h3 className="text-sm font-semibold text-[var(--studio-ink)]">
            Official Release Promo Kit Builder
          </h3>
          <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
            Generate Spotify editorial pitches, press copy, YouTube descriptions, social launch captions, and 4K cover art prompts.
          </p>
        </div>
      </div>

      <div
        ref={containerRef}
        style={{ '--rk-left-pct': `${leftPct}%` } as CSSProperties}
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,var(--rk-left-pct))_11px_minmax(0,1fr)] gap-4 lg:gap-0 items-stretch"
      >
        {/* Left Form */}
        <div
          data-testid="release-kit-form-pane"
          className="min-w-0 lg:mr-2 space-y-3 rounded-[6px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] p-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rk-title" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                Track Title
              </label>
              <input
                id="rk-title"
                data-testid="release-kit-title-input"
                type="text"
                value={trackTitle}
                onChange={(e) => setTrackTitle(e.target.value)}
                placeholder="e.g. Midnight Signal"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="rk-artist" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                Artist Name
              </label>
              <input
                id="rk-artist"
                data-testid="release-kit-artist-input"
                type="text"
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder="e.g. TRGVC"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rk-genre" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                Primary Genre
              </label>
              <select
                id="rk-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className={inputCls}
              >
                {PRIMARY_GENRE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rk-date" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                Release Date
              </label>
              <input
                id="rk-date"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rk-bpm" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                BPM
              </label>
              <input
                id="rk-bpm"
                type="number"
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="rk-key" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
                Musical Key
              </label>
              <input
                id="rk-key"
                type="text"
                value={musicalKey}
                onChange={(e) => setMusicalKey(e.target.value)}
                placeholder="A Minor"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rk-mood" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
              Mood &amp; Sound Palette
            </label>
            <input
              id="rk-mood"
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder="nocturnal, lush analog pads, crisp percussion"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="rk-highlights" className="block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1">
              Story / Production Highlights
            </label>
            <textarea
              id="rk-highlights"
              rows={2}
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="Recorded with hardware synths and vocal harmonies..."
              className={`${inputCls} resize-none`}
            />
          </div>

          <button
            type="button"
            data-testid="release-kit-generate-btn"
            onClick={handleGenerate}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generate Official Release Kit</span>
          </button>
        </div>

        <PanelResizeHandle
          orientation="vertical"
          ariaLabel="Resize Release Kit form and generated output width"
          testId="ai-resize-release-kit"
          valueNow={Math.round(leftPct)}
          valueMin={28}
          valueMax={68}
          onDragStart={() => {
            dragStartPctRef.current = leftPct;
          }}
          onDragDelta={(deltaPx) => {
            const w = containerRef.current?.getBoundingClientRect().width ?? 960;
            setLeftPct(applySplitRatioDelta(dragStartPctRef.current, deltaPx, w, 28, 68));
          }}
          onReset={() => setLeftPct(DEFAULT_STUDIO_PANEL_LAYOUT.aiReleaseKitLeftPct)}
          onKeyboardStep={(stepPx) => {
            const w = containerRef.current?.getBoundingClientRect().width ?? 960;
            setLeftPct((prev) => applySplitRatioDelta(prev, stepPx, w, 28, 68));
          }}
          className="hidden lg:flex mx-0.5 rounded-full"
        />

        {/* Right Output */}
        <div data-testid="release-kit-output-pane" className="min-w-0 lg:ml-2 space-y-3">
          {!kit ? (
            <div className="h-full min-h-[260px] rounded-[6px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-bg)]/40 p-8 flex flex-col items-center justify-center text-center space-y-2">
              <FileText className="w-6 h-6 text-[var(--studio-ink-muted)]" aria-hidden="true" />
              <p className="text-xs font-semibold text-[var(--studio-ink)]">
                No release kit generated yet
              </p>
              <p className="text-[11.5px] text-[var(--studio-ink-muted)] max-w-sm leading-relaxed">
                Enter your track title, artist, and genre on the left to build ready-to-paste Spotify pitch notes, YouTube descriptions, social captions, and a 4K cover art brief.
              </p>
            </div>
          ) : (
            <div data-testid="release-kit-output" className="space-y-3">
              {(
                [
                  { id: 'pitch', title: 'Spotify / Apple Editorial Pitch', text: kit.spotifyEditorialPitch },
                  { id: 'press', title: 'Press Release Blurb', text: kit.pressReleaseBlurb },
                  { id: 'yt', title: 'YouTube Description & Chapters', text: kit.youtubeDescription },
                  { id: 'social', title: 'Social Launch Captions', text: kit.socialPromoCaptions.join('\n\n') },
                ] as const
              ).map((block) => (
                <section
                  key={block.id}
                  className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[var(--studio-ink)]">{block.title}</h4>
                    <button
                      type="button"
                      onClick={() => void handleCopy(block.id, block.text)}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      {copiedId === block.id ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{copiedId === block.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[var(--studio-ink-secondary)] whitespace-pre-line leading-relaxed">
                    {block.text}
                  </p>
                </section>
              ))}

              {/* 4K Cover Art Prompt with 1-Click Send to 4K Image Lab */}
              <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-[var(--studio-ink)]">
                    4K Album Cover Prompt (1:1 Spec)
                  </h4>
                  <button
                    type="button"
                    data-testid="release-kit-send-cover-btn"
                    onClick={() => onSendCoverPromptToImageLab(kit.coverArtPrompt)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                  >
                    <ImageIcon className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <span>Open in 4K Image Lab</span>
                  </button>
                </div>
                <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
                  {kit.coverArtPrompt}
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
