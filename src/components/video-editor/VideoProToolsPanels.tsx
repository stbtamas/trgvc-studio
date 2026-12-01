import {
  Activity,
  Aperture,
  Camera,
  Columns2,
  Crop,
  Move,
  Pipette,
  RotateCcw,
  Sliders,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_FRAME_MASK,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
  VIDEO_MOTION_PRESETS,
  type VideoAudioMixerSettings,
  type VideoBlendModeId,
  type VideoChromaKeySettings,
  type VideoEasingCurve,
  type VideoFrameMaskSettings,
  type VideoMaskShapeId,
  type VideoMotionKeyframeState,
  type VideoScopeAnalysis,
} from '../../utils/videoProTools';

interface VideoMotionAndKeyPanelProps {
  mode?: 'all' | 'motion' | 'keying';
  motion: VideoMotionKeyframeState;
  onChangeMotion: (next: VideoMotionKeyframeState) => void;
  chromaKey: VideoChromaKeySettings;
  onChangeChromaKey: (next: VideoChromaKeySettings) => void;
  frameMask: VideoFrameMaskSettings;
  onChangeFrameMask: (next: VideoFrameMaskSettings) => void;
}

export function VideoMotionAndKeyPanel({
  mode = 'all',
  motion,
  onChangeMotion,
  chromaKey,
  onChangeChromaKey,
  frameMask,
  onChangeFrameMask,
}: VideoMotionAndKeyPanelProps) {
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

        <div className="grid grid-cols-3 gap-1 pt-1">
          {(['linear', 'ease-in-out', 'ease-out'] as const).map((curve: VideoEasingCurve) => (
            <button
              key={curve}
              type="button"
              onClick={() => onChangeMotion({ ...motion, easing: curve })}
              className={`px-1.5 py-1 text-[10px] rounded-[3px] border capitalize transition-colors ${
                motion.easing === curve
                  ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
              }`}
            >
              {curve}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 text-[10.5px]">
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Start Scale</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.startScale.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.2}
              step={0.02}
              value={motion.startScale}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  startScale: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>End Scale</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.endScale.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.2}
              step={0.02}
              value={motion.endScale}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  endScale: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Start X</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.startX}%</span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={1}
              value={motion.startX}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  startX: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>End X</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.endX}%</span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={1}
              value={motion.endX}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  endX: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Start Rot</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.startRotDeg}°</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={0.5}
              value={motion.startRotDeg}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  startRotDeg: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>End Rot</span>
              <span className="font-mono text-[var(--studio-ink)]">{motion.endRotDeg}°</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={0.5}
              value={motion.endRotDeg}
              onChange={(e) =>
                onChangeMotion({
                  ...motion,
                  enabled: true,
                  presetId: 'custom',
                  endRotDeg: Number(e.target.value),
                })
              }
              className="w-full accent-[#2d8ceb]"
            />
          </label>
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

export function VideoScopesAndComparePanel({
  scope,
  compareSplit,
  onToggleCompareSplit,
  onGrabFramePng,
  onSendFrameToPhoto,
}: VideoScopesAndComparePanelProps) {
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

  return (
    <section
      data-testid="video-live-scopes-panel"
      className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-[#2d8ceb]" aria-hidden="true" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            RGB / Luma Scopes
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

      {/* Live RGB + Luma Scope Graph */}
      <div className="h-20 rounded-[4px] bg-[#080a0f] border border-[#2a2f3a] p-1 relative overflow-hidden">
        <svg viewBox="0 0 240 68" className="w-full h-full" preserveAspectRatio="none" aria-label="RGB and Luma video scope">
          <line x1="0" y1="17" x2="240" y2="17" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <line x1="0" y1="34" x2="240" y2="34" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
          <line x1="0" y1="51" x2="240" y2="51" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          {scope && (
            <>
              <polyline
                fill="none"
                stroke="rgba(239,68,68,0.78)"
                strokeWidth="1.25"
                points={buildPolyline(scope.red, 240, 68)}
              />
              <polyline
                fill="none"
                stroke="rgba(34,197,94,0.78)"
                strokeWidth="1.25"
                points={buildPolyline(scope.green, 240, 68)}
              />
              <polyline
                fill="none"
                stroke="rgba(59,130,246,0.82)"
                strokeWidth="1.25"
                points={buildPolyline(scope.blue, 240, 68)}
              />
              <polyline
                fill="none"
                stroke="rgba(248,250,252,0.85)"
                strokeWidth="1.4"
                points={buildPolyline(scope.luma, 240, 68)}
              />
            </>
          )}
        </svg>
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
