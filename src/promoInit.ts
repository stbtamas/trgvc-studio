import type { StudioSectionId } from './utils/promoShell';

interface ShowcaseItem {
  src: string;
  alt: string;
  title: string;
  desc: string;
  section: StudioSectionId;
}

const SHOWCASE_DATA: Record<string, ShowcaseItem> = {
  audio: {
    src: '/promo/screen-audio-studio.png',
    alt: 'Audio Visualizer and Synced Lyric Studio workspace',
    title: 'Audio Visualizer & Synced Lyric Studio',
    desc: 'Effect Controls, 18+ reactive visualizer styles, live BPM and key analysis, multi-track beat-grid timeline, and Essential Lyrics with <0.5s smart cue merging.',
    section: 'audio',
  },
  video: {
    src: '/promo/screen-video-studio.png',
    alt: 'Premiere-style Multi-Track Video NLE workspace with sequence timeline and program monitor',
    title: 'Premiere-Style Multi-Track Video NLE',
    desc: 'Instant zero-CPU 50GB+ import, V1/V2/P1/T1/A1 drag-and-drop tracks, Wave and Dip-to-Black transitions with duration slider, Shift+drag marquee multi-select delete, and 100% GPU export.',
    section: 'video',
  },
  picture: {
    src: '/promo/screen-picture-studio.png',
    alt: 'Picture Darkroom Studio with drag-and-drop Quick Filters, RGB histogram, and canvas tools',
    title: 'Picture Darkroom & Quick Filters',
    desc: 'Drag Quick Filter presets (Vintage Film, B&W Contrast, Vivid HDR) onto the canvas, refine with live RGB histogram and Levels, add draggable text overlays, and export in multiple formats.',
    section: 'picture',
  },
  export: {
    src: '/promo/screen-export-studio.png',
    alt: 'Wide 3-column Export Media Studio showing 4K UHD and configurable RAM and GPU Memory Guard',
    title: 'Wide 4K Export Studio & Memory Guard',
    desc: 'No-scroll 3-column delivery console supporting 4K UHD 60fps with 100% GPU encoding and user-selectable Aggressive, Standard, or Relaxed RAM & GPU Memory Guard.',
    section: 'audio',
  },
  ai: {
    src: '/promo/screen-ai-studio.png',
    alt: 'AI Creative Lab featuring Lyria 3 music generation and 4K Image Lab',
    title: 'TRGVC AI Creative Lab',
    desc: 'Compose music with Lyria 3, generate and upscale 4K artwork, create video clips, and transcribe voice directly into your VEXORA timeline.',
    section: 'ai',
  },
};

let promoInitialized = false;

export function initPromoInteractions(): void {
  if (promoInitialized) return;
  const promoRoot = document.getElementById('vexora-promo-page');
  if (!promoRoot) return;
  promoInitialized = true;

  // Graceful fallback if an image asset fails to load
  promoRoot.querySelectorAll<HTMLImageElement>('img.vp-shot-img').forEach((img) => {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      const box = document.createElement('div');
      box.className = 'vp-img-fallback';
      box.textContent = img.alt || 'VEXORA Studio by TRGVC';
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
      if (typeof window.__launchVexoraStudio === 'function') {
        window.__launchVexoraStudio(raw);
      } else {
        window.location.hash = raw === 'audio' ? '#studio' : `#studio-${raw}`;
      }
    });
  });
}
