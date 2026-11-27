import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { Express, Request, Response } from 'express';
import type multer from 'multer';
import {
  buildFfmpegAudioFilterChain,
  buildFfmpegVideoFilterChain,
  buildFormatOutputCodecArgs,
  buildVideoEditorFfmpegArgs,
  computeClipEffectiveDurationSec,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
  getVideoEditorFormatSpec,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoTransformSettings,
} from '../utils/videoEditorPro200';

export interface VideoEditorRouteDeps {
  ffmpegBin: string;
  ffprobeBin: string;
  upload: multer.Multer;
}

interface ProbeVideoResult {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string | null;
  audioCodec: string | null;
  hasAudio: boolean;
  formatName: string;
  sizeBytes: number;
  playableInBrowser: boolean;
}

const BROWSER_NATIVE_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov', '.ogv']);
const BROWSER_NATIVE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);

function runSpawnCapture(
  bin: string,
  args: string[],
  timeoutMs = 180_000
): Promise<{ code: number | null; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolve) => {
    let settled = false;
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ code: -1, stdout, stderr: `${stderr}\nProcess timed out.` });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < 200_000) stdout += chunk.toString('utf8');
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-4000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr, error: err });
      }
    });
    proc.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      }
    });
  });
}

function parseFrameRate(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return 30;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      const fps = num / den;
      if (fps >= 5 && fps <= 240) return Number(fps.toFixed(2));
    }
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 5 && parsed <= 240
    ? Number(parsed.toFixed(2))
    : 30;
}

async function probeMediaFile(
  ffprobeBin: string,
  filePath: string,
  originalName: string
): Promise<ProbeVideoResult> {
  const stat = await fs.promises.stat(filePath).catch(() => null);
  const ext = path.extname(originalName || filePath).toLowerCase();

  const res = await runSpawnCapture(
    ffprobeBin,
    [
      '-v',
      'error',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      filePath,
    ],
    20_000
  );

  if (res.code !== 0 || !res.stdout.trim()) {
    return {
      durationSec: 10,
      width: 1920,
      height: 1080,
      fps: 30,
      videoCodec: null,
      audioCodec: null,
      hasAudio: false,
      formatName: ext.replace('.', '') || 'unknown',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser: BROWSER_NATIVE_EXTS.has(ext),
    };
  }

  try {
    const parsed = JSON.parse(res.stdout) as {
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        avg_frame_rate?: string;
        r_frame_rate?: string;
        duration?: string;
      }>;
      format?: {
        duration?: string;
        format_name?: string;
      };
    };

    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const fmtDur = Number(parsed.format?.duration);
    const vidDur = Number(videoStream?.duration);
    const durationSec =
      Number.isFinite(fmtDur) && fmtDur > 0
        ? fmtDur
        : Number.isFinite(vidDur) && vidDur > 0
          ? vidDur
          : 10;

    const videoCodec = videoStream?.codec_name?.toLowerCase() ?? null;
    const audioCodec = audioStream?.codec_name?.toLowerCase() ?? null;
    const playableInBrowser =
      BROWSER_NATIVE_EXTS.has(ext) &&
      (!videoCodec || BROWSER_NATIVE_VIDEO_CODECS.has(videoCodec));

    return {
      durationSec: Number(durationSec.toFixed(3)),
      width:
        typeof videoStream?.width === 'number' && videoStream.width > 0
          ? videoStream.width
          : 1920,
      height:
        typeof videoStream?.height === 'number' && videoStream.height > 0
          ? videoStream.height
          : 1080,
      fps: parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate),
      videoCodec,
      audioCodec,
      hasAudio: Boolean(audioStream),
      formatName: parsed.format?.format_name || ext.replace('.', '') || 'video',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser,
    };
  } catch {
    return {
      durationSec: 10,
      width: 1920,
      height: 1080,
      fps: 30,
      videoCodec: null,
      audioCodec: null,
      hasAudio: false,
      formatName: ext.replace('.', '') || 'video',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser: BROWSER_NATIVE_EXTS.has(ext),
    };
  }
}

