import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Layers,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { IMAGE_4K_STYLE_PRESETS } from '../utils/aiStudioHelpers';
import {
  AI_UPSCALE_KEYFRAME_COUNT_OPTIONS,
  AI_UPSCALE_MODELS,
  estimateAiUpscaleOverheadSec,
  getAiUpscaleModelSpec,
  type AiKeyframeUpscaleSettings,
  type AiUpscaleCompositeMode,
  type AiUpscaleModelId,
  type VisualizerKeyframePlanItem,
} from '../utils/aiKeyframeUpscaler';
import { formatTimecode } from '../utils/lyrics';

export interface AiUpscaleKeyframeProgressItem {
  index: number;
  label: string;
  timeSec: number;
  status: 'queued' | 'upscaling' | 'done' | 'error';
  thumbnailUrl?: string;
  durationMs?: number;
  imageSize?: string;
  error?: string;
}

export interface AiUpscalePreviewComparison {
  timeSec: number;
  beforeDataUrl: string;
  afterDataUrl: string;
  model: AiUpscaleModelId;
  durationMs: number;
  imageSize: string;
}

interface ExportAiUpscaleSectionProps {
  settings: AiKeyframeUpscaleSettings;
  onChangeSettings: (
    updater: (prev: AiKeyframeUpscaleSettings) => AiKeyframeUpscaleSettings
  ) => void;
  onToggleEnabled: (enabled: boolean) => void;
  disabled: boolean;
  hasAudio: boolean;
  targetDimensionsLabel: string;
  safeModeCapped: boolean;
  onDisableSafeMode?: () => void;
  plannedKeyframes: VisualizerKeyframePlanItem[];
  keyframeProgressItems: AiUpscaleKeyframeProgressItem[];
  isPreviewingKeyframe: boolean;
  previewComparison: AiUpscalePreviewComparison | null;
  previewError: string | null;
  onPreviewSingleKeyframe: () => void;
  onOpenApiKeySettings?: () => void;
}

const COMPACT_STYLE_PRESET_IDS = [
  'stage-backdrop',
  'cinema-anamorphic',
  'album-4k',
  'audio-abstract',
  'macro-glass',
  'none',
] as const;

