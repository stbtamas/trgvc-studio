import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
  return rawMessage || 'An unexpected studio error occurred.';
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
      <div className="min-h-screen bg-[#07090e] text-[#f5f5f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-2.5 text-amber-400">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h1 className="text-sm font-semibold text-[#f5f5f8]">VEXORA Studio Recovery</h1>
          </div>
          <p className="text-xs text-[#a0a5b4] leading-relaxed">{this.state.message}</p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Resume Studio</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