function sanitizeManifest(raw: unknown): {
  clips: VideoClipItem[];
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  exportOptions: VideoEditorExportOptions;
  filename: string;
} {
  let parsed: Record<string, unknown> = {};
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') parsed = obj as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  } else if (raw && typeof raw === 'object') {
    parsed = raw as Record<string, unknown>;
  }

  const grade: VideoColorGradeSettings = {
    ...DEFAULT_VIDEO_COLOR_GRADE,
    ...(parsed.grade && typeof parsed.grade === 'object'
      ? (parsed.grade as Partial<VideoColorGradeSettings>)
      : {}),
  };

  const transform: VideoTransformSettings = {
    ...DEFAULT_VIDEO_TRANSFORM,
    ...(parsed.transform && typeof parsed.transform === 'object'
      ? (parsed.transform as Partial<VideoTransformSettings>)
      : {}),
  };

  const rawExport =
    parsed.exportOptions && typeof parsed.exportOptions === 'object'
      ? (parsed.exportOptions as Partial<VideoEditorExportOptions>)
      : {};
  const formatSpec = getVideoEditorFormatSpec(rawExport.formatId);
  const safeFps = ([24, 25, 30, 50, 60] as const).includes(
    rawExport.fps as 24 | 25 | 30 | 50 | 60
  )
    ? (rawExport.fps as 24 | 25 | 30 | 50 | 60)
    : 30;

  const exportOptions: VideoEditorExportOptions = {
    ...DEFAULT_VIDEO_EXPORT_OPTIONS,
    ...rawExport,
    formatId: formatSpec.id,
    width: Math.max(256, Math.min(3840, Math.round(Number(rawExport.width) || 1920))),
    height: Math.max(256, Math.min(2160, Math.round(Number(rawExport.height) || 1080))),
    fps: safeFps,
    bitrateMbps: Math.max(2, Math.min(180, Number(rawExport.bitrateMbps) || formatSpec.defaultBitrateMbps)),
  };

  const rawClips = Array.isArray(parsed.clips) ? parsed.clips : [];
  const clips: VideoClipItem[] = rawClips
    .filter((c): c is VideoClipItem => Boolean(c && typeof c === 'object'))
    .slice(0, 24)
    .map((c, idx) => {
      const sourceDurationSec = Math.max(0.5, Number(c.sourceDurationSec) || 10);
      const trimStartSec = Math.max(0, Math.min(sourceDurationSec - 0.2, Number(c.trimStartSec) || 0));
      const trimEndSec = Math.max(
        trimStartSec + 0.2,
        Math.min(sourceDurationSec, Number(c.trimEndSec) || sourceDurationSec)
      );
      return {
        id: typeof c.id === 'string' && c.id ? c.id : `clip-${idx}`,
        name: typeof c.name === 'string' && c.name ? c.name : `Clip ${idx + 1}`,
        sourceKind: c.sourceKind === 'demo' ? 'demo' : 'upload',
        fileIndex: Math.max(0, Math.floor(Number(c.fileIndex) || 0)),
        sourceDurationSec,
        trimStartSec,
        trimEndSec,
        speed: Math.max(0.25, Math.min(8, Number(c.speed) || 1)),
        reversed: Boolean(c.reversed),
        volumePct: Math.max(0, Math.min(200, Number(c.volumePct ?? 100))),
        muted: Boolean(c.muted),
        fadeInSec: Math.max(0, Math.min(5, Number(c.fadeInSec) || 0)),
        fadeOutSec: Math.max(0, Math.min(5, Number(c.fadeOutSec) || 0)),
        transitionInId: typeof c.transitionInId === 'string' ? c.transitionInId : 'tr-cut',
        transitionDurationSec: Math.max(0.1, Math.min(3, Number(c.transitionDurationSec) || 0.5)),
        vfxId: typeof c.vfxId === 'string' ? c.vfxId : 'vfx-none',
        colorTag: typeof c.colorTag === 'string' ? c.colorTag : '#31a8ff',
      };
    });

  const rawFilename = typeof parsed.filename === 'string' ? parsed.filename : 'vexora-video-edit';
  const safeSlug = rawFilename
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'vexora-video-edit';

  return {
    clips,
    grade,
    transform,
    exportOptions,
    filename: `${safeSlug}.${formatSpec.extension}`,
  };
}

