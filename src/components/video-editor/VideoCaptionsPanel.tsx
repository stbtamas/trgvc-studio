import { useRef } from 'react';
import { Download, Plus, Subtitles, Trash2, Upload } from 'lucide-react';
import {
  exportCaptionsToSrt,
  exportCaptionsToVtt,
  formatSequenceTimecodeDisplay,
  parseSrtToCaptions,
  type CaptionVisualStyleId,
  type VideoCaptionCue,
} from '../../utils/videoNleProSuite';

export interface VideoCaptionsPanelProps {
  captions: VideoCaptionCue[];
  captionStyle: CaptionVisualStyleId;
  burnInEnabled: boolean;
  playheadSec: number;
  fps: number;
  onChangeCaptions: (next: VideoCaptionCue[]) => void;
  onChangeStyle: (style: CaptionVisualStyleId) => void;
  onToggleBurnIn: () => void;
  onSeek: (sec: number) => void;
  onNotify: (msg: string) => void;
}

const CAPTION_STYLES: ReadonlyArray<{ id: CaptionVisualStyleId; label: string }> = [
  { id: 'broadcast-box', label: 'Broadcast Box' },
  { id: 'cinema-outline', label: 'Cinema Outline' },
  { id: 'social-pop', label: 'Social Bold' },
  { id: 'minimal-lower', label: 'Minimal' },
];

export function VideoCaptionsPanel({
  captions,
  captionStyle,
  burnInEnabled,
  playheadSec,
  fps,
  onChangeCaptions,
  onChangeStyle,
  onToggleBurnIn,
  onSeek,
  onNotify,
}: VideoCaptionsPanelProps) {
  const srtInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddCue = () => {
    const start = Number(Math.max(0, playheadSec).toFixed(2));
    const end = Number((start + 3).toFixed(2));
    const cue: VideoCaptionCue = {
      id: `cap-${Date.now()}`,
      startSec: start,
      endSec: end,
      text: `Caption ${captions.length + 1} — Edit subtitle text`,
    };
    onChangeCaptions([...captions, cue].sort((a, b) => a.startSec - b.startSec));
    onNotify(`Added caption cue at ${start.toFixed(2)}s`);
  };

  const handleExport = (format: 'srt' | 'vtt') => {
    if (captions.length === 0) {
      onNotify('Add at least one caption cue before exporting.');
      return;
    }
    const content = format === 'srt' ? exportCaptionsToSrt(captions) : exportCaptionsToVtt(captions);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trgvc-captions.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${captions.length} caption cues as .${format.toUpperCase()}`);
  };

  const handleImportSrt = async (file: File | null) => {
    if (!file) return;
    const raw = await file.text();
    const parsed = parseSrtToCaptions(raw);
    if (parsed.length === 0) {
      onNotify('No valid SRT cues found in selected file.');
      return;
    }
    onChangeCaptions(parsed);
    onNotify(`Imported ${parsed.length} caption cues from ${file.name}`);
  };

  return (
    <div data-testid="video-captions-panel" className="space-y-2.5">
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,.vtt,text/plain"
        className="hidden"
        onChange={(e) => {
          void handleImportSrt(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />

      {/* Top Action Bar */}
      <div className="p-2.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            <Subtitles className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
            <span>Captions &amp; Subtitles ({captions.length})</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={burnInEnabled}
            data-testid="captions-burnin-toggle"
            onClick={onToggleBurnIn}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
              burnInEnabled
                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            {burnInEnabled ? 'Monitor ON' : 'Hidden'}
          </button>
        </div>

        {/* Style Selector */}
        <div className="grid grid-cols-4 gap-1">
          {CAPTION_STYLES.map((st) => {
            const active = captionStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeStyle(st.id)}
                className={`py-1 px-1 rounded-md border text-[10px] font-medium truncate ${
                  active
                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-white'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="captions-add-cue-btn"
            onClick={handleAddCue}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[var(--studio-accent)] hover:bg-[#3b91f5] text-white text-[11px] font-semibold"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Caption at Playhead</span>
          </button>
          <button
            type="button"
            onClick={() => srtInputRef.current?.click()}
            title="Import .SRT or .VTT caption file"
            className="inline-flex items-center gap-1 py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)]"
          >
            <Upload className="w-3 h-3 text-[#4da6ff]" aria-hidden="true" />
            <span>SRT</span>
          </button>
          <button
            type="button"
            data-testid="captions-export-srt-btn"
            onClick={() => handleExport('srt')}
            title="Download .SRT subtitle file"
            className="inline-flex items-center gap-1 py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)]"
          >
            <Download className="w-3 h-3 text-emerald-400" aria-hidden="true" />
            <span>.SRT</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('vtt')}
            title="Download WebVTT subtitle file"
            className="inline-flex items-center gap-1 py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)]"
          >
            <span>.VTT</span>
          </button>
        </div>
      </div>

      {/* Caption Cue List */}
      {captions.length === 0 ? (
        <div className="p-4 rounded-md bg-[var(--studio-bg)] border border-dashed border-[var(--studio-border)] text-center space-y-1">
          <p className="text-[11px] font-medium text-[var(--studio-ink)]">No caption cues yet</p>
          <p className="text-[10px] text-[var(--studio-ink-muted)]">
            Add timed captions at the playhead or import an existing .SRT subtitle track.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {captions.map((cue) => {
            const isActive = playheadSec >= cue.startSec && playheadSec <= cue.endSec;
            return (
              <div
                key={cue.id}
                data-testid={`caption-cue-${cue.id}`}
                className={`p-2 rounded-md border space-y-1.5 ${
                  isActive
                    ? 'bg-[#172336] border-[var(--studio-accent)]'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                  <button
                    type="button"
                    onClick={() => onSeek(cue.startSec)}
                    className="text-[#4da6ff] hover:underline"
                  >
                    {formatSequenceTimecodeDisplay(cue.startSec, fps, 'smpte')} →{' '}
                    {formatSequenceTimecodeDisplay(cue.endSec, fps, 'smpte')}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      aria-label="Caption start seconds"
                      value={cue.startSec}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value));
                        onChangeCaptions(
                          captions.map((c) =>
                            c.id === cue.id
                              ? { ...c, startSec: v, endSec: Math.max(v + 0.3, c.endSec) }
                              : c
                          )
                        );
                      }}
                      className="w-12 px-1 py-0.5 rounded bg-[#141416] border border-[#333] text-right text-[10px] text-white"
                    />
                    <input
                      type="number"
                      step={0.1}
                      min={0.3}
                      aria-label="Caption end seconds"
                      value={cue.endSec}
                      onChange={(e) => {
                        const v = Math.max(cue.startSec + 0.3, Number(e.target.value));
                        onChangeCaptions(
                          captions.map((c) => (c.id === cue.id ? { ...c, endSec: v } : c))
                        );
                      }}
                      className="w-12 px-1 py-0.5 rounded bg-[#141416] border border-[#333] text-right text-[10px] text-white"
                    />
                    <button
                      type="button"
                      onClick={() => onChangeCaptions(captions.filter((c) => c.id !== cue.id))}
                      aria-label="Delete caption cue"
                      className="p-0.5 text-[var(--studio-ink-muted)] hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  aria-label="Caption subtitle text"
                  value={cue.text}
                  onChange={(e) =>
                    onChangeCaptions(
                      captions.map((c) => (c.id === cue.id ? { ...c, text: e.target.value } : c))
                    )
                  }
                  className="w-full px-2 py-1 rounded-md bg-[#121214] border border-[#2f2f35] text-[11px] text-white resize-none focus:outline-none focus:border-[var(--studio-accent)]"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
