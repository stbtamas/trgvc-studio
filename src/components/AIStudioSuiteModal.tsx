import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeftRight,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  History,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Music,
  PhoneCall,
  PhoneOff,
  Play,
  Send,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { AiPromptTemplatesBar } from './ai/AiPromptTemplatesBar';
import type { LyricCue } from '../types';
import {
  base64ToBlob,
  buildEnhancedImagePrompt,
  float32ToPcm16Base64,
  IMAGE_4K_STYLE_PRESETS,
  IMAGE_ASPECT_RATIO_OPTIONS,
  LIVE_VOICE_OPTIONS,
  pcm16Base64ToFloat32,
  transcriptTextToLyricCues,
  type ImageAspectRatio,
  type ImageResolutionOption,
  type LiveVoiceName,
  type MusicGenerationMode,
  type VideoAspectRatio,
} from '../utils/aiStudioHelpers';
import {
  AI_UPSCALE_RESOLUTION_TIERS,
  buildAiPictureUpscalePrompt,
  clampUpscaleDimension,
  computeFreeCustomDimensions,
  computeUpscaleTargetSpec,
  pickClosestSupportedGeminiAspect,
  pickGeminiImageSizeForTarget,
  renderImageSourceToExactCanvas,
  type AiUpscaleAspectPreset,
  type AiUpscaleFitMode,
  type AiUpscaleResolutionPreset,
} from '../utils/aiImageUpscale';

