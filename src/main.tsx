import { createRoot, type Root } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import {
  parseInitialStudioSection,
  shouldAutoLaunchStudio,
  type StudioSectionId,
} from './utils/promoShell';
import { initPromoInteractions } from './promoInit';
import './styles/promo.css';
import './index.css';

declare global {
  interface Window {
    __trgvcInitialSection?: StudioSectionId;
    __launchTrgvcStudio?: (section?: StudioSectionId) => void;
    __showTrgvcPromo?: (anchorId?: string) => void;
  }
}

let reactRoot: Root | null = null;

function mountStudioRoot() {
  const rootEl = document.getElementById('root');
  if (!rootEl || reactRoot) return;
  reactRoot = createRoot(rootEl);
  reactRoot.render(
    <ErrorBoundary>
      <FirebaseProvider>
        <App />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}

function launchStudio(section?: StudioSectionId) {
  const targetSection = parseInitialStudioSection({
    search: window.location.search,
    hash: window.location.hash,
    explicit: section ?? null,
  });
  window.__trgvcInitialSection = targetSection;

  const promoEl = document.getElementById('trgvc-promo-page');
  const rootEl = document.getElementById('root');

  if (promoEl) {
    promoEl.hidden = true;
    promoEl.style.display = 'none';
  }
  if (rootEl) {
    rootEl.hidden = false;
    rootEl.style.display = '';
  }

  const targetHash = targetSection === 'audio' ? '#studio' : `#studio-${targetSection}`;
  if (window.location.hash !== targetHash) {
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
    } catch {
      // Ignore restricted history API inside sandboxed frames
    }
  }

  mountStudioRoot();
  window.dispatchEvent(new CustomEvent('trgvc:select-section', { detail: targetSection }));
}

function showPromoPage(anchorId?: string) {
  const promoEl = document.getElementById('trgvc-promo-page');
  const rootEl = document.getElementById('root');

  if (rootEl) {
    rootEl.hidden = true;
    rootEl.style.display = 'none';
  }
  if (promoEl) {
    promoEl.hidden = false;
    promoEl.style.display = '';
  }

  const cleanAnchor = typeof anchorId === 'string' ? anchorId.replace(/^#/, '').trim() : '';
  try {
    const cleanUrl = cleanAnchor ? `${window.location.pathname}#${cleanAnchor}` : window.location.pathname;
    window.history.replaceState(null, '', cleanUrl);
  } catch {
    // Ignore restricted history API
  }
  if (cleanAnchor) {
    const targetEl = document.getElementById(cleanAnchor);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      return;
    }
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

window.__launchTrgvcStudio = launchStudio;
window.__showTrgvcPromo = showPromoPage;
initPromoInteractions();

const autoLaunch = shouldAutoLaunchStudio({
  search: window.location.search,
  hash: window.location.hash,
  userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
});

if (autoLaunch) {
  launchStudio();
} else {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    rootEl.hidden = true;
    rootEl.style.display = 'none';
  }
}
