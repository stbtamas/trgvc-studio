import type { TranscribedLyricCue } from './geminiKeyResolver';

export interface AudioTranscriptionChunkPlan {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  overlapPrevSec: number;
  overlapNextSec: number;
}

export interface ChunkLyricsResult {
  chunk: AudioTranscriptionChunkPlan;
  lyrics: TranscribedLyricCue[];
  detectedLanguage?: string;
  isInstrumental?: boolean;
}

export interface ChunkPlanOptions {
  /** Single-shot threshold; tracks <= this duration are not split. Default: 55s */
  singleShotMaxSec?: number;
  /** Target window size per chunk. Default: 50s */
  windowSec?: number;
  /** Overlap between consecutive windows so boundary lines are never cut in half. Default: 6s */
  overlapSec?: number;
  /** Minimum tail duration; shorter tails merge into the preceding window. Default: 10s */
  minTailSec?: number;
  /** Hard upper bound on number of chunks. Default: 45 (~33 min) */
  maxChunks?: number;
}

export const TIMED_LYRICS_DEFAULT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.5-transcribe',
] as const;

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

/**
 * Returns model candidates prioritized for structured, accurately timed song lyrics.
 * Multimodal Gemini 4 Flash (`gemini-4-hydrogen`) runs first because it supports native
 * audio understanding + strict JSON schema + precise timestamps; `gemini-3.5-transcribe`
 * is used for vocal ASR rescue and fallback.
 */
export function getTimedLyricsModelCandidates(envOverride?: string | null): string[] {
  const override = (envOverride ?? '').trim();
  const list: string[] = [];
  if (override && !DEPRECATED_MODELS.has(override.toLowerCase())) {
    list.push(override);
  }
  for (const m of TIMED_LYRICS_DEFAULT_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

/**
 * Splits a full song into overlapping 50-second windows (6s overlap, 44s stride) so
 * every verse, chorus, bridge, and outro is transcribed verbatim with zero timestamp
 * drift and zero output truncation.
 */
export function planAudioTranscriptionChunks(
  totalDurationSec: number | null | undefined,
  options: ChunkPlanOptions = {}
): AudioTranscriptionChunkPlan[] {
  const singleShotMaxSec = options.singleShotMaxSec ?? 55;
  const windowSec = Math.max(15, options.windowSec ?? 50);
  const overlapSec = Math.max(0, Math.min(windowSec * 0.4, options.overlapSec ?? 6));
  const minTailSec = Math.max(2, options.minTailSec ?? 10);
  const maxChunks = Math.max(1, options.maxChunks ?? 45);

  if (!totalDurationSec || !Number.isFinite(totalDurationSec) || totalDurationSec <= 0) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: 0,
        durationSec: 0,
        overlapPrevSec: 0,
        overlapNextSec: 0,
      },
    ];
  }

  const total = Number(totalDurationSec.toFixed(3));
  if (total <= singleShotMaxSec) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: total,
        durationSec: total,
        overlapPrevSec: 0,
        overlapNextSec: 0,
      },
    ];
  }

  const stepSec = Math.max(10, windowSec - overlapSec);
  const chunks: AudioTranscriptionChunkPlan[] = [];
  let start = 0;

  while (start < total && chunks.length < maxChunks) {
    let end = Math.min(total, start + windowSec);
    const remainingAfter = total - end;

    // Avoid creating a tiny orphan tail (e.g. 3 seconds) — absorb it into this window
    if (remainingAfter > 0 && remainingAfter < minTailSec) {
      end = total;
    }

    const index = chunks.length;
    const prevEnd = index > 0 ? chunks[index - 1].endSec : 0;
    const overlapPrevSec = index > 0 ? Math.max(0, Number((prevEnd - start).toFixed(3))) : 0;

    chunks.push({
      index,
      startSec: Number(start.toFixed(3)),
      endSec: Number(end.toFixed(3)),
      durationSec: Number((end - start).toFixed(3)),
      overlapPrevSec,
      overlapNextSec: 0,
    });

    if (end >= total) break;
    start = Number((start + stepSec).toFixed(3));
  }

  for (let i = 0; i < chunks.length - 1; i++) {
    chunks[i].overlapNextSec = chunks[i + 1].overlapPrevSec;
  }

  return chunks;
}