import { ReleaseKitPanel } from './ai/ReleaseKitPanel';
import { PanelResizeHandle } from './PanelResizeHandle';
import {
  applyPaneDelta,
  applySplitRatioDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import {
  OMNI_AI_PRESET_EVENT,
  type OmniAiPromptDispatch,
} from '../utils/studioOmni1000';

export type AIStudioTab = 'transcribe' | 'music' | 'live' | 'video' | 'image' | 'release-kit';

interface AIStudioSuiteModalProps {
  isOpen: boolean;
  mode?: 'modal' | 'docked';
  initialTab?: AIStudioTab;
  onClose: () => void;
  currentTime: number;
  onInsertTranscriptAsLyrics: (cues: LyricCue[], replaceExisting: boolean) => void;
  onLoadGeneratedMusicToStage: (blob: Blob, title: string, lyricsText?: string) => void;
  onApplyBackgroundImage: (file: File) => void;
  onCaptureStageDataUrl: () => string | null;
  onSendImageToPictureStudio?: (dataUrl: string, name: string) => void;
  externalEditImage?: { id: string; dataUrl: string; name: string } | null;
  onNotify: (message: string) => void;
  onOpenApiKeySettings?: () => void;
}

interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const MUSIC_QUICK_PROMPTS = [
  'Moody synthwave pulse with analog arpeggios, punchy 118 BPM drums, and lush neon pads',
  'Cinematic orchestral trailer build with deep cello ostinato, taiko percussion, and soaring brass',
  'Lo-fi midnight jazz beat with dusty Rhodes chords, vinyl crackle, and warm sub bass',
  'High-energy melodic house festival anthem with crisp sidechain synths and euphoric drop',
];

const VIDEO_QUICK_PROMPTS = [
  'Slow aerial glide through a rain-slicked neon cyber city at twilight, volumetric reflections, 35mm cinema lens',
  'Golden hour sunlight rippling across calm obsidian ocean waves with drifting atmospheric mist',
  'Macro studio shot of luminous liquid chrome spheres pulsing in slow motion under cyan rim lighting',
];

const IMAGE_QUICK_PROMPTS = [
  'Minimal obsidian concert stage bathed in architectural cyan light beams, subtle haze, editorial photography',
  'Abstract iridescent glass waves refracting deep indigo and electric teal gradients, clean studio macro',
  'Retro-futuristic vinyl album cover art, nocturnal desert highway under twin moons, sharp geometric horizon',
];

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx > 0 ? dataUrl.slice(commaIdx + 1) : '';
      resolve({
        base64,
        mimeType: file.type || 'image/png',
        dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx > 0 ? dataUrl.slice(commaIdx + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AIStudioSuiteModal({
  isOpen,
  mode = 'modal',
  initialTab = 'music',
  onClose,
  currentTime,
  onInsertTranscriptAsLyrics,
  onLoadGeneratedMusicToStage,
  onApplyBackgroundImage,
  onCaptureStageDataUrl,
  onSendImageToPictureStudio,
  externalEditImage,
  onNotify,
  onOpenApiKeySettings,
}: AIStudioSuiteModalProps) {
  const isDocked = mode === 'docked';
  const { user, aiCreations, logAiCreation, deleteAiCreation } = useFirebase();
  const [activeTab, setActiveTab] = useState<AIStudioTab>(initialTab);
  const [showHistory, setShowHistory] = useState(false);
  const lastExternalImgIdRef = useRef<string | null>(null);

  // --- Tab 1: Audio Transcription (gemini-3.5-transcribe) ---
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [transcribeInstruction, setTranscribeInstruction] = useState('');
  const [transcribingMic, setTranscribingMic] = useState(false);
  const [transcriptResult, setTranscriptResult] = useState('');
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // --- Tab 2: Music Generation (lyria-3-clip-preview / lyria-3-pro-preview) ---
  const [musicPrompt, setMusicPrompt] = useState(MUSIC_QUICK_PROMPTS[0]);
  const [musicMode, setMusicMode] = useState<MusicGenerationMode>('clip');
  const [musicRefImage, setMusicRefImage] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    name: string;
  } | null>(null);
  const [generatingMusic, setGeneratingMusic] = useState(false);
  const [musicElapsedSec, setMusicElapsedSec] = useState(0);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [generatedMusic, setGeneratedMusic] = useState<{
    blob: Blob;
    url: string;
    mimeType: string;
    lyrics: string;
    model: string;
    prompt: string;
  } | null>(null);

  // --- Tab 3: Live Voice Conversations (gemini-3.8-live) ---
  const [liveVoice, setLiveVoice] = useState<LiveVoiceName>('Zephyr');
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveMicLevel, setLiveMicLevel] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveTextInput, setLiveTextInput] = useState('');
  const [liveTranscripts, setLiveTranscripts] = useState<LiveTranscriptEntry[]>([]);
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const liveInputCtxRef = useRef<AudioContext | null>(null);
  const liveOutputCtxRef = useRef<AudioContext | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveNextStartTimeRef = useRef<number>(0);
  const liveActiveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const liveMutedRef = useRef<boolean>(false);
  const liveSessionTurnsRef = useRef<number>(0);
  liveMutedRef.current = liveMuted;

  // --- Tab 4: Video Studio (gemini-omni-1.2-flash — Text-to-Video & Animate Image) ---
  const [videoMode, setVideoMode] = useState<'text' | 'animate'>('text');
  const [videoPrompt, setVideoPrompt] = useState(VIDEO_QUICK_PROMPTS[0]);
  const [videoAspect, setVideoAspect] = useState<VideoAspectRatio>('16:9');
  const [videoDuration, setVideoDuration] = useState<'5s' | '8s' | '10s'>('8s');
  const [videoResolution, setVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [videoSourceImage, setVideoSourceImage] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    name: string;
  } | null>(null);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [generatedVideo, setGeneratedVideo] = useState<{
    url: string;
    mimeType: string;
    aspectRatio: VideoAspectRatio;
    prompt: string;
  } | null>(null);

  // --- Tab 5: Create & Edit Images up to 4K (gemini-nano-banana-2.1) ---
  const [imageMode, setImageMode] = useState<'create' | 'edit'>('create');
  const [imagePrompt, setImagePrompt] = useState(IMAGE_QUICK_PROMPTS[0]);
  const [imageStylePresetId, setImageStylePresetId] = useState<string>('stage-backdrop');
  const [imageAvoidPrompt, setImageAvoidPrompt] = useState('');
  const [imageUseSearchGrounding, setImageUseSearchGrounding] = useState(false);
  const [imageAspect, setImageAspect] = useState<ImageAspectRatio>('16:9');
  const [imageResTier, setImageResTier] = useState<AiUpscaleResolutionPreset>('2160p');
  const [imageCustomWidth, setImageCustomWidth] = useState<number>(3840);
  const [imageCustomHeight, setImageCustomHeight] = useState<number>(2160);
  const [imageLockAspect, setImageLockAspect] = useState<boolean>(false);
  const [imageFitMode, setImageFitMode] = useState<AiUpscaleFitMode>('cover');
  const [imageSize, setImageSize] = useState<ImageResolutionOption>('4K');
  const [imageSource, setImageSource] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    name: string;
  } | null>(null);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    text: string;
    prompt: string;
    imageSize: ImageResolutionOption;
    aspectRatio: ImageAspectRatio;
    pixelWidth?: number;
    pixelHeight?: number;
    groundingSources?: Array<{ title: string; uri: string }>;
  } | null>(null);

  const [aiTabSplitPcts, setAiTabSplitPcts] = useState<Partial<Record<AIStudioTab, number>>>({});
  const [aiTabMinHeights, setAiTabMinHeights] = useState<Partial<Record<AIStudioTab, number>>>({});
  const [aiHistoryPx, setAiHistoryPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.aiHistoryRightPx
  );
  const aiSplitContainerRef = useRef<HTMLDivElement | null>(null);
  const aiSplitStartPctRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct);
  const aiHeightStartPxRef = useRef<number>(420);
  const aiHistoryStartPxRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.aiHistoryRightPx);

  const aiSplitLeftPct = aiTabSplitPcts[activeTab] ?? DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct;
  const activeTabMinHeightPx = aiTabMinHeights[activeTab] ?? null;

  const setActiveTabSplitPct = (nextPct: number | ((prev: number) => number)) => {
    setAiTabSplitPcts((prev) => {
      const current = prev[activeTab] ?? DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct;
      const resolved = typeof nextPct === 'function' ? nextPct(current) : nextPct;
      return { ...prev, [activeTab]: resolved };
    });
  };

  useEffect(() => {
    const handleReset = () => {
      setAiTabSplitPcts({});
      setAiTabMinHeights({});
      setAiHistoryPx(DEFAULT_STUDIO_PANEL_LAYOUT.aiHistoryRightPx);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const aiSplitGridStyle = {
    '--ai-split-left': `${aiSplitLeftPct}%`,
    ...(activeTabMinHeightPx ? { minHeight: `${activeTabMinHeightPx}px` } : {}),
  } as CSSProperties;
  const aiSplitGridClass =
    'grid grid-cols-1 lg:grid-cols-[minmax(0,var(--ai-split-left))_11px_minmax(0,1fr)] gap-4 lg:gap-0 items-stretch';
  const renderAiSplitHandle = (label: string) => (
    <PanelResizeHandle
      orientation="vertical"
      ariaLabel={label}
      testId="ai-resize-split"
      valueNow={aiSplitLeftPct}
      valueMin={28}
      valueMax={74}
      onDragStart={() => {
        aiSplitStartPctRef.current = aiSplitLeftPct;
      }}
      onDragDelta={(deltaPx) => {
        const w = aiSplitContainerRef.current?.getBoundingClientRect().width ?? 960;
        setActiveTabSplitPct(applySplitRatioDelta(aiSplitStartPctRef.current, deltaPx, w, 28, 74));
      }}
      onReset={() => setActiveTabSplitPct(DEFAULT_STUDIO_PANEL_LAYOUT.aiSplitLeftPct)}
      onKeyboardStep={(stepPx) => {
        const w = aiSplitContainerRef.current?.getBoundingClientRect().width ?? 960;
        setActiveTabSplitPct((prev) => applySplitRatioDelta(prev, stepPx, w, 28, 74));
      }}
      className="hidden lg:flex mx-0.5 rounded-full"
    />
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    const onOmniAiPreset = (ev: Event) => {
      const detail = (ev as CustomEvent<OmniAiPromptDispatch>).detail;
      if (!detail?.prompt) return;
      setActiveTab(detail.tab);
      if (detail.tab === 'music') {
        setMusicPrompt(detail.prompt);
      } else if (detail.tab === 'image') {
        setImageMode('create');
        setImagePrompt(detail.prompt);
        if (detail.aspectRatio === '16:9' || detail.aspectRatio === '9:16' || detail.aspectRatio === '1:1') {
          setImageAspect(detail.aspectRatio);
        } else if (detail.aspectRatio === '4:5') {
          setImageAspect('3:4');
        }
        if (detail.upscaleResolution === '4k') {
          setImageSize('4K');
        }
      } else if (detail.tab === 'video') {
        setVideoMode('text');
        setVideoPrompt(detail.prompt);
      }
      onNotify(`Loaded AI Blueprint: ${detail.title}`);
    };
    window.addEventListener(OMNI_AI_PRESET_EVENT, onOmniAiPreset);
    return () => window.removeEventListener(OMNI_AI_PRESET_EVENT, onOmniAiPreset);
  }, [onNotify]);

  useEffect(() => {
    if (!externalEditImage || externalEditImage.id === lastExternalImgIdRef.current) return;
    lastExternalImgIdRef.current = externalEditImage.id;
    const commaIdx = externalEditImage.dataUrl.indexOf(',');
    const base64 = commaIdx > 0 ? externalEditImage.dataUrl.slice(commaIdx + 1) : '';
    if (base64) {
      setActiveTab('image');
      setImageMode('edit');
      setImageSource({
        base64,
        mimeType: 'image/png',
        dataUrl: externalEditImage.dataUrl,
        name: externalEditImage.name,
      });
    }
  }, [externalEditImage]);

  // Elapsed timer for long-running music / video generation
  useEffect(() => {
    if (!generatingMusic) {
      setMusicElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setMusicElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [generatingMusic]);

  useEffect(() => {
    if (!generatingVideo) {
      setVideoElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setVideoElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [generatingVideo]);

  const stopLivePlayback = useCallback(() => {
    liveActiveSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    });
    liveActiveSourcesRef.current.clear();
    if (liveOutputCtxRef.current) {
      liveNextStartTimeRef.current = liveOutputCtxRef.current.currentTime;
    }
  }, []);

  const disconnectLiveVoice = useCallback(() => {
    stopLivePlayback();
    if (liveProcessorRef.current) {
      liveProcessorRef.current.onaudioprocess = null;
      try {
        liveProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      liveProcessorRef.current = null;
    }
    if (liveMicStreamRef.current) {
      liveMicStreamRef.current.getTracks().forEach((t) => t.stop());
      liveMicStreamRef.current = null;
    }
    if (liveInputCtxRef.current) {
      void liveInputCtxRef.current.close().catch(() => undefined);
      liveInputCtxRef.current = null;
    }
    if (liveOutputCtxRef.current) {
      void liveOutputCtxRef.current.close().catch(() => undefined);
      liveOutputCtxRef.current = null;
    }
    if (liveWsRef.current) {
      try {
        liveWsRef.current.close();
      } catch {
        // Ignore
      }
      liveWsRef.current = null;
    }
    setLiveStatus('idle');
    setLiveMicLevel(0);
  }, [stopLivePlayback]);

  const stopMicRecorder = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    setIsRecordingMic(false);
  }, []);

  // Cleanup active streams/URLs on modal close or unmount
  useEffect(() => {
    if (!isOpen) {
      disconnectLiveVoice();
      stopMicRecorder();
    }
  }, [isOpen, disconnectLiveVoice, stopMicRecorder]);

  useEffect(() => {
    return () => {
      disconnectLiveVoice();
      stopMicRecorder();
    };
  }, [disconnectLiveVoice, stopMicRecorder]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // --- Handlers: Tab 1 (Mic Transcribe) ---
  const handleStartMicRecord = async () => {
    setTranscribeError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) recordChunksRef.current.push(evt.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType ? recorder.mimeType.split(';')[0] : 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: mime });
        setRecordedBlob(blob);
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecordingMic(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setTranscribeError(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : 'Unable to access microphone. Check browser permissions.'
      );
    }
  };

  const handleTranscribeRecording = async () => {
    if (!recordedBlob) return;
    setTranscribingMic(true);
    setTranscribeError(null);
    try {
      const audioBase64 = await blobToBase64(recordedBlob);
      const mimeType = (recordedBlob.type || 'audio/webm').split(';')[0];
      const res = await fetch('/api/ai/transcribe-mic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          prompt: transcribeInstruction.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || 'Transcription failed.');
      }
      setTranscriptResult(data.text);
      void logAiCreation({
        kind: 'transcript',
        model: 'gemini-3.5-transcribe',
        prompt: transcribeInstruction.trim() || `Microphone recording (${formatTimer(recordSeconds)})`,
        summary: data.text,
      });
      onNotify('Audio transcribed with Gemini 3.5 Transcribe.');
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Transcription request failed.');
    } finally {
      setTranscribingMic(false);
    }
  };

  // --- Handlers: Tab 2 (Music Gen) ---
  const handleGenerateMusic = async () => {
    if (!musicPrompt.trim()) return;
    setGeneratingMusic(true);
    setMusicError(null);
    try {
      const res = await fetch('/api/ai/generate-music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt.trim(),
          mode: musicMode,
          referenceImageBase64: musicRefImage?.base64,
          referenceImageMimeType: musicRefImage?.mimeType,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        lyrics?: string;
        model?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Music generation failed.');
      }
      const mimeType = data.mimeType || 'audio/mpeg';
      const blob = base64ToBlob(data.audioBase64, mimeType);
      const url = URL.createObjectURL(blob);
      setGeneratedMusic((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          blob,
          url,
          mimeType,
          lyrics: data.lyrics || '',
          model: data.model || (musicMode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview'),
          prompt: musicPrompt.trim(),
        };
      });
      void logAiCreation({
        kind: 'music',
        model: data.model || (musicMode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview'),
        prompt: musicPrompt.trim(),
        summary: data.lyrics ? data.lyrics.slice(0, 600) : `${musicMode === 'pro' ? 'Full track' : '30s clip'} generated`,
      });
      onNotify('Music track generated! Click "Load Track Into TRGVC Studio Stage" to visualize it.');
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Music generation failed.');
    } finally {
      setGeneratingMusic(false);
    }
  };

  // --- Handlers: Tab 3 (Live Voice — gemini-3.8-live) ---
  const playLivePcmChunk = useCallback((base64Pcm: string) => {
    const outCtx = liveOutputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume().catch(() => undefined);
    }
    const float32 = pcm16Base64ToFloat32(base64Pcm);
    if (float32.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.01, liveNextStartTimeRef.current);
    source.start(startAt);
    liveNextStartTimeRef.current = startAt + audioBuffer.duration;

    liveActiveSourcesRef.current.add(source);
    source.onended = () => {
      liveActiveSourcesRef.current.delete(source);
    };
  }, []);

  const handleConnectLiveVoice = async () => {
    setLiveError(null);
    setLiveStatus('connecting');
    liveSessionTurnsRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      liveMicStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      liveInputCtxRef.current = inputCtx;
      liveOutputCtxRef.current = outputCtx;
      liveNextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/api/ai/live-voice?voice=${encodeURIComponent(liveVoice)}`
      );
      liveWsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            data?: string;
            text?: string;
            error?: string;
          };
          if (msg.type === 'ready') {
            setLiveStatus('connected');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            liveProcessorRef.current = processor;

            processor.onaudioprocess = (audioEvent) => {
              if (liveMutedRef.current) {
                setLiveMicLevel(0);
                return;
              }
              const channel = audioEvent.inputBuffer.getChannelData(0);
              let sumSq = 0;
              for (let i = 0; i < channel.length; i++) sumSq += channel[i] * channel[i];
              const rms = Math.min(1, Math.sqrt(sumSq / channel.length) * 4.5);
              setLiveMicLevel(rms);

              if (ws.readyState === WebSocket.OPEN) {
                const pcmBase64 = float32ToPcm16Base64(channel);
                ws.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
              }
            };

            source.connect(processor);
            // Route through silent gain node so user doesn't hear raw mic loopback
            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
          } else if (msg.type === 'audio' && msg.data) {
            playLivePcmChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopLivePlayback();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            const text = msg.text;
            setLiveTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'user') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `u-${Date.now()}`, role: 'user', text }];
            });
          } else if (msg.type === 'outputTranscript' && msg.text) {
            const text = msg.text;
            setLiveTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'assistant') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `a-${Date.now()}`, role: 'assistant', text }];
            });
          } else if (msg.type === 'turnComplete') {
            liveSessionTurnsRef.current += 1;
          } else if (msg.type === 'error') {
            setLiveError(msg.error || 'Live voice session error.');
            disconnectLiveVoice();
          } else if (msg.type === 'closed') {
            disconnectLiveVoice();
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        setLiveError('Live voice WebSocket connection failed.');
        disconnectLiveVoice();
      };

      ws.onclose = () => {
        if (liveSessionTurnsRef.current > 0) {
          void logAiCreation({
            kind: 'live-session',
            model: 'gemini-3.8-live',
            prompt: `Voice Director session (${liveVoice})`,
            summary: `${liveSessionTurnsRef.current} voice turns completed.`,
          });
        }
        disconnectLiveVoice();
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? `Could not start Live Voice: ${err.message}`
          : 'Microphone permission is required for Live Voice.'
      );
      disconnectLiveVoice();
    }
  };

  const handleSendLiveTextNudge = () => {
    const trimmed = liveTextInput.trim();
    if (!trimmed || !liveWsRef.current || liveWsRef.current.readyState !== WebSocket.OPEN) return;
    liveWsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
    setLiveTranscripts((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);
    setLiveTextInput('');
  };

  // --- Handlers: Tab 4 (Video Studio — gemini-omni-1.2-flash) ---
  const handleGenerateVideo = async () => {
    if (!videoPrompt.trim()) return;
    if (videoMode === 'animate' && !videoSourceImage) {
      setVideoError('Upload a photo or capture the current stage frame to animate.');
      return;
    }
    setGeneratingVideo(true);
    setVideoError(null);
    try {
      const res = await fetch('/api/ai/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt.trim(),
          aspectRatio: videoAspect,
          duration: videoDuration,
          resolution: videoResolution,
          sourceImageBase64: videoMode === 'animate' ? videoSourceImage?.base64 : undefined,
          sourceMimeType: videoMode === 'animate' ? videoSourceImage?.mimeType : undefined,
        }),
      });
      const data = (await res.json()) as {
        videoBase64?: string | null;
        videoUri?: string | null;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || (!data.videoBase64 && !data.videoUri)) {
        throw new Error(data.error || 'Video generation failed.');
      }
      const mimeType = data.mimeType || 'video/mp4';
      const url = data.videoBase64
        ? URL.createObjectURL(base64ToBlob(data.videoBase64, mimeType))
        : String(data.videoUri);

      setGeneratedVideo((prev) => {
        if (prev?.url && prev.url.startsWith('blob:')) URL.revokeObjectURL(prev.url);
        return {
          url,
          mimeType,
          aspectRatio: videoAspect,
          prompt: videoPrompt.trim(),
        };
      });
      void logAiCreation({
        kind: 'video',
        model: 'gemini-omni-1.2-flash',
        prompt: videoPrompt.trim(),
        summary: `${videoMode === 'animate' ? 'Image-to-video animation' : 'Text-to-video'} · ${videoDuration} · ${videoResolution}`,
        aspectRatio: videoAspect,
      });
      onNotify('Video generated with Gemini Omni 1.2 Flash.');
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setGeneratingVideo(false);
    }
  };

  // Compute live exact pixel dimensions for Tab 5 (supports 16:9, 9:16, panoramic, 720p/1080p/1440p/2160p, and free custom WxH)
  const resolveImageLabTargetDims = (): {
    width: number;
    height: number;
    megapixels: string;
    label: string;
    apiAspect: ImageAspectRatio;
    apiSize: ImageResolutionOption;
  } => {
    if (imageResTier === 'custom') {
      const w = clampUpscaleDimension(imageCustomWidth, 1920);
      const h = clampUpscaleDimension(imageCustomHeight, 1080);
      const mp = (w * h) / 1_000_000;
      return {
        width: w,
        height: h,
        megapixels: mp >= 10 ? mp.toFixed(1) : mp.toFixed(mp < 1 ? 2 : 1),
        label: `${w} × ${h}`,
        apiAspect: pickClosestSupportedGeminiAspect(w, h) as ImageAspectRatio,
        apiSize: pickGeminiImageSizeForTarget(w, h, 'custom'),
      };
    }

    const standardPreset: AiUpscaleAspectPreset | null =
      imageAspect === '16:9' ||
      imageAspect === '9:16' ||
      imageAspect === '1:1' ||
      imageAspect === '4:3' ||
      imageAspect === '3:4'
        ? imageAspect
        : null;

    if (standardPreset) {
      const spec = computeUpscaleTargetSpec({
        sourceWidth: 1920,
        sourceHeight: 1080,
        aspectPreset: standardPreset,
        resolutionPreset: imageResTier,
      });
      return {
        width: spec.targetWidth,
        height: spec.targetHeight,
        megapixels: spec.megapixels,
        label: spec.dimensionsLabel,
        apiAspect: spec.geminiAspectRatio as ImageAspectRatio,
        apiSize: spec.geminiImageSize,
      };
    }

    // Panoramic aspect ratios (4:1, 8:1, 1:4, 1:8)
    const [rw, rh] = imageAspect.split(':').map((n) => Math.max(1, Number(n) || 1));
    const tier =
      AI_UPSCALE_RESOLUTION_TIERS.find((t) => t.id === imageResTier) ??
      AI_UPSCALE_RESOLUTION_TIERS[3];
    const shortEdge = tier.shortEdgePx;
    const isWide = rw >= rh;
    const w = clampUpscaleDimension(isWide ? Math.round((shortEdge * rw) / rh) : shortEdge);
    const h = clampUpscaleDimension(isWide ? shortEdge : Math.round((shortEdge * rh) / rw));
    const mp = (w * h) / 1_000_000;
    return {
      width: w,
      height: h,
      megapixels: mp >= 10 ? mp.toFixed(1) : mp.toFixed(mp < 1 ? 2 : 1),
      label: `${w} × ${h}`,
      apiAspect: imageAspect,
      apiSize: pickGeminiImageSizeForTarget(w, h, imageResTier),
    };
  };

  // --- Handlers: Tab 5 (4K Image & Art Lab — gemini-nano-banana-2.1) ---
  const handleGenerateImage = async () => {
    const trimmedPrompt = imagePrompt.trim();
    if (imageMode === 'create' && !trimmedPrompt) return;
    if (imageMode === 'edit' && !imageSource) {
      setImageError('Upload an image or capture the current stage frame to edit or upscale.');
      return;
    }

    const target = resolveImageLabTargetDims();
    const effectiveBasePrompt =
      imageMode === 'edit'
        ? buildAiPictureUpscalePrompt({
            styleMode: 'photo-realism',
            targetWidth: target.width,
            targetHeight: target.height,
            geminiAspectRatio: target.apiAspect,
            isAspectRatioChanged: true,
            customDirective: trimmedPrompt || undefined,
          })
        : trimmedPrompt;
    const finalPrompt = buildEnhancedImagePrompt(
      effectiveBasePrompt,
      imageMode === 'edit' && !trimmedPrompt ? 'none' : imageStylePresetId,
      imageAvoidPrompt
    );

    setGeneratingImage(true);
    setImageError(null);
    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          aspectRatio: target.apiAspect,
          imageSize: target.apiSize,
          useSearchGrounding: imageUseSearchGrounding,
          sourceImageBase64: imageMode === 'edit' ? imageSource?.base64 : undefined,
          sourceMimeType: imageMode === 'edit' ? imageSource?.mimeType : undefined,
        }),
      });
      const data = (await res.json()) as {
        imageBase64?: string;
        mimeType?: string;
        text?: string;
        imageSize?: ImageResolutionOption;
        aspectRatio?: ImageAspectRatio;
        groundingSources?: Array<{ title: string; uri: string }>;
        error?: string;
      };
      if (!res.ok || !data.imageBase64) {
        throw new Error(data.error || 'Image generation failed.');
      }
      const rawMime = data.mimeType || 'image/png';
      const rawDataUrl = `data:${rawMime};base64,${data.imageBase64}`;

      // Conform AI output to EXACT requested target pixel dimensions (720p/1080p/1440p/2160p or custom WxH)
      let finalDataUrl = rawDataUrl;
      let finalBase64 = data.imageBase64;
      let finalMime = rawMime;
      let pixelWidth = target.width;
      let pixelHeight = target.height;

      try {
        const decodedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode generated image'));
          el.src = rawDataUrl;
        });
        const exactCanvas = renderImageSourceToExactCanvas(
          decodedImg,
          target.width,
          target.height,
          imageFitMode
        );
        finalDataUrl = exactCanvas.toDataURL('image/png');
        finalBase64 = finalDataUrl.slice(finalDataUrl.indexOf(',') + 1);
        finalMime = 'image/png';
        pixelWidth = exactCanvas.width;
        pixelHeight = exactCanvas.height;
      } catch {
        // Keep raw data URL if browser canvas conversion is unavailable
      }

      const resolvedSize = data.imageSize || target.apiSize;
      const resolvedAspect = data.aspectRatio || target.apiAspect;
      setImageSize(resolvedSize);
      setGeneratedImage({
        base64: finalBase64,
        mimeType: finalMime,
        dataUrl: finalDataUrl,
        text: data.text || '',
        prompt: finalPrompt,
        imageSize: resolvedSize,
        aspectRatio: resolvedAspect,
        pixelWidth,
        pixelHeight,
        groundingSources: data.groundingSources,
      });
      void logAiCreation({
        kind: 'image',
        model: 'gemini-nano-banana-2.1',
        prompt: finalPrompt,
        summary:
          data.text ||
          `${imageMode === 'edit' ? 'Upscaled / Edited' : 'Created'} ${pixelWidth}×${pixelHeight} (${resolvedAspect}) artwork`,
        aspectRatio: resolvedAspect,
      });
      onNotify(
        `${pixelWidth}×${pixelHeight} artwork ready! Apply it as your stage background or send to Picture Darkroom.`
      );
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Image generation failed.');
    } finally {
      setGeneratingImage(false);
    }
  };

  const captureStageToTarget = (target: 'music' | 'video' | 'image') => {
    const dataUrl = onCaptureStageDataUrl();
    if (!dataUrl) {
      onNotify('Stage frame is currently unavailable to capture.');
      return;
    }
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx > 0 ? dataUrl.slice(commaIdx + 1) : '';
    const payload = {
      base64,
      mimeType: 'image/png',
      dataUrl,
      name: 'trgvc-stage-frame.png',
    };
    if (target === 'music') setMusicRefImage(payload);
    if (target === 'video') {
      setVideoMode('animate');
      setVideoSourceImage(payload);
    }
    if (target === 'image') {
      setImageMode('edit');
      setImageSource(payload);
    }
  };

  if (!isOpen) return null;

  const tabs: Array<{ id: AIStudioTab; label: string; sub: string; icon: typeof Mic }> = [
    { id: 'transcribe', label: 'Transcribe', sub: 'Mic to Text', icon: Mic },
    { id: 'music', label: 'Music Gen', sub: 'Lyria 3', icon: Music },
    { id: 'live', label: 'Live Voice', sub: 'Real-Time', icon: PhoneCall },
    { id: 'video', label: 'Video Studio', sub: 'Text & Animate', icon: Film },
    { id: 'image', label: '4K Image Lab', sub: '1K · 2K · 4K', icon: ImageIcon },
    { id: 'release-kit', label: 'Release Kit', sub: 'Pitch & Promo', icon: FileText },
  ];

  return (
    <div
      role={isDocked ? 'region' : 'dialog'}
      aria-modal={isDocked ? undefined : 'true'}
      aria-labelledby="ai-studio-suite-title"
      data-testid="ai-studio-modal"
      className={
        isDocked
          ? 'flex-1 flex min-w-0 min-h-0 overflow-hidden'
          : 'fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-5'
      }
    >
      <div
        className={
          isDocked
            ? 'w-full h-full flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--studio-panel)] overflow-hidden text-[var(--studio-ink)]'
            : 'w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]'
        }
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Wand2 className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 id="ai-studio-suite-title" className="text-[12.5px] font-semibold truncate">
                TRGVC AI Creative Lab
              </h2>
              <p className="hidden md:inline text-[11px] text-[var(--studio-ink-muted)] truncate">
                Lyria 3 Music · 4K Image Lab · Omni Video · Mic Transcribe · Live Voice
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isDocked && onOpenApiKeySettings && (
              <button
                type="button"
                data-testid="ai-studio-api-key-btn"
                onClick={onOpenApiKeySettings}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] border bg-[var(--studio-elevated)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-accent)] transition-colors"
                title="Configure Gemini API Key"
              >
                <KeyRound className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                <span>API Key</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                data-testid="ai-history-toggle-btn"
                onClick={() => setShowHistory((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] border transition-colors ${
                  showHistory
                    ? 'bg-[var(--studio-accent)]/15 text-[var(--studio-accent)] border-[var(--studio-accent)]/40'
                    : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cloud History ({aiCreations.length})</span>
              </button>
            )}
            {!isDocked && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Creative Studio"
                data-testid="ai-studio-close-btn"
                className="p-1.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] rounded-[4px] hover:bg-[var(--studio-elevated)] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="AI Studio Modules"
          className="px-4 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/40 flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`ai-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border-[var(--studio-accent)]/60'
                    : 'bg-transparent text-[var(--studio-ink-muted)] border-transparent hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)]/60'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${active ? 'text-[var(--studio-accent)]' : ''}`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                <span className="hidden sm:inline text-[10px] font-mono text-[var(--studio-ink-muted)]">
                  {tab.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Workspace + Optional Cloud History Drawer */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 p-5 overflow-y-auto studio-scroll">
            {/* TAB 1: AUDIO TRANSCRIPTION */}
            {activeTab === 'transcribe' && (
              <div data-testid="ai-panel-transcribe" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--studio-border)]">
                  <div>
                    <h3 className="text-sm font-semibold">Microphone Audio Transcription</h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Record vocals, spoken verses, or notes with your mic and send straight to Synced Lyrics.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                    gemini-3.5-transcribe
                  </span>
                </div>

                <div
                  ref={aiSplitContainerRef}
                  style={aiSplitGridStyle}
                  className={aiSplitGridClass}
                >
                  {/* Recorder Controls */}
                  <div
                    data-testid="ai-split-left-pane"
                    className="min-w-0 lg:mr-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--studio-ink-secondary)]">
                        Capture Input
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--studio-accent)]">
                        {formatTimer(recordSeconds)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {!isRecordingMic ? (
                        <button
                          type="button"
                          data-testid="mic-start-record-btn"
                          onClick={() => void handleStartMicRecord()}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                        >
                          <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Start Recording</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="mic-stop-record-btn"
                          onClick={stopMicRecorder}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>Stop Recording</span>
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                        <span>Upload Audio Clip</span>
                        <input
                          type="file"
                          accept="audio/*"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setRecordedBlob(f);
                              setRecordedUrl((prev) => {
                                if (prev) URL.revokeObjectURL(prev);
                                return URL.createObjectURL(f);
                              });
                              setTranscribeError(null);
                            }
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>

                    {recordedUrl && (
                      <audio controls src={recordedUrl} className="w-full h-9" />
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="mic-instruction" className="block text-[11px] text-[var(--studio-ink-muted)]">
                        Optional formatting hint
                      </label>
                      <input
                        id="mic-instruction"
                        type="text"
                        value={transcribeInstruction}
                        onChange={(e) => setTranscribeInstruction(e.target.value)}
                        placeholder="e.g. Format as short lyric lines, preserve Spanish phrases..."
                        className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                    </div>

                    <button
                      type="button"
                      data-testid="mic-transcribe-submit-btn"
                      disabled={!recordedBlob || transcribingMic || isRecordingMic}
                      onClick={() => void handleTranscribeRecording()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      {transcribingMic ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Transcribing Audio...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Transcribe Recording</span>
                        </>
                      )}
                    </button>

                    {transcribeError && (
                      <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                        {transcribeError}
                      </p>
                    )}
                  </div>

                  {renderAiSplitHandle('Resize transcription controls and output width')}

                  {/* Transcript Output */}
                  <div
                    data-testid="ai-split-right-pane"
                    className="min-w-0 lg:ml-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--studio-ink-secondary)]">
                        Transcript Output
                      </span>
                      <button
                        type="button"
                        disabled={!transcriptResult.trim()}
                        onClick={() => {
                          void navigator.clipboard.writeText(transcriptResult);
                          setCopiedTranscript(true);
                          window.setTimeout(() => setCopiedTranscript(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] disabled:opacity-40"
                      >
                        {copiedTranscript ? (
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedTranscript ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <textarea
                      data-testid="mic-transcript-textarea"
                      value={transcriptResult}
                      onChange={(e) => setTranscriptResult(e.target.value)}
                      rows={8}
                      placeholder="Your transcribed speech or vocal take will appear here..."
                      className="flex-1 w-full px-3 py-2.5 text-xs leading-relaxed rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] resize-none"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!transcriptResult.trim()}
                        onClick={() => {
                          const cues = transcriptTextToLyricCues(
                            transcriptResult,
                            currentTime,
                            recordSeconds > 1 ? recordSeconds : undefined
                          );
                          if (cues.length > 0) {
                            onInsertTranscriptAsLyrics(cues, false);
                            onNotify(`Inserted ${cues.length} transcribed cues at ${formatTimer(currentTime)}.`);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Insert at Playhead</span>
                      </button>
                      <button
                        type="button"
                        disabled={!transcriptResult.trim()}
                        onClick={() => {
                          const cues = transcriptTextToLyricCues(
                            transcriptResult,
                            0,
                            recordSeconds > 1 ? recordSeconds : undefined
                          );
                          if (cues.length > 0) {
                            onInsertTranscriptAsLyrics(cues, true);
                            onNotify(`Replaced lyrics with ${cues.length} transcribed cues.`);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <span>Replace All Lyrics</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MUSIC GENERATION (LYRIA) */}
            {activeTab === 'music' && (
              <div data-testid="ai-panel-music" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--studio-border)]">
                  <div>
                    <h3 className="text-sm font-semibold">AI Music Composer</h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Generate original clips or full-length songs and load them directly onto your TRGVC Studio audio visualizer stage.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                    {musicMode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview'}
                  </span>
                </div>

                <div
                  ref={aiSplitContainerRef}
                  style={aiSplitGridStyle}
                  className={aiSplitGridClass}
                >
                  <div
                    data-testid="ai-split-left-pane"
                    className="min-w-0 lg:mr-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-4"
                  >
                    {/* Track Length Mode */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="music-mode-clip"
                        onClick={() => setMusicMode('clip')}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          musicMode === 'clip'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                        }`}
                      >
                        <div className="text-xs font-semibold">Short Clip (Up to 30s)</div>
                        <div className="text-[10px] font-mono text-[var(--studio-ink-muted)] mt-0.5">
                          lyria-3-clip-preview · Fast
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="music-mode-pro"
                        onClick={() => setMusicMode('pro')}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          musicMode === 'pro'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                        }`}
                      >
                        <div className="text-xs font-semibold">Full-Length Track</div>
                        <div className="text-[10px] font-mono text-[var(--studio-ink-muted)] mt-0.5">
                          lyria-3-pro-preview · Complete song
                        </div>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="music-prompt-input" className="block text-xs font-medium">
                        Musical Direction &amp; Mood
                      </label>
                      <textarea
                        id="music-prompt-input"
                        data-testid="music-prompt-input"
                        value={musicPrompt}
                        onChange={(e) => setMusicPrompt(e.target.value)}
                        rows={4}
                        placeholder="Describe genre, BPM, instruments, vocals/instrumental, and mood..."
                        className="w-full px-3 py-2.5 text-xs leading-relaxed rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] resize-none"
                      />
                      <AiPromptTemplatesBar
                        category="music"
                        currentPrompt={musicPrompt}
                        onUpdatePrompt={setMusicPrompt}
                      />
                    </div>

                    {/* Quick Starter Prompts */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {MUSIC_QUICK_PROMPTS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setMusicPrompt(preset)}
                          className="px-2.5 py-1.5 text-[11px] text-left text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] rounded-lg truncate transition-colors"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    {/* Optional Mood Image Reference */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] cursor-pointer transition-colors">
                          <ImagePlus className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                          <span>{musicRefImage ? 'Change Mood Image' : 'Add Mood Image (Optional)'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const parsed = await fileToBase64(f);
                                setMusicRefImage({ ...parsed, name: f.name });
                              }
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => captureStageToTarget('music')}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                        >
                          Use Stage Frame
                        </button>
                      </div>
                      {musicRefImage && (
                        <button
                          type="button"
                          onClick={() => setMusicRefImage(null)}
                          className="text-[11px] text-[var(--studio-ink-muted)] hover:text-red-400"
                        >
                          Remove ({musicRefImage.name})
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="music-generate-btn"
                      disabled={!musicPrompt.trim() || generatingMusic}
                      onClick={() => void handleGenerateMusic()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      {generatingMusic ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Composing Audio ({formatTimer(musicElapsedSec)})...</span>
                        </>
                      ) : (
                        <>
                          <Music className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Generate {musicMode === 'pro' ? 'Full Track' : '30s Clip'}</span>
                        </>
                      )}
                    </button>

                    {musicError && (
                      <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                        {musicError}
                      </p>
                    )}
                  </div>

                  {renderAiSplitHandle('Resize music composer controls and preview width')}

                  {/* Music Preview & Load to Stage */}
                  <div
                    data-testid="ai-split-right-pane"
                    className="min-w-0 lg:ml-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col justify-between gap-4"
                  >
                    {generatedMusic ? (
                      <>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">Generated Track Ready</span>
                            <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                              {generatedMusic.model}
                            </span>
                          </div>
                          <audio controls src={generatedMusic.url} className="w-full" />
                          {generatedMusic.lyrics && (
                            <div className="p-3 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] max-h-44 overflow-y-auto studio-scroll">
                              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)] mb-1">
                                Generated Lyrics / Notes
                              </div>
                              <p className="text-xs whitespace-pre-wrap text-[var(--studio-ink-secondary)]">
                                {generatedMusic.lyrics}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <button
                            type="button"
                            data-testid="music-load-stage-btn"
                            onClick={() => {
                              const title = generatedMusic.prompt.slice(0, 42) || 'AI Composed Track';
                              onLoadGeneratedMusicToStage(
                                generatedMusic.blob,
                                title,
                                generatedMusic.lyrics || undefined
                              );
                              onClose();
                            }}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Load Track Into TRGVC Studio Stage</span>
                          </button>
                          <a
                            href={generatedMusic.url}
                            download={`trgvc-lyria-${Date.now()}.${
                              generatedMusic.mimeType.includes('wav')
                                ? 'wav'
                                : generatedMusic.mimeType.includes('ogg')
                                  ? 'ogg'
                                  : 'mp3'
                            }`}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Download Audio File</span>
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[var(--studio-border)] rounded-lg">
                        <Music className="w-7 h-7 text-[var(--studio-ink-muted)] mb-2" aria-hidden="true" />
                        <p className="text-xs font-medium">No track generated yet</p>
                        <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1 max-w-xs">
                          Enter a musical direction on the left and click Generate to compose directly inside TRGVC Studio.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LIVE VOICE CONVERSATIONS (gemini-3.8-live) */}
            {activeTab === 'live' && (
              <div data-testid="ai-panel-live" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--studio-border)]">
                  <div>
                    <h3 className="text-sm font-semibold">Live Voice Director</h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Real-time low-latency voice conversation to brainstorm music concepts, lyric hooks, and visual styling.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                    gemini-3.8-live · 16kHz/24kHz PCM
                  </span>
                </div>

                <div
                  ref={aiSplitContainerRef}
                  style={aiSplitGridStyle}
                  className={aiSplitGridClass}
                >
                  {/* Voice Session Control */}
                  <div
                    data-testid="ai-split-left-pane"
                    className="min-w-0 lg:mr-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-4"
                  >
                    <div className="space-y-1.5">
                      <label htmlFor="live-voice-select" className="block text-xs font-medium">
                        Director Voice Persona
                      </label>
                      <select
                        id="live-voice-select"
                        data-testid="live-voice-select"
                        disabled={liveStatus !== 'idle'}
                        value={liveVoice}
                        onChange={(e) => setLiveVoice(e.target.value as LiveVoiceName)}
                        className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] disabled:opacity-50"
                      >
                        {LIVE_VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {v.tone}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Acoustic Ring Indicator */}
                    <div className="py-6 flex flex-col items-center justify-center rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                      <div
                        className="w-20 h-20 rounded-full flex items-center justify-center border-2 transition-transform duration-100"
                        style={{
                          borderColor:
                            liveStatus === 'connected'
                              ? 'var(--studio-accent)'
                              : 'var(--studio-border-strong)',
                          transform: `scale(${1 + liveMicLevel * 0.25})`,
                          boxShadow:
                            liveStatus === 'connected'
                              ? `0 0 ${16 + liveMicLevel * 28}px color-mix(in srgb, var(--studio-accent) 45%, transparent)`
                              : 'none',
                        }}
                      >
                        {liveStatus === 'connecting' ? (
                          <Loader2 className="w-7 h-7 text-[var(--studio-accent)] animate-spin" aria-hidden="true" />
                        ) : liveStatus === 'connected' ? (
                          liveMuted ? (
                            <MicOff className="w-7 h-7 text-amber-400" aria-hidden="true" />
                          ) : (
                            <Mic className="w-7 h-7 text-[var(--studio-accent)]" aria-hidden="true" />
                          )
                        ) : (
                          <PhoneCall className="w-7 h-7 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        )}
                      </div>
                      <span className="mt-3 text-xs font-medium">
                        {liveStatus === 'connecting'
                          ? 'Connecting to Live Voice...'
                          : liveStatus === 'connected'
                            ? liveMuted
                              ? 'Connected · Microphone Muted'
                              : 'Connected · Listening Live'
                            : 'Ready to Start Voice Session'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {liveStatus === 'idle' ? (
                        <button
                          type="button"
                          data-testid="live-connect-btn"
                          onClick={() => void handleConnectLiveVoice()}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                        >
                          <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Start Voice Conversation</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setLiveMuted((m) => !m)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                          >
                            {liveMuted ? (
                              <>
                                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Unmute Mic</span>
                              </>
                            ) : (
                              <>
                                <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Mute Mic</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            data-testid="live-disconnect-btn"
                            onClick={disconnectLiveVoice}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors"
                          >
                            <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>End</span>
                          </button>
                        </>
                      )}
                    </div>

                    {liveError && (
                      <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                        {liveError}
                      </p>
                    )}
                  </div>

                  {renderAiSplitHandle('Resize live voice controls and transcript width')}

                  {/* Live Bidirectional Transcript Feed */}
                  <div
                    data-testid="ai-split-right-pane"
                    className="min-w-0 lg:ml-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col gap-3 min-h-[300px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--studio-ink-secondary)]">
                        Live Conversation Transcript
                      </span>
                      {liveTranscripts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setLiveTranscripts([])}
                          className="text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex-1 max-h-64 overflow-y-auto studio-scroll space-y-2 pr-1">
                      {liveTranscripts.length === 0 ? (
                        <div className="h-full min-h-[180px] flex items-center justify-center text-center text-xs text-[var(--studio-ink-muted)] border border-dashed border-[var(--studio-border)] rounded-lg p-4">
                          Start a live voice session and speak naturally — interrupt anytime or ask for lyric hooks, BPM ideas, and visual themes.
                        </div>
                      ) : (
                        liveTranscripts.map((entry) => (
                          <div
                            key={entry.id}
                            className={`p-2.5 rounded-lg text-xs leading-relaxed ${
                              entry.role === 'user'
                                ? 'bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/25 ml-8'
                                : 'bg-[var(--studio-panel)] border border-[var(--studio-border)] mr-8'
                            }`}
                          >
                            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)] mb-0.5">
                              {entry.role === 'user' ? 'You' : `Director (${liveVoice})`}
                            </div>
                            <div>{entry.text}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={liveStatus !== 'connected'}
                        value={liveTextInput}
                        onChange={(e) => setLiveTextInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendLiveTextNudge();
                        }}
                        placeholder={
                          liveStatus === 'connected'
                            ? 'Or type a quick note into the live voice session...'
                            : 'Connect live voice first to send prompts...'
                        }
                        className="flex-1 px-3 py-2 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={liveStatus !== 'connected' || !liveTextInput.trim()}
                        onClick={handleSendLiveTextNudge}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: VIDEO STUDIO (TEXT-TO-VIDEO & ANIMATE IMAGE — gemini-omni-1.2-flash) */}
            {activeTab === 'video' && (
              <div data-testid="ai-panel-video" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--studio-border)]">
                  <div>
                    <h3 className="text-sm font-semibold">Video Generation &amp; Image Animation</h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Generate cinematic b-roll from text or upload any photo to animate it into 16:9 or 9:16 video.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                    gemini-omni-1.2-flash
                  </span>
                </div>

                <div
                  ref={aiSplitContainerRef}
                  style={aiSplitGridStyle}
                  className={aiSplitGridClass}
                >
                  <div
                    data-testid="ai-split-left-pane"
                    className="min-w-0 lg:mr-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-4"
                  >
                    {/* Mode Switch */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="video-mode-text"
                        onClick={() => setVideoMode('text')}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          videoMode === 'text'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        Generate From Text
                      </button>
                      <button
                        type="button"
                        data-testid="video-mode-animate"
                        onClick={() => setVideoMode('animate')}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          videoMode === 'animate'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        Animate Photo / Frame
                      </button>
                    </div>

                    {videoMode === 'animate' && (
                      <div className="p-3 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium">Starting Frame Image</span>
                          <div className="flex items-center gap-1.5">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] cursor-pointer">
                              <Upload className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                              <span>Upload Photo</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    const parsed = await fileToBase64(f);
                                    setVideoSourceImage({ ...parsed, name: f.name });
                                  }
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => captureStageToTarget('video')}
                              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                            >
                              Capture Stage
                            </button>
                          </div>
                        </div>
                        {videoSourceImage ? (
                          <div className="flex items-center gap-3">
                            <img
                              src={videoSourceImage.dataUrl}
                              alt="Video start frame"
                              className="h-14 w-24 object-cover rounded border border-[var(--studio-border)]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs truncate">{videoSourceImage.name}</div>
                              <button
                                type="button"
                                onClick={() => setVideoSourceImage(null)}
                                className="text-[11px] text-red-400 hover:underline mt-0.5"
                              >
                                Remove image
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--studio-ink-muted)]">
                            Upload a PNG/JPG/WebP photo or capture the current visualizer stage to animate.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="video-prompt-input" className="block text-xs font-medium">
                        {videoMode === 'animate' ? 'Motion & Camera Direction' : 'Scene Prompt'}
                      </label>
                      <textarea
                        id="video-prompt-input"
                        data-testid="video-prompt-input"
                        value={videoPrompt}
                        onChange={(e) => setVideoPrompt(e.target.value)}
                        rows={3}
                        placeholder="Describe subject movement, lighting, camera motion, and atmosphere..."
                        className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] resize-none"
                      />
                      <AiPromptTemplatesBar
                        category="video"
                        currentPrompt={videoPrompt}
                        onUpdatePrompt={setVideoPrompt}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] text-[var(--studio-ink-muted)]">Aspect Ratio</label>
                        <select
                          data-testid="video-aspect-select"
                          value={videoAspect}
                          onChange={(e) => setVideoAspect(e.target.value as VideoAspectRatio)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)]"
                        >
                          <option value="16:9">16:9 Landscape</option>
                          <option value="9:16">9:16 Portrait</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] text-[var(--studio-ink-muted)]">Duration</label>
                        <select
                          value={videoDuration}
                          onChange={(e) => setVideoDuration(e.target.value as '5s' | '8s' | '10s')}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)]"
                        >
                          <option value="5s">5 seconds</option>
                          <option value="8s">8 seconds</option>
                          <option value="10s">10 seconds</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] text-[var(--studio-ink-muted)]">Resolution</label>
                        <select
                          value={videoResolution}
                          onChange={(e) => setVideoResolution(e.target.value as '720p' | '1080p')}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)]"
                        >
                          <option value="720p">720p HD</option>
                          <option value="1080p">1080p Full HD</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="video-generate-btn"
                      disabled={!videoPrompt.trim() || generatingVideo}
                      onClick={() => void handleGenerateVideo()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      {generatingVideo ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Rendering Video ({formatTimer(videoElapsedSec)})...</span>
                        </>
                      ) : (
                        <>
                          <Film className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{videoMode === 'animate' ? 'Animate Image to Video' : 'Generate Video'}</span>
                        </>
                      )}
                    </button>

                    {videoError && (
                      <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                        {videoError}
                      </p>
                    )}
                  </div>

                  {renderAiSplitHandle('Resize AI video prompt controls and preview width')}

                  {/* Video Preview */}
                  <div
                    data-testid="ai-split-right-pane"
                    className="min-w-0 lg:ml-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col justify-between gap-3"
                  >
                    {generatedVideo ? (
                      <>
                        <video
                          controls
                          loop
                          playsInline
                          src={generatedVideo.url}
                          className="w-full max-h-72 rounded-lg bg-black object-contain border border-[var(--studio-border)]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-[var(--studio-ink-muted)]">
                            {generatedVideo.aspectRatio} · MP4
                          </span>
                          <a
                            href={generatedVideo.url}
                            download={`trgvc-omni-video-${Date.now()}.mp4`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Download .mp4</span>
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-[var(--studio-border)] rounded-lg">
                        <Film className="w-7 h-7 text-[var(--studio-ink-muted)] mb-2" aria-hidden="true" />
                        <p className="text-xs font-medium">Video preview appears here</p>
                        <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1 max-w-xs">
                          Supports both text-to-video and photo animation in 16:9 widescreen or 9:16 vertical format.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: 4K IMAGE & ART LAB (CREATE & EDIT — gemini-nano-banana-2.1) */}
            {activeTab === 'image' && (() => {
              const targetDims = resolveImageLabTargetDims();
              const activeTierLabel =
                imageResTier === 'custom' ? 'Custom' : imageResTier;
              return (
              <div data-testid="ai-panel-image" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--studio-border)]">
                  <div>
                    <h3 className="text-sm font-semibold">4K AI Image &amp; Upscale Lab</h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Create or upscale images in exact 16:9, 9:16, 720p, 1080p, 1440p, 2160p (4K), or any custom pixel size.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                    gemini-nano-banana-2.1 · {targetDims.label} ({targetDims.megapixels} MP)
                  </span>
                </div>

                <div
                  ref={aiSplitContainerRef}
                  style={aiSplitGridStyle}
                  className={aiSplitGridClass}
                >
                  <div
                    data-testid="ai-split-left-pane"
                    className="min-w-0 lg:mr-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-3.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="image-mode-create"
                        onClick={() => setImageMode('create')}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          imageMode === 'create'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        Create New 4K Artwork
                      </button>
                      <button
                        type="button"
                        data-testid="image-mode-edit"
                        onClick={() => {
                          setImageMode('edit');
                          if (IMAGE_QUICK_PROMPTS.includes(imagePrompt.trim())) {
                            setImagePrompt('');
                          }
                        }}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          imageMode === 'edit'
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)]/60 border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        Edit / Upscale Image
                      </button>
                    </div>

                    {imageMode === 'edit' && (
                      <div className="p-3 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium">Source Image to Upscale / Edit</span>
                          <div className="flex items-center gap-1.5">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] cursor-pointer">
                              <Upload className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
                              <span>Upload Image</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    const parsed = await fileToBase64(f);
                                    setImageSource({ ...parsed, name: f.name });
                                  }
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => captureStageToTarget('image')}
                              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                            >
                              Capture Stage
                            </button>
                          </div>
                        </div>
                        {imageSource ? (
                          <div className="flex items-center gap-3">
                            <img
                              src={imageSource.dataUrl}
                              alt="Source image to edit"
                              className="h-14 w-24 object-cover rounded border border-[var(--studio-border)]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs truncate">{imageSource.name}</div>
                              <button
                                type="button"
                                onClick={() => setImageSource(null)}
                                className="text-[11px] text-red-400 hover:underline mt-0.5"
                              >
                                Remove image
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-[var(--studio-ink-muted)]">
                            Upload any photo or capture your stage to upscale to 720p / 1080p / 1440p / 2160p (16:9, 9:16, or custom size).
                          </p>
                        )}
                      </div>
                    )}

                    {/* Quick Aspect Ratio Selector (16:9, 9:16, 1:1, Custom + Swap) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--studio-ink-muted)]">
                          Aspect Ratio
                        </span>
                        <button
                          type="button"
                          data-testid="image-lab-swap-dims"
                          onClick={() => {
                            if (imageResTier === 'custom') {
                              setImageCustomWidth(targetDims.height);
                              setImageCustomHeight(targetDims.width);
                            } else if (imageAspect === '16:9') {
                              setImageAspect('9:16');
                            } else if (imageAspect === '9:16') {
                              setImageAspect('16:9');
                            } else {
                              setImageResTier('custom');
                              setImageCustomWidth(targetDims.height);
                              setImageCustomHeight(targetDims.width);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
                        >
                          <ArrowLeftRight className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>Swap W↔H</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { id: '16:9', label: '16:9 Wide' },
                            { id: '9:16', label: '9:16 Vertical' },
                            { id: '1:1', label: '1:1 Square' },
                            { id: 'custom', label: 'Free Size' },
                          ] as const
                        ).map((opt) => {
                          const active =
                            opt.id === 'custom'
                              ? imageResTier === 'custom'
                              : imageResTier !== 'custom' && imageAspect === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              data-testid={`image-lab-aspect-${opt.id.replace(':', '-')}`}
                              aria-pressed={active}
                              onClick={() => {
                                if (opt.id === 'custom') {
                                  setImageCustomWidth(targetDims.width);
                                  setImageCustomHeight(targetDims.height);
                                  setImageResTier('custom');
                                } else {
                                  setImageAspect(opt.id);
                                  if (imageResTier === 'custom') {
                                    setImageResTier('1080p');
                                  }
                                }
                              }}
                              className={`px-2 py-1.5 rounded-md border text-[11px] font-semibold transition-colors ${
                                active
                                  ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                                  : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Resolution Segmented Selector (720p / 1080p / 1440p / 2160p 4K) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--studio-ink-muted)]">
                          Output Resolution
                        </span>
                        <span
                          data-testid="image-resolution-readout"
                          className="text-[11px] font-mono tabular-nums text-[var(--studio-accent)]"
                        >
                          {targetDims.label} · {targetDims.megapixels} MP
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {AI_UPSCALE_RESOLUTION_TIERS.map((tier) => {
                          const previewSpec = computeUpscaleTargetSpec({
                            sourceWidth: 1920,
                            sourceHeight: 1080,
                            aspectPreset:
                              imageAspect === '16:9' ||
                              imageAspect === '9:16' ||
                              imageAspect === '1:1' ||
                              imageAspect === '4:3' ||
                              imageAspect === '3:4'
                                ? imageAspect
                                : '16:9',
                            resolutionPreset: tier.id,
                          });
                          const active = imageResTier === tier.id;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              data-testid={`image-res-${tier.id}`}
                              aria-pressed={active}
                              onClick={() => {
                                setImageResTier(tier.id);
                                setImageCustomWidth(previewSpec.targetWidth);
                                setImageCustomHeight(previewSpec.targetHeight);
                                setImageSize(previewSpec.geminiImageSize);
                              }}
                              className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                                active
                                  ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                                  : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                              }`}
                            >
                              <div className="text-xs font-semibold flex items-center justify-between">
                                <span>{tier.label}</span>
                                <span className="text-[9px] font-mono uppercase text-[var(--studio-accent)]">
                                  {tier.badge}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate mt-0.5">
                                {previewSpec.targetWidth}×{previewSpec.targetHeight}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Free Custom Pixel Width x Height */}
                      <div className="grid grid-cols-[1fr_auto_1fr_1fr] items-end gap-1.5 pt-1">
                        <label className="space-y-0.5 text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Custom W (px)</span>
                          <input
                            type="number"
                            min={64}
                            max={7680}
                            data-testid="image-lab-custom-width"
                            aria-label="AI Lab custom width"
                            value={imageResTier === 'custom' ? imageCustomWidth : targetDims.width}
                            onChange={(e) => {
                              const next = computeFreeCustomDimensions(
                                targetDims.width,
                                targetDims.height,
                                Number(e.target.value),
                                targetDims.height,
                                imageLockAspect,
                                'width'
                              );
                              setImageResTier('custom');
                              setImageCustomWidth(next.width);
                              setImageCustomHeight(next.height);
                            }}
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                          />
                        </label>
                        <button
                          type="button"
                          aria-label={imageLockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                          onClick={() => setImageLockAspect((v) => !v)}
                          className={`mb-0.5 p-1.5 rounded-md border transition-colors ${
                            imageLockAspect
                              ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent)]'
                              : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                          }`}
                        >
                          {imageLockAspect ? (
                            <Lock className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Unlock className="w-3 h-3" aria-hidden="true" />
                          )}
                        </button>
                        <label className="space-y-0.5 text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Custom H (px)</span>
                          <input
                            type="number"
                            min={64}
                            max={7680}
                            data-testid="image-lab-custom-height"
                            aria-label="AI Lab custom height"
                            value={imageResTier === 'custom' ? imageCustomHeight : targetDims.height}
                            onChange={(e) => {
                              const next = computeFreeCustomDimensions(
                                targetDims.width,
                                targetDims.height,
                                targetDims.width,
                                Number(e.target.value),
                                imageLockAspect,
                                'height'
                              );
                              setImageResTier('custom');
                              setImageCustomWidth(next.width);
                              setImageCustomHeight(next.height);
                            }}
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                          />
                        </label>
                        <label className="space-y-0.5 text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Fit Mode</span>
                          <select
                            aria-label="AI Lab frame fit mode"
                            value={imageFitMode}
                            onChange={(e) => setImageFitMode(e.target.value as AiUpscaleFitMode)}
                            className="w-full px-1.5 py-1 text-[11px] rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                          >
                            <option value="cover">Smart Fill</option>
                            <option value="contain">Contain</option>
                            <option value="stretch">Stretch</option>
                          </select>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="image-prompt-input" className="block text-xs font-medium">
                        {imageMode === 'edit'
                          ? 'Edit / Upscale Guidance (Optional for Pure Upscale)'
                          : 'Artwork Prompt'}
                      </label>
                      <textarea
                        id="image-prompt-input"
                        data-testid="image-prompt-input"
                        value={imagePrompt}
                        onChange={(e) => setImagePrompt(e.target.value)}
                        rows={3}
                        placeholder={
                          imageMode === 'edit'
                            ? 'Optional: leave blank for faithful AI upscale/reframe, or add creative edits...'
                            : 'Describe the cover art, lighting, texture, and composition...'
                        }
                        className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)] resize-none"
                      />
                      <AiPromptTemplatesBar
                        category="image"
                        currentPrompt={imagePrompt}
                        onUpdatePrompt={setImagePrompt}
                      />
                    </div>

                    {/* 4K Art Direction Style Presets */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] text-[var(--studio-ink-muted)]">Art Direction Preset</span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {IMAGE_4K_STYLE_PRESETS.map((style) => {
                          const active = imageStylePresetId === style.id;
                          return (
                            <button
                              key={style.id}
                              type="button"
                              data-testid={`image-style-${style.id}`}
                              onClick={() => setImageStylePresetId(style.id)}
                              className={`px-2 py-1.5 text-[11px] font-medium rounded-md border truncate transition-colors ${
                                active
                                  ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                                  : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                              }`}
                            >
                              {style.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label htmlFor="image-aspect-select" className="block text-[11px] text-[var(--studio-ink-muted)]">
                          All Aspect Ratios (incl. Panoramic)
                        </label>
                        <select
                          id="image-aspect-select"
                          data-testid="image-aspect-select"
                          value={imageAspect}
                          onChange={(e) => {
                            setImageAspect(e.target.value as ImageAspectRatio);
                            if (imageResTier === 'custom') {
                              setImageResTier('1080p');
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)]"
                        >
                          {IMAGE_ASPECT_RATIO_OPTIONS.map((ar) => (
                            <option key={ar.id} value={ar.id}>
                              {ar.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="image-avoid-input" className="block text-[11px] text-[var(--studio-ink-muted)]">
                          Exclude / Avoid (Optional)
                        </label>
                        <input
                          id="image-avoid-input"
                          type="text"
                          value={imageAvoidPrompt}
                          onChange={(e) => setImageAvoidPrompt(e.target.value)}
                          placeholder="e.g. text, watermarks, clutter"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-accent)]"
                        />
                      </div>
                    </div>

                    {/* Google Search + Image Grounding Toggle */}
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--studio-ink)]">
                          Live Web &amp; Visual Reference Grounding
                        </div>
                        <div className="text-[10px] text-[var(--studio-ink-muted)]">
                          Ground real-world landmarks, instruments, or current visuals with Google Search.
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={imageUseSearchGrounding}
                        data-testid="image-search-grounding-toggle"
                        onClick={() => setImageUseSearchGrounding((v) => !v)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          imageUseSearchGrounding
                            ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                            imageUseSearchGrounding
                              ? 'translate-x-4 bg-[var(--studio-accent)]'
                              : 'translate-x-0.5 bg-[var(--studio-ink-muted)]'
                          }`}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="image-generate-btn"
                      disabled={(imageMode === 'create' && !imagePrompt.trim()) || generatingImage}
                      onClick={() => void handleGenerateImage()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      {generatingImage ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>
                            {imageMode === 'edit'
                              ? `Upscaling to ${targetDims.label}...`
                              : `Rendering ${targetDims.label} Artwork...`}
                          </span>
                        </>
                      ) : (
                        <>
                          <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {imageMode === 'edit'
                              ? `Upscale / Edit Image (${activeTierLabel} · ${targetDims.label})`
                              : `Generate ${activeTierLabel} Image (${targetDims.label})`}
                          </span>
                        </>
                      )}
                    </button>

                    {imageError && (
                      <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
                        {imageError}
                      </p>
                    )}

                    <div className="space-y-1">
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                        Quick Prompt Starters
                      </span>
                      <div className="grid grid-cols-1 gap-1">
                        {IMAGE_QUICK_PROMPTS.map((preset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setImagePrompt(preset)}
                            className="px-2.5 py-1 text-[11px] text-left text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] rounded-md truncate transition-colors"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {renderAiSplitHandle('Resize 4K image controls and rendered preview width')}

                  {/* Image Preview & Direct Stage / Video Handoff */}
                  <div
                    data-testid="ai-split-right-pane"
                    className="min-w-0 lg:ml-2 p-4 rounded-xl bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col justify-between gap-3"
                  >
                    {generatedImage ? (
                      <>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                            <span>
                              Rendered:{' '}
                              <strong className="text-[var(--studio-accent)]">
                                {generatedImage.pixelWidth && generatedImage.pixelHeight
                                  ? `${generatedImage.pixelWidth}×${generatedImage.pixelHeight} px`
                                  : generatedImage.imageSize}
                              </strong>{' '}
                              · {generatedImage.aspectRatio}
                            </span>
                            <span>{generatedImage.mimeType}</span>
                          </div>
                          <img
                            src={generatedImage.dataUrl}
                            alt="Generated 4K studio artwork"
                            className="w-full max-h-80 object-contain rounded-lg bg-black/40 border border-[var(--studio-border)]"
                          />
                          {generatedImage.text && (
                            <p className="text-[11px] text-[var(--studio-ink-muted)]">{generatedImage.text}</p>
                          )}
                          {generatedImage.groundingSources && generatedImage.groundingSources.length > 0 && (
                            <div className="pt-1 border-t border-[var(--studio-border)] text-[10px] text-[var(--studio-ink-muted)] space-y-0.5">
                              <div className="font-mono uppercase">Search Grounding Sources</div>
                              {generatedImage.groundingSources.map((src, i) => (
                                <a
                                  key={i}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block truncate text-[var(--studio-accent)] hover:underline"
                                >
                                  {src.title || src.uri}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="image-apply-stage-btn"
                            onClick={() => {
                              const blob = base64ToBlob(generatedImage.base64, generatedImage.mimeType);
                              const ext = generatedImage.mimeType.includes('jpeg') ? 'jpg' : 'png';
                              const file = new File(
                                [blob],
                                `trgvc-ai-${generatedImage.imageSize.toLowerCase()}-${Date.now()}.${ext}`,
                                { type: generatedImage.mimeType }
                              );
                              onApplyBackgroundImage(file);
                              onNotify(`Applied ${generatedImage.imageSize} AI artwork to Audio Stage.`);
                              onClose();
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Apply to Stage</span>
                          </button>
                          {onSendImageToPictureStudio && (
                            <button
                              type="button"
                              onClick={() =>
                                onSendImageToPictureStudio(
                                  generatedImage.dataUrl,
                                  `TRGVC_AI_${generatedImage.imageSize}.png`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                              <span>Picture Darkroom</span>
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="image-animate-video-btn"
                            onClick={() => {
                              setVideoMode('animate');
                              setVideoSourceImage({
                                base64: generatedImage.base64,
                                mimeType: generatedImage.mimeType,
                                dataUrl: generatedImage.dataUrl,
                                name: `trgvc-${generatedImage.imageSize.toLowerCase()}-frame.png`,
                              });
                              setVideoAspect(generatedImage.aspectRatio === '9:16' ? '9:16' : '16:9');
                              setActiveTab('video');
                              onNotify('Sent 4K artwork to Video Studio for AI animation.');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                          >
                            <Film className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                            <span>Animate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setImageMode('edit');
                              setImageSource({
                                base64: generatedImage.base64,
                                mimeType: generatedImage.mimeType,
                                dataUrl: generatedImage.dataUrl,
                                name: `generated-${generatedImage.imageSize.toLowerCase()}.png`,
                              });
                              onNotify('Loaded generated artwork into Edit mode.');
                            }}
                            className="px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                          >
                            Edit
                          </button>
                          <a
                            href={generatedImage.dataUrl}
                            download={`trgvc-artwork-${generatedImage.imageSize.toLowerCase()}-${Date.now()}.png`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{generatedImage.imageSize} .png</span>
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-[var(--studio-border)] rounded-lg">
                        <ImageIcon className="w-7 h-7 text-[var(--studio-accent)] mb-2" aria-hidden="true" />
                        <p className="text-xs font-semibold">Native 4K Ultra HD Artwork Canvas</p>
                        <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1 max-w-xs">
                          Powered by Gemini Nano Banana 2.1 with 1K / 2K / 4K output, ultrawide panoramic ratios, live web visual grounding, and 1-click Video Studio animation.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              );
            })()}

            {/* TAB 6: OFFICIAL RELEASE PROMO KIT BUILDER */}
            {activeTab === 'release-kit' && (
              <ReleaseKitPanel
                onSendCoverPromptToImageLab={(prompt) => {
                  setImageMode('create');
                  setImageAspect('1:1');
                  setImagePrompt(prompt);
                  setActiveTab('image');
                  onNotify('Loaded 1:1 Album Cover prompt into 4K Image Lab.');
                }}
                onNotify={onNotify}
              />
            )}

            {/* Independent Vertical Height Resizer for the Active AI Workspace Block */}
            {activeTab !== 'release-kit' && (
              <PanelResizeHandle
                orientation="horizontal"
                ariaLabel="Resize active AI workspace cards height"
                testId="ai-resize-stage-height"
                valueNow={activeTabMinHeightPx ?? 420}
                valueMin={280}
                valueMax={960}
                onDragStart={() => {
                  const measured =
                    aiSplitContainerRef.current?.getBoundingClientRect().height ?? 420;
                  aiHeightStartPxRef.current = activeTabMinHeightPx ?? Math.round(measured);
                }}
                onDragDelta={(deltaPx) => {
                  const nextH = applyPaneDelta(aiHeightStartPxRef.current, deltaPx, 1, 280, 960);
                  setAiTabMinHeights((prev) => ({ ...prev, [activeTab]: nextH }));
                }}
                onReset={() =>
                  setAiTabMinHeights((prev) => {
                    const next = { ...prev };
                    delete next[activeTab];
                    return next;
                  })
                }
                onKeyboardStep={(stepPx) =>
                  setAiTabMinHeights((prev) => {
                    const cur = prev[activeTab] ?? 420;
                    return { ...prev, [activeTab]: applyPaneDelta(cur, stepPx, 1, 280, 960) };
                  })
                }
                className="mt-2 rounded-full"
              />
            )}
          </div>

          {/* Optional Cloud Creation History Sidebar */}
          {showHistory && user && (
            <>
              <PanelResizeHandle
                orientation="vertical"
                ariaLabel="Resize synced AI history sidebar width"
                testId="ai-resize-history"
                valueNow={aiHistoryPx}
                valueMin={220}
                valueMax={480}
                onDragStart={() => {
                  aiHistoryStartPxRef.current = aiHistoryPx;
                }}
                onDragDelta={(deltaPx) => {
                  setAiHistoryPx(applyPaneDelta(aiHistoryStartPxRef.current, deltaPx, -1, 220, 480));
                }}
                onReset={() => setAiHistoryPx(DEFAULT_STUDIO_PANEL_LAYOUT.aiHistoryRightPx)}
                onKeyboardStep={(stepPx) =>
                  setAiHistoryPx((prev) => applyPaneDelta(prev, stepPx, -1, 220, 480))
                }
              />
              <aside
                data-testid="ai-history-pane"
                style={{ width: `${aiHistoryPx}px` }}
                className="bg-[var(--studio-bg)]/60 p-3.5 overflow-y-auto studio-scroll shrink-0 space-y-2.5"
              >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Synced AI History</span>
                <Clock className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
              </div>
              {aiCreations.length === 0 ? (
                <p className="text-[11px] text-[var(--studio-ink-muted)] py-4">
                  Prompts and transcripts created while signed in are saved automatically to your cloud account.
                </p>
              ) : (
                <div className="space-y-2">
                  {aiCreations.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase text-[var(--studio-accent)]">
                          {item.kind}
                        </span>
                        <button
                          type="button"
                          aria-label="Delete history entry"
                          onClick={() => void deleteAiCreation(item.id)}
                          className="text-[var(--studio-ink-muted)] hover:text-red-400"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="text-[11px] line-clamp-2 text-[var(--studio-ink)]">{item.prompt}</p>
                      {item.summary && (
                        <p className="text-[10px] line-clamp-2 text-[var(--studio-ink-muted)]">{item.summary}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (item.kind === 'music') {
                            setActiveTab('music');
                            setMusicPrompt(item.prompt);
                          } else if (item.kind === 'video') {
                            setActiveTab('video');
                            setVideoPrompt(item.prompt);
                          } else if (item.kind === 'image') {
                            setActiveTab('image');
                            setImagePrompt(item.prompt);
                          } else if (item.kind === 'transcript' && item.summary) {
                            setActiveTab('transcribe');
                            setTranscriptResult(item.summary);
                          }
                        }}
                        className="text-[10px] font-medium text-[var(--studio-accent)] hover:underline"
                      >
                        Reuse in Studio
                      </button>
                    </div>
                  ))}
                </div>
              )}
              </aside>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
