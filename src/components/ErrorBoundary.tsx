import { AlertTriangle, RefreshCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

/** Props for the accessible view-level React ErrorBoundary. */
export interface ErrorBoundaryProps {
  /** Human-readable section name shown when a render error is caught. */
  sectionLabel?: string;
  /** Optional callback invoked when the user triggers a retry reset. */
  onRetry?: () => void;
  /** Child components protected by this boundary. */
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Accessible bilingual (English/Tamil) ErrorBoundary wrapping top-level application views.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected rendering failure.",
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("ErrorBoundary caught render error:", error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: "" });
    this.props.onRetry?.();
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const section = this.props.sectionLabel ? `${this.props.sectionLabel}: ` : "";

    return (
      <section role="alert" aria-live="assertive" className="max-w-3xl mx-auto my-8 px-4 sm:px-6">
        <div className="bg-white border border-red-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-red-50 text-red-700 shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-lg font-semibold text-slate-900">
                {section}Something went wrong
              </h2>
              <p className="text-sm font-medium text-[#15803D]" lang="ta">
                இந்தப் பகுதியில் எதிர்பாராத பிழை ஏற்பட்டுள்ளது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.
              </p>
              <p className="text-xs text-slate-600 pt-1">{this.state.errorMessage}</p>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Try Again · மீண்டும் முயற்சிக்கவும்</span>
            </button>
          </div>
        </div>
      </section>
    );
  }
}
