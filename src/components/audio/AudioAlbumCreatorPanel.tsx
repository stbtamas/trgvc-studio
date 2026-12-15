import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Disc3,
  Download,
  Eraser,
  FileSpreadsheet,
  FolderArchive,
  GripVertical,
  ImagePlus,
  Loader2,
  Music2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  ALBUM_AUDIO_FORMATS,
  applyAlbumMetadataToAll,
  autoNumberAlbumTracks,
  buildSanitizedTrackFilename,
  createTrackItemFromFile,
  DEFAULT_ALBUM_EXPORT_OPTIONS,
  DEFAULT_TRACK_AUDIO_EDIT,
  formatTimeMMSS,
  resolveTrackOutputFormat,
  sanitizeFilenameSegment,
  type AlbumAudioFormatId,
  type AlbumBatchExportOptions,
  type AlbumMetadata,
  type AlbumTrackItem,
} from '../../utils/albumBatchEngine';
import {
  ALL_ALBUM_CREDIT_FIELDS,
  assignSequentialAlbumIsrcs,
  auditTrackMetadataTags,
  buildBeforeAfterMetadataDiff,
  buildFullAlbumCatalogCsv,
  chunkItemsForProbe,
  cleanSongTitleFromFilename,
  copyTrackCreditsToAll,
  createDemoTrackWavWithDirtyTags,
  DEMO_ALBUM_TRACK_SPECS,
  extractEmbeddedTagsFromAudioBytes,
  reorderAlbumTrack,
  resetAllAlbumMetadata,
  scrubAndSyncAllAlbumTracks,
  sortAlbumTracks,
  valueLooksAiOrEncoderContaminated,
  type AlbumCreditField,
  type AlbumTrackSortMode,
  type RawFileTagEntry,
} from '../../utils/audioAlbumCreator';
import {
  formatIsrcCode,
  generateDraftIsrc,
  PRIMARY_GENRE_OPTIONS,
  validateIsrc,
} from '../../utils/audioReleaseMetadata';
import {
  applyTitleCaseToAlbumTracks,
  findAndReplaceInAlbumTitles,
  splitArtistAndTitleFromAlbumTracks,
} from '../../utils/studioEverySectionPro';
import {
  AUTO_TUNE_DISTRIBUTION_PROFILES,
  analyzeAudioBlobForAutoTune,
  analyzeAudioPcmForAutoTune,
  computeAutoTuneForTrack,
  getAutoTuneProfile,
  harmonizeAlbumAutoTuneResults,
  type AutoTuneProfileId,
  type AutoTuneTrackResult,
} from '../../utils/autoAudioTune';

type TrackEditorSubTab = 'tags' | 'scrub' | 'audio';

export interface AudioAlbumCreatorPanelProps {
  onSendTrackToMastering?: (file: File) => void;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates a clean 1:1 square studio cover art PNG in-browser for the demo album
 * so users can immediately preview cover embedding & EXIF stripping.
 */
function createDemoCoverArtFile(albumTitle: string, artistName: string): Promise<File | null> {
  return new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 1000;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      const grad = ctx.createLinearGradient(0, 0, 1000, 1000);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e293b');
      grad.addColorStop(1, '#090d16');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1000, 1000);

      // Subtle architectural vinyl ring geometry
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.28)';
      ctx.lineWidth = 3;
      for (let r = 130; r <= 390; r += 52) {
        ctx.beginPath();
        ctx.arc(500, 460, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(500, 460, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(500, 460, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(albumTitle || 'MIDNIGHT SESSIONS', 500, 895);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 28px sans-serif';
      ctx.fillText(artistName || 'STUDIO MASTER', 500, 945);

      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve(new File([blob], 'album-cover.png', { type: 'image/png' }));
      }, 'image/png');
    } catch {
      resolve(null);
    }
  });
}

const FILENAME_PATTERN_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '{track} - {artist} - {title}', label: '01 - Artist - Title' },
  { value: '{track} - {title}', label: '01 - Title' },
  { value: '{artist} - {title}', label: 'Artist - Title' },
  { value: '{album} - {track} - {title}', label: 'Album - 01 - Title' },
];

