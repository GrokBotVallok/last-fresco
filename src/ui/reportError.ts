/** Visible sink for an unhandled exception. `hidden` follows the HTML attribute. */
export interface ErrorOverlayNode {
  id?: string;
  hidden: boolean;
  textContent: string;
}

export interface ErrorReportDocument {
  getElementById(id: string): ErrorOverlayNode | null;
  createElement?(tag: string): ErrorOverlayNode;
  body?: { appendChild(node: ErrorOverlayNode): void };
}

export interface ErrorReportEvent {
  error?: unknown;
  message?: string;
  reason?: unknown;
  /** Resource errors target the element; script errors target the page itself. */
  target?: unknown;
}

export interface ErrorReportHost {
  /** `event.target` equal to this value is the page, not a failed resource. */
  eventTarget?: unknown;
  addEventListener(type: 'error' | 'unhandledrejection', listener: (event: ErrorReportEvent) => void): void;
  removeEventListener(type: 'error' | 'unhandledrejection', listener: (event: ErrorReportEvent) => void): void;
  console: { error(...data: unknown[]): void };
  document: ErrorReportDocument;
}

const OVERLAY_ID = 'error-overlay';

/** Text for an unknown thrown value, keeping `Error.message` (for example `battle.unfinished`). */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.stack && error.stack.includes(error.message) ? error.stack : error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  try {
    return String(error);
  } catch {
    return 'error';
  }
}

function showOverlay(doc: ErrorReportDocument, message: string): void {
  let node = doc.getElementById(OVERLAY_ID);
  if (!node && doc.createElement && doc.body) {
    node = doc.createElement('div');
    node.id = OVERLAY_ID;
    doc.body.appendChild(node);
  }
  if (!node) return;
  node.hidden = false;
  node.textContent = message;
}

function report(host: ErrorReportHost, error: unknown, fallback: string): void {
  const detail = error == null ? fallback : describeError(error);
  if (!detail) return;
  host.console.error(error ?? detail);
  showOverlay(host.document, detail);
}

/**
 * Surface unhandled exceptions that Phaser would otherwise leave as a frozen frame.
 * Resource load errors (image/script tags) are ignored: BootScene already reports those.
 * Returns an unsubscribe function.
 */
export function installErrorReporting(host?: ErrorReportHost): () => void {
  const target = host ?? browserHost();
  if (!target) return () => undefined;
  const onError = (event: ErrorReportEvent) => {
    const foreignTarget = event.target != null && target.eventTarget != null && event.target !== target.eventTarget;
    if (foreignTarget && event.error == null) return;
    report(target, event.error, event.message ?? 'error');
  };
  const onRejection = (event: ErrorReportEvent) => {
    report(target, event.reason, 'unhandledrejection');
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}

function browserHost(): ErrorReportHost | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  return {
    eventTarget: window,
    addEventListener: (type, listener) => {
      window.addEventListener(type, listener as EventListener);
    },
    removeEventListener: (type, listener) => {
      window.removeEventListener(type, listener as EventListener);
    },
    console,
    document: {
      getElementById: (id) => document.getElementById(id) as ErrorOverlayNode | null,
      createElement: (tag) => document.createElement(tag) as ErrorOverlayNode,
      body: {
        appendChild: (node) => {
          document.body.appendChild(node as unknown as Node);
        },
      },
    },
  };
}
