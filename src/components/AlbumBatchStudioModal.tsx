import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Disc3,
  Download,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Pin,
  Plus,
  Scissors,
  Search,
  Send,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALBUM_AUDIO_FORMATS,
  ALBUM_VIDEO_FORMATS,
  applyAlbumMetadataToAll,
  applyMasteringToAll,
  autoNumberAlbumTracks,
  buildSanitizedTrackFilename,
  clampNum,
  computeTrimmedDurationSec,
  createTrackItemFromFile,
  DEFAULT_ALBUM_EXPORT_OPTIONS,
  DEFAULT_ALBUM_METADATA,
  estimateAlbumBatchExportPlan,
  formatTimeMMSS,
  generateAlbumCueSheet,
  generateAlbumM3u8,
  resolveTrackOutputFormat,
  sanitizeFilenameSegment,
  type AlbumBatchExportOptions,
  type AlbumMetadata,
  type AlbumTrackItem,
  type AlbumVideoColorPreset,
} from '../utils/albumBatchEngine';
import {
  AV_ULTRA_500_CATEGORIES,
  AV_ULTRA_500_FEATURES,
  executeAvUltra500Feature,
  filterAvUltra500Features,
  type AvUltra500Category,
} from '../utils/avUltra500';
import {
  formatMediaFileSize,
  PRODUCTION_MAX_MULTI_FILES,
  SMALL_DIRECT_PROBE_MAX_BYTES,
} from '../utils/mediaIngestEngine';

type InspectorTab = 'edit' | 'metadata' | 'tools500' | 'export';

interface AlbumBatchStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadAudioToStage?: (file: File) => void;
  onLoadImageToStage?: (file: File) => void;
}

function triggerBrowserBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function triggerTextDownload(content: string, filename: string, mime: string): void {
  triggerBrowserBlobDownload(new Blob([content], { type: mime }), filename);
}

/**
 * Generates a lightweight browser-side WAV preview clip for demo tracks when
 * users test multi-file export before importing local disk files.
 */