export function ExportAiUpscaleSection({
  settings,
  onChangeSettings,
  onToggleEnabled,
  disabled,
  hasAudio,
  targetDimensionsLabel,
  safeModeCapped,
  onDisableSafeMode,
  plannedKeyframes,
  keyframeProgressItems,
  isPreviewingKeyframe,
  previewComparison,
  previewError,
  onPreviewSingleKeyframe,
  onOpenApiKeySettings,
}: ExportAiUpscaleSectionProps) {
  const activeModel = getAiUpscaleModelSpec(settings.model);
  const estOverheadSec = estimateAiUpscaleOverheadSec(settings);
  const styleOptions = COMPACT_STYLE_PRESET_IDS.map((id) =>
    IMAGE_4K_STYLE_PRESETS.find((p) => p.id === id)
  ).filter((p): p is (typeof IMAGE_4K_STYLE_PRESETS)[number] => Boolean(p));

  const displayStripItems: AiUpscaleKeyframeProgressItem[] =
    keyframeProgressItems.length > 0
      ? keyframeProgressItems
      : plannedKeyframes.map((kf) => ({
          index: kf.index,
          label: kf.label,
          timeSec: kf.timeSec,
          status: 'queued',
        }));

  return (
    <div
      data-testid="export-ai-4k-upscale-card"
      className={`p-3 rounded-lg border space-y-2.5 transition-colors ${
        settings.enabled
          ? 'bg-[#00d8ff]/[0.06] border-[#00d8ff]/40'
          : 'bg-[#07090e] border-[rgba(234,241,255,0.11)]'
      }`}
    >
      {/* Header Row + Master Switch */}
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor="export-ai-4k-upscale-switch"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#f5f5f8] cursor-pointer select-none min-w-0"
        >
          <Sparkles
            className={`w-3.5 h-3.5 shrink-0 ${
              settings.enabled ? 'text-[#00d8ff]' : 'text-[#a0a5b4]'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">Automated 4K AI Keyframe Upscaling</span>
        </label>

        <div className="flex items-center gap-2 shrink-0">
          {settings.enabled && (
            <span
              data-testid="export-ai-upscale-meta"
              className="hidden sm:inline text-[10px] font-mono tabular-nums text-[#9be8ff] whitespace-nowrap"
            >
              {activeModel.shortLabel} · +{Math.round(estOverheadSec)}s
            </span>
          )}
          <button
            id="export-ai-4k-upscale-switch"
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-label="Toggle automated 4K AI keyframe upscaling"
            data-testid="export-ai-4k-upscale-toggle"
            disabled={disabled}
            onClick={() => onToggleEnabled(!settings.enabled)}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] disabled:opacity-40 ${
              settings.enabled
                ? 'bg-[#00d8ff]/25 border-[#00d8ff]'
                : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                settings.enabled
                  ? 'translate-x-4 bg-[#00d8ff]'
                  : 'translate-x-0.5 bg-[#a0a5b4]'
              }`}
            />
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#a0a5b4] leading-snug">
        Uses the AI Image Lab&apos;s generation models to post-process peak visualizer keyframes into
        4K detail plates and temporally blend them into every frame before final video encoding.
      </p>

      {settings.enabled && (
        <div
          data-testid="export-ai-4k-upscale-config"
          className="space-y-3 pt-2 border-t border-[#00d8ff]/20"
        >
          {/* Safe Mode Conflict Warning */}
          {safeModeCapped && (
            <div
              data-testid="export-ai-upscale-safemode-warn"
              className="px-2.5 py-2 rounded-md bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-2 text-[11px] text-amber-200"
            >
              <span className="leading-snug">
                Safe Mode is capping output to {targetDimensionsLabel}. Disable Safe Mode to encode
                at full 4K UHD.
              </span>
              {onDisableSafeMode && (
                <button
                  type="button"
                  disabled={disabled}
                  data-testid="export-ai-upscale-disable-safemode-btn"
                  onClick={onDisableSafeMode}
                  className="px-2 py-1 rounded bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  Unlock 4K
                </button>
              )}
            </div>
          )}

          {/* 1. AI Image Lab Model Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-[#d6dce8]">AI Image Lab Model</span>
              <span className="font-mono tabular-nums text-[10px] text-[#8d96aa]">
                {activeModel.id}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#090c14] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              {AI_UPSCALE_MODELS.map((model) => {
                const active = settings.model === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    disabled={disabled}
                    data-testid={`export-ai-model-${model.id}`}
                    aria-pressed={active}
                    title={model.description}
                    onClick={() =>
                      onChangeSettings((prev) => ({
                        ...prev,
                        model: model.id,
                      }))
                    }
                    className={`px-2 py-1.5 rounded-md text-left transition-colors border ${
                      active
                        ? 'bg-[#162033] text-[#f5f5f8] border-[#00d8ff]/55'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border-transparent'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold truncate">{model.label}</span>
                    <span
                      className={`block text-[10px] font-mono truncate ${
                        active ? 'text-[#00d8ff]' : 'text-[#7b8394]'
                      }`}
                    >
                      {model.badge} · ~{model.estSecPerKeyframe}s/kf
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Keyframe Count & Composite Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-[#d6dce8]">
                Keyframes to Upscale
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#090c14] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
                {AI_UPSCALE_KEYFRAME_COUNT_OPTIONS.map((opt) => {
                  const active = settings.keyframeCount === opt.count;
                  return (
                    <button
                      key={opt.count}
                      type="button"
                      disabled={disabled}
                      data-testid={`export-ai-kf-count-${opt.count}`}
                      aria-pressed={active}
                      title={opt.hint}
                      onClick={() =>
                        onChangeSettings((prev) => ({
                          ...prev,
                          keyframeCount: opt.count,
                        }))
                      }
                      className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#162033] text-[#00d8ff] border border-[#00d8ff]/45'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d6dce8]">
                <Layers className="w-3 h-3 text-[#00d8ff]" aria-hidden="true" />
                <span>4K Composite Pass</span>
              </span>
              <div className="grid grid-cols-2 gap-1 bg-[#090c14] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
                {(
                  [
                    {
                      id: 'optical-detail',
                      label: 'Optical Detail',
                      title: 'Screen-blends 4K AI lighting & micro-detail over live beat-locked motion',
                    },
                    {
                      id: 'cinematic-base',
                      label: 'Cinematic Plate',
                      title: 'Crossfades full 4K AI-processed visualizer plates with crisp lyrics on top',
                    },
                  ] as ReadonlyArray<{ id: AiUpscaleCompositeMode; label: string; title: string }>
                ).map((mode) => {
                  const active = settings.compositeMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      disabled={disabled}
                      data-testid={`export-ai-composite-${mode.id}`}
                      aria-pressed={active}
                      title={mode.title}
                      onClick={() =>
                        onChangeSettings((prev) => ({
                          ...prev,
                          compositeMode: mode.id,
                        }))
                      }
                      className={`py-1 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#162033] text-[#00d8ff] border border-[#00d8ff]/45'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. AI Image Lab Style Direction + Blend Strength */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div className="space-y-1">
              <label
                htmlFor="export-ai-style-preset"
                className="block text-[11px] font-medium text-[#d6dce8]"
              >
                AI Image Lab Style
              </label>
              <select
                id="export-ai-style-preset"
                data-testid="export-ai-style-preset"
                disabled={disabled}
                value={settings.stylePresetId}
                onChange={(e) =>
                  onChangeSettings((prev) => ({
                    ...prev,
                    stylePresetId: e.target.value,
                  }))
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[#090c14] border border-[rgba(234,241,255,0.12)] text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
              >
                {styleOptions.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="export-ai-blend-slider" className="font-medium text-[#d6dce8]">
                  AI 4K Blend Intensity
                </label>
                <span className="font-mono tabular-nums text-[#00d8ff]">
                  {Math.round(settings.blendStrength * 100)}%
                </span>
              </div>
              <input
                id="export-ai-blend-slider"
                data-testid="export-ai-blend-slider"
                type="range"
                min={25}
                max={100}
                step={5}
                disabled={disabled}
                value={Math.round(settings.blendStrength * 100)}
                onChange={(e) =>
                  onChangeSettings((prev) => ({
                    ...prev,
                    blendStrength: Number(e.target.value) / 100,
                  }))
                }
                className="w-full accent-[#00d8ff] cursor-pointer"
              />
            </div>
          </div>

          {/* 4. Scheduled Keyframe Strip + Test 1 Keyframe Preview Action */}
          <div className="rounded-md bg-[#090c14] border border-[rgba(234,241,255,0.09)] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#d6dce8] truncate">
                Keyframe Post-Process Schedule ({displayStripItems.length} peak
                {displayStripItems.length === 1 ? '' : 's'} · {targetDimensionsLabel})
              </span>
              <button
                type="button"
                data-testid="export-ai-upscale-preview-btn"
                disabled={disabled || !hasAudio || isPreviewingKeyframe}
                onClick={onPreviewSingleKeyframe}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-[#141c2c] hover:bg-[#1c2840] border border-[#00d8ff]/40 text-[#00d8ff] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                {isPreviewingKeyframe ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>Upscaling Test Frame...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3 h-3" aria-hidden="true" />
                    <span>Preview 1 Keyframe</span>
                  </>
                )}
              </button>
            </div>

            <div
              data-testid="export-ai-keyframe-strip"
              className="grid grid-cols-3 sm:grid-cols-5 gap-1.5"
            >
              {displayStripItems.map((item) => (
                <div
                  key={item.index}
                  data-testid={`export-ai-kf-slot-${item.index}`}
                  className={`rounded border px-2 py-1.5 text-[10px] font-mono tabular-nums space-y-1 ${
                    item.status === 'upscaling'
                      ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#e6f9ff]'
                      : item.status === 'done'
                        ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-200'
                        : item.status === 'error'
                          ? 'bg-red-500/10 border-red-400/40 text-red-200'
                          : 'bg-[#0d111c] border-[rgba(234,241,255,0.08)] text-[#a0a5b4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-sans font-medium text-[#f5f5f8]">
                      {item.label}
                    </span>
                    {item.status === 'upscaling' && (
                      <Loader2 className="w-2.5 h-2.5 text-[#00d8ff] animate-spin shrink-0" aria-hidden="true" />
                    )}
                    {item.status === 'done' && (
                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="w-2.5 h-2.5 text-red-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <div className="text-[#8d96aa]">{formatTimecode(item.timeSec)}</div>
                  {item.thumbnailUrl && (
                    <img
                      src={item.thumbnailUrl}
                      alt={`Upscaled 4K keyframe ${item.label} at ${formatTimecode(item.timeSec)}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-10 object-cover rounded border border-white/10"
                    />
                  )}
                </div>
              ))}
            </div>

            {previewError && (
              <div
                role="alert"
                data-testid="export-ai-preview-error"
                className="p-2 rounded bg-red-500/10 border border-red-500/30 text-[11px] text-red-200 flex items-center justify-between gap-2"
              >
                <span className="leading-snug">{previewError}</span>
                {onOpenApiKeySettings && (
                  <button
                    type="button"
                    onClick={onOpenApiKeySettings}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 text-[10px] font-medium whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3 h-3" aria-hidden="true" />
                    <span>API Key</span>
                  </button>
                )}
              </div>
            )}

            {previewComparison && (
              <div
                data-testid="export-ai-preview-comparison"
                className="pt-1.5 border-t border-[rgba(234,241,255,0.08)] space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9be8ff]">
                  <span>
                    Test Keyframe @ {formatTimecode(previewComparison.timeSec)} ·{' '}
                    {previewComparison.imageSize} ({previewComparison.model})
                  </span>
                  <span>{(previewComparison.durationMs / 1000).toFixed(1)}s</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="block text-[10px] text-[#8d96aa]">Draft Visualizer</span>
                    <img
                      src={previewComparison.beforeDataUrl}
                      alt="Draft visualizer keyframe before AI 4K upscaling"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-video object-cover rounded border border-white/10 bg-[#040508]"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] text-[#00d8ff]">
                      AI {previewComparison.imageSize} Post-Processed
                    </span>
                    <img
                      src={previewComparison.afterDataUrl}
                      alt="AI 4K upscaled visualizer keyframe"
                      referrerPolicy="no-referrer"
                      className="w-full aspect-video object-cover rounded border border-[#00d8ff]/40 bg-[#040508]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
