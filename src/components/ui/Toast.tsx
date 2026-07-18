"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertTriangle, XCircle, X } from "lucide-react";

type Tipo = "sucesso" | "aviso" | "erro";
type Toast = { id: number; tipo: Tipo; texto: string };

const ToastContext = createContext<{
  toast: (tipo: Tipo, texto: string) => void;
} | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast requer <ToastProvider>");
  return ctx.toast;
}

const ICONES: Record<Tipo, ReactNode> = {
  sucesso: <CheckCircle2 className="w-4.5 h-4.5 text-success shrink-0" aria-hidden />,
  aviso: <AlertTriangle className="w-4.5 h-4.5 text-warning shrink-0" aria-hidden />,
  erro: <XCircle className="w-4.5 h-4.5 text-danger shrink-0" aria-hidden />,
};

const BORDAS: Record<Tipo, string> = {
  sucesso: "border-l-success",
  aviso: "border-l-warning",
  erro: "border-l-danger",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const fechar = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (tipo: Tipo, texto: string) => {
      const id = ++seq.current;
      setToasts((prev) => [...prev.slice(-3), { id, tipo, texto }]);
      // avisos/erros ficam mais tempo na tela
      const ttl = tipo === "sucesso" ? 3500 : 7000;
      setTimeout(() => fechar(id), ttl);
    },
    [fechar]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[min(380px,calc(100vw-2rem))]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`animate-toast-in bg-surface border border-border border-l-4 ${BORDAS[t.tipo]}
              rounded-lg shadow-[var(--shadow-card-hover)] px-3.5 py-3 flex items-start gap-2.5 text-sm`}
          >
            {ICONES[t.tipo]}
            <span className="flex-1 text-foreground">{t.texto}</span>
            <button
              onClick={() => fechar(t.id)}
              aria-label="Fechar aviso"
              className="text-muted hover:text-foreground transition-colors duration-150"
            >
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
