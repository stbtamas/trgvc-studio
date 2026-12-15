import { Mic, Music, Sparkles, Volume2, Wind } from 'lucide-react';
import {
  ESSENTIAL_SOUND_PROFILES,
  LOUDNESS_TARGETS,
  type EssentialSoundRoleId,
  type LoudnessTargetId,
} from '../../utils/videoNleStudioPlus';

export interface VideoEssentialSoundPanelProps {
  activeRole: EssentialSoundRoleId;
  duckingPct: number;
  loudnessTarget: LoudnessTargetId;
  onApplyRole: (role: EssentialSoundRoleId, duckingPct: number, loudness: LoudnessTargetId) => void;
  onChangeDucking: (pct: number) => void;
  onChangeLoudness: (target: LoudnessTargetId) => void;
}

const ROLE_ICON: Record<EssentialSoundRoleId, typeof Mic> = {
  dialogue: Mic,
  music: Music,
  sfx: Sparkles,
  ambience: Wind,
};

export function VideoEssentialSoundPanel({
  activeRole,
  duckingPct,
  loudnessTarget,
  onApplyRole,
  onChangeDucking,
  onChangeLoudness,
}: VideoEssentialSoundPanelProps) {
  return (
    <div data-testid="video-essential-sound-panel" className="space-y-3">
      {/* 4 Clean Broadcast Audio Role Cards */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Essential Sound Type
          </h4>
          <span className="text-[10px] text-[#4da6ff] font-medium">1-Click Mix</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {ESSENTIAL_SOUND_PROFILES.map((profile) => {
            const Icon = ROLE_ICON[profile.id];
            const active = activeRole === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                data-testid={`essential-sound-${profile.id}`}
                aria-pressed={active}
                onClick={() => onApplyRole(profile.id, duckingPct, loudnessTarget)}
                className={`p-2 rounded-md border text-left transition-colors space-y-1 ${
                  active
                    ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#4da6ff]' : 'text-[#8e929b]'}`}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold truncate">{profile.label}</span>
                </div>
                <p className="text-[9.5px] leading-snug text-[var(--studio-ink-muted)] line-clamp-2">
                  {profile.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Auto-Ducking & Target Broadcast Loudness */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Auto-Ducking &amp; Loudness
          </h4>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[10.5px]">
            <span className="text-[var(--studio-ink-muted)]">Duck Music Under Dialogue</span>
            <span className="font-mono tabular-nums text-[var(--studio-ink)]">{duckingPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="Auto-ducking amount"
            data-testid="essential-sound-ducking-slider"
            value={duckingPct}
            onChange={(e) => {
              const val = Number(e.target.value);
              onChangeDucking(val);
              onApplyRole(activeRole, val, loudnessTarget);
            }}
            className="w-full accent-[var(--studio-accent)] h-1.5"
          />
        </label>

        <div className="space-y-1.5 pt-1 border-t border-[var(--studio-border)]">
          <span className="text-[10px] text-[var(--studio-ink-muted)]">Target Delivery Loudness</span>
          <div className="grid grid-cols-2 gap-1">
            {LOUDNESS_TARGETS.map((target) => {
              const active = loudnessTarget === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  data-testid={`loudness-target-${target.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    onChangeLoudness(target.id);
                    onApplyRole(activeRole, duckingPct, target.id);
                  }}
                  className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                    active
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-white'
                      : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                  }`}
                >
                  <div className="text-[10.5px] font-medium leading-tight">{target.label}</div>
                  <div className="text-[9.5px] font-mono text-[#4da6ff]">{target.lufsLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
