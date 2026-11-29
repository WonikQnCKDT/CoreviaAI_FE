import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import NoAccess from "@/components/ui/NoAccess";
import { fetchProjectOverload, type ProjectOverload } from "@/features/risk/api/overloadApi";
import { OVERLOAD_TEXT } from "@/features/risk/i18n/ko";
import { formatDecimal, interpretOverloadFailure, overBy } from "@/features/risk/utils/overloadRules";
import { formatLabel } from "@/shared/i18n/store";

type LoadState = { phase: "loading" } | { phase: "forbidden" } | { phase: "error"; message: string } | { phase: "ready"; overload: ProjectOverload };

interface Props {
  projectId: number;
  /** 화면 안내 문구용(빈 결과 문구). 보이는 범위는 서버가 정한다 */
  viewerIsPm: boolean;
}

/**
 * 인력 편중(FR-AIR-03). 임계값을 넘은 담당자(PM은 전원, 개발자·QA는 본인) 또는 부서별 인원 수(경영진)를 보인다.
 * 받은 값은 텍스트로만 그리고 브라우저 저장소에 남기지 않는다.
 */
export default function ServerOverloadPanel({ projectId, viewerIsPm }: Props) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ phase: "loading" });
    fetchProjectOverload({ projectId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) {
        setState({ phase: "ready", overload: result.data });
        return;
      }
      const failure = interpretOverloadFailure(result.failure);
      setState(failure.kind === "forbidden" ? { phase: "forbidden" } : { phase: "error", message: failure.message });
    });
  }, [projectId]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  if (state.phase === "loading") return <p role="status" className="card px-4 py-10 text-center text-sm text-foreground-500">{OVERLOAD_TEXT.loading}</p>;
  if (state.phase === "forbidden") return <NoAccess title={OVERLOAD_TEXT.title} description={OVERLOAD_TEXT.forbidden} />;
  if (state.phase === "error") {
    return (
      <div className="card">
        <EmptyState tone="danger" icon="ri-error-warning-line" title={OVERLOAD_TEXT.loadFailed} description={state.message}
          action={<button type="button" className="btn-outline" onClick={load}>{OVERLOAD_TEXT.retry}</button>} />
      </div>
    );
  }

  const { overload } = state;
  const threshold = overload.thresholdPercent;
  return (
    <section className="card space-y-3 p-4" aria-label={OVERLOAD_TEXT.title}>
      <div>
        <h3 className="text-[14px] font-semibold text-foreground-950">{OVERLOAD_TEXT.title}</h3>
        <p className="mt-0.5 text-[12px] text-foreground-600">
          {formatLabel(overload.scope === "departments" ? OVERLOAD_TEXT.descriptionDepartments : OVERLOAD_TEXT.description, { threshold })}
        </p>
        <p className="mt-0.5 text-[11.5px] text-foreground-500">
          {overload.runDate ? formatLabel(OVERLOAD_TEXT.runDate, { date: overload.runDate }) : OVERLOAD_TEXT.notRunYet}
          {overload.scope === "assignees" && !viewerIsPm && <span className="ml-2">{OVERLOAD_TEXT.selfOnly}</span>}
        </p>
      </div>

      {overload.scope === "departments" ? (
        overload.departments.length === 0 ? (
          <p className="text-[12.5px] text-foreground-600">{OVERLOAD_TEXT.emptyDepartments}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[360px] border-collapse">
              <thead>
                <tr>
                  <th className="th">{OVERLOAD_TEXT.colDepartment}</th>
                  <th className="th w-28 text-right">{OVERLOAD_TEXT.colCount}</th>
                </tr>
              </thead>
              <tbody>
                {overload.departments.map((d) => (
                  <tr key={d.departmentId ?? "none"} className="border-b border-background-200 last:border-0">
                    <td className="td text-[12.5px] text-foreground-900">{d.name}</td>
                    <td className="td text-right text-[12.5px] tabular-nums">{formatLabel(OVERLOAD_TEXT.countValue, { count: d.overloadedCount })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : overload.assignees.length === 0 ? (
        <p className="text-[12.5px] text-foreground-600">{viewerIsPm ? OVERLOAD_TEXT.emptyPm : OVERLOAD_TEXT.emptySelf}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr>
                <th className="th">{OVERLOAD_TEXT.colName}</th>
                <th className="th w-56">{OVERLOAD_TEXT.colRate}</th>
                <th className="th w-28 text-right">{OVERLOAD_TEXT.colEffort}</th>
                <th className="th w-24 text-right">{OVERLOAD_TEXT.colAvailable}</th>
              </tr>
            </thead>
            <tbody>
              {overload.assignees.map((a) => {
                // 막대는 임계값의 2배를 가득 찬 칸으로 본다(임계값 위치가 가운데)
                const width = Math.min(100, threshold > 0 ? (a.allocationPercent / (threshold * 2)) * 100 : 100);
                return (
                  <tr key={a.userId} className="border-b border-background-200 last:border-0">
                    <td className="td text-[12.5px] font-medium text-foreground-900">{a.name}</td>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-background-200" aria-hidden="true">
                          <div className="h-full rounded-full bg-rose-500" style={{ width: `${width}%` }} />
                          {threshold > 0 && <div className="absolute inset-y-0 left-1/2 w-px bg-foreground-500" />}
                        </div>
                        <span className="w-16 text-right text-[12.5px] font-semibold tabular-nums text-rose-700">
                          {formatLabel(OVERLOAD_TEXT.rateValue, { rate: formatDecimal(a.allocationPercent) })}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-foreground-500">{formatLabel(OVERLOAD_TEXT.overBy, { over: formatDecimal(overBy(a.allocationPercent, threshold)) })}</p>
                    </td>
                    <td className="td text-right text-[12.5px] tabular-nums">{formatLabel(OVERLOAD_TEXT.effortValue, { effort: formatDecimal(a.allocatedEffort) })}</td>
                    <td className="td text-right text-[12.5px] tabular-nums">{formatLabel(OVERLOAD_TEXT.availableValue, { days: a.availableDays })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
