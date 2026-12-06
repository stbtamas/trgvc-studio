import { useState } from 'react';
import {
  Activity,
  Aperture,
  Camera,
  Columns2,
  Crop,
  Diamond,
  Move,
  Pipette,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_FRAME_MASK,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
  evaluateMotionKeyframes,
  evaluateMotionOpacityPct,
  getEffectiveMotionKeyframes,
  removeMotionKeyframe,
  upsertMotionKeyframe,
  VIDEO_MOTION_PRESETS,
  type VideoAudioMixerSettings,
  type VideoBlendModeId,
  type VideoChromaKeySettings,
  type VideoEasingCurve,
  type VideoFrameMaskSettings,
  type VideoMaskShapeId,
  type VideoMotionKeyframePoint,
  type VideoMotionKeyframeState,
  type VideoScopeAnalysis,
} from '../../utils/videoProTools';

interface VideoMotionAndKeyPanelProps {
  mode?: 'all' | 'motion' | 'keying';
  motion: VideoMotionKeyframeState;
  onChangeMotion: (next: VideoMotionKeyframeState) => void;
  clipProgress01?: number;
  chromaKey: VideoChromaKeySettings;
  onChangeChromaKey: (next: VideoChromaKeySettings) => void;
  frameMask: VideoFrameMaskSettings;
  onChangeFrameMask: (next: VideoFrameMaskSettings) => void;
}

