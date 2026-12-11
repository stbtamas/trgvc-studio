import { Sliders, Volume2, VolumeX } from 'lucide-react';
import { inferTrackKind, type TimelineTrackId, type TimelineTrackState } from '../../utils/videoTimelinePro';

export interface VideoTrackMixerStripProps {
  tracks: TimelineTrackState[];
  masterGainPct: number;
  onChangeTrackVolume: (trackId: TimelineTrackId, volumePct: number) => void;
  onToggleTrack: (trackId: TimelineTrackId, prop: 'muted' | 'solo') => void;
  onChangeMasterGain: (gainPct: number) => void;
}

function pctToDbLabel(pct: number): string {
  if (pct <= 0) return '-∞ dB';
  const db = 20 * Math.log10(pct / 100);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function VideoTrackMixerStrip({
  tracks,
  masterGainPct,
  onChangeTrackVolume,
  onToggleTrack,
  onChangeMasterGain,
}: VideoTrackMixerStripProps) {
  const audioTracks = tracks.filter((t) => inferTrackKind(t) === 'audio');

  return (
    <section
      data-testid="video-audio-track-mixer"
      className="p-2.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Audio Track Mixer
          </h4>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[#8a8a95]">
          {audioTracks.length} Tracks + Master
        </span>
      </div>

      {/* Horizontal Scrollable Broadcast Console Channel Strips */}
      <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
        {audioTracks.map((tr) => {
          const vol = tr.volumePct ?? 100;
          return (
            <div
              key={tr.id}
              data-testid={`track-mixer-strip-${tr.id}`}
              className="w-[82px] shrink-0 p-2 rounded-[4px] bg-[#141417] border border-[#2c2c32] flex flex-col items-center gap-1.5"
            >
              <span className="text-[10.5px] font-mono font-semibold text-[#4da6ff]">
                {tr.shortLabel}
              </span>
              <span className="text-[9px] text-[#8d96a8] truncate max-w-full" title={tr.label}>
                {tr.label}
              </span>

              {/* Mute / Solo Console Buttons */}
              <div className="grid grid-cols-2 gap-1 w-full">
                <button
                  type="button"
                  aria-pressed={tr.muted}
                  onClick={() => onToggleTrack(tr.id, 'muted')}
                  className={`py-0.5 rounded-[2px] text-[9.5px] font-mono font-bold border ${
                    tr.muted
                      ? 'bg-red-500/25 border-red-400 text-red-200'
                      : 'bg-[#1e1e22] border-[#33333a] text-[#9b9ba6] hover:text-white'
                  }`}
                >
                  M
                </button>
                <button
                  type="button"
                  aria-pressed={tr.solo}
                  onClick={() => onToggleTrack(tr.id, 'solo')}
                  className={`py-0.5 rounded-[2px] text-[9.5px] font-mono font-bold border ${
                    tr.solo
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-[#1e1e22] border-[#33333a] text-[#9b9ba6] hover:text-white'
                  }`}
                >
                  S
                </button>
              </div>

              {/* Vertical Fader Visualization + Range */}
              <div className="h-24 w-full flex items-center justify-center relative py-1">
                <div className="w-1.5 h-full rounded-full bg-[#0b0b0d] border border-[#2a2a30] overflow-hidden flex flex-col justify-end">
                  <div
                    className="w-full"
                    style={{
                      height: `${Math.min(100, (vol / 200) * 100)}%`,
                      background: tr.muted
                        ? '#52525b'
                        : 'linear-gradient(to top, #10b981 0%, #22c55e 65%, #f59e0b 88%, #ef4444 100%)',
                    }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={2}
                  aria-label={`${tr.label} gain`}
                  value={vol}
                  onChange={(e) => onChangeTrackVolume(tr.id, Number(e.target.value))}
                  className="absolute w-20 -rotate-90 opacity-85 cursor-ns-resize"
                />
              </div>

              <span className="text-[9.5px] font-mono tabular-nums text-[#d4d4d8]">
                {tr.muted ? 'MUTE' : pctToDbLabel(vol)}
              </span>
            </div>
          );
        })}

        {/* Master Bus Channel Strip */}
        <div
          data-testid="track-mixer-strip-master"
          className="w-[88px] shrink-0 p-2 rounded-[4px] bg-[#161c28] border border-[#2680eb]/60 flex flex-col items-center gap-1.5 ml-auto"
        >
          <span className="text-[10.5px] font-mono font-semibold text-white inline-flex items-center gap-1">
            {masterGainPct === 0 ? (
              <VolumeX className="w-3 h-3 text-red-400" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3 h-3 text-[#4da6ff]" aria-hidden="true" />
            )}
            <span>MASTER</span>
          </span>
          <span className="text-[9px] text-[#8ab8f2]">Stereo Bus</span>

          <div className="h-28 w-full flex items-center justify-center relative py-1">
            <div className="w-2 h-full rounded-full bg-[#0a0d14] border border-[#2d3a52] overflow-hidden flex flex-col justify-end">
              <div
                className="w-full"
                style={{
                  height: `${Math.min(100, (masterGainPct / 200) * 100)}%`,
                  background:
                    'linear-gradient(to top, #10b981 0%, #22c55e 65%, #f59e0b 88%, #ef4444 100%)',
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={200}
              step={2}
              aria-label="Master bus gain"
              data-testid="track-mixer-master-fader"
              value={masterGainPct}
              onChange={(e) => onChangeMasterGain(Number(e.target.value))}
              className="absolute w-24 -rotate-90 opacity-90 cursor-ns-resize"
            />
          </div>

          <span className="text-[9.5px] font-mono tabular-nums text-[#74b9ff] font-semibold">
            {pctToDbLabel(masterGainPct)}
          </span>
        </div>
      </div>
    </section>
  );
}
