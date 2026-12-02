import { createRoot, type Root } from 'react-dom/client';
import App from './App.tsx';
import { DesktopGoogleAuthBridge } from './components/DesktopGoogleAuthBridge.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import {
  parseInitialStudioSection,
  shouldAutoLaunchStudio,
  type StudioSectionId,
} from './utils/promoShell';
import { initPromoInteractions } from './promoInit';
import {
  registerCleanCloseDataWipe,
  wipeStudioSessionOnStartup,
} from './utils/sessionCleanup';
import './styles/promo.css';
import './index.css';

const startupParams = new URLSearchParams(window.location.search);
const isDesktopGoogleAuthBridgeMode = startupParams.get('desktopGoogleAuth') === '1';

// Always boot fresh unless recovering from an active export crash or running the
// lightweight system-browser Google sign-in handoff bridge.
if (!isDesktopGoogleAuthBridgeMode) {
  wipeStudioSessionOnStartup();
  registerCleanCloseDataWipe();
}

declare global {
  interface Window {
    __trgvcInitialSection?: StudioSectionId;
    __trgvcStartOnHome?: boolean;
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

function launchStudio(section?: StudioSectionId, options?: { startOnHome?: boolean }) {
  const startOnHome = options?.startOnHome ?? false;
  const targetSection = parseInitialStudioSection({
    search: window.location.search,
    hash: window.location.hash,
    explicit: section ?? null,
  });
  window.__trgvcInitialSection = targetSection;
  window.__trgvcStartOnHome = startOnHome;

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

  if (!startOnHome) {
    const targetHash = targetSection === 'audio' ? '#studio' : `#studio-${targetSection}`;
    if (window.location.hash !== targetHash) {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
      } catch {
        // Ignore restricted history API inside sandboxed frames
      }
    }
  }

  mountStudioRoot();
  if (!startOnHome) {
    window.dispatchEvent(new CustomEvent('trgvc:select-section', { detail: targetSection }));
  }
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

window.__launchTrgvcStudio = (section) => launchStudio(section, { startOnHome: false });
window.__showTrgvcPromo = showPromoPage;
initPromoInteractions();

const urlParams = new URLSearchParams(window.location.search);
const wantsPromoPage = urlParams.get('promo') === '1';
const hasExplicitSection =
  Boolean(urlParams.get('section')) ||
  urlParams.get('autostart') === '1' ||
  /^#studio(-|$)/i.test(window.location.hash);

const autoLaunch = shouldAutoLaunchStudio({
  search: window.location.search,
  hash: window.location.hash,
  userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
});

if (isDesktopGoogleAuthBridgeMode) {
  const promoEl = document.getElementById('trgvc-promo-page');
  const rootEl = document.getElementById('root');
  if (promoEl) {
    promoEl.hidden = true;
    promoEl.style.display = 'none';
  }
  if (rootEl) {
    rootEl.hidden = false;
    rootEl.style.display = '';
    createRoot(rootEl).render(
      <ErrorBoundary>
        <DesktopGoogleAuthBridge stateToken={startupParams.get('state') || ''} />
      </ErrorBoundary>
    );
  }
} else if (wantsPromoPage) {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    rootEl.hidden = true;
    rootEl.style.display = 'none';
  }
} else if (hasExplicitSection) {
  launchStudio(undefined, { startOnHome: false });
} else {
  // Always open on the clean TRGVC Studio Starting Page (both web and desktop)
  launchStudio(autoLaunch ? undefined : 'video', { startOnHome: true });
}
