import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import {
  EXPORT_MAX_UPLOAD_MB,
  getEncoderNameForBackend,
  type ExportCapabilities,
  type ExportedMediaProbe,
  type GpuEncoderBackend,
  type NvencPreset,
} from '../utils/hevcExport';

export interface FfmpegRuntimeOptions {
  appRootDir: string;
  envRootDir: string;
  maxTranscribeMb: number;
}

export interface ServerMemorySnapshot {
  totalMb: number;
  freeMb: number;
  usedMb: number;
  usedRatio: number;
  serverRssMb: number;
  serverHeapMb: number;
}

export interface FfmpegRuntime {
  ffmpegBin: string;
  ffprobeBin: string;
  runProcessCapture: (
    cmd: string,
    args: string[],
    timeoutMs?: number
  ) => Promise<{ code: number | null; stdout: string; stderr: string }>;
  getBackendLabel: (backend: GpuEncoderBackend) => string;
  getExportCapabilities: (forceRefresh?: boolean) => Promise<ExportCapabilities>;
  getDetectedNvencPreset: () => NvencPreset;
  getSupportsCudaMjpegDecode: () => boolean;
  probeSourceAudioCodec: (audioPath: string) => Promise<string | null>;
  probeExportedMediaStreams: (mediaPath: string) => Promise<ExportedMediaProbe>;
}

export function getServerMemorySnapshot(): ServerMemorySnapshot {
  const totalBytes = Math.max(1, os.totalmem());
  const freeBytes = Math.max(0, os.freemem());
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const procMem = process.memoryUsage();
  return {
    totalMb: Math.round(totalBytes / (1024 * 1024)),
    freeMb: Math.round(freeBytes / (1024 * 1024)),
    usedMb: Math.round(usedBytes / (1024 * 1024)),
    usedRatio: Number(Math.min(1, Math.max(0, usedBytes / totalBytes)).toFixed(4)),
    serverRssMb: Math.round(procMem.rss / (1024 * 1024)),
    serverHeapMb: Math.round(procMem.heapUsed / (1024 * 1024)),
  };
}

export function getBackendLabel(backend: GpuEncoderBackend): string {
  switch (backend) {
    case 'nvenc':
      return 'NVIDIA NVENC GPU (HEVC)';
    case 'amf':
      return 'AMD Radeon AMF GPU (HEVC)';
    case 'qsv':
      return 'Intel Quick Sync GPU (HEVC)';
    case 'videotoolbox':
      return 'Apple VideoToolbox GPU (HEVC)';
    case 'vaapi':
      return 'VA-API Hardware GPU (HEVC)';
    case 'cpu':
    default:
      return 'Multi-Core CPU (libx265)';
  }
}

export function runProcessCapture(
  cmd: string,
  args: string[],
  timeoutMs = 5000
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        resolve({ code: null, stdout, stderr: stderr + '\nTimed out' });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      stdout = (stdout + chunk.toString('utf8')).slice(-16000);
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-8000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr: err.message });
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