export function AudioAlbumCreatorPanel({
  onSendTrackToMastering,
}: AudioAlbumCreatorPanelProps) {
  const currentYear = String(new Date().getFullYear());

  const [albumMeta, setAlbumMeta] = useState<AlbumMetadata>({
    albumTitle: '',
    albumArtist: '',
    year: currentYear,
    genre: 'Electronic',
    publisher: '',
    copyright: '',
    discNumber: 1,
    discTotal: 1,
    comment: '',
    composer: '',
    producer: '',
    lyricist: '',
    coverArtName: null,
    coverArtUrl: null,
  });
  const [albumUpc, setAlbumUpc] = useState('');
  const [albumCatalogNo, setAlbumCatalogNo] = useState('');
  const [dragTrackIdx, setDragTrackIdx] = useState<number | null>(null);
  const [dragOverTrackIdx, setDragOverTrackIdx] = useState<number | null>(null);

  const [tracks, setTracks] = useState<AlbumTrackItem[]>([]);
  const [rawTagsByTrackId, setRawTagsByTrackId] = useState<Record<string, RawFileTagEntry[]>>({});
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<TrackEditorSubTab>('tags');

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [exportOptions, setExportOptions] = useState<AlbumBatchExportOptions>({
    ...DEFAULT_ALBUM_EXPORT_OPTIONS,
    mode: 'zip',
    audioFormat: 'mp3-320',
    embedCoverArt: true,
    includeM3u8: true,
    includeCueSheet: true,
    includeManifestJson: true,
    includeCatalogCsv: true,
    stripSourceJunkTags: true,
    stripEncoderAndChapters: true,
    stripCoverArtExif: true,
    filenamePattern: '{track} - {artist} - {title}',
  });
  const [stripFilenameAiSuffixes, setStripFilenameAiSuffixes] = useState(true);

  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatusMessage, setExportStatusMessage] = useState<{
    kind: 'ok' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const previewDspRef = useRef<{
    ctx: AudioContext;
    highPass: BiquadFilterNode;
    lowShelf: BiquadFilterNode;
    midPeak: BiquadFilterNode;
    highShelf: BiquadFilterNode;
    compressor: DynamicsCompressorNode;
    gain: GainNode;
  } | null>(null);
  const [showBatchTitleTools, setShowBatchTitleTools] = useState(false);
  const [batchFindText, setBatchFindText] = useState('');
  const [batchReplaceText, setBatchReplaceText] = useState('');

  // Auto Audio Tune state for 1-click DistroKid / Apple Music / Spotify / YouTube Music optimization
  const [autoTuneProfileId, setAutoTuneProfileId] = useState<AutoTuneProfileId>('distrokid-universal');
  const [autoSetLosslessFormat, setAutoSetLosslessFormat] = useState(true);
  const [isAutoTuning, setIsAutoTuning] = useState(false);
  const [autoTuneProgressText, setAutoTuneProgressText] = useState('');
  const [autoTuneByTrackId, setAutoTuneByTrackId] = useState<Record<string, AutoTuneTrackResult>>({});
  const [autoTuneSummary, setAutoTuneSummary] = useState<{
    count: number;
    avgBefore: number;
    avgAfter: number;
    profileId: AutoTuneProfileId;
  } | null>(null);
  const [auditionTunedMaster, setAuditionTunedMaster] = useState(true);

  useEffect(() => {
    const audioEl = audioPreviewRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
        audioEl.src = '';
      }
      if (previewDspRef.current) {
        void previewDspRef.current.ctx.close().catch(() => undefined);
        previewDspRef.current = null;
      }
    };
  }, []);

  const selectedIndex = useMemo(() => {
    if (!tracks.length) return -1;
    const idx = tracks.findIndex((t) => t.id === selectedTrackId);
    return idx >= 0 ? idx : 0;
  }, [tracks, selectedTrackId]);

  const activeTrack = selectedIndex >= 0 ? tracks[selectedIndex] : null;

  // Compute aggregate metadata audit stats across the entire album
  const albumAuditStats = useMemo(() => {
    let totalDetected = 0;
    let totalAiHistory = 0;
    let totalSoftware = 0;
    const byId: Record<string, ReturnType<typeof auditTrackMetadataTags>> = {};
    for (const track of tracks) {
      const summary = auditTrackMetadataTags(rawTagsByTrackId[track.id] ?? []);
      byId[track.id] = summary;
      totalDetected += summary.totalDetected;
      totalAiHistory += summary.aiHistoryCount;
      totalSoftware += summary.softwareCount;
    }
    return { totalDetected, totalAiHistory, totalSoftware, byId };
  }, [tracks, rawTagsByTrackId]);

  const totalDurationSec = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.selected ? t.durationSec : 0), 0),
    [tracks]
  );

  const selectedExportCount = useMemo(
    () => tracks.filter((t) => t.selected).length,
    [tracks]
  );

  const activeDiffRows = useMemo(() => {
    if (!activeTrack) return [];
    return buildBeforeAfterMetadataDiff(
      rawTagsByTrackId[activeTrack.id] ?? [],
      activeTrack.metadata,
      {
        lyricist: activeTrack.metadata.lyricist,
        producer: activeTrack.metadata.producer,
        featuredArtists: activeTrack.metadata.featuredArtists,
      },
      exportOptions.stripSourceJunkTags
    );
  }, [activeTrack, rawTagsByTrackId, exportOptions.stripSourceJunkTags]);

  const applyPreviewDspForTrack = useCallback(
    (track: AlbumTrackItem | null, useTuned: boolean) => {
      const dsp = previewDspRef.current;
      if (!dsp) return;
      const now = dsp.ctx.currentTime;
      const a = track?.audioEdit;
      if (!track || !a || !useTuned) {
        dsp.highPass.frequency.setTargetAtTime(10, now, 0.02);
        dsp.lowShelf.gain.setTargetAtTime(0, now, 0.02);
        dsp.midPeak.gain.setTargetAtTime(0, now, 0.02);
        dsp.highShelf.gain.setTargetAtTime(0, now, 0.02);
        dsp.compressor.threshold.setTargetAtTime(0, now, 0.02);
        dsp.compressor.ratio.setTargetAtTime(1, now, 0.02);
        dsp.gain.gain.setTargetAtTime(1, now, 0.02);
        return;
      }
      dsp.highPass.frequency.setTargetAtTime(Math.max(10, a.highPassHz || 10), now, 0.02);
      dsp.lowShelf.gain.setTargetAtTime(a.bassDb, now, 0.02);
      dsp.midPeak.gain.setTargetAtTime(a.midDb, now, 0.02);
      dsp.highShelf.gain.setTargetAtTime(a.trebleDb, now, 0.02);
      dsp.compressor.threshold.setTargetAtTime(a.compressor ? -16 : 0, now, 0.02);
      dsp.compressor.ratio.setTargetAtTime(a.compressor ? Math.max(1, a.compressorRatio) : 1, now, 0.02);
      const tunedRes = autoTuneByTrackId[track.id];
      const previewDb =
        a.gainDb + (tunedRes ? Math.max(-2.5, Math.min(3.0, tunedRes.loudnessDeltaDb * 0.3)) : 0);
      dsp.gain.gain.setTargetAtTime(Math.pow(10, previewDb / 20), now, 0.02);
    },
    [autoTuneByTrackId]
  );

  const ensurePreviewDspGraph = useCallback(() => {
    const el = audioPreviewRef.current;
    if (!el) return null;
    if (!previewDspRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const src = ctx.createMediaElementSource(el);
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.frequency.value = 10;

        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.value = 95;

        const midPeak = ctx.createBiquadFilter();
        midPeak.type = 'peaking';
        midPeak.frequency.value = 1200;
        midPeak.Q.value = 1.1;

        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 8200;

        const compressor = ctx.createDynamicsCompressor();
        compressor.attack.value = 0.012;
        compressor.release.value = 0.16;
        compressor.knee.value = 6;

        const gain = ctx.createGain();

        src.connect(highPass);
        highPass.connect(lowShelf);
        lowShelf.connect(midPeak);
        midPeak.connect(highShelf);
        highShelf.connect(compressor);
        compressor.connect(gain);
        gain.connect(ctx.destination);

        previewDspRef.current = {
          ctx,
          highPass,
          lowShelf,
          midPeak,
          highShelf,
          compressor,
          gain,
        };
      } catch {
        return null;
      }
    }
    if (previewDspRef.current.ctx.state === 'suspended') {
      void previewDspRef.current.ctx.resume().catch(() => undefined);
    }
    return previewDspRef.current;
  }, []);

  useEffect(() => {
    if (!playingTrackId) return;
    const playingTrack = tracks.find((t) => t.id === playingTrackId) ?? null;
    applyPreviewDspForTrack(playingTrack, auditionTunedMaster);
  }, [playingTrackId, tracks, auditionTunedMaster, applyPreviewDspForTrack]);

  const stopPreviewAudio = useCallback(() => {
    const el = audioPreviewRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setPlayingTrackId(null);
  }, []);

  const handleToggleAuditionTrack = useCallback(
    (track: AlbumTrackItem) => {
      const el = audioPreviewRef.current;
      if (!el || !track.objectUrl) return;
      if (playingTrackId === track.id) {
        el.pause();
        setPlayingTrackId(null);
        return;
      }
      ensurePreviewDspGraph();
      applyPreviewDspForTrack(track, auditionTunedMaster);
      el.src = track.objectUrl;
      el.currentTime = Math.max(0, track.trimStartSec || 0);
      el.play()
        .then(() => setPlayingTrackId(track.id))
        .catch(() => setPlayingTrackId(null));
    },
    [applyPreviewDspForTrack, auditionTunedMaster, ensurePreviewDspGraph, playingTrackId]
  );

  const importAudioFiles = useCallback(
    async (fileList: FileList | File[], overrides?: { albumTitle?: string; albumArtist?: string }) => {
      const rawFiles = Array.from(fileList).filter((f) => {
        const lower = f.name.toLowerCase();
        return (
          f.type.startsWith('audio/') ||
          /\.(mp3|wav|flac|m4a|ogg|aac|aiff|aif|opus|wma)$/i.test(lower)
        );
      });
      if (!rawFiles.length) {
        setExportStatusMessage({
          kind: 'error',
          text: 'Please choose audio files (MP3, WAV, FLAC, M4A, OGG, or AAC).',
        });
        return;
      }

      const effectiveAlbumMeta: AlbumMetadata = {
        ...albumMeta,
        albumTitle: overrides?.albumTitle ?? albumMeta.albumTitle,
        albumArtist: overrides?.albumArtist ?? albumMeta.albumArtist,
      };

      const startIndex = tracks.length;
      const newTotal = startIndex + rawFiles.length;

      const created: AlbumTrackItem[] = rawFiles.map((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        const item = createTrackItemFromFile(
          file,
          startIndex + idx,
          newTotal,
          effectiveAlbumMeta,
          objectUrl
        );
        const cleanedTitle = cleanSongTitleFromFilename(file.name, stripFilenameAiSuffixes);
        return {
          ...item,
          kind: 'audio',
          metadata: {
            ...item.metadata,
            title: cleanedTitle,
            artist: effectiveAlbumMeta.albumArtist,
            album: effectiveAlbumMeta.albumTitle,
            albumArtist: effectiveAlbumMeta.albumArtist,
            year: effectiveAlbumMeta.year,
            genre: effectiveAlbumMeta.genre,
            publisher: effectiveAlbumMeta.publisher,
            copyright: effectiveAlbumMeta.copyright,
            comment: effectiveAlbumMeta.comment,
            composer: effectiveAlbumMeta.composer || effectiveAlbumMeta.albumArtist,
            lyricist: effectiveAlbumMeta.lyricist || '',
            producer: effectiveAlbumMeta.producer || '',
            featuredArtists: '',
            language: 'English',
            upc: albumUpc,
            catalogNumber: albumCatalogNo,
            explicitAdvisory: 'not-explicit',
            bpm: null,
            musicalKey: '',
          },
          audioEdit: {
            ...DEFAULT_TRACK_AUDIO_EDIT,
            normalize: false,
          },
        };
      });

      const merged = autoNumberAlbumTracks([...tracks, ...created]);
      setTracks(merged);
      setSelectedTrackId((prev) => prev ?? created[0]?.id ?? null);

      // Step 1: Instant zero-upload client-side duration & local binary tag inspection for EVERY imported song
      // (ensures songs 3, 4, 5... immediately show true full length even before server probing finishes)
      const localTagMap: Record<string, RawFileTagEntry[]> = {};
      const localDurationMap: Record<string, number> = {};
      await Promise.all(
        created.map(async (item) => {
          if (item.objectUrl) {
            const localDur = await new Promise<number | null>((resolve) => {
              const audioEl = document.createElement('audio');
              audioEl.preload = 'metadata';
              const cleanup = () => {
                audioEl.onloadedmetadata = null;
                audioEl.onerror = null;
                audioEl.src = '';
              };
              const timer = window.setTimeout(() => {
                cleanup();
                resolve(null);
              }, 6000);
              audioEl.onloadedmetadata = () => {
                window.clearTimeout(timer);
                const d =
                  Number.isFinite(audioEl.duration) && audioEl.duration > 0.2
                    ? Number(audioEl.duration.toFixed(2))
                    : null;
                cleanup();
                resolve(d);
              };
              audioEl.onerror = () => {
                window.clearTimeout(timer);
                cleanup();
                resolve(null);
              };
              audioEl.src = item.objectUrl as string;
            });
            if (localDur && localDur > 0.2) {
              localDurationMap[item.id] = localDur;
            }
          }

          if (!item.file) return;
          try {
            const size = item.file.size;
            if (size <= 4 * 1024 * 1024) {
              const buf = new Uint8Array(await item.file.arrayBuffer());
              const found = extractEmbeddedTagsFromAudioBytes(buf);
              if (found.length) localTagMap[item.id] = found;
            } else {
              const headBuf = new Uint8Array(await item.file.slice(0, 256 * 1024).arrayBuffer());
              const foundHead = extractEmbeddedTagsFromAudioBytes(headBuf);
              if (foundHead.length) {
                localTagMap[item.id] = foundHead;
              }
            }
          } catch {
            // continue to server ffprobe
          }
        })
      );

      if (Object.keys(localDurationMap).length > 0) {
        setTracks((prev) =>
          prev.map((track) => {
            const d = localDurationMap[track.id];
            if (!d) return track;
            return { ...track, durationSec: d, trimStartSec: 0, trimEndSec: d };
          })
        );
      }

      if (Object.keys(localTagMap).length > 0) {
        setRawTagsByTrackId((prev) => ({ ...prev, ...localTagMap }));
      }

      // Step 2: Chunked server-side ffprobe across ALL songs (never stops after first 2 large WAV/FLAC files)
      setIsProbing(true);
      try {
        const probeChunks = chunkItemsForProbe(
          created.filter((item) => Boolean(item.file)),
          60 * 1024 * 1024,
          6
        );
        for (const chunk of probeChunks) {
          const probeForm = new FormData();
          const chunkIds: string[] = [];
          for (const item of chunk) {
            if (!item.file) continue;
            probeForm.append('files', item.file, item.file.name);
            chunkIds.push(item.id);
          }
          if (!chunkIds.length) continue;

          const resp = await fetch('/api/album-batch/probe', {
            method: 'POST',
            body: probeForm,
          });
          if (!resp.ok) continue;

          const payload = (await resp.json()) as {
            files?: Array<{
              durationSec?: number;
              codec?: string;
              rawTags?: RawFileTagEntry[];
            }>;
          };
          const probedList = payload.files ?? [];
          const serverRawTags: Record<string, RawFileTagEntry[]> = {};

          setTracks((prev) =>
            prev.map((track) => {
              const pIdx = chunkIds.indexOf(track.id);
              if (pIdx < 0) return track;
              const info = probedList[pIdx];
              if (!info) return track;
              if (info.rawTags && info.rawTags.length > 0) {
                serverRawTags[track.id] = info.rawTags;
              }
              const dur = info.durationSec && info.durationSec > 0.2 ? info.durationSec : track.durationSec;
              return {
                ...track,
                durationSec: dur,
                trimStartSec: 0,
                trimEndSec: dur,
                codec: info.codec || track.codec,
              };
            })
          );

          if (Object.keys(serverRawTags).length > 0) {
            setRawTagsByTrackId((prev) => ({ ...prev, ...serverRawTags }));
          }
        }
      } catch {
        // local duration & tag inspection still holds
      } finally {
        setIsProbing(false);
      }

      setExportStatusMessage({
        kind: 'info',
        text: `Imported ${rawFiles.length} song${rawFiles.length > 1 ? 's' : ''} at full length. Existing metadata & AI history tags inspected — ready to order, edit, and clean.`,
      });
    },
    [albumMeta, albumUpc, albumCatalogNo, stripFilenameAiSuffixes, tracks]
  );

  const handleLoadDemoAlbum = useCallback(async () => {
    stopPreviewAudio();
    const demoTitle = 'Midnight Sessions';
    const demoArtist = 'Elena Vance';
    const nextAlbumMeta: AlbumMetadata = {
      albumTitle: demoTitle,
      albumArtist: demoArtist,
      year: currentYear,
      genre: 'Electronic',
      publisher: 'Horizon Independent',
      copyright: `© ${currentYear} ${demoArtist}`,
      discNumber: 1,
      discTotal: 1,
      comment: '',
      composer: demoArtist,
      producer: demoArtist,
      lyricist: demoArtist,
      coverArtName: null,
      coverArtUrl: null,
    };

    const generatedCover = await createDemoCoverArtFile(demoTitle, demoArtist);
    if (generatedCover) {
      setCoverFile(generatedCover);
      nextAlbumMeta.coverArtName = generatedCover.name;
      nextAlbumMeta.coverArtUrl = URL.createObjectURL(generatedCover);
    }

    setAlbumMeta(nextAlbumMeta);
    setTracks([]);
    setRawTagsByTrackId({});
    setSelectedTrackId(null);

    const demoFiles = DEMO_ALBUM_TRACK_SPECS.map((spec) => {
      const bytes = createDemoTrackWavWithDirtyTags(spec, 22050);
      return new File([bytes.buffer as ArrayBuffer], spec.filename, { type: 'audio/wav' });
    });

    // Build tracks freshly with clean titles & accurate durations
    const created: AlbumTrackItem[] = demoFiles.map((file, idx) => {
      const spec = DEMO_ALBUM_TRACK_SPECS[idx];
      const objectUrl = URL.createObjectURL(file);
      const item = createTrackItemFromFile(file, idx, demoFiles.length, nextAlbumMeta, objectUrl);
      return {
        ...item,
        kind: 'audio',
        durationSec: spec.durationSec,
        trimStartSec: 0,
        trimEndSec: spec.durationSec,
        codec: 'pcm_s16le',
        metadata: {
          ...item.metadata,
          title: spec.cleanTitle,
          artist: demoArtist,
          album: demoTitle,
          albumArtist: demoArtist,
          year: currentYear,
          genre: 'Electronic',
          composer: demoArtist,
          producer: demoArtist,
          publisher: 'Horizon Independent',
          copyright: `© ${currentYear} ${demoArtist}`,
          comment: '',
          bpm: spec.bpm,
          musicalKey: spec.musicalKey,
          isrc: generateDraftIsrc('US', 'TRG', Number(currentYear), idx + 1),
          language: 'English',
          explicitAdvisory: 'not-explicit',
        },
        audioEdit: {
          ...DEFAULT_TRACK_AUDIO_EDIT,
          normalize: false,
        },
      };
    });

    const localTags: Record<string, RawFileTagEntry[]> = {};
    for (let i = 0; i < created.length; i += 1) {
      const bytes = new Uint8Array(await demoFiles[i].arrayBuffer());
      localTags[created[i].id] = extractEmbeddedTagsFromAudioBytes(bytes);
    }

    setTracks(autoNumberAlbumTracks(created));
    setRawTagsByTrackId(localTags);
    setSelectedTrackId(created[0]?.id ?? null);
    setExportStatusMessage({
      kind: 'info',
      text: 'Loaded 4 demo songs containing simulated AI & encoder metadata history. Inspect Scrub & Audit or click Clean & Export Full Album.',
    });
  }, [currentYear, stopPreviewAudio]);

  const handleUploadCover = useCallback((file: File | undefined) => {
    if (!file) return;
    setCoverFile(file);
    setAlbumMeta((prev) => ({
      ...prev,
      coverArtName: file.name,
      coverArtUrl: URL.createObjectURL(file),
    }));
  }, []);

  const updateSelectedTrack = useCallback(
    (updater: (track: AlbumTrackItem) => AlbumTrackItem) => {
      if (!activeTrack) return;
      setTracks((prev) => prev.map((t) => (t.id === activeTrack.id ? updater(t) : t)));
    },
    [activeTrack]
  );

  const handleMoveTrack = useCallback((idx: number, delta: -1 | 1) => {
    setTracks((prev) => reorderAlbumTrack(prev, idx, idx + delta));
  }, []);

  const handleReorderTrackToPosition = useCallback((fromIdx: number, toIdx: number) => {
    setTracks((prev) => reorderAlbumTrack(prev, fromIdx, toIdx));
  }, []);

  const handleSortTracks = useCallback((mode: AlbumTrackSortMode) => {
    setTracks((prev) => sortAlbumTracks(prev, mode));
    const labels: Record<AlbumTrackSortMode, string> = {
      'title-asc': 'Title (A → Z)',
      'title-desc': 'Title (Z → A)',
      'duration-asc': 'Duration (Shortest First)',
      'duration-desc': 'Duration (Longest First)',
      'filename-asc': 'Original Filename',
      reverse: 'Reversed Order',
    };
    setExportStatusMessage({
      kind: 'info',
      text: `Reordered album tracks by ${labels[mode]} and updated track numbers.`,
    });
  }, []);

  const handleRemoveTrack = useCallback(
    (id: string) => {
      if (playingTrackId === id) stopPreviewAudio();
      setTracks((prev) => {
        const next = autoNumberAlbumTracks(prev.filter((t) => t.id !== id));
        if (selectedTrackId === id) {
          setSelectedTrackId(next[0]?.id ?? null);
        }
        return next;
      });
      setRawTagsByTrackId((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    },
    [playingTrackId, selectedTrackId, stopPreviewAudio]
  );

  const handleApplyAlbumInfoToAll = useCallback(() => {
    setTracks((prev) =>
      applyAlbumMetadataToAll(prev, albumMeta, { autoNumber: true, overwriteArtist: true }).map(
        (item) => ({
          ...item,
          metadata: {
            ...item.metadata,
            upc: albumUpc,
            catalogNumber: albumCatalogNo,
          },
        })
      )
    );
    setExportStatusMessage({
      kind: 'ok',
      text: `Applied album metadata & credits (${albumMeta.albumTitle || 'Album'} · ${albumMeta.albumArtist || 'Artist'}) to all ${tracks.length} songs.`,
    });
  }, [albumCatalogNo, albumMeta, albumUpc, tracks.length]);

  const handleCopyCreditsToAllSongs = useCallback(
    (fields: readonly AlbumCreditField[] = ALL_ALBUM_CREDIT_FIELDS) => {
      if (!activeTrack) return;
      const source = {
        artist: activeTrack.metadata.artist,
        composer: activeTrack.metadata.composer,
        producer: activeTrack.metadata.producer || '',
        lyricist: activeTrack.metadata.lyricist || '',
      };
      setTracks((prev) => copyTrackCreditsToAll(prev, source, fields));
      setAlbumMeta((prev) => ({
        ...prev,
        ...(fields.includes('artist') && source.artist.trim() ? { albumArtist: source.artist.trim() } : {}),
        ...(fields.includes('composer') ? { composer: source.composer.trim() } : {}),
        ...(fields.includes('producer') ? { producer: source.producer.trim() } : {}),
        ...(fields.includes('lyricist') ? { lyricist: source.lyricist.trim() } : {}),
      }));
      const fieldNames: Record<AlbumCreditField, string> = {
        artist: 'Artist',
        composer: 'Composer',
        producer: 'Producer',
        lyricist: 'Lyricist',
      };
      const summary =
        fields.length === ALL_ALBUM_CREDIT_FIELDS.length
          ? 'Artist, Composer, Producer & Lyricist'
          : fields.map((f) => fieldNames[f]).join(', ');
      setExportStatusMessage({
        kind: 'ok',
        text: `Copied ${summary} from "${activeTrack.metadata.title || activeTrack.filename}" to all ${tracks.length} songs.`,
      });
    },
    [activeTrack, tracks.length]
  );

  const handleCleanAllExistingMetadata = useCallback(() => {
    const cleanedAlbumMeta: AlbumMetadata = {
      ...albumMeta,
      comment: valueLooksAiOrEncoderContaminated(albumMeta.comment) ? '' : albumMeta.comment,
      composer: valueLooksAiOrEncoderContaminated(albumMeta.composer) ? '' : albumMeta.composer,
      producer: valueLooksAiOrEncoderContaminated(albumMeta.producer) ? '' : albumMeta.producer,
      lyricist: valueLooksAiOrEncoderContaminated(albumMeta.lyricist) ? '' : albumMeta.lyricist,
    };
    setAlbumMeta(cleanedAlbumMeta);
    setExportOptions((prev) => ({
      ...prev,
      stripSourceJunkTags: true,
      stripEncoderAndChapters: true,
      stripCoverArtExif: true,
    }));
    setStripFilenameAiSuffixes(true);
    setTracks((prev) =>
      scrubAndSyncAllAlbumTracks(prev, cleanedAlbumMeta, true).map((item) => ({
        ...item,
        metadata: {
          ...item.metadata,
          upc: albumUpc,
          catalogNumber: albumCatalogNo,
        },
      }))
    );
    setExportStatusMessage({
      kind: 'ok',
      text: `Deep AI Metadata Scrub armed for all ${tracks.length} songs — 100% of old file tags, AI generator/prompt history, and encoder stamps will be wiped on export.`,
    });
  }, [albumCatalogNo, albumMeta, albumUpc, tracks.length]);

  const handleResetAllMetadata = useCallback(() => {
    setAlbumMeta((prev) => ({
      ...prev,
      albumTitle: '',
      albumArtist: '',
      year: '',
      genre: '',
      publisher: '',
      copyright: '',
      discNumber: 1,
      discTotal: 1,
      comment: '',
      composer: '',
      producer: '',
      lyricist: '',
    }));
    setAlbumUpc('');
    setAlbumCatalogNo('');
    setExportOptions((prev) => ({
      ...prev,
      stripSourceJunkTags: true,
      stripEncoderAndChapters: true,
      stripCoverArtExif: true,
    }));
    setStripFilenameAiSuffixes(true);
    setTracks((prev) => resetAllAlbumMetadata(prev, true));
    setExportStatusMessage({
      kind: 'ok',
      text: `Reset all album & song metadata and armed 100% Deep AI Wipe — zero AI generator history, prompts, encoder stamps, or legacy tags will remain on export.`,
    });
  }, []);

  const handleGenerateAllIsrcs = useCallback(() => {
    const yr = Number(albumMeta.year) || new Date().getFullYear();
    setTracks((prev) => assignSequentialAlbumIsrcs(prev, 'US', 'TRG', yr, 1));
    setExportStatusMessage({
      kind: 'ok',
      text: `Assigned sequential ISO 3901 draft ISRCs across all ${tracks.length} songs.`,
    });
  }, [albumMeta.year, tracks.length]);

  const handleApplyAudioSettingsToAll = useCallback(() => {
    if (!activeTrack) return;
    setTracks((prev) =>
      prev.map((t) => ({
        ...t,
        audioEdit: { ...activeTrack.audioEdit },
      }))
    );
    setExportStatusMessage({
      kind: 'ok',
      text: 'Applied audio loudness, fade, and sample-rate settings to all songs in the album.',
    });
  }, [activeTrack]);

  const handleAutoTuneAllSongs = useCallback(async () => {
    if (!tracks.length || isAutoTuning) return;
    const profile = getAutoTuneProfile(autoTuneProfileId);
    setIsAutoTuning(true);
    setAutoTuneProgressText(`Analyzing 0 / ${tracks.length} songs...`);

    try {
      const rawResults: Record<string, AutoTuneTrackResult> = {};
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        setAutoTuneProgressText(
          `Analyzing ${i + 1} / ${tracks.length}: ${track.metadata.title || track.filename}`
        );
        let analysis;
        if (track.file) {
          try {
            analysis = await analyzeAudioBlobForAutoTune(track.file);
          } catch {
            analysis = analyzeAudioPcmForAutoTune(new Float32Array(0), profile.sampleRateHz);
          }
        } else {
          analysis = analyzeAudioPcmForAutoTune(new Float32Array(0), profile.sampleRateHz);
        }
        rawResults[track.id] = computeAutoTuneForTrack(analysis, autoTuneProfileId, {
          fadeInSec: track.audioEdit.fadeInSec,
          fadeOutSec: track.audioEdit.fadeOutSec,
          speed: track.audioEdit.speed,
        });
      }

      const harmonized = harmonizeAlbumAutoTuneResults(tracks, rawResults, autoTuneProfileId);
      setTracks(harmonized.tracks);
      setAutoTuneByTrackId(harmonized.resultsByTrackId);
      setAutoTuneSummary({
        count: tracks.length,
        avgBefore: harmonized.avgScoreBefore,
        avgAfter: harmonized.avgScoreAfter,
        profileId: autoTuneProfileId,
      });
      setAuditionTunedMaster(true);

      if (autoSetLosslessFormat) {
        setExportOptions((prev) => ({
          ...prev,
          audioFormat: profile.recommendedAudioFormat,
        }));
      }

      setExportStatusMessage({
        kind: 'ok',
        text: `Auto-Tuned all ${tracks.length} song${tracks.length === 1 ? '' : 's'} for ${profile.name} (${profile.targetLufs.toFixed(1)} LUFS · ${profile.truePeakDbtp.toFixed(1)} dBTP · ${profile.sampleRateHz / 1000} kHz / ${profile.bitDepth}-bit). Album Readiness: ${harmonized.avgScoreBefore} → ${harmonized.avgScoreAfter}/100.`,
      });
    } finally {
      setIsAutoTuning(false);
      setAutoTuneProgressText('');
    }
  }, [autoSetLosslessFormat, autoTuneProfileId, isAutoTuning, tracks]);

  const handleAutoTuneSingleTrack = useCallback(
    async (track: AlbumTrackItem) => {
      if (isAutoTuning) return;
      const profile = getAutoTuneProfile(autoTuneProfileId);
      setIsAutoTuning(true);
      setAutoTuneProgressText(`Fine-tuning ${track.metadata.title || track.filename}...`);
      try {
        let analysis;
        if (track.file) {
          try {
            analysis = await analyzeAudioBlobForAutoTune(track.file);
          } catch {
            analysis = analyzeAudioPcmForAutoTune(new Float32Array(0), profile.sampleRateHz);
          }
        } else {
          analysis = analyzeAudioPcmForAutoTune(new Float32Array(0), profile.sampleRateHz);
        }
        const tuned = computeAutoTuneForTrack(analysis, autoTuneProfileId, {
          fadeInSec: track.audioEdit.fadeInSec,
          fadeOutSec: track.audioEdit.fadeOutSec,
          speed: track.audioEdit.speed,
        });
        setTracks((prev) =>
          prev.map((t) => (t.id === track.id ? { ...t, audioEdit: tuned.trackAudioEdit } : t))
        );
        setAutoTuneByTrackId((prev) => ({ ...prev, [track.id]: tuned }));
        setAuditionTunedMaster(true);
        setExportStatusMessage({
          kind: 'ok',
          text: `Auto-Tuned "${track.metadata.title || track.filename}" (${tuned.scoreBefore} → ${tuned.scoreAfter}/100) for ${profile.shortLabel}.`,
        });
      } finally {
        setIsAutoTuning(false);
        setAutoTuneProgressText('');
      }
    },
    [autoTuneProfileId, isAutoTuning]
  );

  const handleResetAllAutoTune = useCallback(() => {
    setTracks((prev) =>
      prev.map((t) => ({
        ...t,
        audioEdit: { ...DEFAULT_TRACK_AUDIO_EDIT, normalize: false },
      }))
    );
    setAutoTuneByTrackId({});
    setAutoTuneSummary(null);
    setExportStatusMessage({
      kind: 'info',
      text: 'Reset audio mastering fine-tune settings across all album songs.',
    });
  }, []);

  const handleExportFullAlbum = useCallback(async () => {
    const selected = tracks.filter((t) => t.selected && t.file);
    if (!selected.length) {
      setExportStatusMessage({
        kind: 'error',
        text: 'Select at least one song to export your album.',
      });
      return;
    }

    setIsExporting(true);
    setExportStatusMessage({
      kind: 'info',
      text: `Cleaning existing metadata & encoding ${selected.length} song${selected.length > 1 ? 's' : ''}...`,
    });

    try {
      const preparedItems = selected.map((item, idx) => ({
        ...item,
        metadata: {
          ...item.metadata,
          trackNumber: idx + 1,
          trackTotal: selected.length,
          album: item.metadata.album || albumMeta.albumTitle,
          albumArtist: item.metadata.albumArtist || albumMeta.albumArtist,
          artist: item.metadata.artist || albumMeta.albumArtist,
          composer: item.metadata.composer || albumMeta.composer || '',
          producer: item.metadata.producer || albumMeta.producer || '',
          lyricist: item.metadata.lyricist || albumMeta.lyricist || '',
          year: item.metadata.year || albumMeta.year,
          genre: item.metadata.genre || albumMeta.genre,
          publisher: item.metadata.publisher || albumMeta.publisher,
          copyright: item.metadata.copyright || albumMeta.copyright,
          upc: item.metadata.upc || albumUpc,
          catalogNumber: item.metadata.catalogNumber || albumCatalogNo,
        },
      }));

      if (exportOptions.mode === 'zip') {
        const form = new FormData();
        for (const item of preparedItems) {
          if (item.file) form.append('files', item.file, item.file.name);
        }
        if (coverFile && exportOptions.embedCoverArt) {
          form.append('cover', coverFile, coverFile.name);
        }
        form.append(
          'manifest',
          JSON.stringify({
            mode: 'zip',
            albumMeta,
            exportOptions,
            items: preparedItems.map(({ file: _f, objectUrl: _u, ...rest }) => rest),
          })
        );

        const resp = await fetch('/api/album-batch/export', {
          method: 'POST',
          body: form,
        });
        if (!resp.ok) {
          const errJson = await resp.json().catch(() => ({}));
          throw new Error(errJson.error || `Album export failed (HTTP ${resp.status})`);
        }

        const blob = await resp.blob();
        const zipName = `${sanitizeFilenameSegment(albumMeta.albumTitle || 'Clean_Album', 'Clean_Album')}.zip`;
        triggerBlobDownload(blob, zipName);

        setTracks((prev) =>
          prev.map((t) => (t.selected ? { ...t, exportStatus: 'done' } : t))
        );
        setExportStatusMessage({
          kind: 'ok',
          text: `Exported "${zipName}" (${preparedItems.length} cleaned songs${
            exportOptions.stripSourceJunkTags ? ' · 100% of original & AI metadata wiped' : ''
          }).`,
        });
      } else {
        // Individual cleaned song downloads
        let completed = 0;
        for (const item of preparedItems) {
          if (!item.file) continue;
          const form = new FormData();
          form.append('files', item.file, item.file.name);
          if (coverFile && exportOptions.embedCoverArt) {
            form.append('cover', coverFile, coverFile.name);
          }
          form.append(
            'manifest',
            JSON.stringify({
              mode: 'single',
              albumMeta,
              exportOptions,
              items: [(() => {
                const { file: _f, objectUrl: _u, ...rest } = item;
                return rest;
              })()],
            })
          );

          const resp = await fetch('/api/album-batch/export', {
            method: 'POST',
            body: form,
          });
          if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            throw new Error(errJson.error || `Failed exporting ${item.metadata.title}`);
          }
          const blob = await resp.blob();
          const spec = resolveTrackOutputFormat(item, exportOptions);
          const outName = buildSanitizedTrackFilename(item, exportOptions.filenamePattern, spec.ext);
          triggerBlobDownload(blob, outName);
          completed += 1;
          setTracks((prev) =>
            prev.map((t) => (t.id === item.id ? { ...t, exportStatus: 'done' } : t))
          );
          setExportStatusMessage({
            kind: 'info',
            text: `Exported ${completed} of ${preparedItems.length} cleaned songs...`,
          });
        }
        setExportStatusMessage({
          kind: 'ok',
          text: `Downloaded all ${completed} cleaned & tagged album songs individually.`,
        });
      }
    } catch (err) {
      setExportStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Album export failed.',
      });
    } finally {
      setIsExporting(false);
    }
  }, [albumCatalogNo, albumMeta, albumUpc, coverFile, exportOptions, tracks]);

  const handleDownloadCsvOnly = useCallback(() => {
    if (!tracks.length) return;
    const csv = buildFullAlbumCatalogCsv(albumMeta, tracks);
    const filename = `${sanitizeFilenameSegment(albumMeta.albumTitle || 'album', 'album')}-catalog.csv`;
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
  }, [albumMeta, tracks]);

  const inputCls =
    'w-full px-2.5 py-1.5 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)]/70 focus:outline-none focus:border-[var(--studio-accent)] transition-colors';
  const labelCls = 'block text-[11px] font-medium text-[var(--studio-ink-secondary)] mb-1';

  const activeAudit = activeTrack ? albumAuditStats.byId[activeTrack.id] : null;
  const activeIsrcCheck = activeTrack ? validateIsrc(activeTrack.metadata.isrc) : null;

  return (
    <div
      data-testid="audio-album-creator-panel"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void importAudioFiles(e.dataTransfer.files);
        }
      }}
      className="space-y-4"
    >
      <audio
        ref={audioPreviewRef}
        onEnded={() => setPlayingTrackId(null)}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void importAudioFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          handleUploadCover(e.target.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

      {/* EMPTY STATE */}
      {tracks.length === 0 ? (
        <section
          data-testid="album-creator-empty-state"
          className={`rounded-[8px] border border-dashed p-8 sm:p-10 text-center space-y-4 transition-colors ${
            isDragging
              ? 'border-[var(--studio-accent)] bg-[var(--studio-accent)]/10'
              : 'border-[var(--studio-border-strong)] bg-[var(--studio-bg)]'
          }`}
        >
          <div className="w-12 h-12 rounded-[8px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center mx-auto text-[var(--studio-accent-strong)]">
            <Disc3 className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className="text-base font-semibold text-[var(--studio-ink)]">
              Create a Clean, Tagged Full Album
            </h2>
            <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
              Import every song of your album at once (MP3, WAV, FLAC, M4A, OGG). We inspect and completely scrub existing file metadata, encoder stamps, and AI generation history, then embed only your finalized album tags and cover art before exporting the full release.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="album-creator-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import Album Songs</span>
            </button>

            <button
              type="button"
              data-testid="album-creator-load-demo-btn"
              onClick={() => void handleLoadDemoAlbum()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Music2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Load Demo Album (4 Tracks)</span>
            </button>
          </div>

          <p className="text-[11px] text-[var(--studio-ink-muted)] pt-1">
            Deep Scrub ON by default · Removes ID3, RIFF INFO, Vorbis, chapters, AI prompt history &amp; cover EXIF
          </p>
        </section>
      ) : (
        <>
          {/* SECTION 1: ALBUM METADATA & COVER ART HEADER */}
          <section
            data-testid="album-creator-header"
            className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-4"
          >
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Square Album Cover Art Slot */}
              <div className="shrink-0 flex flex-row lg:flex-col items-center gap-3 lg:w-32">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  aria-label="Upload or replace album cover artwork"
                  className="w-24 h-24 lg:w-32 lg:h-32 rounded-[6px] overflow-hidden border border-[var(--studio-border-strong)] bg-[var(--studio-panel)] flex flex-col items-center justify-center text-[var(--studio-ink-muted)] hover:border-[var(--studio-accent)] transition-colors shrink-0 relative group"
                >
                  {albumMeta.coverArtUrl ? (
                    <img
                      src={albumMeta.coverArtUrl}
                      alt={albumMeta.coverArtName || 'Album cover artwork'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 p-2 text-center">
                      <ImagePlus className="w-5 h-5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span className="text-[10.5px] font-medium text-[var(--studio-ink-secondary)]">
                        Album Cover
                      </span>
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">1:1 JPG/PNG</span>
                    </div>
                  )}
                </button>
                <div className="flex flex-col lg:items-center gap-1 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="text-[var(--studio-accent-strong)] hover:underline text-left lg:text-center"
                  >
                    {albumMeta.coverArtUrl ? 'Replace Cover' : 'Add Cover Art'}
                  </button>
                  {albumMeta.coverArtUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setCoverFile(null);
                        setAlbumMeta((prev) => ({
                          ...prev,
                          coverArtName: null,
                          coverArtUrl: null,
                        }));
                      }}
                      className="text-[var(--studio-ink-muted)] hover:text-red-400 text-left lg:text-center"
                    >
                      Remove Cover
                    </button>
                  )}
                  <span className="text-[var(--studio-ink-muted)]">EXIF auto-cleaned</span>
                </div>
              </div>

              {/* Shared Album-Wide Metadata Form */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                      Album Release Metadata
                    </h2>
                    <p className="text-[11px] text-[var(--studio-ink-muted)] font-mono tabular-nums">
                      {tracks.length} {tracks.length === 1 ? 'song' : 'songs'} · {formatTimeMMSS(totalDurationSec)} total ·{' '}
                      {albumAuditStats.totalDetected > 0
                        ? `${albumAuditStats.totalDetected} source tags detected (${albumAuditStats.totalAiHistory} AI history flagged)`
                        : 'No hidden tags detected'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="album-creator-add-more-btn"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Add Songs</span>
                    </button>
                    <button
                      type="button"
                      data-testid="album-creator-apply-all-btn"
                      onClick={handleApplyAlbumInfoToAll}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Apply to All Songs</span>
                    </button>
                    <button
                      type="button"
                      data-testid="album-creator-clean-all-btn"
                      onClick={handleCleanAllExistingMetadata}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 transition-colors whitespace-nowrap"
                    >
                      <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Clean All Existing Metadata</span>
                    </button>
                    <button
                      type="button"
                      data-testid="album-creator-reset-metadata-btn"
                      onClick={handleResetAllMetadata}
                      title="Wipe all album & song metadata fields and strip 100% of AI generator/encoder tags"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-red-500/15 border border-[var(--studio-border)] hover:border-red-500/40 text-[var(--studio-ink-secondary)] hover:text-red-300 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset All Metadata</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="album-title-input" className={labelCls}>
                      Album Title
                    </label>
                    <input
                      id="album-title-input"
                      data-testid="album-title-input"
                      type="text"
                      value={albumMeta.albumTitle}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, albumTitle: e.target.value }))
                      }
                      placeholder="e.g. Midnight Sessions"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-artist-input" className={labelCls}>
                      Album Artist
                    </label>
                    <input
                      id="album-artist-input"
                      data-testid="album-artist-input"
                      type="text"
                      value={albumMeta.albumArtist}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, albumArtist: e.target.value }))
                      }
                      placeholder="Your artist or band name"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-genre-input" className={labelCls}>
                      Genre
                    </label>
                    <select
                      id="album-genre-input"
                      data-testid="album-genre-input"
                      value={albumMeta.genre}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, genre: e.target.value }))
                      }
                      className={inputCls}
                    >
                      <option value="">None (Blank)</option>
                      {PRIMARY_GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="album-year-input" className={labelCls}>
                        Year
                      </label>
                      <input
                        id="album-year-input"
                        type="text"
                        maxLength={4}
                        value={albumMeta.year}
                        onChange={(e) =>
                          setAlbumMeta((prev) => ({
                            ...prev,
                            year: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        placeholder="2026"
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="album-disc-input" className={labelCls}>
                        Disc #
                      </label>
                      <input
                        id="album-disc-input"
                        type="number"
                        min={1}
                        max={99}
                        value={albumMeta.discNumber}
                        onChange={(e) =>
                          setAlbumMeta((prev) => ({
                            ...prev,
                            discNumber: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="album-label-input" className={labelCls}>
                      Record Label / Publisher
                    </label>
                    <input
                      id="album-label-input"
                      type="text"
                      value={albumMeta.publisher}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, publisher: e.target.value }))
                      }
                      placeholder="Label or Self-Released"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-copyright-input" className={labelCls}>
                      Copyright (© / ℗)
                    </label>
                    <input
                      id="album-copyright-input"
                      type="text"
                      value={albumMeta.copyright}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, copyright: e.target.value }))
                      }
                      placeholder={`© ${currentYear} Your Name`}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-upc-input" className={labelCls}>
                      UPC / EAN Barcode
                    </label>
                    <input
                      id="album-upc-input"
                      type="text"
                      value={albumUpc}
                      onChange={(e) => setAlbumUpc(e.target.value.replace(/\D/g, '').slice(0, 13))}
                      placeholder="Optional 12 or 13 digits"
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-composer-input" className={labelCls}>
                      Default Composer
                    </label>
                    <input
                      id="album-composer-input"
                      data-testid="album-composer-input"
                      type="text"
                      value={albumMeta.composer || ''}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, composer: e.target.value }))
                      }
                      placeholder="Shared composer for all songs"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-producer-input" className={labelCls}>
                      Default Producer
                    </label>
                    <input
                      id="album-producer-input"
                      data-testid="album-producer-input"
                      type="text"
                      value={albumMeta.producer || ''}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, producer: e.target.value }))
                      }
                      placeholder="Shared producer for all songs"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="album-lyricist-input" className={labelCls}>
                      Default Lyricist
                    </label>
                    <input
                      id="album-lyricist-input"
                      data-testid="album-lyricist-input"
                      type="text"
                      value={albumMeta.lyricist || ''}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, lyricist: e.target.value }))
                      }
                      placeholder="Shared lyricist for all songs"
                      className={inputCls}
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-2">
                    <label htmlFor="album-comment-input" className={labelCls}>
                      Custom Comment (Optional)
                    </label>
                    <input
                      id="album-comment-input"
                      type="text"
                      value={albumMeta.comment}
                      onChange={(e) =>
                        setAlbumMeta((prev) => ({ ...prev, comment: e.target.value }))
                      }
                      placeholder="Leave empty for zero comment tag"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 1B: 1-CLICK AUTO AUDIO TUNE FOR DISTROKID / APPLE MUSIC / SPOTIFY / YOUTUBE MUSIC */}
          <section
            data-testid="album-autotune-bar"
            aria-label="1-Click Auto Audio Tune for all album songs"
            className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-accent)]/40 p-4 space-y-3"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Wand2 className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                  <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
                    1-Click Auto Audio Tune — DistroKid &amp; Streaming Release Master
                  </h2>
                  <span className="text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                    {getAutoTuneProfile(autoTuneProfileId).targetLufs.toFixed(1)} LUFS ·{' '}
                    {getAutoTuneProfile(autoTuneProfileId).truePeakDbtp.toFixed(1)} dBTP ·{' '}
                    {getAutoTuneProfile(autoTuneProfileId).sampleRateHz / 1000} kHz /{' '}
                    {getAutoTuneProfile(autoTuneProfileId).bitDepth}-bit
                  </span>
                </div>
                <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
                  Individually analyzes every song&apos;s loudness, peaks, sub-rumble, tonal balance, and stereo width, then harmonizes the full album for{' '}
                  <span className="text-[var(--studio-ink-secondary)]">
                    {getAutoTuneProfile(autoTuneProfileId).platformsLabel}
                  </span>
                  .
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label htmlFor="album-autotune-profile" className="sr-only">
                  Streaming distribution target
                </label>
                <select
                  id="album-autotune-profile"
                  data-testid="album-autotune-profile-select"
                  value={autoTuneProfileId}
                  onChange={(e) => setAutoTuneProfileId(e.target.value as AutoTuneProfileId)}
                  className="px-2.5 py-1.5 rounded-[5px] text-[11px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                >
                  {AUTO_TUNE_DISTRIBUTION_PROFILES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.targetLufs} LUFS)
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  data-testid="album-autotune-all-btn"
                  disabled={isAutoTuning || tracks.length === 0}
                  onClick={() => void handleAutoTuneAllSongs()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-45 text-white transition-colors whitespace-nowrap"
                >
                  {isAutoTuning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isAutoTuning
                      ? autoTuneProgressText || 'Auto-Tuning...'
                      : `Auto-Tune All Songs (${tracks.length})`}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--studio-border)] text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-[var(--studio-ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="album-autotune-lossless-toggle"
                  checked={autoSetLosslessFormat}
                  onChange={(e) => setAutoSetLosslessFormat(e.target.checked)}
                  className="accent-[var(--studio-accent)]"
                />
                <span>
                  Auto-set lossless upload format ({getAutoTuneProfile(autoTuneProfileId).recommendedAudioFormat.toUpperCase()}{' '}
                  {getAutoTuneProfile(autoTuneProfileId).bitDepth}-bit /{' '}
                  {getAutoTuneProfile(autoTuneProfileId).sampleRateHz / 1000} kHz for DistroKid)
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {Object.keys(autoTuneByTrackId).length > 0 && (
                  <>
                    <button
                      type="button"
                      data-testid="album-audition-ab-toggle"
                      aria-pressed={auditionTunedMaster}
                      onClick={() => setAuditionTunedMaster((v) => !v)}
                      className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        auditionTunedMaster
                          ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                      }`}
                    >
                      {auditionTunedMaster ? 'Preview: Auto-Tuned' : 'Preview: Original'}
                    </button>
                    <button
                      type="button"
                      data-testid="album-autotune-reset-btn"
                      onClick={handleResetAllAutoTune}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:underline whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Reset Tuning</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {autoTuneSummary && (
              <div
                data-testid="album-autotune-summary"
                className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--studio-border)] text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    All {autoTuneSummary.count} songs optimized · Album Readiness {autoTuneSummary.avgBefore} →{' '}
                    {autoTuneSummary.avgAfter}/100
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[10.5px] text-[var(--studio-ink-secondary)]">
                  DistroKid · Apple Music · Spotify · YouTube Music Compliant
                </span>
              </div>
            )}
          </section>

          {/* SECTION 2: TRACKLIST + SELECTED SONG EDITOR */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* LEFT (7 cols): ALBUM TRACKLIST */}
            <section
              data-testid="album-creator-tracklist"
              className="xl:col-span-7 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--studio-ink)]">
                    Album Tracklist
                  </span>
                  {isProbing && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-accent-strong)]">
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      <span>Inspecting file tags...</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <label htmlFor="album-order-sort-select" className="sr-only">
                    Sort album song order
                  </label>
                  <select
                    id="album-order-sort-select"
                    data-testid="album-order-sort-select"
                    value=""
                    onChange={(e) => {
                      const val = e.target.value as AlbumTrackSortMode | '';
                      if (val) handleSortTracks(val);
                    }}
                    className="px-2 py-0.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink-secondary)] focus:outline-none focus:border-[var(--studio-accent)]"
                  >
                    <option value="" disabled>
                      Order…
                    </option>
                    <option value="title-asc">Title (A → Z)</option>
                    <option value="title-desc">Title (Z → A)</option>
                    <option value="duration-asc">Shortest First</option>
                    <option value="duration-desc">Longest First</option>
                    <option value="filename-asc">By Filename</option>
                    <option value="reverse">Reverse Order</option>
                  </select>
                  <span className="text-[var(--studio-border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    data-testid="album-batch-title-tools-toggle"
                    aria-expanded={showBatchTitleTools}
                    onClick={() => setShowBatchTitleTools((v) => !v)}
                    className={`hover:underline whitespace-nowrap ${
                      showBatchTitleTools
                        ? 'text-[var(--studio-accent-strong)] font-semibold'
                        : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Batch Title Tools
                  </button>
                  <span className="text-[var(--studio-border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setTracks((prev) => autoNumberAlbumTracks(prev))}
                    className="text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:underline whitespace-nowrap"
                  >
                    Auto-Number
                  </button>
                  <span className="text-[var(--studio-border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    data-testid="album-generate-isrcs-btn"
                    onClick={handleGenerateAllIsrcs}
                    className="text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                  >
                    Generate ISRCs
                  </button>
                  <span className="text-[var(--studio-border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadCsvOnly}
                    className="inline-flex items-center gap-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:underline whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {showBatchTitleTools && (
                <div
                  data-testid="album-batch-title-tools-bar"
                  className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="album-batch-title-case-btn"
                      onClick={() => {
                        const res = applyTitleCaseToAlbumTracks(tracks);
                        setTracks(res.tracks);
                        setExportStatusMessage({
                          kind: 'info',
                          text:
                            res.updatedCount > 0
                              ? `Formatted ${res.updatedCount} track title${res.updatedCount === 1 ? '' : 's'} to Smart Title Case.`
                              : 'All track titles are already in Smart Title Case.',
                        });
                      }}
                      className="px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      Smart Title Case All
                    </button>
                    <button
                      type="button"
                      data-testid="album-batch-split-artist-btn"
                      onClick={() => {
                        const res = splitArtistAndTitleFromAlbumTracks(tracks);
                        setTracks(res.tracks);
                        setExportStatusMessage({
                          kind: 'info',
                          text:
                            res.updatedCount > 0
                              ? `Split "Artist - Title" across ${res.updatedCount} track${res.updatedCount === 1 ? '' : 's'}.`
                              : 'No tracks matched "Artist - Title" format.',
                        });
                      }}
                      className="px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      Split &quot;Artist - Title&quot;
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <label htmlFor="album-batch-find-input" className="sr-only">
                      Find text in song titles
                    </label>
                    <input
                      id="album-batch-find-input"
                      data-testid="album-batch-find-input"
                      type="text"
                      value={batchFindText}
                      onChange={(e) => setBatchFindText(e.target.value)}
                      placeholder="Find in titles (e.g. Demo)"
                      className="flex-1 min-w-[140px] px-2.5 py-1 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                    <label htmlFor="album-batch-replace-input" className="sr-only">
                      Replacement text for song titles
                    </label>
                    <input
                      id="album-batch-replace-input"
                      data-testid="album-batch-replace-input"
                      type="text"
                      value={batchReplaceText}
                      onChange={(e) => setBatchReplaceText(e.target.value)}
                      placeholder="Replace with (blank removes)"
                      className="flex-1 min-w-[140px] px-2.5 py-1 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                    <button
                      type="button"
                      data-testid="album-batch-replace-btn"
                      disabled={!batchFindText.trim()}
                      onClick={() => {
                        const res = findAndReplaceInAlbumTitles(
                          tracks,
                          batchFindText,
                          batchReplaceText
                        );
                        setTracks(res.tracks);
                        setExportStatusMessage({
                          kind: 'info',
                          text:
                            res.updatedCount > 0
                              ? `Updated ${res.updatedCount} track title${res.updatedCount === 1 ? '' : 's'} via Find & Replace.`
                              : `No titles matched "${batchFindText.trim()}".`,
                        });
                      }}
                      className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap disabled:opacity-40"
                    >
                      Replace All
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[var(--studio-border)] max-h-[540px] overflow-y-auto studio-scroll">
                {tracks.map((track, idx) => {
                  const isSelected = activeTrack?.id === track.id;
                  const audit = albumAuditStats.byId[track.id];
                  const isPlayingThis = playingTrackId === track.id;
                  const trackPad = String(track.metadata.trackNumber).padStart(2, '0');

                  const isDropTarget = dragOverTrackIdx === idx && dragTrackIdx !== null && dragTrackIdx !== idx;

                  return (
                    <div
                      key={track.id}
                      data-testid={`album-track-row-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        setDragTrackIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(idx));
                      }}
                      onDragOver={(e) => {
                        if (dragTrackIdx === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverTrackIdx !== idx) setDragOverTrackIdx(idx);
                      }}
                      onDrop={(e) => {
                        if (dragTrackIdx === null) return;
                        e.preventDefault();
                        e.stopPropagation();
                        handleReorderTrackToPosition(dragTrackIdx, idx);
                        setDragTrackIdx(null);
                        setDragOverTrackIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragTrackIdx(null);
                        setDragOverTrackIdx(null);
                      }}
                      className={`px-3 py-2.5 flex items-center gap-2 transition-colors ${
                        isDropTarget
                          ? 'ring-1 ring-inset ring-[var(--studio-accent)] bg-[var(--studio-accent)]/10'
                          : isSelected
                            ? 'bg-[var(--studio-elevated)]/80'
                            : 'hover:bg-[var(--studio-panel)]/70'
                      }`}
                    >
                      <span
                        title="Drag to reorder song"
                        aria-hidden="true"
                        className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>

                      <input
                        type="checkbox"
                        checked={track.selected}
                        aria-label={`Include track ${trackPad} ${track.metadata.title} in export`}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, selected: checked } : t))
                          );
                        }}
                        className="accent-[var(--studio-accent)] shrink-0"
                      />

                      <select
                        data-testid={`album-track-position-${idx}`}
                        aria-label={`Album order position for ${track.metadata.title || track.filename}`}
                        title="Choose album track order position"
                        value={idx + 1}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const nextPos = Number(e.target.value) - 1;
                          if (Number.isFinite(nextPos)) {
                            handleReorderTrackToPosition(idx, nextPos);
                          }
                        }}
                        className="px-1 py-0.5 rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[11px] font-mono tabular-nums text-[var(--studio-ink-secondary)] focus:outline-none focus:border-[var(--studio-accent)] shrink-0 cursor-pointer"
                      >
                        {tracks.map((_, slotIdx) => (
                          <option key={slotIdx} value={slotIdx + 1}>
                            {String(slotIdx + 1).padStart(2, '0')}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleToggleAuditionTrack(track)}
                        aria-label={
                          isPlayingThis
                            ? `Pause preview of ${track.metadata.title}`
                            : `Play preview of ${track.metadata.title}`
                        }
                        className={`w-7 h-7 rounded-[4px] flex items-center justify-center shrink-0 transition-colors ${
                          isPlayingThis
                            ? 'bg-[var(--studio-accent)] text-white'
                            : 'bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                        }`}
                      >
                        {isPlayingThis ? (
                          <Pause className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Play className="w-3 h-3" aria-hidden="true" />
                        )}
                      </button>

                      {/* Selectable & inline-editable track info */}
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => setSelectedTrackId(track.id)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="text"
                            aria-label={`Track ${trackPad} title`}
                            value={track.metadata.title}
                            onFocus={() => setSelectedTrackId(track.id)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTracks((prev) =>
                                prev.map((t) =>
                                  t.id === track.id
                                    ? { ...t, metadata: { ...t.metadata, title: val } }
                                    : t
                                )
                              );
                            }}
                            className="w-full bg-transparent text-xs font-medium text-[var(--studio-ink)] focus:outline-none focus:bg-[var(--studio-panel)] focus:px-1.5 rounded-[3px] truncate"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[var(--studio-ink-muted)] mt-0.5">
                          <span className="truncate max-w-[160px]">
                            {track.metadata.artist || albumMeta.albumArtist || 'No Artist'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatTimeMMSS(track.durationSec)}
                          </span>
                          <span aria-hidden="true">·</span>
                          {audit && audit.aiHistoryCount > 0 ? (
                            <span
                              className={
                                exportOptions.stripSourceJunkTags
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }
                            >
                              {audit.aiHistoryCount} AI/history{' '}
                              {audit.aiHistoryCount === 1 ? 'tag' : 'tags'} ·{' '}
                              {exportOptions.stripSourceJunkTags ? 'Will Scrub' : 'Kept'}
                            </span>
                          ) : audit && audit.totalDetected > 0 ? (
                            <span className="text-[var(--studio-ink-secondary)]">
                              {audit.totalDetected} source tags ·{' '}
                              {exportOptions.stripSourceJunkTags ? 'Will Scrub' : 'Kept'}
                            </span>
                          ) : (
                            <span className="text-emerald-400">Clean</span>
                          )}
                          {autoTuneByTrackId[track.id] && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                data-testid={`album-track-tuned-badge-${idx}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTrackId(track.id);
                                  setInspectorTab('audio');
                                }}
                                className="font-mono tabular-nums text-emerald-400 hover:underline font-medium"
                                title="Click to inspect or tweak this song's Auto-Tune mastering curve"
                              >
                                Auto-Tuned ({track.audioEdit.loudnessLufs.toFixed(0)} LUFS ·{' '}
                                {autoTuneByTrackId[track.id].scoreAfter}/100)
                              </button>
                            </>
                          )}
                          {track.exportStatus === 'done' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-400 font-medium">Exported</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Track Quick Controls */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveTrack(idx, -1)}
                          aria-label={`Move ${track.metadata.title} up`}
                          className="p-1 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tracks.length - 1}
                          onClick={() => handleMoveTrack(idx, 1)}
                          aria-label={`Move ${track.metadata.title} down`}
                          className="p-1 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        {onSendTrackToMastering && track.file && (
                          <button
                            type="button"
                            onClick={() => track.file && onSendTrackToMastering(track.file)}
                            aria-label={`Open ${track.metadata.title} in Mastering Console`}
                            title="Open this song in the Mastering Console"
                            className="px-2 py-1 rounded-[4px] text-[10.5px] font-medium bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
                          >
                            Master
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveTrack(track.id)}
                          aria-label={`Remove ${track.metadata.title}`}
                          className="p-1 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* RIGHT (5 cols): SELECTED SONG EDITOR & METADATA SCRUBBER */}
            {activeTrack && (
              <section
                data-testid="album-creator-song-editor"
                className="xl:col-span-5 rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-hidden"
              >
                {/* Song Stepper Header */}
                <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                      Track {String(activeTrack.metadata.trackNumber).padStart(2, '0')} ·{' '}
                      {activeTrack.metadata.title || activeTrack.filename}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={selectedIndex <= 0}
                      onClick={() => setSelectedTrackId(tracks[selectedIndex - 1]?.id ?? null)}
                      aria-label="Previous song"
                      className="p-1 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 text-[var(--studio-ink-secondary)]"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid="album-next-song-btn"
                      disabled={selectedIndex >= tracks.length - 1}
                      onClick={() => setSelectedTrackId(tracks[selectedIndex + 1]?.id ?? null)}
                      aria-label="Next song"
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded-[4px] text-[10.5px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Clean Segmented Sub-Tabs */}
                <div className="px-4 pt-3">
                  <div
                    role="tablist"
                    aria-label="Selected song editor sections"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] w-full"
                  >
                    {(
                      [
                        { id: 'tags', label: 'Song Tags', icon: Disc3 },
                        {
                          id: 'scrub',
                          label: `Scrub & Audit${activeAudit && activeAudit.totalDetected > 0 ? ` (${activeAudit.totalDetected})` : ''}`,
                          icon: ShieldCheck,
                        },
                        { id: 'audio', label: 'Audio & Trim', icon: Sliders },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = inspectorTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`album-track-tab-${tab.id}`}
                          onClick={() => setInspectorTab(tab.id)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold shadow-sm'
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
                </div>

                <div className="p-4 space-y-3.5 max-h-[470px] overflow-y-auto studio-scroll">
                  {/* TAB 1: PER-SONG METATAGS */}
                  {inspectorTab === 'tags' && (
                    <div data-testid="album-track-tags-pane" className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="song-title-input" className={labelCls}>
                            Song Title
                          </label>
                          <input
                            id="song-title-input"
                            data-testid="album-song-title-input"
                            type="text"
                            value={activeTrack.metadata.title}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, title: e.target.value },
                              }))
                            }
                            className={inputCls}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <button
                            type="button"
                            data-testid="album-copy-all-credits-btn"
                            onClick={() => handleCopyCreditsToAllSongs(ALL_ALBUM_CREDIT_FIELDS)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[5px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                          >
                            <Copy className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                            <span>Copy Artist, Composer, Producer &amp; Lyricist to All {tracks.length} Songs</span>
                          </button>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label htmlFor="song-artist-input" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                              Artist
                            </label>
                            <button
                              type="button"
                              data-testid="album-copy-field-artist-btn"
                              onClick={() => handleCopyCreditsToAllSongs(['artist'])}
                              title="Copy this song's Artist to all songs on the album"
                              className="text-[10px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                            >
                              Copy to all
                            </button>
                          </div>
                          <input
                            id="song-artist-input"
                            data-testid="album-song-artist-input"
                            type="text"
                            value={activeTrack.metadata.artist}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, artist: e.target.value },
                              }))
                            }
                            placeholder={albumMeta.albumArtist || 'Artist name'}
                            className={inputCls}
                          />
                        </div>

                        <div>
                          <label htmlFor="song-feat-input" className={labelCls}>
                            Featured Artist(s)
                          </label>
                          <input
                            id="song-feat-input"
                            type="text"
                            value={activeTrack.metadata.featuredArtists || ''}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, featuredArtists: e.target.value },
                              }))
                            }
                            placeholder="Optional"
                            className={inputCls}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label htmlFor="song-composer-input" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                              Composer
                            </label>
                            <button
                              type="button"
                              data-testid="album-copy-field-composer-btn"
                              onClick={() => handleCopyCreditsToAllSongs(['composer'])}
                              title="Copy this song's Composer to all songs on the album"
                              className="text-[10px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                            >
                              Copy to all
                            </button>
                          </div>
                          <input
                            id="song-composer-input"
                            data-testid="album-song-composer-input"
                            type="text"
                            value={activeTrack.metadata.composer}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, composer: e.target.value },
                              }))
                            }
                            placeholder="Songwriter / Composer"
                            className={inputCls}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label htmlFor="song-producer-input" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                              Producer
                            </label>
                            <button
                              type="button"
                              data-testid="album-copy-field-producer-btn"
                              onClick={() => handleCopyCreditsToAllSongs(['producer'])}
                              title="Copy this song's Producer to all songs on the album"
                              className="text-[10px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                            >
                              Copy to all
                            </button>
                          </div>
                          <input
                            id="song-producer-input"
                            data-testid="album-song-producer-input"
                            type="text"
                            value={activeTrack.metadata.producer || ''}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, producer: e.target.value },
                              }))
                            }
                            placeholder="Producer credit"
                            className={inputCls}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <label htmlFor="song-lyricist-input" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                              Lyricist
                            </label>
                            <button
                              type="button"
                              data-testid="album-copy-field-lyricist-btn"
                              onClick={() => handleCopyCreditsToAllSongs(['lyricist'])}
                              title="Copy this song's Lyricist to all songs on the album"
                              className="text-[10px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                            >
                              Copy to all
                            </button>
                          </div>
                          <input
                            id="song-lyricist-input"
                            data-testid="album-song-lyricist-input"
                            type="text"
                            value={activeTrack.metadata.lyricist || ''}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, lyricist: e.target.value },
                              }))
                            }
                            placeholder="Lyricist credit"
                            className={inputCls}
                          />
                        </div>

                        <div>
                          <label htmlFor="song-genre-input" className={labelCls}>
                            Genre
                          </label>
                          <input
                            id="song-genre-input"
                            type="text"
                            value={activeTrack.metadata.genre}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, genre: e.target.value },
                              }))
                            }
                            className={inputCls}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label htmlFor="song-isrc-input" className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                              ISRC Code
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedTrack((t) => ({
                                  ...t,
                                  metadata: {
                                    ...t.metadata,
                                    isrc: generateDraftIsrc(
                                      'US',
                                      'TRG',
                                      Number(albumMeta.year) || undefined,
                                      t.metadata.trackNumber
                                    ),
                                  },
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              <span>Generate Draft</span>
                            </button>
                          </div>
                          <input
                            id="song-isrc-input"
                            type="text"
                            value={activeTrack.metadata.isrc}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, isrc: formatIsrcCode(e.target.value) },
                              }))
                            }
                            placeholder="US-TRG-26-00001"
                            className={`${inputCls} font-mono uppercase`}
                          />
                          {activeIsrcCheck && !activeIsrcCheck.empty && (
                            <p
                              className={`mt-1 text-[10.5px] ${
                                activeIsrcCheck.valid ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {activeIsrcCheck.message}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="song-bpm-input" className={labelCls}>
                              BPM
                            </label>
                            <input
                              id="song-bpm-input"
                              type="number"
                              min={30}
                              max={300}
                              value={activeTrack.metadata.bpm ?? ''}
                              onChange={(e) =>
                                updateSelectedTrack((t) => ({
                                  ...t,
                                  metadata: {
                                    ...t.metadata,
                                    bpm: e.target.value ? Number(e.target.value) : null,
                                  },
                                }))
                              }
                              placeholder="120"
                              className={`${inputCls} font-mono tabular-nums`}
                            />
                          </div>
                          <div>
                            <label htmlFor="song-key-input" className={labelCls}>
                              Musical Key
                            </label>
                            <input
                              id="song-key-input"
                              type="text"
                              value={activeTrack.metadata.musicalKey}
                              onChange={(e) =>
                                updateSelectedTrack((t) => ({
                                  ...t,
                                  metadata: { ...t.metadata, musicalKey: e.target.value },
                                }))
                              }
                              placeholder="A Minor"
                              className={inputCls}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="song-explicit-select" className={labelCls}>
                            Parental Advisory
                          </label>
                          <select
                            id="song-explicit-select"
                            value={activeTrack.metadata.explicitAdvisory || 'not-explicit'}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: {
                                  ...t.metadata,
                                  explicitAdvisory: e.target.value as 'not-explicit' | 'clean' | 'explicit',
                                },
                              }))
                            }
                            className={inputCls}
                          >
                            <option value="not-explicit">Not Explicit</option>
                            <option value="clean">Clean / Radio Edit</option>
                            <option value="explicit">Explicit</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label htmlFor="song-comment-input" className={labelCls}>
                            Track Comment (Leave blank for zero comment tag)
                          </label>
                          <input
                            id="song-comment-input"
                            type="text"
                            value={activeTrack.metadata.comment}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                metadata: { ...t.metadata, comment: e.target.value },
                              }))
                            }
                            placeholder="Optional clean note"
                            className={inputCls}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: METADATA SCRUBBER & AI HISTORY AUDIT */}
                  {inspectorTab === 'scrub' && (
                    <div data-testid="album-track-scrub-pane" className="space-y-4">
                      {/* Scrub Switches */}
                      <div className="space-y-2 pb-3 border-b border-[var(--studio-border)]">
                        <p className="text-[11px] font-semibold text-[var(--studio-ink)]">
                          Metadata Clean &amp; History Removal Rules
                        </p>

                        <label className="flex items-start gap-2 text-xs text-[var(--studio-ink-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="scrub-all-tags-toggle"
                            checked={exportOptions.stripSourceJunkTags}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                stripSourceJunkTags: e.target.checked,
                              }))
                            }
                            className="mt-0.5 accent-[var(--studio-accent)]"
                          />
                          <span>
                            Wipe 100% of existing container &amp; stream metadata before writing my tags
                          </span>
                        </label>

                        <label className="flex items-start gap-2 text-xs text-[var(--studio-ink-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={exportOptions.stripEncoderAndChapters !== false}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                stripEncoderAndChapters: e.target.checked,
                              }))
                            }
                            className="mt-0.5 accent-[var(--studio-accent)]"
                          />
                          <span>
                            Strip AI generator history, chapters &amp; encoder stamps (bitexact clean)
                          </span>
                        </label>

                        <label className="flex items-start gap-2 text-xs text-[var(--studio-ink-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={exportOptions.stripCoverArtExif !== false}
                            onChange={(e) =>
                              setExportOptions((prev) => ({
                                ...prev,
                                stripCoverArtExif: e.target.checked,
                              }))
                            }
                            className="mt-0.5 accent-[var(--studio-accent)]"
                          />
                          <span>
                            Strip EXIF &amp; AI image prompts from embedded album cover art
                          </span>
                        </label>
                      </div>

                      {/* Detected Existing Tags */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-[var(--studio-ink)]">
                            Detected Existing Metadata in Source File
                          </p>
                          <span className="text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                            {activeAudit?.totalDetected ?? 0} found
                          </span>
                        </div>

                        {activeAudit && activeAudit.entries.length > 0 ? (
                          <div className="divide-y divide-[var(--studio-border)] border border-[var(--studio-border)] rounded-[5px] bg-[var(--studio-panel)]/50">
                            {activeAudit.entries.map((tag, i) => (
                              <div
                                key={`${tag.scope}-${tag.key}-${i}`}
                                className="px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-semibold text-[var(--studio-ink)]">
                                      {tag.key}
                                    </span>
                                    <span
                                      className={`text-[10px] ${
                                        tag.classification === 'ai-history'
                                          ? 'text-amber-400'
                                          : tag.classification === 'software-encoder'
                                            ? 'text-sky-400'
                                            : 'text-[var(--studio-ink-muted)]'
                                      }`}
                                    >
                                      {tag.classification === 'ai-history'
                                        ? 'AI / History'
                                        : tag.classification === 'software-encoder'
                                          ? 'Encoder'
                                          : 'Source'}
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-[var(--studio-ink-muted)] break-all mt-0.5">
                                    {tag.value}
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-medium shrink-0 ${
                                    exportOptions.stripSourceJunkTags
                                      ? 'text-red-400'
                                      : 'text-[var(--studio-ink-muted)]'
                                  }`}
                                >
                                  {exportOptions.stripSourceJunkTags ? 'Will Remove' : 'Kept'}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-emerald-400 py-2">
                            No existing source metadata detected in this file.
                          </p>
                        )}
                      </div>

                      {/* Transparent Before -> After Export Diff */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-[var(--studio-ink)]">
                          Final Export Tag Preview (Before → After)
                        </p>
                        <div className="divide-y divide-[var(--studio-border)] border border-[var(--studio-border)] rounded-[5px] bg-[var(--studio-panel)]/40 text-[11px]">
                          {activeDiffRows.map((row) => (
                            <div
                              key={row.field}
                              className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="font-mono text-[var(--studio-ink-secondary)] shrink-0">
                                {row.field}
                              </span>
                              <div className="min-w-0 text-right truncate">
                                {row.action === 'removed' ? (
                                  <span className="text-red-400 line-through">
                                    {row.beforeValue}
                                  </span>
                                ) : (
                                  <span className="text-emerald-400">{row.afterValue}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: PER-SONG AUTO-TUNE MASTERING, EQ & TRIM */}
                  {inspectorTab === 'audio' && (
                    <div data-testid="album-track-audio-pane" className="space-y-3.5">
                      {/* Per-Song Auto-Tune Acoustic Report */}
                      <div className="rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[var(--studio-ink)]">
                            Song Auto-Tune &amp; Distribution Curve
                          </span>
                          <button
                            type="button"
                            data-testid="album-song-autotune-btn"
                            disabled={isAutoTuning}
                            onClick={() => void handleAutoTuneSingleTrack(activeTrack)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[10.5px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-45 text-white transition-colors whitespace-nowrap"
                          >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Auto-Tune Song</span>
                          </button>
                        </div>

                        {autoTuneByTrackId[activeTrack.id] ? (
                          <div className="space-y-1.5 text-[10.5px]">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums text-[var(--studio-ink-secondary)]">
                              <span className="text-emerald-400 font-semibold">
                                Score {autoTuneByTrackId[activeTrack.id].scoreBefore} →{' '}
                                {autoTuneByTrackId[activeTrack.id].scoreAfter}/100
                              </span>
                              <span>·</span>
                              <span>
                                In {autoTuneByTrackId[activeTrack.id].analysis.integratedLufsEstimate.toFixed(1)} LUFS
                              </span>
                              <span>·</span>
                              <span>
                                Peak {autoTuneByTrackId[activeTrack.id].analysis.samplePeakDbfs.toFixed(1)} dBFS
                              </span>
                              <span>·</span>
                              <span>
                                Target {activeTrack.audioEdit.loudnessLufs.toFixed(1)} LUFS /{' '}
                                {activeTrack.audioEdit.truePeakDbtp.toFixed(1)} dBTP
                              </span>
                            </div>
                            <ul className="space-y-0.5 text-[var(--studio-ink-muted)] list-disc pl-4">
                              {autoTuneByTrackId[activeTrack.id].adjustmentsSummary.map((line, i) => (
                                <li key={i}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--studio-ink-muted)]">
                            Click <strong>Auto-Tune Song</strong> or <strong>Auto-Tune All Songs</strong> above to analyze and balance this track for DistroKid, Apple Music, Spotify, and YouTube Music.
                          </p>
                        )}
                      </div>

                      {/* 3-Band Fine-Tune EQ & Dynamics */}
                      <div className="grid grid-cols-3 gap-2.5">
                        <div>
                          <label htmlFor="song-bass-db" className={labelCls}>
                            Bass (dB)
                          </label>
                          <input
                            id="song-bass-db"
                            type="number"
                            min={-6}
                            max={6}
                            step={0.5}
                            value={activeTrack.audioEdit.bassDb}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  bassDb: Math.max(-6, Math.min(6, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-mid-db" className={labelCls}>
                            Mid (dB)
                          </label>
                          <input
                            id="song-mid-db"
                            type="number"
                            min={-6}
                            max={6}
                            step={0.5}
                            value={activeTrack.audioEdit.midDb}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  midDb: Math.max(-6, Math.min(6, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-treble-db" className={labelCls}>
                            Treble (dB)
                          </label>
                          <input
                            id="song-treble-db"
                            type="number"
                            min={-6}
                            max={6}
                            step={0.5}
                            value={activeTrack.audioEdit.trebleDb}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  trebleDb: Math.max(-6, Math.min(6, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="song-lufs-target" className={labelCls}>
                            Target Loudness (LUFS)
                          </label>
                          <input
                            id="song-lufs-target"
                            type="number"
                            min={-23}
                            max={-8}
                            step={0.5}
                            value={activeTrack.audioEdit.loudnessLufs}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  loudnessLufs: Math.max(-23, Math.min(-8, Number(e.target.value) || -14)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-stereo-width" className={labelCls}>
                            Stereo Width (%)
                          </label>
                          <input
                            id="song-stereo-width"
                            type="number"
                            min={50}
                            max={150}
                            step={2}
                            value={activeTrack.audioEdit.stereoWidthPct}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  stereoWidthPct: Math.max(50, Math.min(150, Number(e.target.value) || 100)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>

                        <div>
                          <label htmlFor="song-trim-start" className={labelCls}>
                            Trim Start (sec)
                          </label>
                          <input
                            id="song-trim-start"
                            type="number"
                            min={0}
                            max={Math.max(0, activeTrack.durationSec - 0.5)}
                            step={0.1}
                            value={Number(activeTrack.trimStartSec.toFixed(1))}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                trimStartSec: Math.max(
                                  0,
                                  Math.min(t.trimEndSec - 0.2, Number(e.target.value) || 0)
                                ),
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-trim-end" className={labelCls}>
                            Trim End (sec)
                          </label>
                          <input
                            id="song-trim-end"
                            type="number"
                            min={0.2}
                            max={activeTrack.durationSec}
                            step={0.1}
                            value={Number(activeTrack.trimEndSec.toFixed(1))}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                trimEndSec: Math.max(
                                  t.trimStartSec + 0.2,
                                  Math.min(t.durationSec, Number(e.target.value) || t.durationSec)
                                ),
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>

                        <div>
                          <label htmlFor="song-fade-in" className={labelCls}>
                            Fade In (sec)
                          </label>
                          <input
                            id="song-fade-in"
                            type="number"
                            min={0}
                            max={15}
                            step={0.5}
                            value={activeTrack.audioEdit.fadeInSec}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  fadeInSec: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-fade-out" className={labelCls}>
                            Fade Out (sec)
                          </label>
                          <input
                            id="song-fade-out"
                            type="number"
                            min={0}
                            max={15}
                            step={0.5}
                            value={activeTrack.audioEdit.fadeOutSec}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  fadeOutSec: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>

                        <div>
                          <label htmlFor="song-gain-db" className={labelCls}>
                            Gain Trim (dB)
                          </label>
                          <input
                            id="song-gain-db"
                            type="number"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={activeTrack.audioEdit.gainDb}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  gainDb: Math.max(-12, Math.min(12, Number(e.target.value) || 0)),
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label htmlFor="song-sr-select" className={labelCls}>
                            Sample Rate
                          </label>
                          <select
                            id="song-sr-select"
                            value={activeTrack.audioEdit.sampleRateHz}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: {
                                  ...t.audioEdit,
                                  sampleRateHz: Number(e.target.value) as 44100 | 48000 | 96000,
                                },
                              }))
                            }
                            className={`${inputCls} font-mono tabular-nums`}
                          >
                            <option value={44100}>44.1 kHz (DistroKid / CD)</option>
                            <option value={48000}>48 kHz (Apple / Studio)</option>
                            <option value={96000}>96 kHz (Hi-Res Master)</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1 text-xs text-[var(--studio-ink-secondary)]">
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                          <span>
                            Loudness Normalize ({activeTrack.audioEdit.loudnessLufs.toFixed(1)} LUFS /{' '}
                            {activeTrack.audioEdit.truePeakDbtp.toFixed(1)} dBTP)
                          </span>
                          <input
                            type="checkbox"
                            checked={activeTrack.audioEdit.normalize}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: { ...t.audioEdit, normalize: e.target.checked },
                              }))
                            }
                            className="accent-[var(--studio-accent)]"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                          <span>
                            Mastering Bus Glue Compression ({activeTrack.audioEdit.compressorRatio}:1)
                          </span>
                          <input
                            type="checkbox"
                            checked={activeTrack.audioEdit.compressor}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: { ...t.audioEdit, compressor: e.target.checked },
                              }))
                            }
                            className="accent-[var(--studio-accent)]"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 cursor-pointer">
                          <span>Vocal / Hi-Hat De-Esser &amp; Sub-Rumble Clean ({activeTrack.audioEdit.highPassHz || 0} Hz)</span>
                          <input
                            type="checkbox"
                            checked={activeTrack.audioEdit.deEsser}
                            onChange={(e) =>
                              updateSelectedTrack((t) => ({
                                ...t,
                                audioEdit: { ...t.audioEdit, deEsser: e.target.checked },
                              }))
                            }
                            className="accent-[var(--studio-accent)]"
                          />
                        </label>
                      </div>

                      <div className="pt-2 border-t border-[var(--studio-border)] flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleApplyAudioSettingsToAll}
                          className="px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)] whitespace-nowrap"
                        >
                          Apply Audio Settings to All Songs
                        </button>
                        {onSendTrackToMastering && activeTrack.file && (
                          <button
                            type="button"
                            onClick={() => activeTrack.file && onSendTrackToMastering(activeTrack.file)}
                            className="px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium text-[var(--studio-accent-strong)] hover:underline whitespace-nowrap"
                          >
                            Open in Mastering Console →
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* SECTION 3: FULL ALBUM EXPORT BAR */}
          <section
            data-testid="album-creator-export-bar"
            className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 space-y-3"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                <div>
                  <label htmlFor="album-export-format" className={labelCls}>
                    Export Audio Format
                  </label>
                  <select
                    id="album-export-format"
                    data-testid="album-export-format-select"
                    value={exportOptions.audioFormat}
                    onChange={(e) =>
                      setExportOptions((prev) => ({
                        ...prev,
                        audioFormat: e.target.value as AlbumAudioFormatId,
                      }))
                    }
                    className={inputCls}
                  >
                    {ALBUM_AUDIO_FORMATS.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="album-filename-pattern" className={labelCls}>
                    Clean Track Naming
                  </label>
                  <select
                    id="album-filename-pattern"
                    value={exportOptions.filenamePattern}
                    onChange={(e) =>
                      setExportOptions((prev) => ({ ...prev, filenamePattern: e.target.value }))
                    }
                    className={inputCls}
                  >
                    {FILENAME_PATTERN_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className={labelCls}>Delivery Package</span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] w-full">
                    <button
                      type="button"
                      onClick={() => setExportOptions((prev) => ({ ...prev, mode: 'zip' }))}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium whitespace-nowrap ${
                        exportOptions.mode === 'zip'
                          ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                          : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      <FolderArchive className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Album ZIP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportOptions((prev) => ({ ...prev, mode: 'individual' }))}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium whitespace-nowrap ${
                        exportOptions.mode === 'individual'
                          ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                          : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Individual</span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="album-creator-export-btn"
                disabled={isExporting || selectedExportCount === 0}
                onClick={() => void handleExportFullAlbum()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-45 text-white transition-colors whitespace-nowrap shrink-0"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {isExporting
                    ? 'Cleaning & Exporting...'
                    : `Clean & Export Full Album (${selectedExportCount} ${selectedExportCount === 1 ? 'Song' : 'Songs'})`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--studio-border)] text-[11px] text-[var(--studio-ink-secondary)]">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportOptions.stripSourceJunkTags}
                    onChange={(e) =>
                      setExportOptions((prev) => ({
                        ...prev,
                        stripSourceJunkTags: e.target.checked,
                      }))
                    }
                    className="accent-[var(--studio-accent)]"
                  />
                  <span>Deep Scrub All Source &amp; AI Metadata</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportOptions.embedCoverArt}
                    onChange={(e) =>
                      setExportOptions((prev) => ({ ...prev, embedCoverArt: e.target.checked }))
                    }
                    className="accent-[var(--studio-accent)]"
                  />
                  <span>Embed Clean Cover Art</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportOptions.includeM3u8}
                    onChange={(e) =>
                      setExportOptions((prev) => ({ ...prev, includeM3u8: e.target.checked }))
                    }
                    className="accent-[var(--studio-accent)]"
                  />
                  <span>M3U8 Playlist</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportOptions.includeCueSheet}
                    onChange={(e) =>
                      setExportOptions((prev) => ({ ...prev, includeCueSheet: e.target.checked }))
                    }
                    className="accent-[var(--studio-accent)]"
                  />
                  <span>CUE Sheet</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportOptions.includeCatalogCsv !== false}
                    onChange={(e) =>
                      setExportOptions((prev) => ({
                        ...prev,
                        includeCatalogCsv: e.target.checked,
                        includeManifestJson: e.target.checked,
                      }))
                    }
                    className="accent-[var(--studio-accent)]"
                  />
                  <span>Catalog CSV &amp; JSON</span>
                </label>
              </div>
            </div>

            {exportStatusMessage && (
              <div
                data-testid="album-creator-status-banner"
                role="status"
                className={`pt-2 border-t border-[var(--studio-border)] text-xs flex items-center gap-2 ${
                  exportStatusMessage.kind === 'error'
                    ? 'text-red-400'
                    : exportStatusMessage.kind === 'ok'
                      ? 'text-emerald-400'
                      : 'text-[var(--studio-ink-secondary)]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{exportStatusMessage.text}</span>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
