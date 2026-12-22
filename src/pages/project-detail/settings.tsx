import { useState } from "react";
import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { canEditProject, isExecutive } from "@/utils/permission";
import { useAuth } from "@/features/auth/authContext";
import { useViewerUserId } from "@/features/auth/hooks/useViewerUserId";
import { PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { useProjectServerReload } from "@/features/project/hooks/useProjectOutlet";
import { projectNumberOf, userNumberOf } from "@/features/project/utils/projectRef";
import ServerMemberPanel from "@/features/project/components/members/ServerMemberPanel";
import MemberHistoryList from "@/features/project/components/members/MemberHistoryList";
import ServerMemberInvitePanel from "@/features/project/components/members/ServerMemberInvitePanel";
import ServerActionPermissionCard from "@/features/project/components/settings/ServerActionPermissionCard";
import ServerSettingsEditor from "@/features/project/components/settings/ServerSettingsEditor";
import ServerSettingHistoryList from "@/features/project/components/settings/ServerSettingHistoryList";
import ServerFeaturesCard from "@/features/project/components/settings/ServerFeaturesCard";
import ServerGateApproverPanel from "@/features/project/components/settings/ServerGateApproverPanel";
import ServerPmDelegationCard from "@/features/project/components/settings/ServerPmDelegationCard";
import ServerProjectDeleteCard from "@/features/project/components/settings/ServerProjectDeleteCard";
import ServerProjectCompleteCard from "@/features/project/components/settings/ServerProjectCompleteCard";

/**
 * 멤버·설정(FR-PRJ-04·05·06·14·15). 데모·api 모드가 같은 화면을 쓴다(2026-11-30 결정).
 * 데모 모드는 데모 API 번호로 데모 API가 03 명세 형식으로 답한다.
 * - PM 위임: 역할 변경 API 두 번(상대 PM 추가 → 내 PM 해제)으로 두 모드 모두 동작한다.
 * - 게이트 승인 역할: 역할 하나를 모든 단계에 적용한다(설정 변경 API).
 */
export default function ProjectSettingsPage() {
  const { projectId } = useParams();
  const { projects, users, currentUser } = useDemoStore();
  const { mode } = useAuth();
  const viewerUserId = useViewerUserId();
  const reloadServer = useProjectServerReload();
  const [historyKey, setHistoryKey] = useState(0);
  const [memberKey, setMemberKey] = useState(0);
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;

  if (!project || serverId === undefined) {
    return (
      <div className="card">
        <EmptyState icon="ri-lock-2-line" title={PROJECT_SETTINGS_TEXT.notFoundTitle} description={PROJECT_SETTINGS_TEXT.notFoundDescription} tone="danger" />
      </div>
    );
  }

  const isPm = canEditProject(project, currentUser);
  const executive = isExecutive(currentUser);
  const numberOf = (userId: string) => {
    const user = users.find((u) => u.id === userId);
    return user ? userNumberOf(user, mode) : undefined;
  };
  const isNumber = (id: number | undefined): id is number => typeof id === "number";
  // 이미 멤버인 사용자(초대 검색 결과에서 뺀다. 최종 판정은 서버 409)
  const memberUserIds = project.members.map((m) => numberOf(m.userId)).filter(isNumber);
  /** 설정·멤버가 바뀌면 이력과 화면 프로젝트(PM 표시·권한)를 다시 맞춘다 */
  const refreshHistory = () => {
    setHistoryKey((key) => key + 1);
    reloadServer();
  };
  /** 초대·위임 뒤에는 멤버 목록도 다시 받는다 */
  const refreshMembers = () => {
    setMemberKey((key) => key + 1);
    refreshHistory();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_SETTINGS_TEXT.title}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_SETTINGS_TEXT.description}</p>
        </div>
        {!isPm && (
          <Badge className="border-background-300 bg-background-100 text-foreground-600">
            <i className="ri-eye-line mr-1" /> {PROJECT_SETTINGS_TEXT.readOnlyPmOnly}
          </Badge>
        )}
      </div>

      {/* 켜고 끈 기능은 상단 메뉴에 바로 반영된다 */}
      <ServerFeaturesCard key={`features-${serverId}`} projectId={serverId} editable={isPm && !executive} refreshKey={historyKey} onSaved={refreshHistory} />

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_300px]">
        <section className="card px-4 py-4" aria-label={PROJECT_SETTINGS_TEXT.gateSectionTitle}>
          <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
            <i className="ri-shield-check-line text-primary-500" aria-hidden="true" />
            {PROJECT_SETTINGS_TEXT.gateSectionTitle}
          </h4>
          <div className="mt-3">
            <ServerGateApproverPanel key={`gate-${serverId}`} projectId={serverId} editable={isPm && !executive} refreshKey={historyKey} onChanged={refreshHistory} />
          </div>
        </section>

        <aside className="space-y-3">
          <ServerPmDelegationCard
            key={`delegate-${serverId}`}
            projectId={serverId}
            actors={project.actors}
            viewerUserId={viewerUserId}
            canDelegate={isPm && !executive}
            refreshKey={historyKey}
            onChanged={refreshMembers}
          />
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
              <i className="ri-information-line" /> {PROJECT_SETTINGS_TEXT.assigneeVsApproverTitle}
            </p>
            <ul className="mt-1.5 space-y-1 text-[10.5px] leading-4 text-amber-800">
              <li>{PROJECT_SETTINGS_TEXT.assigneeRoleDesc}</li>
              <li>{PROJECT_SETTINGS_TEXT.approverRoleDesc}</li>
              <li>{PROJECT_SETTINGS_TEXT.approverNoAutoAssign}</li>
            </ul>
          </div>
        </aside>
      </div>

      <ServerMemberInvitePanel
        key={`invite-${serverId}`}
        projectId={serverId}
        actors={project.actors}
        memberUserIds={memberUserIds}
        canInvite={isPm && !executive}
        onInvited={refreshMembers}
      />
      <ServerMemberPanel
        key={serverId}
        projectId={serverId}
        actors={project.actors}
        viewerUserId={viewerUserId}
        viewerIsExecutive={executive}
        refreshKey={memberKey}
        onChanged={refreshHistory}
      />
      <ServerActionPermissionCard
        key={`permissions-${serverId}`}
        projectId={serverId}
        editable={isPm && !executive}
        gateApprover={project.gateApproverRole ?? null}
        refreshKey={historyKey}
        onSaved={refreshHistory}
      />
      <ServerSettingsEditor key={`settings-${serverId}`} projectId={serverId} editable={isPm} refreshKey={historyKey} onSaved={refreshHistory} />
      <ServerSettingHistoryList key={`setting-history-${serverId}`} projectId={serverId} refreshKey={historyKey} />
      <MemberHistoryList key={`history-${serverId}`} projectId={serverId} refreshKey={historyKey} />
      <ServerProjectCompleteCard
        key={`complete-${serverId}`}
        projectId={serverId}
        routeProjectId={project.id}
        canManage={isPm && !executive}
        completed={project.status === "done"}
        onChanged={refreshHistory}
      />
      <ServerProjectDeleteCard key={`delete-${serverId}`} projectId={serverId} canDelete={isPm && !executive} />
    </div>
  );
}
