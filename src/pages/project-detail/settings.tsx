import { useState } from "react";
import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import GateApproverPanel from "@/features/gate/components/GateApproverPanel";
import { ROLE_LABEL } from "@/utils/ui";
import { canEditProject, isExecutive, isSystemAdmin } from "@/utils/permission";
import { gateApproverCandidates } from "@/features/gate/utils/gate";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";
import { SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import { useProjectServerReload } from "@/features/project/hooks/useProjectOutlet";
import ServerMemberPanel from "@/features/project/components/members/ServerMemberPanel";
import MemberHistoryList from "@/features/project/components/members/MemberHistoryList";
import ServerSettingsEditor from "@/features/project/components/settings/ServerSettingsEditor";
import ServerSettingHistoryList from "@/features/project/components/settings/ServerSettingHistoryList";
import ProjectFeaturesCard from "@/features/project/components/settings/ProjectFeaturesCard";
import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import ServerFeaturesCard from "@/features/project/components/settings/ServerFeaturesCard";
import ServerMemberInvitePanel from "@/features/project/components/members/ServerMemberInvitePanel";

export default function ProjectSettingsPage() {
  const { projectId } = useParams();
  const { projects, users, currentUser, changeProjectPm, setProjectFeatures } = useDemoStore();
  const { mode, account } = useAuth();
  const reloadServer = useProjectServerReload();
  const [historyKey, setHistoryKey] = useState(0);
  const [memberKey, setMemberKey] = useState(0);
  const [nextPmId, setNextPmId] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pmMessage, setPmMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const project = projects.find((p) => p.id === projectId);

  if (!project) {
    return (
      <div className="card">
        <EmptyState
          icon="ri-lock-2-line"
          title={PROJECT_SETTINGS_TEXT.notFoundTitle}
          description={PROJECT_SETTINGS_TEXT.notFoundDescription}
          tone="danger"
        />
      </div>
    );
  }

  const isPm = canEditProject(project, currentUser);
  // 서버 프로젝트는 이 화면의 데모 변경(PM 위임·승인자 지정)이 서버에 반영되지 않으므로 막고 이유를 보여 준다.
  const serverManaged = mode === "api" && project.serverId !== undefined;
  // PM을 잃은 프로젝트를 정리할 수 있도록 시스템 관리자에게도 PM 변경 권한을 엽니다.
  const isAdmin = isSystemAdmin(currentUser);
  const canDelegatePm = (isPm || isAdmin) && !serverManaged;
  const pm = users.find((u) => u.id === project.pmId);
  const assignable = gateApproverCandidates(project, users);
  // 위임 대상은 현재 PM을 제외한 프로젝트 멤버 중 활성 계정입니다.
  const pmCandidates = project.members
    .filter((member) => member.userId !== project.pmId)
    .map((member) => users.find((user) => user.id === member.userId))
    .filter((user): user is NonNullable<typeof user> => Boolean(user) && Boolean(user?.active));
  const nextPm = users.find((u) => u.id === nextPmId) || null;
  // 서버 프로젝트: 이미 멤버인 서버 사용자 ID(초대 검색 결과에서 뺀다. 최종 판정은 서버 409)
  const memberServerIds = project.members
    .map((member) => users.find((user) => user.id === member.userId)?.serverUserId)
    .filter((id): id is number => typeof id === "number");
  /** 멤버 역할·구성이 바뀌면 이력과 화면 프로젝트(PM 표시·권한)를 다시 맞춘다 */
  const refreshHistory = () => {
    setHistoryKey((key) => key + 1);
    reloadServer();
  };
  /** 초대 뒤에는 멤버 목록도 다시 받는다 */
  const refreshServerMembers = () => {
    setMemberKey((key) => key + 1);
    refreshHistory();
  };
  // 서버 프로젝트 설정의 게이트 승인자 후보: PM을 뺀 멤버를 서버 사용자 ID로 바꾼다
  const serverGateCandidates = project.members
    .filter((member) => member.role !== "pm")
    .flatMap((member) => {
      const user = users.find((u) => u.id === member.userId);
      return typeof user?.serverUserId === "number" ? [{ userId: user.serverUserId, name: user.name }] : [];
    });
  // 서버 프로젝트: 화면이 아는 게이트 승인자의 서버 사용자 ID(멤버 화면에서 PM 지정·제외를 미리 막는다)
  const approverServerIds = Object.values(project.gateApprovers || {})
    .map((userId) => users.find((user) => user.id === userId)?.serverUserId)
    .filter((id): id is number => typeof id === "number");

  const requestPmChange = () => {
    if (!nextPmId) {
      setPmMessage({ tone: "error", text: PROJECT_SETTINGS_TEXT.selectNewPmRequired });
      return;
    }
    setConfirmOpen(true);
  };

  const confirmPmChange = () => {
    const result = changeProjectPm(project.id, nextPmId);
    setConfirmOpen(false);
    if (result.ok) {
      setPmMessage({ tone: "ok", text: result.message });
      setNextPmId("");
      return;
    }
    // 게이트 승인자로 지정된 멤버는 자동 해제하지 않고 그대로 차단합니다.
    setPmMessage({ tone: "error", text: result.message });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_SETTINGS_TEXT.title}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">
            {PROJECT_SETTINGS_TEXT.description}
          </p>
        </div>
        {!isPm && (
          <Badge className="border-background-300 bg-background-100 text-foreground-600">
            <i className="ri-eye-line mr-1" /> {PROJECT_SETTINGS_TEXT.readOnlyPmOnly}
          </Badge>
        )}
      </div>

      {/* 데모 프로젝트: 사용 기능 켜기·끄기(서버 프로젝트는 아래 '프로젝트 설정'에서 바꾼다) */}
      {/* Figma '멤버 설정화면' 맨 위 '사용 기능' 카드. 켜고 끈 기능은 상단 메뉴에 바로 반영된다 */}
      {serverManaged && project.serverId !== undefined ? (
        <ServerFeaturesCard key={`features-${project.serverId}`} projectId={project.serverId} editable={isPm} refreshKey={historyKey} onSaved={refreshHistory} />
      ) : (
        <ProjectFeaturesCard selected={effectiveFeatures(project)} editable={isPm} onChange={(features) => setProjectFeatures(project.id, features)} />
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_300px]">
        <section className="card px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
              <i className="ri-shield-check-line text-primary-500" aria-hidden="true" />
              {PROJECT_SETTINGS_TEXT.gateSectionTitle}
            </h4>
            <span className="text-[10.5px] text-foreground-500">
              {formatLabel(PROJECT_SETTINGS_TEXT.gateCandidatesCount, { count: assignable.length })}
            </span>
          </div>
          <div className="mt-3">
            <GateApproverPanel project={project} editable={isPm && !serverManaged} showBulk />
            {serverManaged && (
              <p className="mt-2 text-[10.5px] leading-4 text-foreground-500">{PROJECT_SETTINGS_TEXT.approverNotConnected}</p>
            )}
          </div>
        </section>

        <aside className="space-y-3">
          <div className="card px-4 py-3">
            <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_TEXT.pmCardTitle}</p>
            <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2.5">
              <Avatar name={pm?.name || "?"} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-medium text-foreground-900">{pm?.name || "-"}</span>
                <span className="block truncate text-[10.5px] text-foreground-500">{pm?.dept} · {pm?.job}</span>
              </span>
            </div>
            <p className="mt-2 text-[10.5px] leading-4 text-foreground-600">
              {PROJECT_SETTINGS_TEXT.pmCannotBeApprover}
            </p>
          </div>

          <div className="card px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_TEXT.pmChangeTitle}</p>
              <Badge className="border-background-300 bg-background-100 text-foreground-600">
                {isPm ? PROJECT_SETTINGS_TEXT.badgeCurrentPm : isAdmin ? SYSTEM_ROLE_LABEL.admin : PROJECT_SETTINGS_TEXT.badgeNoPermission}
              </Badge>
            </div>
            {canDelegatePm ? (
              <>
                <p className="mt-1 text-[10.5px] leading-4 text-foreground-600">
                  {PROJECT_SETTINGS_TEXT.pmDelegateGuide}
                </p>
                <select
                  className="field mt-2 text-[12px]"
                  value={nextPmId}
                  onChange={(event) => {
                    setNextPmId(event.target.value);
                    setPmMessage(null);
                  }}
                  aria-label={PROJECT_SETTINGS_TEXT.selectNewPm}
                >
                  <option value="">{PROJECT_SETTINGS_TEXT.selectNewPm}</option>
                  {pmCandidates.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} · {user.dept} · {ROLE_LABEL[project.members.find((m) => m.userId === user.id)?.role || "dev"]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={requestPmChange}
                  disabled={pmCandidates.length === 0}
                  className="btn-outline mt-2 w-full justify-center whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <i className="ri-user-shared-line" aria-hidden="true" /> {BUTTON_TEXT.delegatePm}
                </button>
                {pmCandidates.length === 0 && (
                  <p className="mt-1.5 text-[10.5px] leading-4 text-foreground-500">
                    {PROJECT_SETTINGS_TEXT.noPmCandidates}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-[10.5px] leading-4 text-foreground-600">
                {/* 서버 프로젝트의 PM 추가·해제는 멤버 역할 변경으로 한다(아래 멤버 목록). 위임 API는 서버에 없다. */}
                {serverManaged
                  ? isPm
                    ? PROJECT_MEMBER_TEXT.pmGuide
                    : PROJECT_MEMBER_TEXT.pmGuideReadOnly
                  : PROJECT_SETTINGS_TEXT.pmChangePermissionNote}
              </p>
            )}
            {pmMessage && (
              <p
                role="status"
                className={`mt-2 rounded-md border px-2.5 py-2 text-[10.5px] leading-4 ${
                  pmMessage.tone === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {pmMessage.text}
              </p>
            )}
          </div>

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

      {serverManaged && project.serverId !== undefined && (
        <ServerMemberInvitePanel
          key={`invite-${project.serverId}`}
          projectId={project.serverId}
          actors={project.actors}
          memberUserIds={memberServerIds}
          canInvite={isPm && !isExecutive(currentUser)}
          onInvited={refreshServerMembers}
        />
      )}

      {serverManaged && project.serverId !== undefined && (
        <>
          <ServerMemberPanel
            key={project.serverId}
            projectId={project.serverId}
            actors={project.actors}
            viewerUserId={account?.userId ?? null}
            viewerIsExecutive={isExecutive(currentUser)}
            approverUserIds={approverServerIds}
            refreshKey={memberKey}
            onChanged={refreshHistory}
          />
          <ServerSettingsEditor
            key={`settings-${project.serverId}`}
            projectId={project.serverId}
            editable={isPm}
            gateCandidates={serverGateCandidates}
            refreshKey={historyKey}
            onSaved={refreshHistory}
          />
          <ServerSettingHistoryList key={`setting-history-${project.serverId}`} projectId={project.serverId} refreshKey={historyKey} />
          <MemberHistoryList key={`history-${project.serverId}`} projectId={project.serverId} refreshKey={historyKey} />
        </>
      )}

      {!serverManaged && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-background-200 px-4 py-3">
            <h4 className="text-[13px] font-semibold text-foreground-950">
              {formatLabel(PROJECT_SETTINGS_TEXT.currentMembersTitle, { count: project.members.length })}
            </h4>
            <span className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_TEXT.approverCandidatesHint}</span>
          </div>
          <ul className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-2 xl:grid-cols-3">
            {project.members.map((member) => {
              const user = users.find((u) => u.id === member.userId);
              const isApprover = Object.values(project.gateApprovers || {}).includes(member.userId);
              return (
                <li
                  key={member.userId}
                  className="flex items-center gap-2.5 rounded-lg border border-background-200 bg-background-50 px-3 py-2"
                >
                  <Avatar name={user?.name || "?"} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-medium text-foreground-900">{user?.name}</span>
                      {member.userId === project.pmId && (
                        <Badge className="border-primary-200 bg-primary-50 text-primary-700">{ROLE_LABEL.pm}</Badge>
                      )}
                      {isApprover && member.userId !== project.pmId && (
                        <Badge className="border-accent-200 bg-accent-50 text-accent-800">{PROJECT_SETTINGS_TEXT.approverBadge}</Badge>
                      )}
                    </span>
                    <span className="block truncate text-[10.5px] text-foreground-500">
                      {user?.dept} · {ROLE_LABEL[member.role]}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Modal
        open={confirmOpen}
        title={PROJECT_SETTINGS_TEXT.delegateModalTitle}
        description={PROJECT_SETTINGS_TEXT.delegateModalDescription}
        onClose={() => setConfirmOpen(false)}
        width="max-w-md"
        footer={
          <>
            <button type="button" className="btn-outline whitespace-nowrap" onClick={() => setConfirmOpen(false)}>
              {BUTTON_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary whitespace-nowrap" onClick={confirmPmChange}>
              {BUTTON_TEXT.executeDelegation}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr]">
            <div className="rounded-lg border border-background-300 bg-background-50 px-3 py-2.5">
              <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_TEXT.previousPm}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <Avatar name={pm?.name || "?"} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-medium text-foreground-900">{pm?.name || "-"}</span>
                  <span className="block truncate text-[10px] text-foreground-500">{pm?.dept}</span>
                </span>
              </div>
            </div>
            <div className="flex items-center justify-center text-foreground-400">
              <i className="ri-arrow-right-line" aria-hidden="true" />
            </div>
            <div className="rounded-lg border border-primary-300 bg-primary-50 px-3 py-2.5">
              <p className="text-[10.5px] text-primary-700">{PROJECT_SETTINGS_TEXT.newPm}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <Avatar name={nextPm?.name || "?"} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-medium text-foreground-900">{nextPm?.name || "-"}</span>
                  <span className="block truncate text-[10px] text-foreground-500">{nextPm?.dept}</span>
                </span>
              </div>
            </div>
          </div>
          <p className="text-[11px] leading-5 text-foreground-600">
            {PROJECT_SETTINGS_TEXT.delegateBlockedNote}
          </p>
        </div>
      </Modal>
    </div>
  );
}