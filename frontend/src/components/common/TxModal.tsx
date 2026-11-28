import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Loader2, X, XCircle, Info, AlertTriangle } from "lucide-react";
import { useTxStore } from "@/store/useTxStore";
import { Button } from "@/components/ui/primitives";
import { BlockchainProofChip } from "./BlockchainProofChip";

export function TxModalAndToasts() {
  const { modalOpen, status, title, description, txHash, closeModal, toasts, dismissToast } =
    useTxStore();

  return (
    <>
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="glass-card w-full max-w-md p-6 text-center"
            >
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
                {(status === "pending" || status === "confirming") && (
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                )}
                {status === "confirmed" && (
                  <CheckCircle2 className="h-9 w-9 text-success" />
                )}
                {status === "failed" && <XCircle className="h-9 w-9 text-danger" />}
              </div>

              <h3 className="text-lg font-bold text-foreground">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{description}</p>

              {/* Step progress indicator */}
              <div className="mt-5 flex items-center justify-center gap-2 text-xs font-medium">
                <span
                  className={
                    status === "pending"
                      ? "text-primary font-semibold"
                      : "text-success"
                  }
                >
                  1. Sign
                </span>
                <span className="text-muted-foreground">→</span>
                <span
                  className={
                    status === "confirming"
                      ? "text-primary font-semibold"
                      : status === "confirmed"
                        ? "text-success"
                        : "text-muted-foreground"
                  }
                >
                  2. Mine
                </span>
                <span className="text-muted-foreground">→</span>
                <span
                  className={
                    status === "confirmed"
                      ? "text-success font-semibold"
                      : status === "failed"
                        ? "text-danger font-semibold"
                        : "text-muted-foreground"
                  }
                >
                  {status === "failed" ? "3. Failed" : "3. Confirmed"}
                </span>
              </div>

              {txHash && (
                <div className="mt-4 flex justify-center">
                  <BlockchainProofChip hash={txHash} type="tx" label="Tx" />
                </div>
              )}

              {(status === "confirmed" || status === "failed") && (
                <div className="mt-6">
                  <Button onClick={closeModal} className="w-full">
                    {status === "confirmed" ? "Done" : "Close"}
                  </Button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast stack */}
      <div
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 pointer-events-none"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className="glass-card pointer-events-auto flex items-start gap-3 p-3.5"
            >
              {t.type === "success" && <CheckCircle2 className="mt-0.5 h-5 w-5 text-success shrink-0" />}
              {t.type === "error" && <XCircle className="mt-0.5 h-5 w-5 text-danger shrink-0" />}
              {t.type === "warning" && <AlertTriangle className="mt-0.5 h-5 w-5 text-warning shrink-0" />}
              {t.type === "info" && <Info className="mt-0.5 h-5 w-5 text-primary shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss toast"
                className="rounded p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
