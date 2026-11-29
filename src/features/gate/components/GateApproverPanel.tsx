import { useMemo, useState } from "react";
import type { Project, StageKey } from "@/types";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import {
  gateApproverCandidates,
  gateStageInfos,
  type GateAssignResult,
} from "@/features/gate/utils/gate";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { GATE_GATEAPPROVERPANEL_TEXT } from "@/features/gate/i18n/literal/gateApproverPanel";
import { formatLabel } from "@/shared/i18n/store";


interface GateApproverPanelProps {
  project: Project;
  /** PM만 수정할 수 있습니다. 읽기 전용으로 보여줄 때 false를 넘깁니다. */
  editable?: boolean;
  compact?: boolean;
  /** 모든 게이트에 같은 승인자를 적용하는 일괄 지정 영역 표시 */
  showBulk?: boolean;
}

/**
 * 게이트별 승인자 지정과 승인 상태를 관리합니다.
 * 승인자는 직무와 무관하게 프로젝트 멤버 중에서 PM이 직접 지정합니다.
 * 현재 PM은 승인자가 될 수 없고, 승인자 미지정은 자동 승인으로 처리되지 않습니다.
 */
export default function GateApproverPanel({
  project,
  editable = false,
  compact = false,
  showBulk = true,
}: GateApproverPanelProps) {
  const { users, deliverables, gateRecords, currentUser, setGateApprover, setAllGateApprovers } = useDemoStore();
  const isPm = project.pmId === currentUser.id;
  const canEdit = editable && isPm;

  const candidates = useMemo(() => gateApproverCandidates(project, users), [project, users]);
  const infos = useMemo(
    () => gateStageInfos(project, deliverables, gateRecords, users),
    [project, deliverables, gateRecords, users],
  );

  const [feedback, setFeedback] = useState<GateAssignResult | null>(null);
  const [bulkId, setBulkId] = useState("");

  const apply = (stage: StageKey, value: string) => {
    const result = setGateApprover(project.id, stage, value || null);
    setFeedback(result);
  };

  const applyAll = (value: string) => {
    const result = setAllGateApprovers(project.id, value || null);
    setFeedback(result);
  };

  return (
    <div className="space-y-2.5">
      {showBulk && canEdit && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-background-300 bg-background-100 px-3 py-2.5">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-[11px] font-medium text-foreground-700">{GATE_GATEAPPROVERPANEL_TEXT.modeunGeiteueDongilSeunginjaJeokyong}</span>
            <select
              className="field text-[12px]"
              value={bulkId}
              onChange={(event) => setBulkId(event.target.value)}
            >
              <option value="">{GATE_GATEAPPROVERPANEL_TEXT.seunginjaSeontaek}</option>
              {candidates.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} · {user.dept}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-outline whitespace-nowrap py-1.5"
            onClick={() => applyAll(bulkId)}
          >
            <i className="ri-shield-check-line" /> {BUTTON_TEXT.applyAll}
          </button>
          <button
            type="button"
            className="btn-ghost whitespace-nowrap py-1.5"
            onClick={() => {
              setBulkId("");
              applyAll("");
            }}
          >
            {BUTTON_TEXT.clearAll}
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-1.5 rounded-lg border px-3 py-2 text-[11.5px] ${
            feedback.ok
              ? "border-primary-200 bg-primary-50 text-primary-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <i className={`${feedback.ok ? "ri-information-line" : "ri-error-warning-line"} mt-0.5`} />
          <span className="flex-1 leading-5">{feedback.message}</span>
          <button type="button" className="cursor-pointer opacity-60" onClick={() => setFeedback(null)} aria-label={BUTTON_TEXT.closeNotice}>
            <i className="ri-close-line" />
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-background-200">
        <div
          className={`grid grid-cols-[92px_1fr_auto] items-center gap-2 border-b border-background-200 bg-background-100 px-3 py-2 text-[10.5px] font-semibold text-foreground-500 ${
            compact ? "" : "sm:grid-cols-[100px_1fr_150px_auto]"
          }`}
        >
          <span>{GATE_GATEAPPROVERPANEL_TEXT.dangye}</span>
          <span>{GATE_GATEAPPROVERPANEL_TEXT.geiteuSeunginja}</span>
          {!compact && <span className="hidden sm:block">{GATE_GATEAPPROVERPANEL_TEXT.pilsuSanchulmulSeungin}</span>}
          <span className="text-right">{GATE_GATEAPPROVERPANEL_TEXT.seunginSangtae}</span>
        </div>
        <ul className="divide-y divide-background-200">
          {infos.map((info) => (
            <li
              key={info.stage}
              className={`grid grid-cols-[92px_1fr_auto] items-center gap-2 px-3 py-2 ${
                compact ? "" : "sm:grid-cols-[100px_1fr_150px_auto]"
              } ${info.isCurrent ? "bg-primary-50/40" : ""}`}
            >
              <span className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-medium text-foreground-900">{info.label}</span>
                {info.isCurrent && <span className="h-1.5 w-1.5 rounded-full bg-primary-500" aria-label={GATE_GATEAPPROVERPANEL_TEXT.hyeonjaeDangye} />}
              </span>

              <span className="min-w-0">
                {canEdit ? (
                  <select
                    className="field text-[11.5px]"
                    value={info.approverId || ""}
                    onChange={(event) => apply(info.stage, event.target.value)}
                    aria-label={formatLabel(GATE_GATEAPPROVERPANEL_TEXT.p1DangyeGeiteuSeunginja, { p1: info.label })}
                  >
                    <option value="">{GATE_GATEAPPROVERPANEL_TEXT.seunginjaMijijeong}</option>
                    {candidates.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name} · {user.dept}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="flex items-center gap-1.5">
                    {info.approver ? (
                      <>
                        <Avatar name={info.approver.name} size="xs" />
                        <span className="truncate text-[11.5px] text-foreground-800">{info.approver.name}</span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1 text-[11.5px] text-rose-600">
                        <i className="ri-user-unfollow-line text-[12px]" /> {GATE_GATEAPPROVERPANEL_TEXT.mijijeong}</span>
                    )}
                  </span>
                )}
              </span>

              {!compact && (
                <span className="hidden text-[11px] text-foreground-600 sm:block">
                  {info.requiredTotal > 0 ? formatLabel(GATE_GATEAPPROVERPANEL_TEXT.p1P2GeonSeungin, { p1: info.approvedCount, p2: info.requiredTotal }) : GATE_GATEAPPROVERPANEL_TEXT.pilsuSanchulmulEopseum}
                  {info.pendingCount > 0 && <span className="ml-1 text-primary-600">{GATE_GATEAPPROVERPANEL_TEXT.geomsuDaegi}{info.pendingCount}</span>}
                  {info.rejectedCount > 0 && <span className="ml-1 text-rose-600">{GATE_GATEAPPROVERPANEL_TEXT.banryeo}{info.rejectedCount}</span>}
                </span>
              )}

              <span className="flex justify-end">
                <Badge className={info.state.className}>{info.state.label}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="rounded-md border border-background-300 bg-background-100 px-2.5 py-2 text-[10.5px] leading-4 text-foreground-600">
        {GATE_GATEAPPROVERPANEL_TEXT.seunginjaneunJikmuwaMugwanhagePeurojekte}</p>
    </div>
  );
}