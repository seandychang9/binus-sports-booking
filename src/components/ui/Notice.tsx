import { AlertTriangle, CircleAlert, CircleCheck, X } from "lucide-react";

interface NoticeProps {
  tone: "success" | "warning" | "error";
  title: string;
  detail?: string;
  action?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}

export function Notice({ tone, title, detail, action, onDismiss, dismissLabel }: NoticeProps) {
  const Icon =
    tone === "success" ? CircleCheck : tone === "warning" ? AlertTriangle : CircleAlert;
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`anim-fade flex items-start gap-3 rounded-2xl border p-4 text-sm ${
        tone === "success"
          ? "border-ok/25 bg-ok-soft text-ink"
          : tone === "warning"
            ? "border-warn/35 bg-warn-soft text-ink"
            : "border-danger/30 bg-danger-soft text-ink"
      }`}
    >
      <Icon
        className={`mt-0.5 h-5 w-5 shrink-0 ${
          tone === "success" ? "text-ok" : tone === "warning" ? "text-warn" : "text-danger"
        }`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {detail && <p className="mt-0.5 text-ink/85">{detail}</p>}
        {action && <div className="mt-3">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="-m-1.5 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink/75 hover:bg-surface/60 hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
