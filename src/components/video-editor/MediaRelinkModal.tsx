import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderOpen, Link2, X } from 'lucide-react';
import {
  matchRelinkedFilesToMissingMedia,
  type MissingProjectMediaEntry,
} from '../../utils/trgvcProjectFile';

export interface MediaRelinkModalProps {
  isOpen: boolean;
  projectTitle: string;
  missingItems: MissingProjectMediaEntry[];
  onCancel: () => void;
  onApplyRelink: (relinkedFilesByIndex: Record<number, File>) => void;
}

function formatSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaRelinkModal({
  isOpen,
  projectTitle,
  missingItems,
  onCancel,
  onApplyRelink,
}: MediaRelinkModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [matchedFiles, setMatchedFiles] = useState<Record<number, File>>({});

  const matchedCount = useMemo(() => Object.keys(matchedFiles).length, [matchedFiles]);

  if (!isOpen) return null;

  const handlePickFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const candidates = Array.from(files);
    const matchedMap = matchRelinkedFilesToMissingMedia(missingItems, candidates);
    const nextRecord: Record<number, File> = {};
    matchedMap.forEach((file, idx) => {
      nextRecord[idx] = file;
    });
    setMatchedFiles((prev) => ({ ...prev, ...nextRecord }));
  };

  return (
    <div
      data-testid="media-relink-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Relink offline project media"
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[600px] rounded-[6px] bg-[#1a1c20] border border-[#343842] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-4 py-3 border-b border-[#2b2e36] bg-[#21242b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link2 className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-white truncate">
                Relink Offline Media — {projectTitle}
              </h3>
              <p className="text-[11px] text-[#9aa3b2] truncate">
                Select original source files to reconnect {missingItems.length}{' '}
                {missingItems.length === 1 ? 'clip' : 'clips'} before resuming playback.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close media relinker"
            className="p-1.5 rounded-[4px] text-[#9aa3b2] hover:text-white hover:bg-[#2d313b]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto studio-scroll">
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-[5px] bg-[#14161a] border border-[#2b2e36]">
            <div className="text-[11px] text-[#cbd5e1]">
              Matched{' '}
              <span className="font-mono font-semibold text-emerald-300">
                {matchedCount}/{missingItems.length}
              </span>{' '}
              media files
            </div>
            <button
              type="button"
              data-testid="media-relink-pick-btn"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-[4px] bg-[#2d8ceb] hover:bg-[#1f7ad6] text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Locate &amp; Relink Files...
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="video/*,.mp4,.mov,.mkv,.webm,.avi,.m4v"
              className="hidden"
              onChange={(e) => {
                handlePickFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
          </div>

          <div className="space-y-1.5">
            {missingItems.map((item) => {
              const linked = matchedFiles[item.fileIndex];
              return (
                <div
                  key={item.fileIndex}
                  className={`px-3 py-2 rounded-[4px] border flex items-center justify-between gap-3 ${
                    linked
                      ? 'bg-emerald-950/30 border-emerald-500/40'
                      : 'bg-[#14161a] border-[#2b2e36]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] font-mono text-[#8e98a8] truncate">
                      Expected: {formatSizeMb(item.sizeBytes)} · {item.durationSec.toFixed(1)}s
                      {linked ? ` → Linked: ${linked.name}` : ''}
                    </div>
                  </div>
                  {linked ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Linked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-amber-300 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Offline
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#2b2e36] bg-[#1e2027] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-[4px] bg-[#2a2d36] hover:bg-[#353945] text-[#cbd5e1] text-[11px] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="media-relink-apply-btn"
            onClick={() => onApplyRelink(matchedFiles)}
            className="px-3.5 py-1.5 rounded-[4px] bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
          >
            {matchedCount === missingItems.length
              ? 'Apply & Resume Timeline'
              : matchedCount > 0
                ? `Resume with ${matchedCount} Linked`
                : 'Open Offline Anyway'}
          </button>
        </div>
      </div>
    </div>
  );
}
