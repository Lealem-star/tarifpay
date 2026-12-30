import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';

export type ToastStatus = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title?: string;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  message: string;
  title?: string;
  status: ToastStatus;
  durationMs: number;
  closing?: boolean;
}

interface ToastContextValue {
  showToast: (
    message: string,
    status?: ToastStatus,
    options?: ToastOptions,
  ) => string;
  success: (message: string, options?: ToastOptions) => string;
  error: (message: string, options?: ToastOptions) => string;
  warning: (message: string, options?: ToastOptions) => string;
  info: (message: string, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const DEFAULT_DURATIONS: Record<ToastStatus, number> = {
  success: 3600,
  info: 4000,
  warning: 4800,
  error: 5500,
};

const MAX_VISIBLE_TOASTS = 4;

type Dispatcher = (
  message: string,
  status?: ToastStatus,
  options?: ToastOptions,
) => string;

let activeDispatcher: Dispatcher | null = null;
const pendingQueue: Array<{
  message: string;
  status: ToastStatus;
  options?: ToastOptions;
}> = [];

/**
 * Global imperative toast API so any component or callback can emit
 * auto-dismissing status notifications consistently across the app.
 */
export const toast = {
  show(message: string, status: ToastStatus = 'info', options?: ToastOptions): string {
    if (activeDispatcher) {
      return activeDispatcher(message, status, options);
    }
    pendingQueue.push({ message, status, options });
    return '';
  },
  success(message: string, options?: ToastOptions): string {
    return toast.show(message, 'success', options);
  },
  error(message: string, options?: ToastOptions): string {
    return toast.show(message, 'error', options);
  },
  warning(message: string, options?: ToastOptions): string {
    return toast.show(message, 'warning', options);
  },
  info(message: string, options?: ToastOptions): string {
    return toast.show(message, 'info', options);
  },
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: (m, s = 'info', o) => toast.show(m, s, o),
      success: (m, o) => toast.success(m, o),
      error: (m, o) => toast.error(m, o),
      warning: (m, o) => toast.warning(m, o),
      info: (m, o) => toast.info(m, o),
      dismiss: () => undefined,
      clear: () => undefined,
    };
  }
  return ctx;
}

const STATUS_CONFIG: Record<
  ToastStatus,
  {
    label: string;
    icon: typeof CheckCircle2;
    accentBar: string;
    iconWrap: string;
    border: string;
    progressBar: string;
  }
> = {
  success: {
    label: 'Success',
    icon: CheckCircle2,
    accentBar: 'bg-emerald-500',
    iconWrap: 'bg-emerald-500/15 text-emerald-400',
    border: 'border-emerald-500/35',
    progressBar: 'bg-emerald-400',
  },
  error: {
    label: 'Error',
    icon: AlertCircle,
    accentBar: 'bg-rose-500',
    iconWrap: 'bg-rose-500/15 text-rose-400',
    border: 'border-rose-500/40',
    progressBar: 'bg-rose-400',
  },
  warning: {
    label: 'Warning',
    icon: AlertTriangle,
    accentBar: 'bg-amber-500',
    iconWrap: 'bg-amber-500/15 text-amber-400',
    border: 'border-amber-500/35',
    progressBar: 'bg-amber-400',
  },
  info: {
    label: 'Info',
    icon: Info,
    accentBar: 'bg-sky-500',
    iconWrap: 'bg-sky-500/15 text-sky-400',
    border: 'border-sky-500/35',
    progressBar: 'bg-sky-400',
  },
};

interface ToastCardProps {
  item: ToastItem;
  onDismiss: (id: string) => void;
}

function ToastCard({ item, onDismiss }: ToastCardProps) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.durationMs);
  const lastTickRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (item.closing || item.durationMs <= 0) return;

    if (paused) {
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - lastTickRef.current),
      );
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    lastTickRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onDismiss(item.id);
    }, remainingRef.current);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [item.id, item.closing, item.durationMs, paused, onDismiss]);

  const cfg = STATUS_CONFIG[item.status];
  const Icon = cfg.icon;

  return (
    <div
      role={item.status === 'error' ? 'alert' : 'status'}
      aria-live={item.status === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl border bg-[#0E243B]/95 text-white shadow-[0_18px_40px_rgba(7,24,43,0.38)] backdrop-blur-md transition-all duration-200 ${cfg.border} ${
        item.closing
          ? 'translate-x-4 opacity-0 scale-[0.98]'
          : 'animate-[tpToastIn_220ms_cubic-bezier(0.16,1,0.3,1)] opacity-100'
      }`}
    >
      <div className={`absolute inset-y-0 left-0 w-1 ${cfg.accentBar}`} aria-hidden="true" />
      <div className="flex items-start gap-3 px-4 py-3.5 pl-4">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cfg.iconWrap}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          {item.title && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              {item.title}
            </p>
          )}
          <p className="text-[13px] font-medium leading-snug text-slate-100 break-words">
            {item.message}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Dismiss notification"
          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {item.durationMs > 0 && (
        <div className="h-0.5 w-full bg-white/10" aria-hidden="true">
          <div
            className={`h-full origin-left ${cfg.progressBar}`}
            style={{
              animation: `tpToastProgress ${item.durationMs}ms linear forwards`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, closing: true } : entry)),
    );
    window.setTimeout(() => {
      setItems((prev) => prev.filter((entry) => entry.id !== id));
    }, 190);
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      status: ToastStatus = 'info',
      options?: ToastOptions,
    ): string => {
      const trimmed = message.trim();
      if (!trimmed) return '';
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = options?.durationMs ?? DEFAULT_DURATIONS[status];

      setItems((prev) => {
        // Replace identical active message so repeated clicks don't flood the stack
        const filtered = prev.filter(
          (entry) => !(entry.message === trimmed && entry.status === status && !entry.closing),
        );
        const next: ToastItem[] = [
          ...filtered,
          {
            id,
            message: trimmed,
            title: options?.title,
            status,
            durationMs,
          },
        ];
        return next.slice(-MAX_VISIBLE_TOASTS);
      });

      return id;
    },
    [],
  );

  useEffect(() => {
    activeDispatcher = showToast;
    if (pendingQueue.length > 0) {
      const buffered = pendingQueue.splice(0, pendingQueue.length);
      for (const entry of buffered) {
        showToast(entry.message, entry.status, entry.options);
      }
    }
    return () => {
      if (activeDispatcher === showToast) {
        activeDispatcher = null;
      }
    };
  }, [showToast]);

  const contextValue = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, options) => showToast(message, 'success', options),
      error: (message, options) => showToast(message, 'error', options),
      warning: (message, options) => showToast(message, 'warning', options),
      info: (message, options) => showToast(message, 'info', options),
      dismiss,
      clear,
    }),
    [showToast, dismiss, clear],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed top-4 right-4 z-[120] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:top-5 sm:right-5"
      >
        {items.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