function buildDemoWavBlob(durationSec: number, freqHz = 220): Blob {
  const sampleRate = 22050;
  const clampedDur = Math.max(0.5, Math.min(3, durationSec));
  const numSamples = Math.floor(sampleRate * clampedDur);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 8) * Math.min(1, (clampedDur - t) * 8);
    const sample = Math.sin(2 * Math.PI * freqHz * t) * 0.22 * env;
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export function AlbumBatchStudioModal({
  isOpen,
  onClose,
  onLoadAudioToStage,
  onLoadImageToStage,
}: AlbumBatchStudioModalProps) {
  const [albumMeta, setAlbumMeta] = useState<AlbumMetadata>(() => ({
    ...DEFAULT_ALBUM_METADATA,
    albumTitle: '',
    albumArtist: '',
    genre: '',
    year: String(new Date().getFullYear()),
    publisher: '',
  }));
  const [items, setItems] = useState<AlbumTrackItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>('edit');
  const [exportOptions, setExportOptions] = useState<AlbumBatchExportOptions>(() => ({
    ...DEFAULT_ALBUM_EXPORT_OPTIONS,
  }));
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number; label: string }>({
    done: 0,
    total: 0,
    label: '',
  });
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  // 500+ A/V Tools state
  const [toolCategory, setToolCategory] = useState<AvUltra500Category | 'all'>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [pinnedToolIds, setPinnedToolIds] = useState<string[]>([
    'av500-audio-trim-edit-11',
    'av500-album-mastering-01',
    'av500-metadata-tagging-01',
    'av500-batch-export-recipes-14',
  ]);
  const [recentToolIds, setRecentToolIds] = useState<string[]>([]);

  const multiMediaInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ kind, message });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId]
  );

  const exportEstimate = useMemo(
    () => estimateAlbumBatchExportPlan(items, exportOptions),
    [items, exportOptions]
  );

  const filteredTools = useMemo(
    () => filterAvUltra500Features(toolCategory, toolSearch),
    [toolCategory, toolSearch]
  );

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).slice(0, PRODUCTION_MAX_MULTI_FILES);
      if (!files.length) return;

      const replaceDemos = items.length > 0 && items.every((i) => i.isDemo);
      const baseList = replaceDemos ? [] : items;
      const startIndex = baseList.length;
      const newTotal = startIndex + files.length;

      const created = files.map((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        return createTrackItemFromFile(file, startIndex + idx, newTotal, albumMeta, objectUrl);
      });

      const merged = autoNumberAlbumTracks([...baseList, ...created]);
      setItems(merged);
      if (created[0]) setSelectedItemId(created[0].id);

      // If user imported an image and album has no cover art yet, preview first picture as cover
      const firstImageFile = files.find((f) => f.type.startsWith('image/'));
      if (firstImageFile && !albumMeta.coverArtUrl) {
        setCoverFile(firstImageFile);
        setAlbumMeta((prev) => ({
          ...prev,
          coverArtName: firstImageFile.name,
          coverArtUrl: URL.createObjectURL(firstImageFile),
        }));
      }

      const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
      showToast(
        `Imported ${files.length} media file${files.length > 1 ? 's' : ''} (${formatMediaFileSize(totalBytes)}) into Album Studio`
      );

      // Step 1: Instant zero-upload client-side duration probe for ALL imported audio/video files
      const clientDurations: Record<string, number> = {};
      await Promise.all(
        created.map(async (item) => {
          if (!item.objectUrl || item.kind === 'image') return;
          const dur = await new Promise<number | null>((resolve) => {
            const el = document.createElement(item.kind === 'video' ? 'video' : 'audio');
            el.preload = 'metadata';
            const cleanup = () => {
              el.onloadedmetadata = null;
              el.onerror = null;
              el.src = '';
            };
            const timer = window.setTimeout(() => {
              cleanup();
              resolve(null);
            }, 6000);
            el.onloadedmetadata = () => {
              window.clearTimeout(timer);
              const d = Number.isFinite(el.duration) && el.duration > 0.2 ? Number(el.duration.toFixed(2)) : null;
              cleanup();
              resolve(d);
            };
            el.onerror = () => {
              window.clearTimeout(timer);
              cleanup();
              resolve(null);
            };
            el.src = item.objectUrl as string;
          });
          if (dur && dur > 0.2) clientDurations[item.id] = dur;
        })
      );
      if (Object.keys(clientDurations).length > 0) {
        setItems((prev) =>
          prev.map((it) => {
            const d = clientDurations[it.id];
            if (!d) return it;
            return { ...it, durationSec: d, trimStartSec: 0, trimEndSec: d };
          })
        );
      }

      // Step 2: Chunked server ffprobe across ALL lightweight files so songs 3+ also get full tags & metadata
      const lightweightEntries = files
        .map((file, idx) => ({ file, itemId: created[idx]?.id }))
        .filter((entry) => entry.file.size <= 80 * 1024 * 1024 && entry.itemId);

      if (lightweightEntries.length === 0) return;

      setIsProbing(true);
      try {
        let cursor = 0;
        while (cursor < lightweightEntries.length) {
          const form = new FormData();
          let batchBytes = 0;
          const sentIds: string[] = [];
          while (cursor < lightweightEntries.length) {
            const entry = lightweightEntries[cursor];
            if (
              sentIds.length > 0 &&
              (batchBytes + entry.file.size > SMALL_DIRECT_PROBE_MAX_BYTES || sentIds.length >= 6)
            ) {
              break;
            }
            form.append('files', entry.file, entry.file.name);
            sentIds.push(entry.itemId as string);
            batchBytes += entry.file.size;
            cursor += 1;
          }
          if (!sentIds.length) break;

          const resp = await fetch('/api/album-batch/probe', { method: 'POST', body: form });
          if (resp.ok) {
            const data = (await resp.json()) as {
              files?: Array<{
                originalName: string;
                durationSec: number;
                width?: number;
                height?: number;
                codec?: string;
                tags?: Record<string, string>;
              }>;
            };
            const probed = data.files ?? [];
            if (probed.length) {
              setItems((prev) =>
                prev.map((item) => {
                  const idx = sentIds.indexOf(item.id);
                  if (idx < 0 || !probed[idx]) return item;
                  const p = probed[idx];
                  const dur = p.durationSec > 0.2 ? p.durationSec : item.durationSec;
                  const t = p.tags ?? {};
                  return {
                    ...item,
                    durationSec: dur,
                    trimStartSec: 0,
                    trimEndSec: dur,
                    width: p.width ?? item.width,
                    height: p.height ?? item.height,
                    codec: p.codec || item.codec,
                    metadata: {
                      ...item.metadata,
                      title: t.title || item.metadata.title,
                      artist: t.artist || item.metadata.artist,
                      album: t.album || item.metadata.album,
                      albumArtist: t.albumArtist || item.metadata.albumArtist,
                      year: t.year ? t.year.slice(0, 4) : item.metadata.year,
                      genre: t.genre || item.metadata.genre,
                      composer: t.composer || item.metadata.composer,
                      publisher: t.publisher || item.metadata.publisher,
                      copyright: t.copyright || item.metadata.copyright,
                      comment: t.comment || item.metadata.comment,
                      isrc: t.isrc || item.metadata.isrc,
                      bpm: t.bpm && Number.isFinite(Number(t.bpm)) ? Math.round(Number(t.bpm)) : item.metadata.bpm,
                      musicalKey: t.musicalKey || item.metadata.musicalKey,
                    },
                  };
                })
              );
            }
          }
        }
      } catch {
        // graceful fallback to client-probed durations
      } finally {
        setIsProbing(false);
      }
    },
    [albumMeta, items, showToast]
  );

  const handleCoverUpload = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      setCoverFile(file);
      const url = URL.createObjectURL(file);
      setAlbumMeta((prev) => ({
        ...prev,
        coverArtName: file.name,
        coverArtUrl: url,
      }));
      showToast(`Attached album cover art: ${file.name}`);
    },
    [showToast]
  );

  const updateActiveItem = useCallback(
    (updater: (item: AlbumTrackItem) => AlbumTrackItem) => {
      if (!activeItem) return;
      setItems((prev) => prev.map((it) => (it.id === activeItem.id ? updater(it) : it)));
    },
    [activeItem]
  );

  const moveItem = useCallback((idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return autoNumberAlbumTracks(next);
    });
  }, []);

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = autoNumberAlbumTracks(prev.filter((i) => i.id !== id));
        if (selectedItemId === id) {
          setSelectedItemId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [selectedItemId]
  );

  const handleRunTool500 = useCallback(
    (featureId: string) => {
      const result = executeAvUltra500Feature(featureId, {
        items,
        selectedItemId: activeItem?.id ?? null,
        albumMeta,
        exportOptions,
      });
      if (!result.applied) {
        showToast(result.summary, 'error');
        return;
      }
      if (result.nextItems) setItems(result.nextItems);
      if (result.nextAlbumMeta) setAlbumMeta(result.nextAlbumMeta);
      if (result.nextExportOptions) setExportOptions(result.nextExportOptions);
      if (result.downloadFile) {
        triggerTextDownload(
          result.downloadFile.content,
          result.downloadFile.filename,
          result.downloadFile.mime
        );
      }
      setRecentToolIds((prev) => [featureId, ...prev.filter((id) => id !== featureId)].slice(0, 8));
      showToast(result.summary);
    },
    [activeItem?.id, albumMeta, exportOptions, items, showToast]
  );

  const togglePinTool = useCallback((featureId: string) => {
    setPinnedToolIds((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [featureId, ...prev]
    );
  }, []);

  const handleRunMultiFileExport = useCallback(async () => {
    const selected = items.filter((i) => i.selected);
    if (!selected.length) {
      showToast('Select at least one track or media item to export.', 'error');
      return;
    }

    setIsExporting(true);
    setExportProgress({ done: 0, total: selected.length, label: 'Preparing multi-file batch...' });
    setItems((prev) =>
      prev.map((it) =>
        it.selected ? { ...it, exportStatus: 'queued', exportNote: 'Queued' } : it
      )
    );

    const realFiles = selected.filter((i) => !i.isDemo && i.file instanceof File);

    try {
      // Demo-only offline fallback so clicking Export works cleanly even before disk import
      if (realFiles.length === 0) {
        let completed = 0;
        for (const item of selected) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id ? { ...it, exportStatus: 'processing', exportNote: 'Mastering...' } : it
            )
          );
          const spec = resolveTrackOutputFormat(item, exportOptions);
          const filename = buildSanitizedTrackFilename(
            item,
            exportOptions.filenamePattern,
            item.kind === 'audio' ? 'wav' : spec.ext
          );
          if (exportOptions.mode === 'individual') {
            const wav = buildDemoWavBlob(computeTrimmedDurationSec(item), 196 + completed * 32);
            triggerBrowserBlobDownload(wav, filename.replace(/\.[^.]+$/, '.wav'));
          }
          completed += 1;
          setExportProgress({
            done: completed,
            total: selected.length,
            label: `Rendered ${completed}/${selected.length}: ${item.metadata.title}`,
          });
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id ? { ...it, exportStatus: 'done', exportNote: 'Ready' } : it
            )
          );
        }

        if (exportOptions.mode === 'zip') {
          if (exportOptions.includeManifestJson) {
            triggerTextDownload(
              JSON.stringify(
                {
                  studio: 'TRGVC Studio',
                  album: albumMeta,
                  exportOptions,
                  tracks: selected.map((s) => ({
                    title: s.metadata.title,
                    metadata: s.metadata,
                    trimStartSec: s.trimStartSec,
                    trimEndSec: s.trimEndSec,
                    audioEdit: s.audioEdit,
                    videoEdit: s.videoEdit,
                  })),
                },
                null,
                2
              ),
              `${sanitizeFilenameSegment(albumMeta.albumTitle || 'album')}-manifest.json`,
              'application/json'
            );
          }
          if (exportOptions.includeM3u8) {
            triggerTextDownload(
              generateAlbumM3u8(albumMeta, selected, exportOptions),
              `${sanitizeFilenameSegment(albumMeta.albumTitle || 'album')}.m3u8`,
              'audio/x-mpegurl'
            );
          }
          if (exportOptions.includeCueSheet) {
            triggerTextDownload(
              generateAlbumCueSheet(albumMeta, selected, exportOptions),
              `${sanitizeFilenameSegment(albumMeta.albumTitle || 'album')}.cue`,
              'text/plain'
            );
          }
        }
        showToast(
          `Demo album batch completed (${selected.length} items). Import your own audio/video/pictures for full FFmpeg rendering!`
        );
        return;
      }

      if (exportOptions.mode === 'zip') {
        setExportProgress({
          done: 0,
          total: realFiles.length,
          label: `Mastering & packaging ${realFiles.length} files into Album ZIP...`,
        });
        setItems((prev) =>
          prev.map((it) =>
            realFiles.some((r) => r.id === it.id)
              ? { ...it, exportStatus: 'processing', exportNote: 'FFmpeg...' }
              : it
          )
        );

        const form = new FormData();
        realFiles.forEach((item) => {
          if (item.file) form.append('files', item.file, item.filename);
        });
        if (coverFile) {
          form.append('cover', coverFile, coverFile.name);
        }
        form.append(
          'manifest',
          JSON.stringify({
            mode: 'zip',
            albumMeta,
            exportOptions,
            items: realFiles.map(({ file: _f, objectUrl: _u, ...rest }) => rest),
          })
        );

        const resp = await fetch('/api/album-batch/export', { method: 'POST', body: form });
        if (!resp.ok) {
          const errJson = (await resp.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errJson?.error || `Server export failed (${resp.status})`);
        }
        const blob = await resp.blob();
        const zipFilename = `${sanitizeFilenameSegment(albumMeta.albumTitle || 'TRGVC_Album')}.zip`;
        triggerBrowserBlobDownload(blob, zipFilename);

        setExportProgress({
          done: realFiles.length,
          total: realFiles.length,
          label: `Downloaded ${zipFilename}`,
        });
        setItems((prev) =>
          prev.map((it) =>
            realFiles.some((r) => r.id === it.id)
              ? { ...it, exportStatus: 'done', exportNote: 'In ZIP' }
              : it
          )
        );
        showToast(`Exported ${realFiles.length} mastered files in ${zipFilename}`);
      } else {
        // Simultaneous Individual Multi-File Export with bounded parallelism
        let doneCount = 0;
        let cursor = 0;
        const maxWorkers = Math.max(1, Math.min(exportOptions.concurrency, realFiles.length));

        const worker = async () => {
          while (cursor < realFiles.length) {
            const idx = cursor;
            cursor += 1;
            const item = realFiles[idx];
            if (!item.file) continue;

            setItems((prev) =>
              prev.map((it) =>
                it.id === item.id ? { ...it, exportStatus: 'processing', exportNote: 'Rendering...' } : it
              )
            );

            const form = new FormData();
            form.append('files', item.file, item.filename);
            if (coverFile) form.append('cover', coverFile, coverFile.name);
            const { file: _f, objectUrl: _u, ...cleanItem } = item;
            form.append(
              'manifest',
              JSON.stringify({
                mode: 'single',
                albumMeta,
                exportOptions,
                items: [cleanItem],
              })
            );

            const resp = await fetch('/api/album-batch/export', { method: 'POST', body: form });
            if (!resp.ok) {
              const errJson = (await resp.json().catch(() => null)) as { error?: string } | null;
              setItems((prev) =>
                prev.map((it) =>
                  it.id === item.id
                    ? { ...it, exportStatus: 'error', exportNote: errJson?.error || 'Failed' }
                    : it
                )
              );
              continue;
            }
            const blob = await resp.blob();
            const spec = resolveTrackOutputFormat(item, exportOptions);
            const outName = buildSanitizedTrackFilename(item, exportOptions.filenamePattern, spec.ext);
            triggerBrowserBlobDownload(blob, outName);

            doneCount += 1;
            setExportProgress({
              done: doneCount,
              total: realFiles.length,
              label: `Downloaded ${doneCount}/${realFiles.length}: ${outName}`,
            });
            setItems((prev) =>
              prev.map((it) =>
                it.id === item.id ? { ...it, exportStatus: 'done', exportNote: 'Exported' } : it
              )
            );
          }
        };

        await Promise.all(Array.from({ length: maxWorkers }, () => worker()));
        showToast(`Simultaneously exported ${doneCount} of ${realFiles.length} files`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Batch export error', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [albumMeta, coverFile, exportOptions, items, showToast]);

  if (!isOpen) return null;

  const selectedCount = items.filter((i) => i.selected).length;
  const previewTrackName = activeItem
    ? buildSanitizedTrackFilename(
        activeItem,
        exportOptions.filenamePattern,
        resolveTrackOutputFormat(activeItem, exportOptions).ext
      )
    : '01 - TRGVC - Track.flac';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Album and Multi-File Batch Studio"
      data-testid="album-batch-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-2 md:p-4"
    >
      <div className="w-full max-w-[1380px] h-[92vh] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] rounded-[6px] shadow-2xl flex flex-col overflow-hidden text-[var(--studio-ink)]">
        {/* Top Adobe Studio Header */}
        <div className="h-12 px-3.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] bg-[#001e36] border border-[#31a8ff] text-[#31a8ff] shrink-0">
              <Disc3 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[13px] font-bold tracking-tight truncate">
                  Album &amp; Multi-File Batch Studio
                </h2>
                <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--studio-accent)]/15 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/35">
                  500+ A/V Tools
                </span>
                <span className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Multi-Import · Album Master · Batch Export
                </span>
              </div>
              <p className="text-[10.5px] text-[var(--studio-ink-muted)] truncate">
                Import multiple Audio, Video &amp; Pictures · Edit, Trim, Master, Tag Full Albums &amp; Export Simultaneously
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="album-import-multi-btn"
              onClick={() => multiMediaInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import Multi Media</span>
            </button>
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              className="hidden xl:inline-flex items-center gap-1 px-2 py-1.5 rounded-[4px] text-[11px] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]"
            >
              <Music className="w-3 h-3" aria-hidden="true" />
              <span>+ Audio</span>
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="hidden xl:inline-flex items-center gap-1 px-2 py-1.5 rounded-[4px] text-[11px] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]"
            >
              <Film className="w-3 h-3" aria-hidden="true" />
              <span>+ Video</span>
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="hidden xl:inline-flex items-center gap-1 px-2 py-1.5 rounded-[4px] text-[11px] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]"
            >
              <ImageIcon className="w-3 h-3" aria-hidden="true" />
              <span>+ Pictures</span>
            </button>

            <button
              type="button"
              data-testid="album-header-export-btn"
              disabled={isExporting || selectedCount === 0}
              onClick={() => {
                setActiveTab('export');
                void handleRunMultiFileExport();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Export ({selectedCount})</span>
            </button>

            <button
              type="button"
              data-testid="album-batch-close-btn"
              onClick={onClose}
              aria-label="Close Album Batch Studio"
              className="p-1.5 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Hidden Multi-File Inputs */}
          <input
            ref={multiMediaInputRef}
            type="file"
            multiple
            accept="audio/*,video/*,image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={audioInputRef}
            type="file"
            multiple
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            multiple
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={imageInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleCoverUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {/* Toast feedback bar */}
        {toast && (
          <div
            role="status"
            data-testid="album-batch-toast"
            className={`px-3.5 py-1.5 text-[11px] flex items-center justify-between border-b shrink-0 ${
              toast.kind === 'error'
                ? 'bg-red-950/70 border-red-500/40 text-red-200'
                : 'bg-[#001e36] border-[#31a8ff]/40 text-sky-100'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{toast.message}</span>
            </span>
            <button type="button" onClick={() => setToast(null)} className="opacity-75 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Two-Column Workstation */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT COLUMN: Album Header + Multi-File Queue (7 cols) */}
          <div
            className={`lg:col-span-7 flex flex-col min-h-0 border-r border-[var(--studio-border)] transition-colors ${
              isDragging ? 'bg-[var(--studio-accent)]/10' : 'bg-[var(--studio-bg)]'
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleImportFiles(e.dataTransfer.files);
              }
            }}
          >
            {/* Album-Wide Metadata Strip */}
            <div className="p-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] shrink-0">
              <div className="flex items-start gap-3">
                {/* Album Cover Art Slot */}
                <button
                  type="button"
                  data-testid="album-cover-upload-btn"
                  onClick={() => coverInputRef.current?.click()}
                  title="Upload Album Cover Art (embedded in audio tags or muxed to video)"
                  className="w-20 h-20 rounded-[4px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-bg)] hover:border-[var(--studio-accent)] flex flex-col items-center justify-center overflow-hidden shrink-0 group relative"
                >
                  {albumMeta.coverArtUrl ? (
                    <img
                      src={albumMeta.coverArtUrl}
                      alt="Album Cover"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <ImageIcon className="w-5 h-5 text-[var(--studio-ink-muted)] group-hover:text-[var(--studio-accent)]" />
                      <span className="text-[9.5px] text-[var(--studio-ink-muted)] mt-1">Cover Art</span>
                    </>
                  )}
                </button>

                {/* Album-Wide Fields */}
                <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <label className="flex flex-col gap-0.5 col-span-2 sm:col-span-1">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Album Title
                    </span>
                    <input
                      type="text"
                      data-testid="album-meta-title-input"
                      value={albumMeta.albumTitle}
                      onChange={(e) => setAlbumMeta((p) => ({ ...p, albumTitle: e.target.value }))}
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Album Artist
                    </span>
                    <input
                      type="text"
                      data-testid="album-meta-artist-input"
                      value={albumMeta.albumArtist}
                      onChange={(e) => setAlbumMeta((p) => ({ ...p, albumArtist: e.target.value }))}
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Genre
                    </span>
                    <input
                      type="text"
                      value={albumMeta.genre}
                      onChange={(e) => setAlbumMeta((p) => ({ ...p, genre: e.target.value }))}
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Year
                    </span>
                    <input
                      type="text"
                      value={albumMeta.year}
                      onChange={(e) => setAlbumMeta((p) => ({ ...p, year: e.target.value }))}
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Publisher / Label
                    </span>
                    <input
                      type="text"
                      value={albumMeta.publisher}
                      onChange={(e) => setAlbumMeta((p) => ({ ...p, publisher: e.target.value }))}
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                    />
                  </label>
                  <div className="flex items-end gap-1">
                    <button
                      type="button"
                      data-testid="album-sync-meta-btn"
                      onClick={() => {
                        setItems((prev) => applyAlbumMetadataToAll(prev, albumMeta));
                        showToast(`Synced album metadata to all ${items.length} tracks`);
                      }}
                      className="flex-1 px-2 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)]/20 hover:bg-[var(--studio-accent)]/35 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40 whitespace-nowrap"
                    >
                      Sync All Tags
                    </button>
                    <button
                      type="button"
                      data-testid="album-autonumber-btn"
                      onClick={() => {
                        setItems((prev) => autoNumberAlbumTracks(prev));
                        showToast('Auto-numbered all tracks 01..NN');
                      }}
                      className="px-2 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]"
                      title="Auto-Number Tracks 01..NN"
                    >
                      01..N
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Queue Filter / Bulk Bar */}
            <div className="px-3 py-1.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[var(--studio-ink)]">
                  Media Queue ({items.length})
                </span>
                <span className="text-[var(--studio-ink-muted)] font-mono text-[10.5px]">
                  {selectedCount} selected · {formatTimeMMSS(exportEstimate.totalDurationSec)}
                </span>
                {isProbing && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--studio-accent-strong)]">
                    <Loader2 className="w-3 h-3 animate-spin" /> Probing files...
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {(['all', 'audio', 'video', 'image'] as const).map((filterKind) => (
                  <button
                    key={filterKind}
                    type="button"
                    onClick={() =>
                      setItems((prev) =>
                        prev.map((it) => ({
                          ...it,
                          selected: filterKind === 'all' ? true : it.kind === filterKind,
                        }))
                      )
                    }
                    className="px-1.5 py-0.5 text-[10px] uppercase font-mono rounded bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)]"
                  >
                    {filterKind}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    if (activeItem) {
                      setItems((prev) => applyMasteringToAll(prev, activeItem, false));
                      showToast(`Copied mastering & edit chain from "${activeItem.metadata.title}" to all`);
                    }
                  }}
                  className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/30 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/35"
                >
                  Apply Master to All
                </button>
              </div>
            </div>

            {/* Track & Multi-Media Queue List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {items.length === 0 ? (
                <div
                  data-testid="album-batch-empty-state"
                  className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-6 py-8 rounded-[5px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-panel)]/55 space-y-2.5"
                >
                  <Upload className="w-6 h-6 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-[12.5px] font-semibold text-[var(--studio-ink)]">
                      Media queue is empty
                    </p>
                    <p className="text-[11px] text-[var(--studio-ink-muted)] max-w-xs">
                      Drop audio tracks, videos, or cover images here to batch master, tag, and export.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => multiMediaInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11px] font-semibold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Import Files</span>
                  </button>
                </div>
              ) : (
                items.map((item, idx) => {
                const isSelectedRow = activeItem?.id === item.id;
                const effDur = computeTrimmedDurationSec(item);
                const isTrimmed = item.trimStartSec > 0.05 || item.trimEndSec < item.durationSec - 0.05;
                return (
                  <div
                    key={item.id}
                    data-testid={`album-track-row-${idx}`}
                    onClick={() => setSelectedItemId(item.id)}
                    className={`rounded-[4px] p-2 border cursor-pointer transition-colors flex items-center gap-2 ${
                      isSelectedRow
                        ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/60'
                        : 'bg-[var(--studio-panel)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it) => (it.id === item.id ? { ...it, selected: e.target.checked } : it))
                        )
                      }
                      aria-label={`Select ${item.metadata.title}`}
                      className="accent-[var(--studio-accent)] w-3.5 h-3.5 shrink-0"
                    />

                    <span className="w-6 text-center font-mono text-[11px] font-bold text-[var(--studio-ink-muted)] shrink-0">
                      {String(item.metadata.trackNumber).padStart(2, '0')}
                    </span>

                    <span
                      className={`px-1.5 py-0.5 text-[9.5px] font-mono font-bold uppercase rounded shrink-0 ${
                        item.kind === 'video'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/35'
                          : item.kind === 'image'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                            : 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                      }`}
                    >
                      {item.kind}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-semibold truncate">{item.metadata.title}</span>
                        {item.isDemo && (
                          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-white/10 text-[var(--studio-ink-muted)]">
                            DEMO
                          </span>
                        )}
                        {isTrimmed && (
                          <span className="text-[9px] font-mono px-1 rounded bg-amber-500/20 text-amber-300">
                            TRIM
                          </span>
                        )}
                        {item.exportStatus === 'done' && (
                          <span className="text-[9px] font-mono px-1 rounded bg-emerald-500/20 text-emerald-300">
                            {item.exportNote || 'DONE'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-[var(--studio-ink-muted)] font-mono truncate">
                        <span>{item.metadata.artist}</span>
                        <span>·</span>
                        <span>
                          {formatTimeMMSS(item.trimStartSec)}–{formatTimeMMSS(item.trimEndSec)} ({effDur}s)
                        </span>
                        <span>·</span>
                        <span>{item.audioEdit.loudnessLufs} LUFS</span>
                        {item.metadata.bpm ? <span>· {item.metadata.bpm} BPM</span> : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {item.file && item.kind === 'audio' && onLoadAudioToStage && (
                        <button
                          type="button"
                          title="Send audio track to main Visualizer Stage"
                          onClick={() => {
                            if (item.file) {
                              onLoadAudioToStage(item.file);
                              showToast(`Loaded "${item.metadata.title}" onto main stage`);
                            }
                          }}
                          className="p-1 rounded hover:bg-[var(--studio-hover)] text-[var(--studio-accent-strong)]"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {item.file && item.kind === 'image' && onLoadImageToStage && (
                        <button
                          type="button"
                          title="Set picture as main Stage background"
                          onClick={() => {
                            if (item.file) {
                              onLoadImageToStage(item.file);
                              showToast(`Loaded "${item.metadata.title}" as stage background`);
                            }
                          }}
                          className="p-1 rounded hover:bg-[var(--studio-hover)] text-amber-300"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Move Up"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1 rounded hover:bg-[var(--studio-hover)] disabled:opacity-30 text-[var(--studio-ink-muted)]"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Move Down"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1 rounded hover:bg-[var(--studio-hover)] disabled:opacity-30 text-[var(--studio-ink-muted)]"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Duplicate"
                        onClick={() => {
                          setSelectedItemId(item.id);
                          const res = executeAvUltra500Feature('av500-audio-trim-edit-20', {
                            items,
                            selectedItemId: item.id,
                            albumMeta,
                            exportOptions,
                          });
                          if (res.nextItems) setItems(res.nextItems);
                          showToast(res.summary);
                        }}
                        className="p-1 rounded hover:bg-[var(--studio-hover)] text-[var(--studio-ink-muted)]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Remove from queue"
                        onClick={() => removeItem(item.id)}
                        className="p-1 rounded hover:bg-red-500/20 text-[var(--studio-ink-muted)] hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
                })
              )}

              {/* Drag-and-Drop Footer Strip */}
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => multiMediaInputRef.current?.click()}
                  className="w-full py-4 px-3 rounded-[4px] border border-dashed border-[var(--studio-border-strong)] hover:border-[var(--studio-accent)] bg-[var(--studio-panel)]/50 text-center transition-colors flex flex-col items-center justify-center gap-1"
                >
                  <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    <Plus className="w-4 h-4 text-[var(--studio-accent)]" />
                    <span>Drop or Click to Import Multiple Audio, Video &amp; Picture Files (up to 40 at once)</span>
                  </div>
                  <span className="text-[10px] text-[var(--studio-ink-muted)]">
                    Supports WAV, FLAC, MP3, M4A, OGG, MP4, MOV, MKV, WebM, AVI, PNG, JPG, WebP
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: 4-Tab Inspector (5 cols) */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-[var(--studio-panel)]">
            {/* Inspector Tabs */}
            <div className="grid grid-cols-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] shrink-0">
              {(
                [
                  { id: 'edit', label: 'Edit & Trim', icon: Scissors },
                  { id: 'metadata', label: 'Metadata', icon: Tag },
                  { id: 'tools500', label: '500+ Tools', icon: Sparkles },
                  { id: 'export', label: 'Multi-Export', icon: FolderArchive },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`album-tab-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-2.5 px-2 text-[11px] font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                      active
                        ? 'border-[var(--studio-accent)] text-[var(--studio-ink)] bg-[var(--studio-panel)]'
                        : 'border-transparent text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Edit, Trim & Mastering */}
            {(activeTab === 'edit' || activeTab === 'metadata') && !activeItem && (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[var(--studio-ink-muted)] space-y-1.5">
                <p className="text-[12px] font-semibold text-[var(--studio-ink-secondary)]">
                  No file selected
                </p>
                <p className="text-[11px] max-w-xs leading-relaxed">
                  Import audio, video, or picture files into the queue to edit trim bounds, mastering settings, and embedded tags.
                </p>
              </div>
            )}
            {activeTab === 'edit' && activeItem && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[11.5px]">
                {/* Trim Section */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                      <span>Trim &amp; Cut — {activeItem.metadata.title}</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--studio-accent-strong)]">
                      Out: {formatTimeMMSS(computeTrimmedDurationSec(activeItem))}
                    </span>
                  </div>

                  {/* Visual Trim Range Bar */}
                  <div className="h-3 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] relative overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 bg-[var(--studio-accent)]/60"
                      style={{
                        left: `${(activeItem.trimStartSec / Math.max(0.5, activeItem.durationSec)) * 100}%`,
                        width: `${
                          ((activeItem.trimEndSec - activeItem.trimStartSec) /
                            Math.max(0.5, activeItem.durationSec)) *
                          100
                        }%`,
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--studio-ink-muted)]">
                        <span>Trim In</span>
                        <span className="font-mono">{formatTimeMMSS(activeItem.trimStartSec)}</span>
                      </div>
                      <input
                        type="range"
                        data-testid="album-trim-start-slider"
                        min={0}
                        max={Math.max(0.5, activeItem.trimEndSec - 0.2)}
                        step={0.1}
                        value={activeItem.trimStartSec}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          updateActiveItem((it) => ({
                            ...it,
                            trimStartSec: clampNum(v, 0, it.trimEndSec - 0.2, 0),
                          }));
                        }}
                        className="w-full accent-[var(--studio-accent)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--studio-ink-muted)]">
                        <span>Trim Out</span>
                        <span className="font-mono">{formatTimeMMSS(activeItem.trimEndSec)}</span>
                      </div>
                      <input
                        type="range"
                        data-testid="album-trim-end-slider"
                        min={Math.min(activeItem.durationSec, activeItem.trimStartSec + 0.2)}
                        max={Math.max(0.5, activeItem.durationSec)}
                        step={0.1}
                        value={activeItem.trimEndSec}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          updateActiveItem((it) => ({
                            ...it,
                            trimEndSec: clampNum(v, it.trimStartSec + 0.2, it.durationSec, it.durationSec),
                          }));
                        }}
                        className="w-full accent-[var(--studio-accent)]"
                      />
                    </label>
                  </div>

                  {/* Quick Trim Chips */}
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {[
                      { label: '15s Hook', id: 'av500-audio-trim-edit-11' },
                      { label: '30s Teaser', id: 'av500-audio-trim-edit-12' },
                      { label: '60s Reel', id: 'av500-audio-trim-edit-14' },
                      { label: 'Split 50/50', id: 'av500-audio-trim-edit-19' },
                      { label: 'Trim Head 1.5s', id: 'av500-audio-trim-edit-02' },
                      { label: 'Reset Trim', id: 'av500-audio-trim-edit-09' },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleRunTool500(btn.id)}
                        className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audio Mastering Section */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-sky-400" />
                      <span>Audio Mastering &amp; DSP Chain</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setItems((prev) => applyMasteringToAll(prev, activeItem, false));
                        showToast('Applied active mastering chain to entire album');
                      }}
                      className="text-[10px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      Clone to Full Album
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    {[
                      { label: 'Gain (dB)', key: 'gainDb', min: -18, max: 12, step: 0.5, unit: ' dB' },
                      { label: 'Target LUFS', key: 'loudnessLufs', min: -23, max: -6, step: 0.5, unit: ' LUFS' },
                      { label: 'Bass EQ', key: 'bassDb', min: -12, max: 12, step: 0.5, unit: ' dB' },
                      { label: 'Mid EQ', key: 'midDb', min: -12, max: 12, step: 0.5, unit: ' dB' },
                      { label: 'Treble EQ', key: 'trebleDb', min: -12, max: 12, step: 0.5, unit: ' dB' },
                      { label: 'Stereo Width', key: 'stereoWidthPct', min: 0, max: 200, step: 5, unit: '%' },
                      { label: 'Fade In', key: 'fadeInSec', min: 0, max: 10, step: 0.2, unit: 's' },
                      { label: 'Fade Out', key: 'fadeOutSec', min: 0, max: 10, step: 0.2, unit: 's' },
                      { label: 'Tempo / Speed', key: 'speed', min: 0.5, max: 2.0, step: 0.05, unit: 'x' },
                      { label: 'High-Pass Hz', key: 'highPassHz', min: 0, max: 200, step: 5, unit: ' Hz' },
                    ].map((ctrl) => {
                      const val = Number(activeItem.audioEdit[ctrl.key as keyof typeof activeItem.audioEdit]);
                      return (
                        <label key={ctrl.key} className="space-y-0.5">
                          <div className="flex justify-between text-[10px] text-[var(--studio-ink-muted)]">
                            <span>{ctrl.label}</span>
                            <span className="font-mono text-[var(--studio-ink)]">
                              {val}
                              {ctrl.unit}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            step={ctrl.step}
                            value={val}
                            onChange={(e) => {
                              const num = Number(e.target.value);
                              updateActiveItem((it) => ({
                                ...it,
                                audioEdit: { ...it.audioEdit, [ctrl.key]: num },
                              }));
                            }}
                            className="w-full accent-[var(--studio-accent)]"
                          />
                        </label>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                    {(
                      [
                        ['normalize', 'Loudnorm'],
                        ['compressor', 'Bus Comp'],
                        ['deEsser', 'De-Esser'],
                        ['noiseReduction', 'De-Noise'],
                      ] as const
                    ).map(([key, label]) => {
                      const checked = Boolean(activeItem.audioEdit[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            updateActiveItem((it) => ({
                              ...it,
                              audioEdit: { ...it.audioEdit, [key]: !checked },
                            }))
                          }
                          className={`px-2 py-1 rounded text-[10.5px] font-medium border transition-colors ${
                            checked
                              ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                              : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                          }`}
                        >
                          {checked ? '✓ ' : ''}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Video / Picture Edit Section */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-purple-400" />
                    <span>Video &amp; Picture Output Controls</span>
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Canvas</span>
                      <select
                        value={`${activeItem.videoEdit.width}x${activeItem.videoEdit.height}`}
                        onChange={(e) => {
                          const [w, h] = e.target.value.split('x').map(Number);
                          updateActiveItem((it) => ({
                            ...it,
                            videoEdit: { ...it.videoEdit, width: w, height: h },
                          }));
                        }}
                        className="w-full px-1.5 py-1 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        <option value="3840x2160">4K 16:9 (3840×2160)</option>
                        <option value="2560x1440">2K 16:9 (2560×1440)</option>
                        <option value="1920x1080">1080p (1920×1080)</option>
                        <option value="1280x720">720p (1280×720)</option>
                        <option value="1080x1920">Vertical 9:16 (1080×1920)</option>
                        <option value="1080x1080">Square 1:1 (1080×1080)</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Frame Rate</span>
                      <select
                        value={activeItem.videoEdit.fps}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            videoEdit: { ...it.videoEdit, fps: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-1.5 py-1 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        <option value={24}>24 fps Cinema</option>
                        <option value={25}>25 fps PAL</option>
                        <option value={30}>30 fps Standard</option>
                        <option value={60}>60 fps Smooth</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Color Grade</span>
                      <select
                        value={activeItem.videoEdit.colorPreset}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            videoEdit: {
                              ...it.videoEdit,
                              colorPreset: e.target.value as AlbumVideoColorPreset,
                            },
                          }))
                        }
                        className="w-full px-1.5 py-1 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        <option value="neutral">Neutral Rec.709</option>
                        <option value="cinema-teal">Cinema Teal</option>
                        <option value="vivid-hdr">Vivid HDR</option>
                        <option value="noir-mono">Noir B&amp;W</option>
                        <option value="warm-film">Warm 35mm Film</option>
                        <option value="neon-night">Neon Night</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Track Metadata Editor */}
            {activeTab === 'metadata' && activeItem && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-[11.5px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Track #{String(activeItem.metadata.trackNumber).padStart(2, '0')} Embedded ID3 / MP4 / FLAC Tags
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => handleRunTool500('av500-metadata-tagging-03')}
                      className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                    >
                      Auto ISRC
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunTool500('av500-metadata-tagging-04')}
                      className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                    >
                      Title Case
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['title', 'Track Title', true],
                      ['artist', 'Track Artist', false],
                      ['album', 'Album Name', false],
                      ['albumArtist', 'Album Artist', false],
                      ['genre', 'Genre', false],
                      ['year', 'Release Year', false],
                      ['composer', 'Composer / Producer', false],
                      ['publisher', 'Publisher / Label', false],
                      ['isrc', 'ISRC Code', false],
                      ['musicalKey', 'Musical Key', false],
                      ['copyright', 'Copyright', true],
                      ['comment', 'Comment / Mastering Note', true],
                    ] as const
                  ).map(([field, label, fullWidth]) => (
                    <label key={field} className={`flex flex-col gap-0.5 ${fullWidth ? 'col-span-2' : ''}`}>
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">{label}</span>
                      <input
                        type="text"
                        data-testid={`track-meta-${field}`}
                        value={String(activeItem.metadata[field] ?? '')}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            metadata: { ...it.metadata, [field]: e.target.value },
                          }))
                        }
                        className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                      />
                    </label>
                  ))}

                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-[var(--studio-ink-muted)]">Track # / Total</span>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={activeItem.metadata.trackNumber}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            metadata: { ...it.metadata, trackNumber: Math.max(1, Number(e.target.value) || 1) },
                          }))
                        }
                        className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={activeItem.metadata.trackTotal}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            metadata: { ...it.metadata, trackTotal: Math.max(1, Number(e.target.value) || 1) },
                          }))
                        }
                        className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)]"
                      />
                    </div>
                  </label>

                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-[var(--studio-ink-muted)]">BPM</span>
                    <input
                      type="number"
                      min={30}
                      max={300}
                      value={activeItem.metadata.bpm ?? ''}
                      onChange={(e) =>
                        updateActiveItem((it) => ({
                          ...it,
                          metadata: {
                            ...it.metadata,
                            bpm: e.target.value ? Number(e.target.value) : null,
                          },
                        }))
                      }
                      className="px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)]"
                    />
                  </label>
                </div>

                {/* Quick Sidecar Exports */}
                <div className="pt-2 border-t border-[var(--studio-border)] flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRunTool500('av500-metadata-tagging-47')}
                    className="px-2.5 py-1 text-[10.5px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                  >
                    Download JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunTool500('av500-metadata-tagging-48')}
                    className="px-2.5 py-1 text-[10.5px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                  >
                    Download CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunTool500('av500-metadata-tagging-49')}
                    className="px-2.5 py-1 text-[10.5px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                  >
                    Download .CUE
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunTool500('av500-metadata-tagging-50')}
                    className="px-2.5 py-1 text-[10.5px] rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]"
                  >
                    Download .M3U8
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: 500 Extra A/V Features & Optimizations */}
            {activeTab === 'tools500' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-2.5 border-b border-[var(--studio-border)] space-y-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-ink-muted)]" />
                      <input
                        type="text"
                        data-testid="av500-search-input"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                        placeholder="Search 500 A/V trimming, editing, mastering & optimization tools..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] outline-none"
                      />
                    </div>
                    <span
                      data-testid="av500-result-count"
                      className="px-2 py-1 text-[10.5px] font-mono rounded bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[var(--studio-accent-strong)] shrink-0"
                    >
                      {filteredTools.length} / {AV_ULTRA_500_FEATURES.length}
                    </span>
                  </div>

                  {/* Category Filter Chips */}
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setToolCategory('all')}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${
                        toolCategory === 'all'
                          ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                          : 'bg-[var(--studio-bg)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                      }`}
                    >
                      All (500)
                    </button>
                    {AV_ULTRA_500_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`av500-cat-${cat.id}`}
                        onClick={() => setToolCategory(cat.id)}
                        className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${
                          toolCategory === cat.id
                            ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-bg)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                        }`}
                      >
                        {cat.shortLabel} (50)
                      </button>
                    ))}
                  </div>

                  {/* Pinned Quick Bar */}
                  {pinnedToolIds.length > 0 && !toolSearch && toolCategory === 'all' && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      <span className="text-[9.5px] uppercase font-mono text-[var(--studio-ink-muted)] shrink-0">
                        Pinned:
                      </span>
                      {pinnedToolIds.map((pid) => {
                        const feat = AV_ULTRA_500_FEATURES.find((f) => f.id === pid);
                        if (!feat) return null;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => handleRunTool500(pid)}
                            className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/30 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/35 whitespace-nowrap shrink-0"
                          >
                            #{feat.number} {feat.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Scrollable 500 Tool Cards */}
                <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                  {filteredTools.map((feat) => {
                    const isPinned = pinnedToolIds.includes(feat.id);
                    const isRecent = recentToolIds[0] === feat.id;
                    return (
                      <div
                        key={feat.id}
                        data-testid={`av500-tool-${feat.number}`}
                        className={`p-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                          isRecent
                            ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)]/55'
                            : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                              #{feat.number}
                            </span>
                            <span className="text-[11.5px] font-semibold truncate">{feat.name}</span>
                            <span className="px-1 py-0.2 text-[9px] font-mono rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-accent-strong)] shrink-0">
                              {feat.badge}
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--studio-ink-muted)] truncate mt-0.5">
                            {feat.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePinTool(feat.id)}
                            aria-label={`Pin ${feat.name}`}
                            className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                              isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            data-testid={`av500-apply-${feat.number}`}
                            onClick={() => handleRunTool500(feat.id)}
                            className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 4: Simultaneous Multi-File Export */}
            {activeTab === 'export' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[11.5px]">
                {/* Delivery Mode */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Simultaneous Multi-File Delivery Mode</span>
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="export-mode-zip"
                      onClick={() => setExportOptions((p) => ({ ...p, mode: 'zip' }))}
                      className={`p-2 rounded-[4px] border text-left transition-colors ${
                        exportOptions.mode === 'zip'
                          ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                          : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                      }`}
                    >
                      <div className="font-semibold text-[11.5px]">Album ZIP Bundle</div>
                      <div className="text-[10px] opacity-80">
                        All mastered files + Cover + .CUE + .M3U8 in 1 ZIP
                      </div>
                    </button>
                    <button
                      type="button"
                      data-testid="export-mode-individual"
                      onClick={() => setExportOptions((p) => ({ ...p, mode: 'individual' }))}
                      className={`p-2 rounded-[4px] border text-left transition-colors ${
                        exportOptions.mode === 'individual'
                          ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                          : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                      }`}
                    >
                      <div className="font-semibold text-[11.5px]">Simultaneous Multi-Files</div>
                      <div className="text-[10px] opacity-80">
                        Parallel individual file downloads at the same time
                      </div>
                    </button>
                  </div>
                </div>

                {/* Audio & Video Format Selectors */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Audio Output Format</span>
                      <select
                        data-testid="album-export-audio-format"
                        value={exportOptions.audioFormat}
                        onChange={(e) =>
                          setExportOptions((p) => ({
                            ...p,
                            audioFormat: e.target.value as AlbumBatchExportOptions['audioFormat'],
                          }))
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        {ALBUM_AUDIO_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Video Output Format</span>
                      <select
                        data-testid="album-export-video-format"
                        value={exportOptions.videoFormat}
                        onChange={(e) =>
                          setExportOptions((p) => ({
                            ...p,
                            videoFormat: e.target.value as AlbumBatchExportOptions['videoFormat'],
                          }))
                        }
                        className="w-full px-2 py-1.5 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        {ALBUM_VIDEO_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Mux & Sidecar Switches */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {(
                      [
                        ['convertAudioWithCoverToVideo', 'Audio + Cover → Video'],
                        ['convertPicturesToVideo', 'Pictures → Video Clips'],
                        ['embedCoverArt', 'Embed Album Cover Art'],
                        ['includeCueSheet', 'Include .CUE Sheet'],
                        ['includeM3u8', 'Include .M3U8 Playlist'],
                        ['includeManifestJson', 'Include Metadata JSON'],
                      ] as const
                    ).map(([key, label]) => {
                      const val = Boolean(exportOptions[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setExportOptions((p) => ({ ...p, [key]: !val }))}
                          className={`px-2 py-1.5 rounded text-[10.5px] text-left border flex items-center gap-1.5 ${
                            val
                              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)]/60 text-[var(--studio-ink)]'
                              : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                          }`}
                        >
                          <Check className={`w-3 h-3 shrink-0 ${val ? 'opacity-100 text-[var(--studio-accent-strong)]' : 'opacity-20'}`} />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Filename Template & Parallelism */}
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                  <label className="space-y-0.5 block">
                    <div className="flex justify-between text-[10px] text-[var(--studio-ink-muted)]">
                      <span>Output Filename Pattern</span>
                      <span className="font-mono text-[var(--studio-accent-strong)] truncate max-w-[220px]">
                        {previewTrackName}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={exportOptions.filenamePattern}
                      onChange={(e) =>
                        setExportOptions((p) => ({ ...p, filenamePattern: e.target.value }))
                      }
                      className="w-full px-2 py-1 text-[11px] font-mono rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Parallel Workers</span>
                      <select
                        value={exportOptions.concurrency}
                        onChange={(e) =>
                          setExportOptions((p) => ({
                            ...p,
                            concurrency: Number(e.target.value) as 1 | 2 | 4,
                          }))
                        }
                        className="w-full px-2 py-1 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        <option value={1}>1x Sequential (Cool)</option>
                        <option value={2}>2x Parallel (Balanced)</option>
                        <option value={4}>4x Parallel (Workstation)</option>
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Hardware Engine</span>
                      <select
                        value={exportOptions.hwAccel}
                        onChange={(e) =>
                          setExportOptions((p) => ({
                            ...p,
                            hwAccel: e.target.value as AlbumBatchExportOptions['hwAccel'],
                          }))
                        }
                        className="w-full px-2 py-1 text-[11px] rounded bg-[var(--studio-panel)] border border-[var(--studio-border-strong)]"
                      >
                        <option value="auto">Auto GPU / CPU</option>
                        <option value="nvenc">NVIDIA NVENC</option>
                        <option value="qsv">Intel QuickSync QSV</option>
                        <option value="amf">AMD AMF</option>
                        <option value="cpu">CPU Precision</option>
                      </select>
                    </label>
                  </div>
                </div>

                {/* Live Batch Plan Summary & Primary Export Button */}
                <div className="p-3 rounded-[4px] bg-[#001e36]/60 border border-[#31a8ff]/40 space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <div className="text-[10px] text-[var(--studio-ink-muted)]">Selected Files</div>
                      <div className="font-mono text-[13px] font-bold">{exportEstimate.selectedCount}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--studio-ink-muted)]">Est. Output</div>
                      <div className="font-mono text-[13px] font-bold">
                        {exportEstimate.estimatedTotalMb} MB
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--studio-ink-muted)]">Est. Render</div>
                      <div className="font-mono text-[13px] font-bold">
                        ~{exportEstimate.estimatedWallTimeSec}s
                      </div>
                    </div>
                  </div>

                  {isExporting && (
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bg-black/40 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{
                            width: `${
                              exportProgress.total > 0
                                ? Math.max(10, (exportProgress.done / exportProgress.total) * 100)
                                : 20
                            }%`,
                          }}
                        />
                      </div>
                      <p className="text-[10.5px] font-mono text-sky-200 truncate">
                        {exportProgress.label}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="album-start-export-btn"
                    disabled={isExporting || selectedCount === 0}
                    onClick={() => void handleRunMultiFileExport()}
                    className="w-full py-2.5 px-3 rounded-[4px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[12px] flex items-center justify-center gap-2 transition-colors"
                  >
                    {isExporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Processing Multi-File Batch...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>
                          {exportOptions.mode === 'zip'
                            ? `Export Full Album ZIP (${selectedCount} Files)`
                            : `Export ${selectedCount} Files Simultaneously`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
