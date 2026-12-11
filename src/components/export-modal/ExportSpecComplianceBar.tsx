import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Sparkles } from 'lucide-react';
import type { AspectRatioId, ExportFps, ExportResolutionId } from '../../types';
import {
  evaluateExportCompliance,
  EXPORT_DELIVERY_SPEC_PROFILES,
  type ExportDeliveryProfile,
  type ExportDeliveryProfileId,
} from '../../utils/studioEverySectionPro';

export interface ExportSpecComplianceBarProps {
  isAudioOnly: boolean;
  resolution: ExportResolutionId;
  aspectRatio: AspectRatioId;
  fps: ExportFps;
  audioFormat: string;
  disabled?: boolean;
  onApplyProfile: (profile: ExportDeliveryProfile) => void;
}

export function ExportSpecComplianceBar({
  isAudioOnly,
  resolution,
  aspectRatio,
  fps,
  audioFormat,
  disabled = false,
  onApplyProfile,
}: ExportSpecComplianceBarProps) {
  const [selectedProfileId, setSelectedProfileId] = useState<ExportDeliveryProfileId>(() =>
    isAudioOnly ? 'lossless-audio' : 'cinema-4k'
  );

  const result = evaluateExportCompliance(
    {
      isAudioOnly,
      resolution,
      aspectRatio,
      fps,
      audioFormat,
    },
    selectedProfileId
  );

  return (
    <div
      data-testid="export-spec-compliance-bar"
      className="px-4 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg)] flex flex-wrap items-center justify-between gap-2.5 shrink-0"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--studio-ink)] whitespace-nowrap">
          <ClipboardCheck className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Delivery Spec</span>
        </div>

        <div
          role="group"
          aria-label="Export delivery target presets"
          className="flex flex-wrap items-center gap-1"
        >
          {EXPORT_DELIVERY_SPEC_PROFILES.map((profile) => {
            const active = selectedProfileId === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                data-testid={`export-spec-preset-${profile.id}`}
                disabled={disabled}
                onClick={() => setSelectedProfileId(profile.id)}
                className={`px-2 py-0.5 rounded-[3px] text-[10.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                  active
                    ? 'bg-[var(--studio-elevated)] border border-[var(--studio-accent)] text-[var(--studio-ink)]'
                    : 'border border-transparent text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60'
                }`}
              >
                {profile.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono tabular-nums">
          {result.checks.map((check, idx) => (
            <span key={check.field} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <span className="text-[var(--studio-border-strong)]" aria-hidden="true">
                  ·
                </span>
              )}
              <span
                className={check.matches ? 'text-emerald-400' : 'text-amber-300'}
                title={`Current: ${check.currentValue} · Target: ${check.expectedValue}`}
              >
                {check.field}: {check.matches ? 'Match' : `Need ${check.expectedValue}`}
              </span>
            </span>
          ))}
        </div>

        {result.isFullyCompliant ? (
          <span
            data-testid="export-spec-compliant-label"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Spec Ready</span>
          </span>
        ) : (
          <button
            type="button"
            data-testid="export-spec-apply-btn"
            disabled={disabled}
            onClick={() => onApplyProfile(result.profile)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Apply {result.profile.label}</span>
          </button>
        )}
      </div>
    </div>
  );
}
