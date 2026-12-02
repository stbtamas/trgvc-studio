export type ChecklistCategory = 'audio' | 'artwork' | 'lyrics' | 'video' | 'release';

export interface ProductionChecklistItem {
  id: string;
  category: ChecklistCategory;
  label: string;
  done: boolean;
  custom?: boolean;
}

export interface ProductionNotesState {
  items: ProductionChecklistItem[];
  notes: string;
  updatedAt: number;
}

export const DEFAULT_PRODUCTION_CHECKLIST: ProductionChecklistItem[] = [
  {
    id: 'chk-audio-lufs',
    category: 'audio',
    label: 'Verify integrated loudness (-14 LUFS streaming / -1 dBTP true peak ceiling)',
    done: false,
  },
  {
    id: 'chk-audio-trim',
    category: 'audio',
    label: 'Check track head/tail silence, fades, and mono compatibility',
    done: false,
  },
  {
    id: 'chk-release-metadata',
    category: 'release',
    label: 'Complete official release metadata (ISRC, UPC, ℗/© lines, songwriter splits)',
    done: false,
  },
  {
    id: 'chk-artwork-cover',
    category: 'artwork',
    label: 'Finalize cover art (3000×3000 px RGB or 4K upscaled backdrop)',
    done: false,
  },
  {
    id: 'chk-lyrics-sync',
    category: 'lyrics',
    label: 'Proofread and time-align full song lyrics & cues',
    done: false,
  },
  {
    id: 'chk-video-master',
    category: 'video',
    label: 'Render 16:9 YouTube master and 9:16 vertical Shorts/Reels cut',
    done: false,
  },
  {
    id: 'chk-release-promo',
    category: 'release',
    label: 'Prepare streaming pitch copy, credits sheet, and social release kit',
    done: false,
  },
];

export function createDefaultProductionNotes(): ProductionNotesState {
  return {
    items: DEFAULT_PRODUCTION_CHECKLIST.map((item) => ({ ...item })),
    notes: '',
    updatedAt: Date.now(),
  };
}

export function computeChecklistProgress(items: ProductionChecklistItem[]): {
  completed: number;
  total: number;
  percent: number;
} {
  const total = items.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const completed = items.filter((item) => item.done).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

export function formatTimecodeStamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalTenths = Math.floor(safe * 10 + 1e-6);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}]`;
}

export function appendTimecodedNoteLine(existingNotes: string, seconds: number, label = ''): string {
  const stamp = formatTimecodeStamp(seconds);
  const entry = label.trim() ? `${stamp} ${label.trim()}` : `${stamp} `;
  const trimmed = existingNotes.trimEnd();
  return trimmed ? `${trimmed}\n${entry}` : entry;
}

export function exportProductionNotesMarkdown(input: {
  projectName: string;
  trackTitle?: string;
  artistName?: string;
  state: ProductionNotesState;
}): string {
  const progress = computeChecklistProgress(input.state.items);
  const lines: string[] = [
    `# ${input.projectName || 'TRGVC Studio Release'} — Production Checklist & Notes`,
    '',
  ];
  if (input.trackTitle || input.artistName) {
    lines.push(
      `**Track:** ${input.trackTitle || 'Untitled'}${input.artistName ? ` — ${input.artistName}` : ''}`
    );
  }
  lines.push(`**Readiness:** ${progress.completed}/${progress.total} (${progress.percent}%)`);
  lines.push('');
  lines.push('## Release Readiness Checklist');
  for (const item of input.state.items) {
    lines.push(`- [${item.done ? 'x' : ' '}] (${item.category.toUpperCase()}) ${item.label}`);
  }
  lines.push('');
  lines.push('## Timestamped Session Notes');
  lines.push(input.state.notes.trim() || '_No session notes recorded yet._');
  lines.push('');
  return lines.join('\n');
}