export function registerVideoEditorRoutes(
  app: Express,
  deps: VideoEditorRouteDeps
): void {
  const { ffmpegBin, ffprobeBin, upload } = deps;

  /**
   * POST /api/video-editor/probe
   * Probes any uploaded video format (.mp4, .mov, .mkv, .avi, .webm, .ts, .flv, .wmv, .gif, etc.)
   * and returns dimensions, duration, fps, codecs, and whether browser native playback works.
   */
  app.post(
    '/api/video-editor/probe',
    upload.single('video'),
    async (req: Request, res: Response) => {
      const uploaded = req.file;
      if (!uploaded?.path) {
        res.status(400).json({ error: 'No video file uploaded for probing.' });
        return;
      }
      try {
        const info = await probeMediaFile(ffprobeBin, uploaded.path, uploaded.originalname);
        res.json(info);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to inspect uploaded video.',
        });
      } finally {
        void fs.promises.unlink(uploaded.path).catch(() => undefined);
      }
    }
  );

  /**
   * POST /api/video-editor/proxy
   * Converts non-browser-native video containers (.mkv, .avi, .ts, .flv, .wmv, ProRes .mov)
   * into a fast lightweight H.264/AAC MP4 preview proxy for instant timeline scrubbing.
   */
  app.post(
    '/api/video-editor/proxy',
    upload.single('video'),
    async (req: Request, res: Response) => {
      const uploaded = req.file;
      if (!uploaded?.path) {
        res.status(400).json({ error: 'No video file uploaded for proxy generation.' });
        return;
      }
      const outPath = path.join(os.tmpdir(), `vexora-proxy-${crypto.randomUUID()}.mp4`);
      const cleanup = () => {
        void fs.promises.unlink(uploaded.path).catch(() => undefined);
        void fs.promises.unlink(outPath).catch(() => undefined);
      };

      try {
        const probe = await probeMediaFile(ffprobeBin, uploaded.path, uploaded.originalname);
        const args = [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          uploaded.path,
          '-vf',
          'scale=1280:-2:force_original_aspect_ratio=decrease',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          '24',
          '-pix_fmt',
          'yuv420p',
          ...(probe.hasAudio ? ['-c:a', 'aac', '-b:a', '160k'] : ['-an']),
          '-movflags',
          '+faststart',
          outPath,
        ];

        const run = await runSpawnCapture(ffmpegBin, args, 180_000);
        if (run.code !== 0) {
          cleanup();
          res.status(500).json({
            error: `Proxy conversion failed: ${run.stderr || run.error?.message || 'FFmpeg error'}`,
          });
          return;
        }

        const stat = await fs.promises.stat(outPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('X-Proxy-Duration', String(probe.durationSec));
        res.setHeader('X-Proxy-Width', String(probe.width));
        res.setHeader('X-Proxy-Height', String(probe.height));
        res.setHeader('X-Proxy-Fps', String(probe.fps));

        const stream = fs.createReadStream(outPath);
        stream.on('error', () => {
          cleanup();
          if (!res.headersSent) res.status(500).end();
        });
        res.on('finish', cleanup);
        res.on('close', cleanup);
        stream.pipe(res);
      } catch (err) {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Proxy transcode failed.',
          });
        }
      }
    }
  );

  /**
   * POST /api/video-editor/export
   * Renders & transcodes single-clip or multi-clip video edits (with trims, splits, speed,
   * reverse, color grade, VFX, crop/rotate/flip/zoom, optional studio replacement audio)
   * into any of the 12 supported multi-format containers & codecs.
   */
  app.post(
    '/api/video-editor/export',
    upload.fields([
      { name: 'video', maxCount: 8 },
      { name: 'audio', maxCount: 1 },
    ]),
    async (req: Request, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const videoFiles = files?.video ?? [];
      const audioFile = files?.audio?.[0] ?? null;

      if (videoFiles.length === 0) {
        if (audioFile?.path) void fs.promises.unlink(audioFile.path).catch(() => undefined);
        res.status(400).json({ error: 'No source video provided for Video Editor export.' });
        return;
      }

      const workDir = path.join(os.tmpdir(), `vexora-vedit-${crypto.randomUUID()}`);
      const cleanup = () => {
        for (const f of videoFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        if (audioFile?.path) {
          void fs.promises.unlink(audioFile.path).catch(() => undefined);
        }
        void fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
      };

      try {
        await fs.promises.mkdir(workDir, { recursive: true });
        const manifest = sanitizeManifest(req.body?.manifest);
        const spec = getVideoEditorFormatSpec(manifest.exportOptions.formatId);
        const outputPath = path.join(workDir, `output.${spec.extension}`);

        const primaryProbe = await probeMediaFile(
          ffprobeBin,
          videoFiles[0].path,
          videoFiles[0].originalname
        );

        const clips: VideoClipItem[] =
          manifest.clips.length > 0
            ? manifest.clips
            : [
                {
                  id: 'clip-0',
                  name: videoFiles[0].originalname || 'Clip 1',
                  sourceKind: 'upload',
                  fileIndex: 0,
                  sourceDurationSec: primaryProbe.durationSec,
                  trimStartSec: 0,
                  trimEndSec: primaryProbe.durationSec,
                  speed: 1,
                  reversed: false,
                  volumePct: 100,
                  muted: !primaryProbe.hasAudio,
                  fadeInSec: 0,
                  fadeOutSec: 0,
                  transitionInId: 'tr-cut',
                  transitionDurationSec: 0.5,
                  vfxId: 'vfx-none',
                  colorTag: '#31a8ff',
                },
              ];

        const useReplacementAudio = Boolean(
          spec.supportsAudio && manifest.exportOptions.replaceWithStudioAudio && audioFile?.path
        );

        if (clips.length === 1) {
          const clip = clips[0];
          const sourceFile = videoFiles[Math.min(clip.fileIndex, videoFiles.length - 1)] ?? videoFiles[0];
          const sourceProbe =
            sourceFile === videoFiles[0]
              ? primaryProbe
              : await probeMediaFile(ffprobeBin, sourceFile.path, sourceFile.originalname);

          const effectiveClip: VideoClipItem = {
            ...clip,
            muted: clip.muted || (!sourceProbe.hasAudio && !useReplacementAudio),
          };

          const args = buildVideoEditorFfmpegArgs({
            inputPath: sourceFile.path,
            outputPath,
            replacementAudioPath: useReplacementAudio ? audioFile?.path ?? null : null,
            clip: effectiveClip,
            grade: manifest.grade,
            transform: manifest.transform,
            exportOptions: manifest.exportOptions,
          });

          const run = await runSpawnCapture(ffmpegBin, args, 300_000);
          if (run.code !== 0) {
            cleanup();
            res.status(500).json({
              error: `FFmpeg multi-format export failed (${spec.shortLabel}): ${run.stderr.slice(-400) || run.error?.message || 'Unknown error'}`,
            });
            return;
          }
        } else {
          // Multi-clip edit pipeline: render each trimmed/graded/sped segment to intermediate MKV, then concat & transcode into final format
          const segPaths: string[] = [];
          const hasAnyAudio =
            spec.supportsAudio &&
            !useReplacementAudio &&
            clips.some((c) => !c.muted);

          for (let i = 0; i < clips.length; i++) {
            const clip = clips[i];
            const sourceFile =
              videoFiles[Math.min(clip.fileIndex, videoFiles.length - 1)] ?? videoFiles[0];
            const sourceProbe =
              sourceFile === videoFiles[0]
                ? primaryProbe
                : await probeMediaFile(ffprobeBin, sourceFile.path, sourceFile.originalname);

            const segPath = path.join(workDir, `seg-${i}.mkv`);
            const effDur = computeClipEffectiveDurationSec(clip);
            const trimStart = Math.max(0, clip.trimStartSec);
            const trimDur = Math.max(0.2, clip.trimEndSec - trimStart);

            const vf = buildFfmpegVideoFilterChain({
              grade: manifest.grade,
              transform: manifest.transform,
              vfxId: clip.vfxId,
              speed: clip.speed,
              reversed: clip.reversed,
              fadeInSec: clip.fadeInSec,
              fadeOutSec: clip.fadeOutSec,
              clipEffectiveDurationSec: effDur,
              width: manifest.exportOptions.width,
              height: manifest.exportOptions.height,
              fps: manifest.exportOptions.fps,
              deinterlace: manifest.exportOptions.deinterlace,
              denoise: manifest.exportOptions.denoise,
              stabilizeGuard: manifest.exportOptions.stabilizeGuard,
            });

            const segArgs: string[] = [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              '-ss',
              trimStart.toFixed(3),
              '-t',
              trimDur.toFixed(3),
              '-i',
              sourceFile.path,
            ];

            const includeSegAudio = hasAnyAudio && sourceProbe.hasAudio && !clip.muted;
            if (hasAnyAudio && !includeSegAudio) {
              // Generate silent audio track so concat demuxer aligns audio/video cleanly across mixed clips
              segArgs.push(
                '-f',
                'lavfi',
                '-t',
                effDur.toFixed(3),
                '-i',
                'anullsrc=channel_layout=stereo:sample_rate=48000',
                '-map',
                '0:v:0',
                '-map',
                '1:a:0'
              );
            } else {
              segArgs.push('-map', '0:v:0');
              if (includeSegAudio) segArgs.push('-map', '0:a:0');
            }

            segArgs.push(
              '-vf',
              vf,
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-crf',
              '18',
              '-pix_fmt',
              'yuv420p'
            );

            if (hasAnyAudio) {
              if (includeSegAudio) {
                const af = buildFfmpegAudioFilterChain({
                  speed: clip.speed,
                  reversed: clip.reversed,
                  volumePct: clip.volumePct,
                  fadeInSec: clip.fadeInSec,
                  fadeOutSec: clip.fadeOutSec,
                  clipEffectiveDurationSec: effDur,
                });
                if (af) segArgs.push('-af', af);
              }
              segArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-shortest');
            } else {
              segArgs.push('-an');
            }

            segArgs.push(segPath);
            const segRun = await runSpawnCapture(ffmpegBin, segArgs, 180_000);
            if (segRun.code !== 0) {
              cleanup();
              res.status(500).json({
                error: `Segment ${i + 1} render failed: ${segRun.stderr.slice(-300) || segRun.error?.message}`,
              });
              return;
            }
            segPaths.push(segPath);
          }

          const concatListPath = path.join(workDir, 'concat.txt');
          const concatLines = segPaths
            .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
            .join('\n');
          await fs.promises.writeFile(concatListPath, `${concatLines}\n`, 'utf8');

          const finalArgs: string[] = [
            '-y',
            '-hide_banner',
            '-loglevel',
            'error',
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            concatListPath,
          ];

          if (useReplacementAudio && audioFile?.path) {
            finalArgs.push('-i', audioFile.path, '-map', '0:v:0', '-map', '1:a:0', '-shortest');
          } else {
            finalArgs.push('-map', '0:v:0');
            if (hasAnyAudio && spec.supportsAudio) {
              finalArgs.push('-map', '0:a:0?');
            } else {
              finalArgs.push('-an');
            }
          }

          if (spec.id === 'gif-hq') {
            finalArgs.push(
              '-vf',
              `fps=${Math.min(24, manifest.exportOptions.fps)},split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=floyd_steinberg`
            );
          }

          const codecArgs = buildFormatOutputCodecArgs(
            spec.id,
            manifest.exportOptions.bitrateMbps,
            manifest.exportOptions.fps
          );
          const omitAudioCodec = !spec.supportsAudio || (!hasAnyAudio && !useReplacementAudio);
          if (omitAudioCodec) {
            for (let i = 0; i < codecArgs.length; i++) {
              if (codecArgs[i] === '-c:a' || codecArgs[i] === '-b:a') {
                i += 1;
                continue;
              }
              finalArgs.push(codecArgs[i]);
            }
          } else {
            finalArgs.push(...codecArgs);
          }

          finalArgs.push(outputPath);

          const finalRun = await runSpawnCapture(ffmpegBin, finalArgs, 300_000);
          if (finalRun.code !== 0) {
            cleanup();
            res.status(500).json({
              error: `Final multi-format export failed (${spec.shortLabel}): ${finalRun.stderr.slice(-400) || finalRun.error?.message}`,
            });
            return;
          }
        }

        const stat = await fs.promises.stat(outputPath);
        if (!stat || stat.size < 256) {
          cleanup();
          res.status(500).json({ error: 'Exported video file was empty.' });
          return;
        }

        res.setHeader('Content-Type', spec.mimeType);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Content-Disposition', `attachment; filename="${manifest.filename}"`);
        res.setHeader('X-Video-Editor-Format', spec.id);
        res.setHeader('X-Video-Editor-Clips', String(clips.length));

        const stream = fs.createReadStream(outputPath);
        stream.on('error', () => {
          cleanup();
          if (!res.headersSent) res.status(500).end();
        });
        res.on('finish', cleanup);
        res.on('close', cleanup);
        stream.pipe(res);
      } catch (err) {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Video Editor export failed.',
          });
        }
      }
    }
  );
}
