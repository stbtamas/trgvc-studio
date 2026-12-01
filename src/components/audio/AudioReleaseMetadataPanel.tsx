import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Copy,
  Disc3,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  buildDdexReleaseJson,
  buildReleaseCueSheetText,
  buildReleaseMetadataCsv,
  createDefaultReleaseMetadata,
  evaluateReleaseReadiness,
  formatIsrcCode,
  generateDraftIsrc,
  PRIMARY_GENRE_OPTIONS,
  PRO_AFFILIATION_OPTIONS,
  RELEASE_LANGUAGE_OPTIONS,
  RELEASE_TYPE_OPTIONS,
  TRACK_VERSION_MIX_OPTIONS,
  validateIsrc,
  validateUpcEan,
  type AudioReleaseMetadata,
  type ExplicitAdvisoryId,
  type ReleaseLicenseTypeId,
  type ReleaseTypeId,
  type TrackVersionMixId,
} from '../../utils/audioReleaseMetadata';

type MetadataSubSectionId = 'identity' | 'rights' | 'credits' | 'artwork';

export interface AudioReleaseMetadataPanelProps {
  metadata: AudioReleaseMetadata;
  trackTitle: string;
  artistName: string;
  durationSec: number;
  bpm: number;
  keyLabel: string | null;
  hasAudio: boolean;
  loudnessNormalized: boolean;
  loudnessTargetLufs?: number;
  hasLyrics: boolean;
  onChangeMetadata: (next: AudioReleaseMetadata) => void;
  onSyncTrackTitleArtist?: (trackTitle: string, artistName: string) => void;
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Complete Official Audio Release Metadata Workstation (DDEX / Spotify / Apple Music / DistroKid / PRO / ID3 / WAV INFO).
 * Organized into 4 clean sub-sections so every release field is effortless to fill and validate.
 */
export function AudioReleaseMetadataPanel({
  metadata,
  trackTitle,
  artistName,
  durationSec,
  bpm,
  keyLabel,
  hasAudio,
  loudnessNormalized,
  loudnessTargetLufs,
  hasLyrics,
  onChangeMetadata,
  onSyncTrackTitleArtist,
}: AudioReleaseMetadataPanelProps) {
  const [subSection, setSubSection] = useState<MetadataSubSectionId>('identity');
  const [copiedCue, setCopiedCue] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveMeta = useMemo<AudioReleaseMetadata>(
    () => ({
      ...createDefaultReleaseMetadata(),
      ...metadata,
      trackTitle: metadata.trackTitle || trackTitle,
      primaryArtist: metadata.primaryArtist || artistName,
    }),
    [metadata, trackTitle, artistName]
  );

  const isrcCheck = useMemo(() => validateIsrc(effectiveMeta.isrc), [effectiveMeta.isrc]);
  const upcCheck = useMemo(() => validateUpcEan(effectiveMeta.upcEan), [effectiveMeta.upcEan]);
  const readiness = useMemo(
    () =>
      evaluateReleaseReadiness(effectiveMeta, {
        hasAudio,
        loudnessNormalized,
        loudnessTargetLufs,
        hasLyrics,
      }),
    [effectiveMeta, hasAudio, loudnessNormalized, loudnessTargetLufs, hasLyrics]
  );

  const updateField = <K extends keyof AudioReleaseMetadata>(
    key: K,
    value: AudioReleaseMetadata[K]
  ) => {
    const next = { ...effectiveMeta, [key]: value };
    onChangeMetadata(next);
    if ((key === 'trackTitle' || key === 'primaryArtist') && onSyncTrackTitleArtist) {
      onSyncTrackTitleArtist(next.trackTitle, next.primaryArtist);
    }
  };

  const handleAutoFillFromSession = () => {
    const year = effectiveMeta.originalYear || String(new Date().getFullYear());
    const owner = effectiveMeta.recordLabel.trim() || effectiveMeta.primaryArtist.trim() || 'Independent Artist';
    const next: AudioReleaseMetadata = {
      ...effectiveMeta,
      trackTitle: effectiveMeta.trackTitle || trackTitle || 'Untitled Track',
      primaryArtist: effectiveMeta.primaryArtist || artistName || '',
      albumTitle: effectiveMeta.albumTitle || effectiveMeta.trackTitle || trackTitle || '',
      bpm: bpm > 0 ? Math.round(bpm) : effectiveMeta.bpm,
      musicalKey: keyLabel || effectiveMeta.musicalKey,
      pLine: effectiveMeta.pLine || `℗ ${year} ${owner}`,
      cLine: effectiveMeta.cLine || `© ${year} ${owner}`,
      isrc: effectiveMeta.isrc || generateDraftIsrc('US', 'TRG', Number(year) || undefined),
    };
    onChangeMetadata(next);
  };

  const handleUploadCoverArt = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        onChangeMetadata({
          ...effectiveMeta,
          coverArtDataUrl: dataUrl,
          coverArtName: file.name,
          coverArtWidth: img.naturalWidth,
          coverArtHeight: img.naturalHeight,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const safeSlug = (effectiveMeta.trackTitle || 'release')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'release';

  const inputCls =
    'w-full px-2.5 py-1.5 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)]/70 focus:outline-none focus:border-[var(--studio-accent)] transition-colors';
  const labelCls = 'block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1';

  return (
    <div data-testid="audio-release-metadata-panel" className="space-y-4">
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          handleUploadCoverArt(e.target.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

      {/* Top Summary & Export Action Bar */}
      <div className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
              Official Audio Release Metadata
            </h2>
          </div>
          <p className="text-xs text-[var(--studio-ink-muted)]">
            {readiness.readyCount}/{readiness.totalCount} release checks passed
            <span aria-hidden="true"> · </span>
            {readiness.isDistributionReady
              ? 'Ready for Spotify, Apple Music, DistroKid & WAV embedding'
              : 'Complete required fields below for official streaming distribution'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="metadata-autofill-btn"
            onClick={handleAutoFillFromSession}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11.5px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span>Auto-Fill Session</span>
          </button>

          <button
            type="button"
            data-testid="metadata-export-ddex-btn"
            onClick={() =>
              triggerFileDownload(
                buildDdexReleaseJson(effectiveMeta, durationSec),
                `${safeSlug}-ddex-release.json`,
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11.5px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            <span>DDEX JSON</span>
          </button>

          <button
            type="button"
            data-testid="metadata-export-csv-btn"
            onClick={() =>
              triggerFileDownload(
                buildReleaseMetadataCsv(effectiveMeta, durationSec),
                `${safeSlug}-catalog-metadata.csv`,
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11.5px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Catalog CSV</span>
          </button>

          <button
            type="button"
            data-testid="metadata-export-cuesheet-btn"
            onClick={() =>
              triggerFileDownload(
                buildReleaseCueSheetText(effectiveMeta, durationSec),
                `${safeSlug}-release-sheet.txt`,
                'text/plain;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-[11.5px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cue Sheet</span>
          </button>
        </div>
      </div>

      {/* Sub-Section Segmented Navigation Bar */}
      <div
        role="tablist"
        aria-label="Audio release metadata sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
      >
        {(
          [
            { id: 'identity', label: 'Core Identity', icon: Disc3 },
            { id: 'rights', label: 'ISRC, UPC & Rights', icon: ShieldCheck },
            { id: 'credits', label: 'Credits & Genre', icon: UserCheck },
            { id: 'artwork', label: 'Cover Art & Checklist', icon: CheckCircle2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`metadata-subtab-${tab.id}`}
              onClick={() => setSubSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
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
      </div>

      {/* 1. CORE IDENTITY */}
      {subSection === 'identity' && (
        <section
          data-testid="metadata-section-identity"
          className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="rel-track-title" className={labelCls}>
                Track Title *
              </label>
              <input
                id="rel-track-title"
                data-testid="metadata-track-title-input"
                type="text"
                value={effectiveMeta.trackTitle}
                onChange={(e) => updateField('trackTitle', e.target.value)}
                placeholder="Official song title"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-version-mix" className={labelCls}>
                Version / Mix
              </label>
              <select
                id="rel-version-mix"
                value={effectiveMeta.versionMix}
                onChange={(e) => updateField('versionMix', e.target.value as TrackVersionMixId)}
                className={inputCls}
              >
                {TRACK_VERSION_MIX_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rel-primary-artist" className={labelCls}>
                Primary Artist *
              </label>
              <input
                id="rel-primary-artist"
                data-testid="metadata-primary-artist-input"
                type="text"
                value={effectiveMeta.primaryArtist}
                onChange={(e) => updateField('primaryArtist', e.target.value)}
                placeholder="Main performing artist"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-featured-artists" className={labelCls}>
                Featured Artist(s)
              </label>
              <input
                id="rel-featured-artists"
                type="text"
                value={effectiveMeta.featuredArtists}
                onChange={(e) => updateField('featuredArtists', e.target.value)}
                placeholder="Comma-separated (e.g. Guest Vocalist)"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-album-title" className={labelCls}>
                Album / Release Title
              </label>
              <input
                id="rel-album-title"
                type="text"
                value={effectiveMeta.albumTitle}
                onChange={(e) => updateField('albumTitle', e.target.value)}
                placeholder="Single or Album name"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-type" className={labelCls}>
                Release Type
              </label>
              <select
                id="rel-type"
                value={effectiveMeta.releaseType}
                onChange={(e) => updateField('releaseType', e.target.value as ReleaseTypeId)}
                className={inputCls}
              >
                {RELEASE_TYPE_OPTIONS.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="rel-track-num" className={labelCls}>
                  Track #
                </label>
                <input
                  id="rel-track-num"
                  type="number"
                  min={1}
                  max={999}
                  value={effectiveMeta.trackNumber}
                  onChange={(e) => updateField('trackNumber', Math.max(1, Number(e.target.value) || 1))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="rel-total-tracks" className={labelCls}>
                  Total Tracks
                </label>
                <input
                  id="rel-total-tracks"
                  type="number"
                  min={1}
                  max={999}
                  value={effectiveMeta.totalTracks}
                  onChange={(e) => updateField('totalTracks', Math.max(1, Number(e.target.value) || 1))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="rel-disc-num" className={labelCls}>
                  Disc #
                </label>
                <input
                  id="rel-disc-num"
                  type="number"
                  min={1}
                  max={99}
                  value={effectiveMeta.discNumber}
                  onChange={(e) => updateField('discNumber', Math.max(1, Number(e.target.value) || 1))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="rel-total-discs" className={labelCls}>
                  Total Discs
                </label>
                <input
                  id="rel-total-discs"
                  type="number"
                  min={1}
                  max={99}
                  value={effectiveMeta.totalDiscs}
                  onChange={(e) => updateField('totalDiscs', Math.max(1, Number(e.target.value) || 1))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="rel-language" className={labelCls}>
                Lyrics / Metadata Language
              </label>
              <select
                id="rel-language"
                value={effectiveMeta.language}
                onChange={(e) => updateField('language', e.target.value)}
                className={inputCls}
              >
                {RELEASE_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rel-date" className={labelCls}>
                Official Release Date
              </label>
              <input
                id="rel-date"
                type="date"
                value={effectiveMeta.releaseDate}
                onChange={(e) => updateField('releaseDate', e.target.value)}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="rel-year" className={labelCls}>
                Original Release Year
              </label>
              <input
                id="rel-year"
                type="text"
                maxLength={4}
                value={effectiveMeta.originalYear}
                onChange={(e) => updateField('originalYear', e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="2026"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="rel-explicit" className={labelCls}>
                Parental Advisory
              </label>
              <select
                id="rel-explicit"
                value={effectiveMeta.explicitAdvisory}
                onChange={(e) => updateField('explicitAdvisory', e.target.value as ExplicitAdvisoryId)}
                className={inputCls}
              >
                <option value="not-explicit">Not Explicit</option>
                <option value="clean">Clean / Radio Edit</option>
                <option value="explicit">Explicit Content</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {/* 2. INDUSTRY CODES, RIGHTS & DISTRIBUTION */}
      {subSection === 'rights' && (
        <section
          data-testid="metadata-section-rights"
          className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* ISRC with Formatter + Generator */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="rel-isrc" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                  ISRC Recording Code (ISO 3901)
                </label>
                <button
                  type="button"
                  data-testid="metadata-generate-isrc-btn"
                  onClick={() => updateField('isrc', generateDraftIsrc('US', 'TRG'))}
                  className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--studio-accent-strong)] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>Generate Draft ISRC</span>
                </button>
              </div>
              <input
                id="rel-isrc"
                data-testid="metadata-isrc-input"
                type="text"
                value={effectiveMeta.isrc}
                onChange={(e) => updateField('isrc', formatIsrcCode(e.target.value))}
                placeholder="US-TRG-26-00001"
                className={`${inputCls} font-mono tracking-wide uppercase`}
              />
              <p
                data-testid="metadata-isrc-status"
                className={`mt-1 text-[10.5px] ${
                  isrcCheck.valid
                    ? 'text-emerald-400'
                    : isrcCheck.empty
                      ? 'text-[var(--studio-ink-muted)]'
                      : 'text-amber-400'
                }`}
              >
                {isrcCheck.message}
              </p>
            </div>

            {/* UPC / EAN with GS1 Checksum */}
            <div>
              <label htmlFor="rel-upc" className={labelCls}>
                UPC / EAN Release Barcode (12 or 13 digits)
              </label>
              <input
                id="rel-upc"
                data-testid="metadata-upc-input"
                type="text"
                value={effectiveMeta.upcEan}
                onChange={(e) => updateField('upcEan', e.target.value.replace(/\D/g, '').slice(0, 13))}
                placeholder="e.g. 036000291452"
                className={`${inputCls} font-mono tabular-nums`}
              />
              <p
                data-testid="metadata-upc-status"
                className={`mt-1 text-[10.5px] ${
                  upcCheck.valid
                    ? 'text-emerald-400'
                    : upcCheck.empty
                      ? 'text-[var(--studio-ink-muted)]'
                      : 'text-amber-400'
                }`}
              >
                {upcCheck.message}
              </p>
            </div>

            <div>
              <label htmlFor="rel-catalog" className={labelCls}>
                Catalog Number
              </label>
              <input
                id="rel-catalog"
                type="text"
                value={effectiveMeta.catalogNumber}
                onChange={(e) => updateField('catalogNumber', e.target.value)}
                placeholder="e.g. TRGVC-001"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="rel-label" className={labelCls}>
                Record Label / Imprint
              </label>
              <input
                id="rel-label"
                data-testid="metadata-label-input"
                type="text"
                value={effectiveMeta.recordLabel}
                onChange={(e) => updateField('recordLabel', e.target.value)}
                placeholder="e.g. TRGVC Records or Self-Released"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-pline" className={labelCls}>
                ℗ Phonographic Copyright (Master Recording)
              </label>
              <input
                id="rel-pline"
                data-testid="metadata-pline-input"
                type="text"
                value={effectiveMeta.pLine}
                onChange={(e) => updateField('pLine', e.target.value)}
                placeholder={`℗ ${new Date().getFullYear()} Record Label / Artist`}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-cline" className={labelCls}>
                © Composition Copyright (Publishing)
              </label>
              <input
                id="rel-cline"
                data-testid="metadata-cline-input"
                type="text"
                value={effectiveMeta.cLine}
                onChange={(e) => updateField('cLine', e.target.value)}
                placeholder={`© ${new Date().getFullYear()} Publisher / Songwriter`}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-publisher" className={labelCls}>
                Music Publisher
              </label>
              <input
                id="rel-publisher"
                type="text"
                value={effectiveMeta.publisher}
                onChange={(e) => updateField('publisher', e.target.value)}
                placeholder="Publishing entity or Self-Published"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-pro" className={labelCls}>
                PRO / Royalty Society
              </label>
              <select
                id="rel-pro"
                value={effectiveMeta.proAffiliation}
                onChange={(e) => updateField('proAffiliation', e.target.value)}
                className={inputCls}
              >
                {PRO_AFFILIATION_OPTIONS.map((pro) => (
                  <option key={pro} value={pro}>
                    {pro}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rel-distributor" className={labelCls}>
                Distributor / Aggregator
              </label>
              <input
                id="rel-distributor"
                type="text"
                value={effectiveMeta.distributor}
                onChange={(e) => updateField('distributor', e.target.value)}
                placeholder="DistroKid, TuneCore, CD Baby, AWAL, Orchard..."
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="rel-territory" className={labelCls}>
                  Territory Rights
                </label>
                <input
                  id="rel-territory"
                  type="text"
                  value={effectiveMeta.territory}
                  onChange={(e) => updateField('territory', e.target.value)}
                  placeholder="Worldwide"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="rel-license" className={labelCls}>
                  License Model
                </label>
                <select
                  id="rel-license"
                  value={effectiveMeta.licenseType}
                  onChange={(e) => updateField('licenseType', e.target.value as ReleaseLicenseTypeId)}
                  className={inputCls}
                >
                  <option value="All Rights Reserved">All Rights Reserved</option>
                  <option value="Sync Ready / Commercial License">Sync Ready</option>
                  <option value="CC BY 4.0">CC BY 4.0</option>
                  <option value="CC BY-NC 4.0">CC BY-NC 4.0</option>
                </select>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. CREDITS & GENRE */}
      {subSection === 'credits' && (
        <section
          data-testid="metadata-section-credits"
          className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="rel-genre" className={labelCls}>
                Primary Genre
              </label>
              <select
                id="rel-genre"
                value={effectiveMeta.primaryGenre}
                onChange={(e) => updateField('primaryGenre', e.target.value)}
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
              <label htmlFor="rel-subgenre" className={labelCls}>
                Subgenre
              </label>
              <input
                id="rel-subgenre"
                type="text"
                value={effectiveMeta.subgenre}
                onChange={(e) => updateField('subgenre', e.target.value)}
                placeholder="e.g. Melodic Techno, Darkwave"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-mood" className={labelCls}>
                Mood / Editorial Tags
              </label>
              <input
                id="rel-mood"
                type="text"
                value={effectiveMeta.mood}
                onChange={(e) => updateField('mood', e.target.value)}
                placeholder="Nocturnal, Driving, Uplifting..."
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-bpm" className={labelCls}>
                Tempo (BPM)
              </label>
              <input
                id="rel-bpm"
                type="number"
                min={30}
                max={300}
                value={effectiveMeta.bpm ?? (bpm > 0 ? Math.round(bpm) : '')}
                onChange={(e) =>
                  updateField('bpm', e.target.value ? Number(e.target.value) : null)
                }
                placeholder="120"
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="rel-key" className={labelCls}>
                Musical Key
              </label>
              <input
                id="rel-key"
                type="text"
                value={effectiveMeta.musicalKey || keyLabel || ''}
                onChange={(e) => updateField('musicalKey', e.target.value)}
                placeholder="e.g. A Minor, F# Major"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-studio" className={labelCls}>
                Recording / Mastering Studio
              </label>
              <input
                id="rel-studio"
                type="text"
                value={effectiveMeta.recordingStudio}
                onChange={(e) => updateField('recordingStudio', e.target.value)}
                placeholder="TRGVC Studio"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-composer" className={labelCls}>
                Composer(s) (Legal Name)
              </label>
              <input
                id="rel-composer"
                data-testid="metadata-composer-input"
                type="text"
                value={effectiveMeta.composer}
                onChange={(e) => updateField('composer', e.target.value)}
                placeholder="Full legal name(s)"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-lyricist" className={labelCls}>
                Lyricist(s)
              </label>
              <input
                id="rel-lyricist"
                type="text"
                value={effectiveMeta.lyricist}
                onChange={(e) => updateField('lyricist', e.target.value)}
                placeholder="Lyric writer(s)"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-producer" className={labelCls}>
                Producer(s)
              </label>
              <input
                id="rel-producer"
                type="text"
                value={effectiveMeta.producer}
                onChange={(e) => updateField('producer', e.target.value)}
                placeholder="Producer credit(s)"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-mix-eng" className={labelCls}>
                Mixing Engineer
              </label>
              <input
                id="rel-mix-eng"
                type="text"
                value={effectiveMeta.mixingEngineer}
                onChange={(e) => updateField('mixingEngineer', e.target.value)}
                placeholder="Mix engineer credit"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="rel-master-eng" className={labelCls}>
                Mastering Engineer
              </label>
              <input
                id="rel-master-eng"
                type="text"
                value={effectiveMeta.masteringEngineer}
                onChange={(e) => updateField('masteringEngineer', e.target.value)}
                placeholder="Mastering engineer credit"
                className={inputCls}
              />
            </div>

            <div className="md:col-span-2 xl:col-span-3">
              <label htmlFor="rel-notes" className={labelCls}>
                Distribution / Liner Notes
              </label>
              <textarea
                id="rel-notes"
                rows={2}
                value={effectiveMeta.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Optional editorial pitch notes, sample clearances, or mastering remarks..."
                className={`${inputCls} resize-none`}
              />
            </div>
          </div>
        </section>
      )}

      {/* 4. COVER ART & OFFICIAL RELEASE READINESS CHECKLIST */}
      {subSection === 'artwork' && (
        <div
          data-testid="metadata-section-artwork"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4"
        >
          {/* Official 3000x3000 Cover Artwork Slot */}
          <section className="xl:col-span-5 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                Official Cover Artwork
              </h3>
              <span className="text-[10.5px] font-mono text-[var(--studio-ink-muted)]">
                3000×3000 px · 1:1
              </span>
            </div>

            {effectiveMeta.coverArtDataUrl ? (
              <div className="space-y-3">
                <div className="aspect-square max-w-[240px] mx-auto rounded-[6px] overflow-hidden border border-[var(--studio-border-strong)] bg-black">
                  <img
                    src={effectiveMeta.coverArtDataUrl}
                    alt={effectiveMeta.coverArtName || 'Release cover art'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-center space-y-1">
                  <p className="text-xs font-medium text-[var(--studio-ink)] truncate">
                    {effectiveMeta.coverArtName}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                    {effectiveMeta.coverArtWidth} × {effectiveMeta.coverArtHeight} px
                    {effectiveMeta.coverArtWidth >= 3000 &&
                    Math.abs(effectiveMeta.coverArtWidth - effectiveMeta.coverArtHeight) <= 2
                      ? ' · Distribution Spec Met'
                      : ' · Below 3000×3000 Recommended'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replace Artwork</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeMetadata({
                        ...effectiveMeta,
                        coverArtDataUrl: null,
                        coverArtName: '',
                        coverArtWidth: 0,
                        coverArtHeight: 0,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[5px] text-xs text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-[6px] border border-dashed border-[var(--studio-border-strong)] p-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] flex items-center justify-center mx-auto text-[var(--studio-accent-strong)]">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[var(--studio-ink)]">
                    Attach Square Cover Art
                  </p>
                  <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
                    Spotify &amp; Apple Music require 1:1 RGB PNG/JPG, ideally 3000×3000 px with no store logos or URLs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload Cover Art</span>
                </button>
              </div>
            )}
          </section>

          {/* Live Official Distribution Readiness Checklist */}
          <section className="xl:col-span-7 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                  Distribution Readiness Checklist
                </h3>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      buildReleaseCueSheetText(effectiveMeta, durationSec)
                    );
                    setCopiedCue(true);
                    setTimeout(() => setCopiedCue(false), 1800);
                  } catch {
                    // ignore clipboard restrictions
                  }
                }}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-accent-strong)] hover:underline"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>{copiedCue ? 'Copied Cue Sheet' : 'Copy Release Sheet'}</span>
              </button>
            </div>

            <div className="divide-y divide-[var(--studio-border)]">
              {readiness.items.map((item) => (
                <div
                  key={item.id}
                  className="py-2 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {item.status === 'ready' ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : item.status === 'warning' ? (
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleDashed
                        className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="block font-medium text-[var(--studio-ink)]">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-[var(--studio-ink-muted)] truncate">
                        {item.detail}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[10.5px] font-medium shrink-0 ${
                      item.status === 'ready'
                        ? 'text-emerald-400'
                        : item.status === 'warning'
                          ? 'text-amber-400'
                          : 'text-[var(--studio-ink-muted)]'
                    }`}
                  >
                    {item.status === 'ready' ? 'Ready' : item.status === 'warning' ? 'Check' : 'Missing'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