export interface TimedLyricsPromptParams {
  chunkIndex: number;
  totalChunks: number;
  chunkDurationSec: number;
  globalStartSec: number;
  totalDurationSec?: number | null;
  trackTitle?: string | null;
  artistName?: string | null;
  referenceTranscript?: string | null;
}

export function buildTimedLyricsChunkPrompt(params: TimedLyricsPromptParams): string {
  const {
    chunkIndex,
    totalChunks,
    chunkDurationSec,
    globalStartSec,
    totalDurationSec,
    trackTitle,
    artistName,
    referenceTranscript,
  } = params;

  const lines: string[] = [
    totalChunks > 1
      ? `You are transcribing segment ${chunkIndex + 1} of ${totalChunks} of a song (local segment audio runs from 0.00s to ${chunkDurationSec.toFixed(2)}s; this corresponds to ${globalStartSec.toFixed(1)}s–${(globalStartSec + chunkDurationSec).toFixed(1)}s in the full song).`
      : `You are transcribing a complete song/audio track (${chunkDurationSec > 0 ? `duration ${chunkDurationSec.toFixed(2)} seconds` : 'full length'}).`,
    '',
    'CRITICAL RULES FOR FULL, ACCURATE SONG LYRICS:',
    '1. Transcribe EVERY SINGLE SUNG AND SPOKEN WORD from 0.00s all the way to the very end of this audio segment in the original language being sung.',
    '2. NEVER skip, abbreviate, or summarize repeated choruses, hooks, bridges, outros, or background vocal lines — write out every repetition every time it is sung.',
    '3. NEVER output section labels or non-lyric tags like "[Verse 1]", "[Chorus]", "[Music]", "[Instrumental]", "(Guitar Solo)", or "...". Only output actual sung or spoken words.',
    '4. Break lyrics into natural, readable music-video phrasing lines (typically 3 to 10 words per line matching the singer’s vocal breath/phrasing).',
    '5. Timestamps (startTime and endTime) MUST be in seconds relative to the START OF THIS AUDIO SEGMENT (starting from 0.00 up to the segment end' +
      (chunkDurationSec > 0 ? ` ${chunkDurationSec.toFixed(2)}s` : '') +
      '), strictly chronological and non-overlapping (endTime <= next startTime).',
    '6. Match startTime precisely to when the first syllable of each line begins and endTime to when the last syllable finishes.',
    '7. Only set isInstrumental to true (with an empty lyrics array) if there are genuinely NO sung or spoken words anywhere in this audio segment.',
  ];

  const cleanTitle = (trackTitle ?? '').trim();
  const cleanArtist = (artistName ?? '').trim();
  if (cleanTitle || cleanArtist) {
    lines.push(
      `8. Track metadata hint (for spelling of names/titles only — transcribe ONLY what is actually audible in this segment, never invent unheard lyrics): ${[cleanTitle, cleanArtist].filter(Boolean).join(' — ')}.`
    );
  }

  if (totalDurationSec && totalDurationSec > 0 && totalChunks === 1) {
    lines.push(`Total track duration: ${totalDurationSec.toFixed(2)} seconds.`);
  }

  const cleanRef = (referenceTranscript ?? '').trim();
  if (cleanRef) {
    lines.push(
      '',
      'VOCAL TRANSCRIPT REFERENCE (captured by speech recognition on this exact audio segment — listen to the audio and align EVERY line from this vocal transcript to its exact startTime and endTime in seconds, fixing any obvious mishearings from the audio):',
      cleanRef
    );
  }

  return lines.join('\n');
}

const NON_LYRIC_META_RE =
  /^(?:[\[\(]\s*(?:music|instrumental|intro|outro|verse(?:\s*\d+)?|pre-?chorus|chorus|hook|bridge|solo|guitar\s*solo|synth\s*solo|beat\s*drop|silence|applause|cheering|laughter|fade\s*out|break|interlude|refrain|ad-?libs?|vocals?|singing|humming|no\s*vocals|no\s*lyrics|end)\s*[\]\)]|[♪♫🎵🎶\s.,…\-–—_*~!?]+)$/i;

/**
 * Returns true if a transcribed line is a pure stage/section label or empty punctuation
 * rather than actual sung/spoken lyrics.
 */
