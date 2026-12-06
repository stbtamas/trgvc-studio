import type { StudioSectionId } from './utils/promoShell';

interface ShowcaseItem {
  src: string;
  alt: string;
  title: string;
  desc: string;
  section: StudioSectionId;
}

const SHOWCASE_DATA: Record<string, ShowcaseItem> = {
  start: {
    src: '/promo/screen-start-workspace.png',
    alt: 'TRGVC Studio v2.3.0 Start Workspace launcher with original vector module icons, quick aspect presets, theme selector, and changelog access',
    title: 'Start Workspace & Creative Suite Hub',
    desc: 'Jump directly into Video Editor, Photo Darkroom, Audio Mastering, Unified Export Studio, or AI Lab with Quick Aspect Presets (16:9, 9:16, 1:1), 8 workspace themes, and built-in release notes.',
    section: 'video',
  },
  video: {
    src: '/promo/screen-video-studio.png',
    alt: 'TRGVC Studio v2.3.0 Video Editor NLE showing live Program Monitor, Wave transition, J/K/L shuttle controls, FX bypass, proxy quality selector, and multi-track timeline',
    title: 'Multi-Track Video Editor & Motion FX',
    desc: 'Instant zero-CPU 50GB+ ingest, reload-free dual-deck preview with Constant-Power transition audio, J/K/L shuttle, 1/2 & 1/4 proxy playback, 36 stackable Optical & Lens VFX, Pro Color Grading, and Wave or Dip-to-Black transitions.',
    section: 'video',
  },
  picture: {
    src: '/promo/screen-picture-studio.png',
    alt: 'TRGVC Studio v2.3.0 Photo Darkroom with live RGB and Luma Histogram, History Snapshots, drag-and-drop Quick Filters filmstrip, and Pro Input Levels',
    title: 'Photo Darkroom & Quick Filters',
    desc: 'Grade photography and artwork with live RGB & Luma Histogram, non-destructive History Snapshots, Rule-of-Thirds & Golden Spiral guides, drag-and-drop Quick Filters, 8-Band HSL, and 4K AI Upscale.',
    section: 'picture',
  },
  audio: {
    src: '/promo/screen-audio-studio.png',
    alt: 'TRGVC Audio Visualizer and Synced Lyric Studio showing Radial Pulse spectrum, beat-grid waveform timeline, Effect Controls, and Essential Lyrics',
    title: 'Song & Visualizer + Audio Mastering',
    desc: '18+ beat-reactive visualizer templates, live BPM and musical key detection, 3-band mastering EQ with -14 LUFS loudness normalization, and Essential Lyrics with <0.5s smart cue merging.',
    section: 'audio',
  },
  export: {
    src: '/promo/screen-export-studio.png',
    alt: 'TRGVC Unified Export Studio combining Visualizer Video, Video Export, Audio Master, and Still/Cover modes with Horizontal and Vertical orientation controls',
    title: 'Unified Export Studio — All Formats, One Console',
    desc: 'Deliver Visualizer Videos, Video NLE timelines, Audio Masters, and Stills from one hub with Horizontal 16:9 / Vertical 9:16 / Square 1:1 presets, anti-stutter CFR GPU encoding, and live ETA telemetry.',
    section: 'video',
  },
  ai: {
    src: '/promo/screen-ai-studio.png',
    alt: 'TRGVC AI Creative Lab featuring Lyria 3 music composer, 4K Image Lab, Video Studio, Live Voice, and Mic Transcribe',
    title: 'TRGVC AI Creative Lab',
    desc: 'Compose tracks with Lyria 3, generate and upscale 4K cover art, synthesize video clips, and transcribe vocals directly into your active TRGVC Studio project.',
    section: 'ai',
  },
};

let promoInitialized = false;

export function initPromoInteractions(): void {
  if (promoInitialized) return;
  const promoRoot = document.getElementById('trgvc-promo-page');
  if (!promoRoot) return;
  promoInitialized = true;

  // Graceful fallback if an image asset fails to load
  promoRoot.querySelectorAll<HTMLImageElement>('img.vp-shot-img').forEach((img) => {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      const box = document.createElement('div');
      box.className = 'vp-img-fallback';
      box.textContent = img.alt || 'TRGVC Studio';
      img.replaceWith(box);
    });
  });

  // Interactive Screenshot Tabs
  const tabButtons = promoRoot.querySelectorAll<HTMLButtonElement>('[data-showcase-tab]');
  const showcaseImg = document.getElementById('vp-showcase-img') as HTMLImageElement | null;
  const showcaseTitle = document.getElementById('vp-showcase-title');
  const showcaseDesc = document.getElementById('vp-showcase-desc');
  const showcaseTrigger = document.getElementById('vp-showcase-trigger');
  const showcaseLaunch = document.getElementById('vp-showcase-launch');

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-showcase-tab');
      const item = key ? SHOWCASE_DATA[key] : undefined;
      if (!item) return;

      tabButtons.forEach((b) => {
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });

      if (showcaseImg) {
        showcaseImg.src = item.src;
        showcaseImg.alt = item.alt;
      }
      if (showcaseTitle) showcaseTitle.textContent = item.title;
      if (showcaseDesc) showcaseDesc.textContent = item.desc;
      if (showcaseTrigger) {
        showcaseTrigger.setAttribute('data-lightbox-src', item.src);
        showcaseTrigger.setAttribute('data-lightbox-title', item.title);
      }
      if (showcaseLaunch) {
        showcaseLaunch.setAttribute('data-launch-studio', item.section);
      }
    });
  });

  // Interactive Tutorial Walkthrough Tabs
  const tutorialButtons = promoRoot.querySelectorAll<HTMLButtonElement>('[data-tutorial-tab]');
  const tutorialPanels = promoRoot.querySelectorAll<HTMLElement>('[data-tutorial-panel]');
  tutorialButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-tutorial-tab');
      if (!key) return;
      tutorialButtons.forEach((b) => {
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      tutorialPanels.forEach((panel) => {
        if (panel.getAttribute('data-tutorial-panel') === key) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', '');
        }
      });
    });
  });

  // Lightbox Preview
  const lightbox = document.getElementById('vp-lightbox');
  const lightboxImg = document.getElementById('vp-lightbox-img') as HTMLImageElement | null;
  const lightboxTitle = document.getElementById('vp-lightbox-title');
  const lightboxClose = document.getElementById('vp-lightbox-close');

  const closeLightbox = () => {
    if (lightbox) lightbox.setAttribute('data-open', 'false');
  };

  promoRoot.querySelectorAll<HTMLElement>('[data-lightbox-src]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const src = trigger.getAttribute('data-lightbox-src');
      const title = trigger.getAttribute('data-lightbox-title') || 'Screenshot Preview';
      if (lightboxImg && src) {
        lightboxImg.src = src;
        lightboxImg.alt = title;
      }
      if (lightboxTitle) lightboxTitle.textContent = title;
      if (lightbox) lightbox.setAttribute('data-open', 'true');
    });
  });

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightbox) {
    lightbox.addEventListener('click', (ev) => {
      if (ev.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && lightbox && lightbox.getAttribute('data-open') === 'true') {
      closeLightbox();
    }
  });

  // Launch Studio Handoff
  promoRoot.querySelectorAll<HTMLElement>('[data-launch-studio]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      const raw = (el.getAttribute('data-launch-studio') || 'audio') as StudioSectionId;
      if (typeof window.__launchTrgvcStudio === 'function') {
        window.__launchTrgvcStudio(raw);
      } else {
        window.location.hash = raw === 'audio' ? '#studio' : `#studio-${raw}`;
      }
    });
  });
}
