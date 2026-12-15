import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { PROJECT_BACKUP_STORAGE_KEY } from '../utils/projectBackup';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatFriendlyError(rawMessage: string): string {
  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('quota exceeded')) {
        return 'Daily cloud database quota reached. Your local studio workspace remains fully usable, and cloud quota resets tomorrow.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return `Cloud access denied during ${parsed.operationType || 'database'} operation on ${parsed.path || 'your studio data'}. Please sign in with a verified Google account and retry.`;
      }
      return parsed.error;
    }
  } catch {
    // Plain error string
  }
  return rawMessage || 'An unexpected studio error occurred. Your project autosave is intact.';
}

function downloadEmergencyProjectBackup(): void {
  try {
    const raw = window.localStorage.getItem(PROJECT_BACKUP_STORAGE_KEY);
    const payload = raw || JSON.stringify({ note: 'No local config backup found.' }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TRGVC_Studio_Emergency_Recovery_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  } catch {
    // Ignore
  }
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyError(error.message),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Studio ErrorBoundary caught:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#121419] text-[#edf0f5] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-[6px] bg-[#1b1e25] border border-white/15 p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2.5 text-amber-400">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-sm font-semibold text-[#f3f5f8]">TRGVC Studio Crash Guard</h1>
              <p className="text-[11px] text-[#98a2b3]">
                Prevented a blank screen — your project audio, lyrics, and settings are auto-saved locally.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-md bg-[#121419] border border-white/10 text-xs font-mono text-[#cbd5e1] break-words">
            {this.state.message}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={downloadEmergencyProjectBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#d8dee9] bg-[#242934] hover:bg-[#2d3342] border border-white/10 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Backup (.json)</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#d8dee9] bg-[#242934] hover:bg-[#2d3342] border border-white/10 rounded-md transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const url = new URL(window.location.href);
                  url.searchParams.set('recovered', '1');
                  url.searchParams.set('safeExport', '1');
                  window.location.href = url.toString();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--studio-accent)] hover:bg-[#3b91f5] rounded-md transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reload &amp; Restore Project</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
