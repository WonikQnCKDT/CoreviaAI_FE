import { useEffect, useId, useState } from "react";
import { previewEffort } from "@/features/wbs/api/wbsApi";
import { WBS_FORM_TEXT } from "@/features/wbs/i18n/ko";
import { parseHoursInput } from "@/features/wbs/utils/effortHours";
import { formatLabel } from "@/shared/i18n/store";

/** 입력이 멈춘 뒤 미리보기를 부르기까지 기다리는 시간 */
export const HOURS_PREVIEW_DELAY_MS = 300;

type Preview = { phase: "idle" } | { phase: "invalid" } | { phase: "loading" } | { phase: "ready"; md: number } | { phase: "failed" };

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** 시간 정보 없이 MD만 있는 예전 업무의 MD. 입력칸이 비어 있으면 "비워 두면 유지" 안내를 보인다 */
  legacyMd?: number | null;
}

/**
 * 예상 소요 시간(h) 입력(SCRUM-89). 입력 문자열은 그대로 두고, 입력이 멈추면 서버 미리보기(POST /me/effort-preview)로
 * 환산 MD를 옆에 보인다. 미리보기는 참고용이라 실패해도 저장은 막지 않는다(저장 응답의 MD가 최종 값).
 */
export default function HoursField({ value, onChange, legacyMd = null }: Props) {
  const hintId = useId();
  const inputId = useId();
  const [preview, setPreview] = useState<Preview>({ phase: "idle" });

  useEffect(() => {
    const parsed = parseHoursInput(value);
    if (parsed.ok === false) {
      setPreview({ phase: "invalid" });
      return;
    }
    if (parsed.value === null) {
      setPreview({ phase: "idle" });
      return;
    }
    const hours = Number(parsed.value);
    const controller = new AbortController();
    setPreview({ phase: "loading" });
    const timer = window.setTimeout(() => {
      void previewEffort({ hours, signal: controller.signal }).then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok === false) {
          if (result.failure.kind !== "aborted") setPreview({ phase: "failed" });
          return;
        }
        setPreview(result.data.estimatedEffort === null ? { phase: "failed" } : { phase: "ready", md: result.data.estimatedEffort });
      });
    }, HOURS_PREVIEW_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const showLegacy = legacyMd !== null && !value.trim();

  return (
    <div>
      {/* 미리보기 글자가 입력칸 이름에 섞이지 않도록 label은 제목만 감싼다 */}
      <label htmlFor={inputId} className="block text-[12px] font-medium text-foreground-700">
        {WBS_FORM_TEXT.hours}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          id={inputId}
          className="field w-full text-[13px]"
          inputMode="decimal"
          value={value}
          aria-invalid={preview.phase === "invalid" ? true : undefined}
          aria-describedby={hintId}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="min-w-[5.5rem] shrink-0 text-[12px] tabular-nums text-foreground-600" role="status">
          {preview.phase === "loading" && WBS_FORM_TEXT.hoursPreviewLoading}
          {preview.phase === "ready" && formatLabel(WBS_FORM_TEXT.hoursPreview, { md: preview.md })}
          {preview.phase === "failed" && WBS_FORM_TEXT.hoursPreviewFailed}
        </span>
      </div>
      <p id={hintId} className={`mt-1 text-[11px] ${preview.phase === "invalid" ? "text-rose-700" : "text-foreground-500"}`}>
        {preview.phase === "invalid" ? WBS_FORM_TEXT.hoursInvalid : showLegacy ? formatLabel(WBS_FORM_TEXT.hoursLegacy, { md: legacyMd }) : WBS_FORM_TEXT.hoursHint}
      </p>
    </div>
  );
}