export function VideoMotionAndKeyPanel({
  mode = 'all',
  motion,
  onChangeMotion,
  clipProgress01 = 0.5,
  chromaKey,
  onChangeChromaKey,
  frameMask,
  onChangeFrameMask,
}: VideoMotionAndKeyPanelProps) {
  const effectiveKeyframes = getEffectiveMotionKeyframes(motion);
  const [selectedKfId, setSelectedKfId] = useState<string>(effectiveKeyframes[0]?.id ?? 'kf-start');
  const activeKf: VideoMotionKeyframePoint =
    effectiveKeyframes.find((k) => k.id === selectedKfId) ?? effectiveKeyframes[0];
  const clampedPlayhead01 = Math.max(0, Math.min(1, Number.isFinite(clipProgress01) ? clipProgress01 : 0.5));

  const handleAddKeyframeAtPlayhead = () => {
    const interpolated = evaluateMotionKeyframes(motion, clampedPlayhead01);
    const opacityPct = evaluateMotionOpacityPct(motion, clampedPlayhead01);
    const next = upsertMotionKeyframe(motion, {
      time01: clampedPlayhead01,
      scale: interpolated.scale,
      offsetXPct: interpolated.offsetXPct,
      offsetYPct: interpolated.offsetYPct,
      rotationDeg: interpolated.rotationDeg,
      opacityPct,
    });
    const added = (next.keyframes ?? []).find(
      (k) => Math.abs(k.time01 - clampedPlayhead01) < 0.03
    );
    if (added) setSelectedKfId(added.id);
    onChangeMotion(next);
  };

  const handleUpdateSelectedKf = (patch: Partial<VideoMotionKeyframePoint>) => {
    const next = upsertMotionKeyframe(motion, {
      ...activeKf,
      ...patch,
      id: activeKf.id,
    });
    onChangeMotion(next);
  };
  const maskShapes: ReadonlyArray<{ id: VideoMaskShapeId; label: string }> = [
    { id: 'none', label: 'Full' },
    { id: 'cinema-239', label: '2.39:1' },
    { id: 'rounded', label: 'Rounded' },
    { id: 'circle', label: 'Circle' },
    { id: 'split-vertical', label: 'Split' },
  ];

  const blendModes: ReadonlyArray<{ id: VideoBlendModeId; label: string }> = [
    { id: 'source-over', label: 'Normal' },
    { id: 'screen', label: 'Screen' },
    { id: 'multiply', label: 'Multiply' },
    { id: 'overlay', label: 'Overlay' },
    { id: 'soft-light', label: 'Soft Light' },
  ];

  return (
    <div data-testid="video-pro-motion-key-panel" className="space-y-3">
      {/* 1. MOTION KEYFRAMES (KEN BURNS) */}
      {(mode === 'all' || mode === 'motion') && (
      <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
              Motion Keyframes
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeMotion({ ...DEFAULT_VIDEO_MOTION_KEYFRAMES })}
              className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              role="switch"
              data-testid="video-motion-toggle"
              aria-checked={motion.enabled}
              onClick={() => onChangeMotion({ ...motion, enabled: !motion.enabled })}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-[3px] border transition-colors ${
                motion.enabled
                  ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
              }`}
            >
              {motion.enabled ? 'Active' : 'Off'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {VIDEO_MOTION_PRESETS.map((preset) => {
            const active = motion.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`video-motion-preset-${preset.id}`}
                onClick={() =>
                  onChangeMotion({
                    ...motion,
                    ...preset.patch,
                    keyframes: undefined,
                    presetId: preset.id,
                  })
                }
                className={`px-2 py-1.5 rounded-[3px] border text-left transition-colors ${
                  active
                    ? 'bg-[#15283d] border-[#2d8ceb] text-white'
                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <div className="text-[10.5px] font-semibold truncate">{preset.label}</div>
                <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Easing Curve Selector (Linear / Ease In-Out / Ease Out / Bezier) */}
        <div className="grid grid-cols-4 gap-1 pt-1" role="group" aria-label="Keyframe easing curve">
          {(
            [
              { id: 'linear', label: 'Linear' },
              { id: 'ease-in-out', label: 'Ease IO' },
              { id: 'ease-out', label: 'Ease Out' },
              { id: 'bezier', label: 'Bezier' },
            ] as ReadonlyArray<{ id: VideoEasingCurve; label: string }>
          ).map((curve) => (
            <button
              key={curve.id}
              type="button"
              data-testid={`video-motion-easing-${curve.id}`}
              onClick={() => onChangeMotion({ ...motion, easing: curve.id })}
              className={`px-1 py-1 text-[9.5px] rounded-[3px] border whitespace-nowrap transition-colors ${
                motion.easing === curve.id
                  ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff] font-semibold'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {curve.label}
            </button>
          ))}
        </div>

        {/* Multi-Point Keyframe Diamond Strip */}
        <div
          data-testid="video-keyframe-diamond-strip"
          className="p-2 rounded-[3px] bg-[#12151c] border border-[var(--studio-border)] space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--studio-ink-secondary)]">
              <Diamond className="w-3 h-3 text-[#2d8ceb]" aria-hidden="true" />
              <span>Keyframes ({effectiveKeyframes.length})</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="video-keyframe-add-btn"
                onClick={handleAddKeyframeAtPlayhead}
                title={`Add keyframe at ${Math.round(clampedPlayhead01 * 100)}% of clip`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#1b2d44] hover:bg-[#233c5c] border border-[#2d8ceb]/60 text-[9.5px] font-medium text-[#9ad0ff] transition-colors whitespace-nowrap"
              >
                <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Add @ {Math.round(clampedPlayhead01 * 100)}%</span>
              </button>
              {effectiveKeyframes.length > 2 && (
                <button
                  type="button"
                  data-testid="video-keyframe-delete-btn"
                  onClick={() => {
                    const next = removeMotionKeyframe(motion, activeKf.id);
                    onChangeMotion(next);
                    const nextPoints = getEffectiveMotionKeyframes(next);
                    setSelectedKfId(nextPoints[0].id);
                  }}
                  title="Delete selected keyframe"
                  aria-label="Delete selected keyframe"
                  className="p-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-red-950/60 border border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-red-300 transition-colors"
                >
                  <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Diamond Rail */}
          <div className="relative h-6 flex items-center px-2">
            <div className="w-full h-0.5 bg-[#2a3242] rounded-full relative">
              {/* Playhead Position Indicator */}
              <div
                style={{ left: `${clampedPlayhead01 * 100}%` }}
                className="absolute -top-2.5 bottom-0 h-5 w-px bg-[#00d8ff]/80 pointer-events-none"
              />
              {/* Keyframe Diamonds */}
              {effectiveKeyframes.map((kf) => {
                const isSelected = kf.id === activeKf.id;
                return (
                  <button
                    key={kf.id}
                    type="button"
                    data-testid={`video-keyframe-diamond-${kf.id}`}
                    aria-label={`Select keyframe at ${Math.round(kf.time01 * 100)}%`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKfId(kf.id)}
                    style={{ left: `${kf.time01 * 100}%` }}
                    title={`Keyframe ${Math.round(kf.time01 * 100)}% · Scale ${kf.scale.toFixed(2)}× · Opacity ${kf.opacityPct}%`}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border transition-transform ${
                      isSelected
                        ? 'bg-[#2d8ceb] border-white scale-110 z-20'
                        : 'bg-[#232c3d] border-[#6ea8fe] hover:bg-[#2d8ceb]/70 z-10'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Selected Keyframe Properties */}
          <div className="grid grid-cols-2 gap-2 pt-1 text-[10px]">
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Time</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {Math.round(activeKf.time01 * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(activeKf.time01 * 100)}
                onChange={(e) => handleUpdateSelectedKf({ time01: Number(e.target.value) / 100 })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Scale</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activeKf.scale.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.2}
                step={0.02}
                value={activeKf.scale}
                onChange={(e) => handleUpdateSelectedKf({ scale: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Pos X</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activeKf.offsetXPct}%
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={activeKf.offsetXPct}
                onChange={(e) => handleUpdateSelectedKf({ offsetXPct: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Pos Y</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activeKf.offsetYPct}%
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={activeKf.offsetYPct}
                onChange={(e) => handleUpdateSelectedKf({ offsetYPct: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Rotation</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activeKf.rotationDeg}°
                </span>
              </div>
              <input
                type="range"
                min={-25}
                max={25}
                step={0.5}
                value={activeKf.rotationDeg}
                onChange={(e) => handleUpdateSelectedKf({ rotationDeg: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Opacity</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activeKf.opacityPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={activeKf.opacityPct}
                onChange={(e) => handleUpdateSelectedKf({ opacityPct: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
          </div>
        </div>
      </section>
      )}

      {/* 2. CHROMA KEY (GREEN / BLUE / CUSTOM SCREEN) */}
      {(mode === 'all' || mode === 'keying') && (
      <>
      <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Pipette className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
              Chroma Key (Green/Blue Screen)
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeChromaKey({ ...DEFAULT_VIDEO_CHROMA_KEY })}
              className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
            >
              Reset
            </button>
            <button
              type="button"
              role="switch"
              data-testid="video-chroma-key-toggle"
              aria-checked={chromaKey.enabled}
              onClick={() => onChangeChromaKey({ ...chromaKey, enabled: !chromaKey.enabled })}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-[3px] border transition-colors ${
                chromaKey.enabled
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
              }`}
            >
              {chromaKey.enabled ? 'Keyed' : 'Off'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { label: 'Green', hex: '#00b140' },
            { label: 'Blue', hex: '#0047bb' },
            { label: 'Black', hex: '#05070b' },
          ].map((preset) => (
            <button
              key={preset.hex}
              type="button"
              onClick={() =>
                onChangeChromaKey({ ...chromaKey, enabled: true, keyColorHex: preset.hex })
              }
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-[3px] border text-[10px] font-medium transition-colors ${
                chromaKey.keyColorHex.toLowerCase() === preset.hex
                  ? 'bg-[#233245] border-[#2d8ceb] text-white'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-[2px] border border-white/25 shrink-0"
                style={{ backgroundColor: preset.hex }}
              />
              <span>{preset.label}</span>
            </button>
          ))}
          <input
            type="color"
            aria-label="Custom chroma key color"
            value={chromaKey.keyColorHex}
            onChange={(e) =>
              onChangeChromaKey({ ...chromaKey, enabled: true, keyColorHex: e.target.value })
            }
            className="w-7 h-6 rounded-[3px] bg-transparent border border-[var(--studio-border)] cursor-pointer"
          />
        </div>

        <div className="space-y-1.5 text-[10.5px]">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Tolerance</span>
              <span className="font-mono text-[var(--studio-ink)]">{chromaKey.tolerance}%</span>
            </div>
            <input
              type="range"
              min={2}
              max={95}
              value={chromaKey.tolerance}
              onChange={(e) =>
                onChangeChromaKey({ ...chromaKey, enabled: true, tolerance: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Edge Softness</span>
              <span className="font-mono text-[var(--studio-ink)]">{chromaKey.softness}</span>
            </div>
            <input
              type="range"
              min={1}
              max={50}
              value={chromaKey.softness}
              onChange={(e) =>
                onChangeChromaKey({ ...chromaKey, enabled: true, softness: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Spill Suppression</span>
              <span className="font-mono text-[var(--studio-ink)]">{chromaKey.spillSuppression}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={chromaKey.spillSuppression}
              onChange={(e) =>
                onChangeChromaKey({
                  ...chromaKey,
                  enabled: true,
                  spillSuppression: Number(e.target.value),
                })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[var(--studio-ink-muted)]">Backdrop Fill</span>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Chroma key background mode"
                value={chromaKey.bgMode}
                onChange={(e) =>
                  onChangeChromaKey({
                    ...chromaKey,
                    bgMode: e.target.value as VideoChromaKeySettings['bgMode'],
                  })
                }
                className="px-1.5 py-0.5 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                <option value="solid">Solid Color</option>
                <option value="black">Pure Black</option>
                <option value="checker">Alpha Checker</option>
              </select>
              {chromaKey.bgMode === 'solid' && (
                <input
                  type="color"
                  aria-label="Replacement background color"
                  value={chromaKey.bgColorHex}
                  onChange={(e) =>
                    onChangeChromaKey({ ...chromaKey, bgColorHex: e.target.value })
                  }
                  className="w-6 h-5 rounded-[3px] border border-[var(--studio-border)] cursor-pointer"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. FRAME MASK SHAPES & COMPOSITE BLEND */}
      <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Crop className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
              Frame Mask &amp; Blend
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onChangeFrameMask({ ...DEFAULT_VIDEO_FRAME_MASK })}
            className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
          >
            Reset
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {maskShapes.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`video-mask-shape-${s.id}`}
              onClick={() => onChangeFrameMask({ ...frameMask, shape: s.id })}
              className={`px-1 py-1 text-[10px] font-medium rounded-[3px] border transition-colors ${
                frameMask.shape === s.id
                  ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {frameMask.shape === 'rounded' && (
          <label className="block space-y-0.5 text-[10.5px]">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Corner Radius</span>
              <span className="font-mono text-[var(--studio-ink)]">{frameMask.cornerRadiusPct}%</span>
            </div>
            <input
              type="range"
              min={2}
              max={35}
              value={frameMask.cornerRadiusPct}
              onChange={(e) =>
                onChangeFrameMask({ ...frameMask, cornerRadiusPct: Number(e.target.value) })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
          <label className="space-y-1">
            <span className="block text-[var(--studio-ink-muted)]">Blend Mode</span>
            <select
              aria-label="Video frame blend mode"
              value={frameMask.blendMode}
              onChange={(e) =>
                onChangeFrameMask({
                  ...frameMask,
                  blendMode: e.target.value as VideoBlendModeId,
                })
              }
              className="w-full px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              {blendModes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Opacity</span>
              <span className="font-mono text-[var(--studio-ink)]">{frameMask.opacityPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={frameMask.opacityPct}
              onChange={(e) =>
                onChangeFrameMask({ ...frameMask, opacityPct: Number(e.target.value) })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
        </div>
      </section>
      </>
      )}
    </div>
  );
}

interface VideoScopesAndComparePanelProps {
  scope: VideoScopeAnalysis | null;
  compareSplit: boolean;
  onToggleCompareSplit: () => void;
  onGrabFramePng: () => void;
  onSendFrameToPhoto?: () => void;
}

type VideoScopeModeId = 'histogram' | 'parade' | 'waveform' | 'vectorscope';

export function VideoScopesAndComparePanel({
  scope,
  compareSplit,
  onToggleCompareSplit,
  onGrabFramePng,
  onSendFrameToPhoto,
}: VideoScopesAndComparePanelProps) {
  const [scopeMode, setScopeMode] = useState<VideoScopeModeId>('parade');

  const buildPolyline = (values: number[], width: number, height: number): string => {
    if (!values.length) return '';
    return values
      .map((v, i) => {
        const x = (i / Math.max(1, values.length - 1)) * width;
        const y = height - Math.max(0, Math.min(1, v)) * (height - 6) - 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const scopeTabs: ReadonlyArray<{ id: VideoScopeModeId; label: string }> = [
    { id: 'parade', label: 'RGB Parade' },
    { id: 'waveform', label: 'Waveform' },
    { id: 'vectorscope', label: 'Vectorscope' },
    { id: 'histogram', label: 'Histogram' },
  ];

  return (
    <section
      data-testid="video-live-scopes-panel"
      className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Broadcast Scopes
          </h3>
        </div>
        <button
          type="button"
          data-testid="video-compare-split-btn"
          aria-pressed={compareSplit}
          onClick={onToggleCompareSplit}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors ${
            compareSplit
              ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Columns2 className="w-3 h-3" aria-hidden="true" />
          <span>Before/After</span>
        </button>
      </div>

      {/* 4-Mode Scope Switcher */}
      <div
        role="tablist"
        aria-label="Video color scope mode"
        className="grid grid-cols-4 gap-0.5 p-0.5 rounded-[3px] bg-[#12151c] border border-[var(--studio-border)]"
      >
        {scopeTabs.map((tab) => {
          const active = scopeMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`video-scope-mode-${tab.id}`}
              onClick={() => setScopeMode(tab.id)}
              className={`py-0.5 px-1 rounded-[2px] text-[9.5px] font-medium whitespace-nowrap truncate transition-colors ${
                active
                  ? 'bg-[#2d8ceb] text-white font-semibold'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Live Scope Viewport */}
      <div
        data-testid={`video-scope-canvas-${scopeMode}`}
        className="h-24 rounded-[4px] bg-[#080a0f] border border-[#2a2f3a] p-1 relative overflow-hidden"
      >
        {scopeMode === 'histogram' && (
          <svg
            viewBox="0 0 240 84"
            className="w-full h-full"
            preserveAspectRatio="none"
            aria-label="RGB and Luma histogram scope"
          >
            <line x1="0" y1="21" x2="240" y2="21" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <line x1="0" y1="42" x2="240" y2="42" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
            <line x1="0" y1="63" x2="240" y2="63" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            {scope && (
              <>
                <polyline
                  fill="none"
                  stroke="rgba(239,68,68,0.8)"
                  strokeWidth="1.25"
                  points={buildPolyline(scope.red, 240, 84)}
                />
                <polyline
                  fill="none"
                  stroke="rgba(34,197,94,0.8)"
                  strokeWidth="1.25"
                  points={buildPolyline(scope.green, 240, 84)}
                />
                <polyline
                  fill="none"
                  stroke="rgba(59,130,246,0.85)"
                  strokeWidth="1.25"
                  points={buildPolyline(scope.blue, 240, 84)}
                />
                <polyline
                  fill="none"
                  stroke="rgba(248,250,252,0.88)"
                  strokeWidth="1.4"
                  points={buildPolyline(scope.luma, 240, 84)}
                />
              </>
            )}
          </svg>
        )}

        {scopeMode === 'parade' && (
          <svg
            viewBox="0 0 240 84"
            className="w-full h-full"
            preserveAspectRatio="none"
            aria-label="RGB Parade broadcast scope"
          >
            {[16, 42, 68].map((gy) => (
              <line key={gy} x1="0" y1={gy} x2="240" y2={gy} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 3" />
            ))}
            <line x1="80" y1="0" x2="80" y2="84" stroke="rgba(255,255,255,0.14)" />
            <line x1="160" y1="0" x2="160" y2="84" stroke="rgba(255,255,255,0.14)" />
            {scope &&
              (
                [
                  { cols: scope.paradeR, offsetX: 2, color: '#ef4444' },
                  { cols: scope.paradeG, offsetX: 82, color: '#22c55e' },
                  { cols: scope.paradeB, offsetX: 162, color: '#3b82f6' },
                ] as const
              ).map(({ cols, offsetX, color }) =>
                cols.map((col, idx) => {
                  const x = offsetX + (idx / Math.max(1, cols.length)) * 76;
                  const yTop = 80 - col.max * 74;
                  const yBot = 80 - col.min * 74;
                  const yAvg = 80 - col.avg * 74;
                  return (
                    <g key={`${offsetX}-${idx}`}>
                      <line
                        x1={x}
                        y1={yTop}
                        x2={x}
                        y2={Math.max(yTop + 1.2, yBot)}
                        stroke={color}
                        strokeOpacity="0.48"
                        strokeWidth="2.1"
                      />
                      <circle cx={x} cy={yAvg} r="1.15" fill={color} fillOpacity="0.95" />
                    </g>
                  );
                })
              )}
          </svg>
        )}

        {scopeMode === 'waveform' && (
          <svg
            viewBox="0 0 240 84"
            className="w-full h-full"
            preserveAspectRatio="none"
            aria-label="Luma Waveform IRE scope"
          >
            {[
              { y: 8, label: '100' },
              { y: 42, label: '50' },
              { y: 76, label: '0' },
            ].map((gr) => (
              <g key={gr.label}>
                <line x1="18" y1={gr.y} x2="240" y2={gr.y} stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
                <text x="2" y={gr.y + 3} fill="rgba(180,196,216,0.65)" fontSize="7" fontFamily="monospace">
                  {gr.label}
                </text>
              </g>
            ))}
            {scope &&
              scope.waveformCols.map((col, idx) => {
                const x = 20 + (idx / Math.max(1, scope.waveformCols.length - 1)) * 216;
                const yTop = 78 - col.max * 70;
                const yBot = 78 - col.min * 70;
                const yAvg = 78 - col.avg * 70;
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      y1={yTop}
                      x2={x}
                      y2={Math.max(yTop + 1.5, yBot)}
                      stroke="#38bdf8"
                      strokeOpacity="0.42"
                      strokeWidth="5.2"
                    />
                    <circle cx={x} cy={yAvg} r="1.6" fill="#e0f2fe" />
                  </g>
                );
              })}
          </svg>
        )}

        {scopeMode === 'vectorscope' && (
          <svg
            viewBox="0 0 240 84"
            className="w-full h-full"
            preserveAspectRatio="xMidYMid meet"
            aria-label="Chroma Vectorscope"
          >
            <circle cx="120" cy="42" r="36" fill="none" stroke="rgba(255,255,255,0.14)" />
            <circle cx="120" cy="42" r="24" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 2" />
            <line x1="84" y1="42" x2="156" y2="42" stroke="rgba(255,255,255,0.1)" />
            <line x1="120" y1="6" x2="120" y2="78" stroke="rgba(255,255,255,0.1)" />
            {/* Skin-tone I-line */}
            <line x1="120" y1="42" x2="101" y2="14" stroke="rgba(251,191,36,0.35)" strokeWidth="1" />
            {/* Primary vector targets */}
            {[
              { label: 'R', x: 112, y: 12, color: '#ef4444' },
              { label: 'Mg', x: 145, y: 20, color: '#e879f9' },
              { label: 'B', x: 151, y: 50, color: '#3b82f6' },
              { label: 'Cy', x: 128, y: 74, color: '#22d3ee' },
              { label: 'G', x: 94, y: 66, color: '#22c55e' },
              { label: 'Yl', x: 88, y: 34, color: '#facc15' },
            ].map((t) => (
              <text
                key={t.label}
                x={t.x}
                y={t.y}
                fill={t.color}
                fontSize="6.5"
                fontFamily="monospace"
                textAnchor="middle"
              >
                {t.label}
              </text>
            ))}
            {scope?.vectorPoints.map((pt, idx) => (
              <circle
                key={idx}
                cx={120 + pt.x * 34}
                cy={42 - pt.y * 34}
                r="1.35"
                fill={`rgb(${pt.r},${pt.g},${pt.b})`}
                fillOpacity="0.82"
              />
            ))}
          </svg>
        )}
      </div>

      <div className="grid grid-cols-4 gap-1 text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
        <div>Peak {scope ? `${scope.peakLumaPct}%` : '—'}</div>
        <div>Avg {scope ? `${scope.avgLumaPct}%` : '—'}</div>
        <div className={scope && scope.clippedHighlightsPct > 5 ? 'text-amber-400' : ''}>
          Clip {scope ? `${scope.clippedHighlightsPct}%` : '—'}
        </div>
        <div>Blk {scope ? `${scope.crushedShadowsPct}%` : '—'}</div>
      </div>

      <div className="flex items-center gap-1.5 pt-1">
        <button
          type="button"
          data-testid="video-grab-frame-png-btn"
          onClick={onGrabFramePng}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-[3px] text-[10.5px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)] transition-colors"
        >
          <Camera className="w-3 h-3 text-[#2d8ceb]" aria-hidden="true" />
          <span>Export Frame PNG</span>
        </button>
        {onSendFrameToPhoto && (
          <button
            type="button"
            data-testid="video-send-frame-to-photo-btn"
            onClick={onSendFrameToPhoto}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-[3px] text-[10.5px] font-medium bg-[#182738] hover:bg-[#1f344b] border border-[#2d8ceb]/60 text-[#9ad0ff] transition-colors"
          >
            <Aperture className="w-3 h-3" aria-hidden="true" />
            <span>Edit in Photo</span>
          </button>
        )}
      </div>
    </section>
  );
}

interface VideoAudioMixerPanelProps {
  mixer: VideoAudioMixerSettings;
  onChangeMixer: (next: VideoAudioMixerSettings) => void;
}

export function VideoAudioMixerPanel({ mixer, onChangeMixer }: VideoAudioMixerPanelProps) {
  return (
    <div data-testid="video-pro-audio-mixer-panel" className="space-y-3">
      <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
              Video Audio Mixer
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onChangeMixer({ ...DEFAULT_VIDEO_AUDIO_MIXER })}
            className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="space-y-2 text-[10.5px]">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Master Output Gain</span>
              <span className="font-mono text-[var(--studio-ink)]">
                {mixer.masterGainDb > 0 ? `+${mixer.masterGainDb}` : mixer.masterGainDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-24}
              max={12}
              step={0.5}
              value={mixer.masterGainDb}
              onChange={(e) => onChangeMixer({ ...mixer, masterGainDb: Number(e.target.value) })}
              className="w-full accent-[#2d8ceb]"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Clip Audio Track (A1)</span>
              <span className="font-mono text-[var(--studio-ink)]">{mixer.clipAudioPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              step={5}
              value={mixer.clipAudioPct}
              onChange={(e) => onChangeMixer({ ...mixer, clipAudioPct: Number(e.target.value) })}
              className="w-full accent-[#2d8ceb]"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Music / Bed Tracks (A2+)</span>
              <span className="font-mono text-[var(--studio-ink)]">{mixer.musicTrackPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              step={5}
              value={mixer.musicTrackPct}
              onChange={(e) => onChangeMixer({ ...mixer, musicTrackPct: Number(e.target.value) })}
              className="w-full accent-[#2d8ceb]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Fade In</span>
                <span className="font-mono text-[var(--studio-ink)]">{mixer.fadeInSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={mixer.fadeInSec}
                onChange={(e) => onChangeMixer({ ...mixer, fadeInSec: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Fade Out</span>
                <span className="font-mono text-[var(--studio-ink)]">{mixer.fadeOutSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={mixer.fadeOutSec}
                onChange={(e) => onChangeMixer({ ...mixer, fadeOutSec: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
          </div>
        </div>
      </section>

      <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            3-Band EQ &amp; Dialogue
          </h3>
        </div>

        <div className="space-y-2 text-[10.5px]">
          {(
            [
              { key: 'eqLowDb', label: 'Low (100 Hz)' },
              { key: 'eqMidDb', label: 'Mid (1 kHz)' },
              { key: 'eqHighDb', label: 'High (8 kHz)' },
            ] as const
          ).map((band) => (
            <label key={band.key} className="block space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>{band.label}</span>
                <span className="font-mono text-[var(--studio-ink)]">
                  {mixer[band.key] > 0 ? `+${mixer[band.key]}` : mixer[band.key]} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={mixer[band.key]}
                onChange={(e) => onChangeMixer({ ...mixer, [band.key]: Number(e.target.value) })}
                className="w-full accent-[#2d8ceb]"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            role="switch"
            aria-checked={mixer.dialogueBoost}
            onClick={() => onChangeMixer({ ...mixer, dialogueBoost: !mixer.dialogueBoost })}
            className={`px-2 py-1.5 rounded-[3px] border text-[10.5px] font-medium transition-colors ${
              mixer.dialogueBoost
                ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            Dialogue Boost
          </button>
          <button
            type="button"
            role="switch"
            data-testid="video-audio-autoduck-toggle"
            aria-checked={mixer.autoDuckMusic}
            onClick={() => onChangeMixer({ ...mixer, autoDuckMusic: !mixer.autoDuckMusic })}
            className={`px-2 py-1.5 rounded-[3px] border text-[10.5px] font-medium transition-colors ${
              mixer.autoDuckMusic
                ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            Auto-Duck Music
          </button>
        </div>
      </section>
    </div>
  );
}
