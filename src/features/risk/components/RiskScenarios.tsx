import { ProcessingStatus, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { compareScenarios, fetchScenarios, type ScenarioComparison, type ScenarioSummary } from "@/features/risk/api/riskActionApi";
import { Empty, Section, Table, Td } from "@/features/risk/components/RiskParts";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { fmt, TONE } from "@/features/risk/utils/riskFormat";
import { formatLabel } from "@/shared/i18n/store";
import { formatShort } from "@/utils/date";

/**
 * 저장한 시나리오 목록과 비교(10-1 GET scenarios, POST scenarios/compare). 시나리오는 분석(snapshot)마다 따로 저장된다.
 * 삭제·수정 API가 없어 그런 버튼은 두지 않는다.
 */

const PAGE_SIZE = 20;
const MIN_COMPARE = 2;
const MAX_COMPARE = 5;

type ListState = { phase: "loading" } | { phase: "error"; timedOut: boolean } | { phase: "ready"; items: ScenarioSummary[]; hasMore: boolean; page: number };
type CompareState = { phase: "idle" } | { phase: "loading" } | { phase: "error" } | { phase: "ready"; data: ScenarioComparison };

const scoreText = (v: number | null) => (v === null ? T.noScore : formatLabel(T.scoreValue, { value: fmt(v) }));
const reductionText = (v: number | null) => (v === null ? T.recNotScored : v > 0 ? formatLabel(T.reduction, { value: fmt(v) }) : v < 0 ? formatLabel(T.increase, { value: fmt(-v) }) : T.noChange);

interface Props {
  projectId: number;
  snapshotId: number;
}

/** 저장 뒤에는 부모가 key를 바꿔 새로 만든다(첫 쪽부터 다시 받는다) */
export default function RiskScenarios({ projectId, snapshotId }: Props) {
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [compare, setCompare] = useState<CompareState>({ phase: "idle" });
  const compareController = useRef<AbortController | null>(null);
  useEffect(() => () => compareController.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    fetchScenarios({ projectId, snapshotId, page, size: PAGE_SIZE, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok !== true) return setList({ phase: "error", timedOut: result.failure.kind === "timeout" });
      const { items, page: current, totalPages } = result.data;
      // 다음 쪽은 앞 쪽 뒤에 붙인다. 첫 쪽이면 새로 채운다
      setList((prev) => ({ phase: "ready", items: current > 0 && prev.phase === "ready" ? [...prev.items, ...items] : items, hasMore: current + 1 < totalPages, page: current }));
    });
    return () => controller.abort();
  }, [projectId, snapshotId, page, attempt]);

  const toggle = (id: number) => {
    compareController.current?.abort();
    setCompare({ phase: "idle" });
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_COMPARE ? prev : [...prev, id]));
  };
  const canCompare = selected.length >= MIN_COMPARE && selected.length <= MAX_COMPARE;

  const runCompare = async () => {
    if (!canCompare || compare.phase === "loading") return;
    compareController.current?.abort();
    const current = new AbortController();
    compareController.current = current;
    setCompare({ phase: "loading" });
    const result = await compareScenarios({ projectId, snapshotId, scenarioIds: selected, signal: current.signal });
    if (current.signal.aborted) return;
    setCompare(result.ok === true ? { phase: "ready", data: result.data } : { phase: "error" });
  };

  return (
    <Section
      title={T.scenarioTitle}
      description={`${T.scenarioDescription} · ${formatLabel(T.scenarioBase, { id: snapshotId })}`}
      actions={
        <button type="button" className="btn-outline py-1 text-label" onClick={runCompare} disabled={!canCompare || compare.phase === "loading"} aria-busy={compare.phase === "loading"}>
          {compare.phase === "loading" && <ProcessingSpinner />} {compare.phase === "loading" ? T.scenarioComparing : formatLabel(T.scenarioCompare, { count: selected.length })}
        </button>
      }
    >
      {list.phase === "loading" && (
        <ProcessingStatus title={T.scenarioLoading} compact />
      )}
      {list.phase === "error" && (
        <div className="space-y-2">
          <p role="alert" className="text-label text-danger">{list.timedOut ? T.requestTimeout : T.scenarioFailed}</p>
          <button type="button" className="btn-outline py-1 text-label" onClick={() => { setList({ phase: "loading" }); setSelected([]); setPage(0); setAttempt((n) => n + 1); }}>{T.retry}</button>
        </div>
      )}
      {list.phase === "ready" &&
        (list.items.length === 0 ? (
          <Empty text={T.scenarioEmpty} />
        ) : (
          <>
            <Table caption={T.scenarioTitle} head={["", T.colScenario, T.colAfterScore, T.colReduction, T.colAfterEnd, T.colCreatedAt]}>
              {list.items.map((s) => (
                <tr key={s.scenarioId} className="border-b border-line last:border-0">
                  <Td>
                    <input type="checkbox" className="h-4 w-4" aria-label={formatLabel(T.scenarioSelect, { name: s.name })} checked={selected.includes(s.scenarioId)} onChange={() => toggle(s.scenarioId)} />
                  </Td>
                  <Td className="font-semibold text-fg-strong">{s.name}</Td>
                  <Td>{scoreText(s.afterRiskScore)}</Td>
                  <Td>{reductionText(s.reduction)}</Td>
                  <Td>{formatShort(s.afterExpectedEnd)}</Td>
                  <Td className="text-fg-muted">{formatShort(s.createdAt.slice(0, 10))}</Td>
                </tr>
              ))}
            </Table>
            {list.hasMore && (
              <button type="button" className="btn-ghost mt-2 px-2 py-1 text-label text-fg-link" onClick={() => setPage(list.page + 1)}>
                {T.moreScenarios}
              </button>
            )}
            {!canCompare && <p className="mt-2 text-caption text-fg-muted">{T.scenarioCompareHint}</p>}
          </>
        ))}
      {compare.phase === "loading" && <div className="mt-3"><ProcessingStatus title={T.scenarioComparing} compact /></div>}
      {compare.phase === "error" && (
        <p role="alert" className="mt-2 text-label text-danger">
          {T.scenarioCompareFailed}
        </p>
      )}
      {compare.phase === "ready" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite">
          {compare.data.scenarios.map((s) => {
            const best = compare.data.bestScenarioIds.includes(s.scenarioId);
            return (
              <div key={s.scenarioId} className={`rounded-lg border px-4 py-3 ${best ? "border-success-line bg-success-soft" : "border-line bg-surface"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-label font-semibold text-fg-strong">{s.name}</p>
                  {best && <Badge className={TONE.success}>{T.scenarioBest}</Badge>}
                </div>
                <p className="mt-1 text-heading font-semibold text-fg-strong">
                  {scoreText(s.beforeRiskScore)} → {scoreText(s.afterRiskScore)}
                </p>
                <p className="text-caption text-fg-muted">
                  {reductionText(s.reduction)} · {T.colAfterEnd} {formatShort(s.afterExpectedEnd)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
