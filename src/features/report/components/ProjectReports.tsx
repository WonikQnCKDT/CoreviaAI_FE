import { useCallback, useEffect, useState } from "react";
import { fetchAllProjectMembers } from "@/features/project/api/projectApi";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import type { NoteReport, ReportKind } from "@/features/report/api/noteReportApi";
import NoteReportGenerator from "@/features/report/components/NoteReportGenerator";
import RiskReportGenerator from "@/features/report/components/RiskReportGenerator";
import SavedReports, { type KindFilterRequest } from "@/features/report/components/SavedReports";
import { REPORT_LIST_TEXT as L, REPORT_TEXT as T } from "@/features/report/i18n/ko";
import { KIND_ICON, KIND_ORDER, kindHint, kindLabel } from "@/features/report/utils/reportRules";
import type { Project } from "@/types";

/**
 * 프로젝트 상세 > 보고서(FR-RPT-01, SCRUM-154, 시안 v14). api·데모 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API(mocks/demoApi/noteReports.ts)가 같은 경로로 답한다.
 * 화면은 표시만 정하고, 실제 권한(구성원·작성자·PM·리스크 상세)은 서버가 판정한다. 막힌 기능은 이유를 보여 준다.
 */

interface Props {
  project: Project;
  projectId: number;
  /** 로그인한 사람의 사용자 번호(작성자 판정). 모르면 undefined */
  me: number | undefined;
  isPm: boolean;
  canViewRisk: boolean;
  today: string;
}

export default function ProjectReports({ project, projectId, me, isPm, canViewRisk, today }: Props) {
  const [kind, setKind] = useState<ReportKind>("PROGRESS");
  const [names, setNames] = useState<Map<number, string>>(new Map());
  const [refreshKey, setRefreshKey] = useState(0);
  const [kindRequest, setKindRequest] = useState<KindFilterRequest | null>(null);
  const features = effectiveFeatures(project);
  const noteOn = features.includes("note");
  const wbsOn = features.includes("wbs");
  const writable = !project.archivedAt;

  useEffect(() => {
    const controller = new AbortController();
    fetchAllProjectMembers({ projectId, signal: controller.signal }).then((result) => {
      // 이름을 못 받으면 작성자를 '알 수 없음'으로 보여 준다(목록 자체는 계속 쓸 수 있다)
      if (!controller.signal.aborted && result.ok === true) setNames(new Map(result.data.map((member) => [member.userId, member.name])));
    });
    return () => controller.abort();
  }, [projectId]);

  const authorName = useCallback((id: number | null) => (id !== null ? names.get(id) : undefined) ?? L.unknownAuthor, [names]);
  const onSaved = useCallback((_report: NoteReport) => setRefreshKey((n) => n + 1), []);

  const noteBlocked = !writable ? T.archived : !noteOn ? T.noteOff : null;
  const riskBlocked = !writable ? T.archived : !wbsOn ? T.riskWbsOff : !canViewRisk ? T.riskNoDetail : !isPm ? T.riskOnlyPm : null;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-semibold text-foreground-950">{T.title}</h2>
        <p className="mt-1 text-[12.5px] text-foreground-600">{T.description}</p>
      </div>

      <div role="group" aria-label={T.kindGroup} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {KIND_ORDER.map((item) => {
          const active = item === kind;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => setKind(item)}
              className={`flex items-center gap-3 rounded-xl border px-4 py-4 text-left transition ${active ? "border-foreground-700 bg-background-100 shadow-sm" : "border-background-300 bg-background-50 hover:border-background-400"}`}
            >
              <i className={`${KIND_ICON[item]} text-[22px] text-foreground-700`} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-foreground-950">{kindLabel(item)}</span>
                <span className="mt-0.5 block text-[11.5px] text-foreground-500">{kindHint(item)}</span>
              </span>
            </button>
          );
        })}
      </div>

      {kind === "RISK" ? (
        <RiskReportGenerator
          projectId={projectId}
          projectEnd={project.endDate || null}
          blockedReason={riskBlocked}
          onSaved={onSaved}
          onShowSaved={() => setKindRequest((current) => ({ kind: "RISK", nonce: (current?.nonce ?? 0) + 1 }))}
        />
      ) : (
        <NoteReportGenerator
          key={kind}
          projectId={projectId}
          projectName={project.name}
          projectStart={project.startDate}
          kind={kind}
          today={today}
          blockedReason={noteBlocked}
          authorName={authorName}
          onSaved={onSaved}
        />
      )}

      <SavedReports projectId={projectId} me={me} writable={writable} noteOn={noteOn} projectName={project.name} refreshKey={refreshKey} kindRequest={kindRequest} authorName={authorName} />
    </div>
  );
}
