import type { ReactNode } from "react";

/** 대시보드 요약 카드(시안: 이름 · 큰 숫자 · 설명 · 아래 이동). tone은 숫자 색과 바탕을 정한다 */
export function SummaryCard({ label, value, unit, hint, tone = "default", footer }: { label: string; value: ReactNode; unit?: string; hint: ReactNode; tone?: "default" | "danger" | "warning" | "accent"; footer?: ReactNode }) {
  const box = tone === "danger" ? "border-rose-200 bg-rose-50/60" : "border-background-200 bg-background-50";
  const number = tone === "danger" ? "text-rose-600" : tone === "warning" ? "text-amber-700" : tone === "accent" ? "text-orange-600" : "text-primary-900";
  return (
    <section aria-label={label} className={`flex min-h-[148px] flex-col rounded-xl border px-5 py-4 ${box}`}>
      <h3 className={`text-[12.5px] font-medium ${tone === "danger" ? "text-rose-700" : "text-foreground-700"}`}>{label}</h3>
      <p className={`mt-1 text-[26px] font-bold leading-9 tabular-nums ${number}`}>
        {value}
        {unit && <span className="text-[24px]">{unit}</span>}
      </p>
      <p className="mt-1 text-[12px] leading-5 text-foreground-600">{hint}</p>
      {footer && <div className="mt-auto pt-3">{footer}</div>}
    </section>
  );
}

/** 카드·제목 옆의 "… 보기 →" 이동 버튼 */
export function MoreButton({ label, onClick, tone = "default" }: { label: string; onClick: () => void; tone?: "default" | "danger" }) {
  return (
    <button type="button" onClick={onClick} className={`inline-flex min-h-6 cursor-pointer items-center gap-1 text-[12px] font-semibold hover:underline ${tone === "danger" ? "text-rose-700" : "text-primary-800"}`}>
      {label} <i className="ri-arrow-right-line" aria-hidden="true" />
    </button>
  );
}

/** 흰 카드 묶음(제목 + 오른쪽 보조 + 내용) */
export function Panel({ id, title, aside, children, className = "" }: { id?: string; title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} aria-label={id ? undefined : title} className={`scroll-mt-4 rounded-xl border border-background-200 bg-background-50 px-5 py-4 ${className}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={id ? `${id}-title` : undefined} className="text-[15px] font-semibold text-foreground-950">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