export function createFfmpegRuntime(options: FfmpegRuntimeOptions): FfmpegRuntime {
  const { appRootDir, envRootDir, maxTranscribeMb } = options;

  function findWindowsBinary(exeName: 'ffmpeg.exe' | 'ffprobe.exe'): string | null {
    if (process.platform !== 'win32') return null;
    const candidates: string[] = [
      path.join(envRootDir, 'runtime', 'ffmpeg', 'bin', exeName),
      path.join(appRootDir, 'runtime', 'ffmpeg', 'bin', exeName),
    ];
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', exeName));
      const pkgDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
      try {
        for (const entry of fs.readdirSync(pkgDir)) {
          if (!entry.toLowerCase().includes('ffmpeg')) continue;
          const root = path.join(pkgDir, entry);
          for (const sub of fs.readdirSync(root)) {
            candidates.push(path.join(root, sub, 'bin', exeName));
          }
        }
      } catch {
        // Directory may not exist
      }
    }
    candidates.push(path.join('C:\\ffmpeg\\bin', exeName));
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // Ignore permission errors
      }
    }
    return null;
  }

  function findUnixBinary(binName: 'ffmpeg' | 'ffprobe'): string | null {
    if (process.platform === 'win32') return null;
    const candidates: string[] = [
      path.join(envRootDir, 'runtime', 'ffmpeg', 'bin', binName),
      path.join(appRootDir, 'runtime', 'ffmpeg', 'bin', binName),
      ...(process.platform === 'darwin'
        ? [
            path.join('/opt/homebrew/bin', binName),
            path.join('/usr/local/bin', binName),
            path.join('/opt/local/bin', binName),
          ]
        : [
            path.join('/usr/local/bin', binName),
            path.join('/usr/bin', binName),
            path.join('/snap/bin', binName),
          ]),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // Ignore permission errors
      }
    }
    return null;
  }

  const ffmpegBin =
    process.env.FFMPEG_PATH ||
    (process.platform === 'win32'
      ? findWindowsBinary('ffmpeg.exe')
      : findUnixBinary('ffmpeg')) ||
    'ffmpeg';

  const ffprobeBin =
    process.env.FFPROBE_PATH ||
    (process.platform === 'win32'
      ? findWindowsBinary('ffprobe.exe')
      : findUnixBinary('ffprobe')) ||
    'ffprobe';

  let cachedCapabilitiesPromise: Promise<ExportCapabilities> | null = null;
  let detectedNvencPreset: NvencPreset = 'p4';
  let detectedCudaMjpegDecode = false;

  async function probeGpuCapabilities(): Promise<ExportCapabilities> {
    const encodersRes = await runProcessCapture(ffmpegBin, ['-hide_banner', '-encoders'], 5000);
    const encoderText = encodersRes.stdout;

    // Use 256x256 yuv420p for probes: RTX 40-series NVENC & several HW encoders reject <144px inputs.
    const candidates: Array<{
      backend: GpuEncoderBackend;
      encoder: string;
      probeArgs: string[];
      nvencPreset?: NvencPreset;
    }> = [
      {
        backend: 'nvenc',
        encoder: 'hevc_nvenc',
        nvencPreset: 'p4-hq',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.2',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '4',
          '-c:v',
          'hevc_nvenc',
          '-preset',
          'p4',
          '-tune',
          'hq',
          '-surfaces',
          '32',
          '-rc-lookahead',
          '16',
          '-spatial-aq',
          '1',
          '-temporal-aq',
          '1',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'nvenc',
        encoder: 'hevc_nvenc',
        nvencPreset: 'p4',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_nvenc',
          '-preset',
          'p4',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'nvenc',
        encoder: 'hevc_nvenc',
        nvencPreset: 'fast',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_nvenc',
          '-preset',
          'fast',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'amf',
        encoder: 'hevc_amf',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_amf',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'qsv',
        encoder: 'hevc_qsv',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_qsv',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'videotoolbox',
        encoder: 'hevc_videotoolbox',
        probeArgs: [
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-pix_fmt',
          'yuv420p',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_videotoolbox',
          '-f',
          'null',
          '-',
        ],
      },
      {
        backend: 'vaapi',
        encoder: 'hevc_vaapi',
        probeArgs: [
          '-vaapi_device',
          '/dev/dri/renderD128',
          '-f',
          'lavfi',
          '-i',
          'color=c=black:s=256x256:d=0.1',
          '-vf',
          'format=nv12,hwupload',
          '-frames:v',
          '1',
          '-c:v',
          'hevc_vaapi',
          '-f',
          'null',
          '-',
        ],
      },
    ];

    const compiledCandidates = candidates.filter((c) => encoderText.includes(c.encoder));
    const detectedEncoders: string[] = [];

    let activeBackend: GpuEncoderBackend = 'cpu';
    for (const candidate of compiledCandidates) {
      if (detectedEncoders.includes(candidate.encoder)) continue;
      const probe = await runProcessCapture(
        ffmpegBin,
        ['-hide_banner', '-loglevel', 'error', ...candidate.probeArgs],
        5000
      );
      if (probe.code === 0) {
        detectedEncoders.push(candidate.encoder);
        if (activeBackend === 'cpu') {
          activeBackend = candidate.backend;
          if (candidate.nvencPreset) {
            detectedNvencPreset = candidate.nvencPreset;
          }
        }
      }
    }

    // When NVIDIA NVENC is active, probe whether this FFmpeg + GPU driver supports hardware
    // zero-copy CUDA MJPEG decoding (mjpeg_cuvid -> scale_cuda=format=nv12 -> hevc_nvenc).
    // This eliminates CPU MJPEG decode + CPU swscale bottlenecks during visualizer exports.
    detectedCudaMjpegDecode = false;
    if (activeBackend === 'nvenc') {
      try {
        const [decodersRes, filtersRes] = await Promise.all([
          runProcessCapture(ffmpegBin, ['-hide_banner', '-decoders'], 4000),
          runProcessCapture(ffmpegBin, ['-hide_banner', '-filters'], 4000),
        ]);
        const hasCuvid = decodersRes.stdout.includes('mjpeg_cuvid');
        const hasScaleCuda = filtersRes.stdout.includes('scale_cuda');
        if (hasCuvid && hasScaleCuda) {
          const probeJpg = path.join(os.tmpdir(), `trgvc-cuvid-probe-${process.pid}-${Date.now()}.jpg`);
          try {
            const genRes = await runProcessCapture(
              ffmpegBin,
              [
                '-y',
                '-hide_banner',
                '-loglevel',
                'error',
                '-f',
                'lavfi',
                '-i',
                'color=c=black:s=256x256:d=0.05',
                '-frames:v',
                '1',
                '-pix_fmt',
                'yuvj420p',
                '-q:v',
                '4',
                probeJpg,
              ],
              4000
            );
            if (genRes.code === 0 && fs.existsSync(probeJpg)) {
              const cudaProbe = await runProcessCapture(
                ffmpegBin,
                [
                  '-hide_banner',
                  '-loglevel',
                  'error',
                  '-hwaccel',
                  'cuda',
                  '-hwaccel_output_format',
                  'cuda',
                  '-f',
                  'image2pipe',
                  '-vcodec',
                  'mjpeg_cuvid',
                  '-i',
                  probeJpg,
                  '-vf',
                  'scale_cuda=format=nv12',
                  '-frames:v',
                  '1',
                  '-c:v',
                  'hevc_nvenc',
                  '-preset',
                  detectedNvencPreset === 'fast' ? 'fast' : 'p4',
                  '-f',
                  'null',
                  '-',
                ],
                5000
              );
              detectedCudaMjpegDecode = cudaProbe.code === 0;
            }
          } finally {
            await fs.promises.unlink(probeJpg).catch(() => undefined);
          }
        }
      } catch {
        detectedCudaMjpegDecode = false;
      }
    }

    return {
      gpuAvailable: activeBackend !== 'cpu',
      activeBackend,
      encoder: getEncoderNameForBackend(activeBackend),
      label: getBackendLabel(activeBackend),
      detectedEncoders,
      cudaMjpegDecode: detectedCudaMjpegDecode,
      maxUploadMb: EXPORT_MAX_UPLOAD_MB,
      maxTranscribeMb,
    };
  }

  function getExportCapabilities(forceRefresh = false): Promise<ExportCapabilities> {
    if (forceRefresh || !cachedCapabilitiesPromise) {
      cachedCapabilitiesPromise = probeGpuCapabilities().catch(() => ({
        gpuAvailable: false,
        activeBackend: 'cpu',
        encoder: 'libx265',
        label: getBackendLabel('cpu'),
        detectedEncoders: [],
        cudaMjpegDecode: false,
        maxUploadMb: EXPORT_MAX_UPLOAD_MB,
        maxTranscribeMb,
      }));
    }
    return cachedCapabilitiesPromise;
  }

  async function probeSourceAudioCodec(audioPath: string): Promise<string | null> {
    const res = await runProcessCapture(
      ffprobeBin,
      [
        '-v',
        'error',
        '-select_streams',
        'a:0',
        '-show_entries',
        'stream=codec_name',
        '-of',
        'csv=p=0',
        audioPath,
      ],
      4000
    );
    if (res.code !== 0) return null;
    const line = res.stdout.trim().split(/\r?\n/)[0]?.trim().toLowerCase();
    return line || null;
  }

  async function probeExportedMediaStreams(mediaPath: string): Promise<ExportedMediaProbe> {
    const res = await runProcessCapture(
      ffprobeBin,
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,codec_name,duration,nb_frames',
        '-show_entries',
        'format=duration',
        '-of',
        'json',
        mediaPath,
      ],
      6000
    );
    if (res.code !== 0 || !res.stdout.trim()) {
      return {
        probeAvailable: false,
        hasVideo: false,
        videoDurationSec: 0,
        videoFrames: 0,
        hasAudio: false,
        audioCodec: null,
        audioDurationSec: 0,
        audioFrames: 0,
      };
    }

    try {
      const parsed = JSON.parse(res.stdout) as {
        streams?: Array<{
          codec_type?: string;
          codec_name?: string;
          duration?: string | number;
          nb_frames?: string | number;
        }>;
        format?: { duration?: string | number };
      };
      const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
      const fmtDur = Number(parsed.format?.duration);
      const fallbackDur = Number.isFinite(fmtDur) && fmtDur > 0 ? fmtDur : 0;

      const videoStream = streams.find((s) => s.codec_type === 'video');
      const audioStream = streams.find((s) => s.codec_type === 'audio');

      const vDurRaw = Number(videoStream?.duration);
      const vFramesRaw = Number(videoStream?.nb_frames);
      const aDurRaw = Number(audioStream?.duration);
      const aFramesRaw = Number(audioStream?.nb_frames);

      return {
        probeAvailable: true,
        hasVideo: Boolean(videoStream),
        videoDurationSec:
          Number.isFinite(vDurRaw) && vDurRaw > 0 ? vDurRaw : videoStream ? fallbackDur : 0,
        videoFrames: Number.isFinite(vFramesRaw) && vFramesRaw > 0 ? vFramesRaw : 0,
        hasAudio: Boolean(audioStream),
        audioCodec: typeof audioStream?.codec_name === 'string' ? audioStream.codec_name : null,
        audioDurationSec:
          Number.isFinite(aDurRaw) && aDurRaw > 0 ? aDurRaw : audioStream ? fallbackDur : 0,
        audioFrames: Number.isFinite(aFramesRaw) && aFramesRaw > 0 ? aFramesRaw : 0,
      };
    } catch {
      return {
        probeAvailable: false,
        hasVideo: false,
        videoDurationSec: 0,
        videoFrames: 0,
        hasAudio: false,
        audioCodec: null,
        audioDurationSec: 0,
        audioFrames: 0,
      };
    }
  }

  return {
    ffmpegBin,
    ffprobeBin,
    runProcessCapture,
    getBackendLabel,
    getExportCapabilities,
    getDetectedNvencPreset: () => detectedNvencPreset,
    getSupportsCudaMjpegDecode: () => detectedCudaMjpegDecode,
    probeSourceAudioCodec,
    probeExportedMediaStreams,
  };
}
