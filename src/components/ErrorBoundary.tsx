import { uiText as ui } from '@/lib/ui-locale';
import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Catches uncaught render errors so a single broken component
 * doesn't blank the entire app. Shows a calm error screen with
 * a "reload" path that wipes nothing.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Hook for telemetry later. For now, console only — production builds
    // would forward to Sentry / similar.
    if (typeof import.meta !== "undefined" && (import.meta as any).env?.DEV) {
      // eslint-disable-next-line no-console
      console.error("[ErrorBoundary]", error, info.componentStack);
    }
  }

  reset = () => this.setState({ hasError: false, error: null });

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="h-full w-full flex items-center justify-center p-8 bg-background">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/10 border border-rose-500/30">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              {this.props.fallbackTitle ?? ui("Algo se rompió")}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {ui("Un componente falló al renderizar. El resto de la app sigue intacta.")}</p>
          </div>
          {this.state.error && (
            <pre className="text-left text-[11px] font-mono text-rose-300/80 bg-rose-500/5 border border-rose-500/20 rounded-md p-3 max-h-40 overflow-auto">
              {this.state.error.message}
            </pre>
          )}
          <Button onClick={this.reset} variant="outline" className="gap-2">
            <RotateCcw className="h-3.5 w-3.5" />
            {ui("Reintentar")}</Button>
        </div>
      </div>
    );
  }
}
