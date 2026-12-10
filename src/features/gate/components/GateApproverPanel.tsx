import { useMemo } from "react";
import type { Project } from "@/types";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import { gateApproverRole, gateApproverUsers, gateStageInfos } from "@/features/gate/utils/gate";
import { GATE_GATEAPPROVERPANEL_TEXT } from "@/features/gate/i18n/literal/gateApproverPanel";
import { ROLE_LABEL } from "@/shared/i18n/catalog/status";

/**
 * 산출물 화면의 게이트 승인 역할과 단계별 승인 상태(보기 전용).
 * 승인 역할은 '멤버·설정'의 게이트 카드 한 곳에서만 바꾼다.
 */
export default function GateApproverPanel({ project }: { project: Project }) {
  const { users, deliverables, gateRecords } = useDemoStore();
  const role = gateApproverRole(project);
  const approvers = gateApproverUsers(project, users);
  const infos = useMemo(() => gateStageInfos(project, deliverables, gateRecords), [project, deliverables, gateRecords]);

  return (
    <div className="space-y-2.5">
      <dl className="rounded-lg border border-background-200 bg-background-100 px-3 py-2 text-[11.5px]">
        <div className="flex gap-2">
          <dt className="shrink-0 text-foreground-600">{GATE_GATEAPPROVERPANEL_TEXT.role}</dt>
          <dd className={`font-medium ${role ? "text-foreground-900" : "text-rose-700"}`}>{role ? ROLE_LABEL[role] : GATE_GATEAPPROVERPANEL_TEXT.mijijeong}</dd>
        </div>
        {role && (
          <div className="mt-1 flex gap-2">
            <dt className="shrink-0 text-foreground-600">{GATE_GATEAPPROVERPANEL_TEXT.members}</dt>
            <dd className="text-foreground-800">{approvers.length > 0 ? approvers.map(({ name }) => name).join(", ") : GATE_GATEAPPROVERPANEL_TEXT.noMembers}</dd>
          </div>
        )}
      </dl>

      <div className="overflow-hidden rounded-lg border border-background-200">
        <div className="flex items-center justify-between gap-2 border-b border-background-200 bg-background-100 px-3 py-2 text-[10.5px] font-semibold text-foreground-600">
          <span>{GATE_GATEAPPROVERPANEL_TEXT.dangye}</span>
          <span>{GATE_GATEAPPROVERPANEL_TEXT.seunginSangtae}</span>
        </div>
        <ul className="divide-y divide-background-200">
          {infos.map((info) => (
            <li key={info.stage} className={`flex items-center justify-between gap-2 px-3 py-2 ${info.isCurrent ? "bg-primary-50/40" : ""}`}>
              <span className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-medium text-foreground-900">{info.label}</span>
                {info.isCurrent && <span className="h-1.5 w-1.5 rounded-full bg-primary-500" role="img" aria-label={GATE_GATEAPPROVERPANEL_TEXT.hyeonjaeDangye} />}
              </span>
              <Badge className={info.state.className}>{info.state.label}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