export function isNonLyricPlaceholder(text: string): boolean {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return true;
  if (NON_LYRIC_META_RE.test(trimmed)) return true;
  // Reject bare JSON syntax artifacts that should never appear as lyrics
  if (/^[\{\}\[\],:"]+$/.test(trimmed)) return true;
  if (/^"(?:lyrics|startTime|endTime|text|detectedLanguage|isInstrumental)"\s*:/i.test(trimmed)) {
    return true;
  }
  return false;
}

function normalizeTextForComparison(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeLyricSimilarity(a: string, b: string): number {
  const na = normalizeTextForComparison(a);
  const nb = normalizeTextForComparison(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    return shorter >= 4 ? Math.max(0.75, shorter / longer) : shorter / longer;
  }

  const wordsA = new Set(na.split(' ').filter(Boolean));
  const wordsB = new Set(nb.split(' ').filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap += 1;
  }
  const union = wordsA.size + wordsB.size - overlap;
  return union > 0 ? overlap / union : 0;
}

/**
 * Stitches chunked local-timestamp lyric results into one seamless, chronological,
 * deduplicated full-song cue timeline.
 */
export function stitchChunkedLyrics(
  chunkResults: ReadonlyArray<ChunkLyricsResult>,
  totalDurationSec?: number | null,
  idPrefix = 'cue'
): {
  lyrics: TranscribedLyricCue[];
  detectedLanguage: string;
  isInstrumental: boolean;
} {
  const sortedChunks = [...chunkResults].sort((a, b) => a.chunk.startSec - b.chunk.startSec);

  // Pick most frequently reported real language across chunks
  const langCounts = new Map<string, number>();
  for (const res of sortedChunks) {
    const lang = (res.detectedLanguage ?? '').trim();
    if (lang && lang.toLowerCase() !== 'unknown' && lang.toLowerCase() !== 'instrumental') {
      langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
    }
  }
  let detectedLanguage = 'Unknown';
  let bestLangCount = 0;
  for (const [lang, count] of langCounts.entries()) {
    if (count > bestLangCount) {
      bestLangCount = count;
      detectedLanguage = lang;
    }
  }

  interface GlobalCandidate {
    startTime: number;
    endTime: number;
    text: string;
    chunkIndex: number;
    chunkStartSec: number;
    chunkEndSec: number;
    overlapPrevSec: number;
    nearPrevEdge: boolean;
    nearNextEdge: boolean;
  }

  const kept: GlobalCandidate[] = [];

  for (const res of sortedChunks) {
    const { chunk } = res;
    const chunkMax = chunk.durationSec > 0 ? chunk.durationSec : Number.POSITIVE_INFINITY;

    const cleanedCues = (res.lyrics ?? [])
      .map((cue) => {
        // Strip leading/trailing musical note icons while keeping actual text
        const text = (cue.text ?? '').replace(/^[♪♫🎵🎶\s]+|[♪♫🎵🎶\s]+$/g, '').trim();
        return { ...cue, text };
      })
      .filter((cue) => !isNonLyricPlaceholder(cue.text));

    for (const cue of cleanedCues) {
      // Guard against model accidentally outputting global timestamps instead of local timestamps
      let localStart = Math.max(0, Number(cue.startTime) || 0);
      let localEnd = Math.max(localStart + 0.35, Number(cue.endTime) || localStart + 2.2);

      if (
        chunk.index > 0 &&
        chunk.durationSec > 0 &&
        localStart >= chunk.startSec - 1.5 &&
        localStart <= chunk.endSec + 1.0 &&
        localStart > chunk.durationSec + 0.5
      ) {
        // Model emitted global seconds directly; convert back to local offset
        localStart = Math.max(0, localStart - chunk.startSec);
        localEnd = Math.max(localStart + 0.35, localEnd - chunk.startSec);
      }

      if (Number.isFinite(chunkMax)) {
        localStart = Math.min(Math.max(0, chunkMax - 0.2), localStart);
        localEnd = Math.min(chunkMax, Math.max(localStart + 0.25, localEnd));
      }

      const globalStart = Number((chunk.startSec + localStart).toFixed(2));
      const globalEnd = Number((chunk.startSec + localEnd).toFixed(2));

      const candidate: GlobalCandidate = {
        startTime: globalStart,
        endTime: globalEnd,
        text: cue.text,
        chunkIndex: chunk.index,
        chunkStartSec: chunk.startSec,
        chunkEndSec: chunk.endSec,
        overlapPrevSec: chunk.overlapPrevSec,
        nearPrevEdge: chunk.index > 0 && localStart < 1.2,
        nearNextEdge: chunk.overlapNextSec > 0 && chunk.durationSec - localEnd < 1.2,
      };

      // Deduplicate against cues already kept from the previous chunk's overlap zone
      if (chunk.index > 0 && chunk.overlapPrevSec > 0) {
        const overlapZoneEnd = chunk.startSec + chunk.overlapPrevSec + 1.5;
        if (candidate.startTime <= overlapZoneEnd) {
          let duplicateIdx = -1;
          for (let i = kept.length - 1; i >= 0; i--) {
            const prev = kept[i];
            if (prev.chunkIndex === chunk.index) continue;
            if (prev.endTime < chunk.startSec - 2.0) break;

            const timeDelta = Math.abs(prev.startTime - candidate.startTime);
            const overlapsInTime =
              candidate.startTime < prev.endTime + 0.8 && candidate.endTime > prev.startTime - 0.8;
            const sim = computeLyricSimilarity(prev.text, candidate.text);

            if ((timeDelta <= 2.6 && sim >= 0.45) || (overlapsInTime && sim >= 0.6)) {
              duplicateIdx = i;
              break;
            }
          }

          if (duplicateIdx >= 0) {
            const existing = kept[duplicateIdx];
            // Prefer the version that is NOT clipped at the chunk boundary, or is longer/more complete
            const replaceWithNew =
              (existing.nearNextEdge && !candidate.nearPrevEdge) ||
              (existing.nearNextEdge === candidate.nearPrevEdge &&
                candidate.text.length > existing.text.length + 3);
            if (replaceWithNew) {
              kept[duplicateIdx] = candidate;
            }
            continue;
          }

          // If candidate starts inside the very first 40% of the overlap zone and previous chunk
          // already covered cleanly past it (avoiding cut-off half-lines at the new chunk's 0.0s edge)
          const prevChunkLast = kept.length > 0 ? kept[kept.length - 1] : null;
          if (
            candidate.nearPrevEdge &&
            prevChunkLast &&
            prevChunkLast.chunkIndex < chunk.index &&
            prevChunkLast.endTime >= candidate.startTime + 0.4
          ) {
            continue;
          }
        }
      }

      kept.push(candidate);
    }
  }

  if (kept.length === 0) {
    return {
      lyrics: [],
      detectedLanguage: detectedLanguage === 'Unknown' ? 'Instrumental' : detectedLanguage,
      isInstrumental: true,
    };
  }

  const maxDur =
    totalDurationSec && Number.isFinite(totalDurationSec) && totalDurationSec > 0
      ? totalDurationSec
      : null;

  kept.sort((a, b) => a.startTime - b.startTime);

  const normalized: TranscribedLyricCue[] = [];
  for (let i = 0; i < kept.length; i++) {
    const cur = kept[i];
    const next = kept[i + 1];

    let startTime = Math.max(0, cur.startTime);
    if (maxDur !== null) {
      startTime = Math.min(Math.max(0, maxDur - 0.35), startTime);
    }

    let endTime = Math.max(startTime + 0.35, cur.endTime);
    if (maxDur !== null) {
      endTime = Math.min(maxDur, Math.max(startTime + 0.25, endTime));
    }

    if (next && endTime > next.startTime) {
      endTime = Number(Math.max(startTime + 0.25, next.startTime - 0.02).toFixed(2));
    }

    // Ensure strictly non-overlapping with previously pushed cue
    const prevPushed = normalized[normalized.length - 1];
    if (prevPushed && startTime < prevPushed.endTime) {
      startTime = Number(Math.min(endTime - 0.2, prevPushed.endTime + 0.02).toFixed(2));
      if (endTime <= startTime + 0.15) {
        endTime = Number(
          Math.min(maxDur ?? startTime + 1.5, startTime + 0.35).toFixed(2)
        );
      }
    }

    normalized.push({
      id: `${idPrefix}-${normalized.length}`,
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text: cur.text,
    });
  }

  return {
    lyrics: normalized,
    detectedLanguage,
    isInstrumental: false,
  };
}
