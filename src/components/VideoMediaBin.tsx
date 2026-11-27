import React, { useState } from 'react';
import { Film, FolderOpen, Layers, Plus, Upload } from 'lucide-react';

export interface MediaBinAssetItem {
  id: string;
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  durationSec: number;
  width: number;
  height: number;
  codecLabel: string;
  previewUrl?: string;
}

export interface VideoMediaBinProps {
  assets: MediaBinAssetItem[];
  isImporting: boolean;
  onTriggerImport: () => void;
  onDropFiles: (files: FileList) => void;
  onAppendToV1: (asset: MediaBinAssetItem) => void;
  onAddToV2Overlay: (asset: MediaBinAssetItem) => void;
  onLoadStarterMultiClip: () => void;
}

const DEMO_BIN_ITEMS: readonly MediaBinAssetItem[] = [
  {
    id: 'demo-bin-1',
    name: 'Studio Cinema Reel A',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 12,
    width: 1920,
    height: 1080,
    codecLabel: 'Demo',
  },
  {
    id: 'demo-bin-2',
    name: 'Wide Stage Camera B',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 8,
    width: 1920,
    height: 1080,
    codecLabel: 'Demo',
  },
  {
    id: 'demo-bin-3',
    name: 'B-Roll Close-Up Reel C',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 6,
    width: 1920,
    height: 1080,
    codecLabel: 'Demo',
  },
];

export function VideoMediaBin({
  assets,
  isImporting,
  onTriggerImport,
  onDropFiles,
  onAppendToV1,
  onAddToV2Overlay,
  onLoadStarterMultiClip,
}: VideoMediaBinProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  const displayList = assets.length > 0 ? assets : DEMO_BIN_ITEMS;

  return (
    <aside
      data-testid="video-media-bin"
      aria-label="Project media bin"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`w-[228px] shrink-0 border-r border-[var(--studio-border)] bg-[var(--studio-panel)] flex flex-col min-h-0 transition-colors ${
        isDragOver ? 'ring-2 ring-inset ring-[var(--studio-accent)] bg-[#112036]' : ''
      }`}
    >
      {/* Header */}
      <div className="h-9 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
            Media Bin
          </h3>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
          {assets.length > 0 ? `${assets.length} files` : 'Demo'}
        </span>
      </div>

      {/* Multi-Video Dropzone & Import Action */}
      <div className="p-2.5 border-b border-[var(--studio-border)] space-y-1.5 shrink-0">
        <button
          type="button"
          data-testid="media-bin-import-btn"
          disabled={isImporting}
          onClick={onTriggerImport}
          className="w-full py-2 px-2.5 rounded-[4px] border border-dashed border-[var(--studio-border-strong)] hover:border-[var(--studio-accent)] bg-[var(--studio-bg)] hover:bg-[#101c2d] text-center flex flex-col items-center justify-center gap-1 transition-colors disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
          <span className="text-[11px] font-semibold text-[var(--studio-ink)]">
            {isImporting ? 'Importing videos...' : 'Import Multiple Videos'}
          </span>
          <span className="text-[9.5px] text-[var(--studio-ink-muted)]">
            Click or drop MP4, MOV, MKV, WebM
          </span>
        </button>

        <button
          type="button"
          data-testid="media-bin-starter-btn"
          onClick={onLoadStarterMultiClip}
          className="w-full py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
        >
          + Load 3-Clip Multi-Video Pack
        </button>
      </div>

      {/* Asset List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        <div className="px-1 text-[10px] font-medium text-[var(--studio-ink-muted)] flex items-center justify-between">
          <span>{assets.length > 0 ? 'Imported Clips' : 'Sample Reels'}</span>
          <span>Add to V1 / V2</span>
        </div>

        {displayList.map((item) => (
          <div
            key={item.id}
            data-testid={`media-bin-item-${item.id}`}
            className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] space-y-1.5 transition-colors"
          >
            <div className="flex items-start gap-1.5 min-w-0">
              <Film className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                  {item.name}
                </div>
                <div className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
                  {item.durationSec.toFixed(1)}s · {item.width}×{item.height} · {item.codecLabel}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onAppendToV1(item)}
                title="Append clip to Main Video Track V1"
                className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)] text-[10px] font-medium text-[var(--studio-ink)] hover:text-white transition-colors"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>Add V1</span>
              </button>
              <button
                type="button"
                onClick={() => onAddToV2Overlay(item)}
                title="Add as Picture-in-Picture / B-Roll on Track V2"
                className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-purple-950/50 hover:bg-purple-600 border border-purple-500/35 hover:border-purple-400 text-[10px] font-medium text-purple-200 hover:text-white transition-colors"
              >
                <Layers className="w-2.5 h-2.5" />
                <span>PiP V2</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Plain-English Workflow Tip Footer */}
      <div className="px-2.5 py-2 border-t border-[var(--studio-border)] bg-[var(--studio-bg)]/60 text-[10px] text-[var(--studio-ink-muted)] leading-snug shrink-0">
        Drag clips on V1 to reorder, pull clip edges to trim, or switch to Razor to cut anywhere.
      </div>
    </aside>
  );
}
