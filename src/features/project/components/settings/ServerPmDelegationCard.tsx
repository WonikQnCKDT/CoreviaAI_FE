import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import { changeProjectMemberRole, fetchAllProjectMembers, type ProjectActor, type ServerProjectMember } from "@/features/project/api/projectApi";
import { PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_DELEGATE_TEXT, PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";
import { interpretRoleChangeFailure, memberLoadFailureMessage } from "@/features/project/utils/memberFailure";
import { actorLabel, actorsLabel, assignedActorsOf } from "@/features/project/utils/memberRules";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: number;
  /** 프로젝트에 지정한 액터(위임 후 내 역할 선택지) */
  actors: ProjectActor[];
  viewerUserId: number | null;
  /** 이 사용자가 PM이고 경영진이 아니면 위임할 수 있다(최종 판정은 서버) */
  canDelegate: boolean;
  /** 게이트 승인자(서버 사용자 ID). PM이 될 수 없어 위임 대상에서 미리 막는다 */
  approverUserIds: number[];
  refreshKey: number;
  onChanged: () => void;
}

type Notice = { tone: "ok" | "error"; text: string } | null;

/**
 * PM 위임(FR-PRJ-04). 서버에는 위임 API가 없고 PM은 여러 명일 수 있어, 역할 변경 API로
 * ① 상대를 PM으로 추가하고 ② 내 PM을 고른 역할로 해제한다. ②가 실패하면 상대는 PM으로 남고 그 사실을 알린다.
 */
export default function ServerPmDelegationCard({ projectId, actors, viewerUserId, canDelegate, approverUserIds, refreshKey, onChanged }: Props) {
  const [members, setMembers] = useState<ServerProjectMember[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [targetId, setTargetId] = useState("");
  const [nextRole, setNextRole] = useState<ProjectActor | "">("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    fetchAllProjectMembers({ projectId, signal: current.signal }).then((result) => {
      if (current.signal.aborted) return;
      if (result.ok === true) {
        setMembers(result.data);
        setLoadError("");
      } else setLoadError(memberLoadFailureMessage(result.failure, PROJECT_MEMBER_TEXT.loadFailed));
    });
  }, [projectId]);

  useEffect(() => {
    load();
    return () => controller.current?.abort();
  }, [load, refreshKey]);

  const pms = (members ?? []).filter((m) => m.actor === "pm");
  const candidates = (members ?? []).filter((m) => m.actor !== "pm" && m.userId !== viewerUserId);
  const roleOptions = [...new Set(actors)].filter((a) => a !== "pm");
  const target = candidates.find((m) => String(m.userId) === targetId) ?? null;
  const me = (members ?? []).find((m) => m.userId === viewerUserId) ?? null;
  // 역할 변경은 맡을 역할 전체를 보내므로 이미 맡은 다른 역할은 남긴다. PM만 맡고 있었으면 고른 역할을 맡는다
  const myOtherRoles = me ? assignedActorsOf(me, actors).filter((a) => a !== "pm") : [];
  const chosenRole = nextRole || roleOptions[0] || "";
  const myNextRoles: ProjectActor[] = myOtherRoles.length > 0 ? myOtherRoles : chosenRole ? [chosenRole] : [];

  const request = () => {
    setNotice(null);
    if (!target) {
      setNotice({ tone: "error", text: PROJECT_SETTINGS_TEXT.selectNewPmRequired });
      return;
    }
    if (approverUserIds.includes(target.userId)) {
      setNotice({ tone: "error", text: PROJECT_DELEGATE_TEXT.targetIsApprover });
      return;
    }
    setConfirmOpen(true);
  };

  const delegate = async () => {
    if (!target || !me || myNextRoles.length === 0 || busy) return;
    setConfirmOpen(false);
    setBusy(true);
    const added = await changeProjectMemberRole({ projectId, userId: target.userId, actors: ["pm", ...assignedActorsOf(target, actors)] });
    if (added.ok === false) {
      setBusy(false);
      setNotice({ tone: "error", text: interpretRoleChangeFailure(added.failure, "pmAdd").message });
      load();
      return;
    }
    const released = await changeProjectMemberRole({ projectId, userId: me.userId, actors: myNextRoles });
    setBusy(false);
    if (released.ok === false) {
      const reason = interpretRoleChangeFailure(released.failure, "pmRelease").message;
      setNotice({ tone: "error", text: formatLabel(PROJECT_DELEGATE_TEXT.partial, { name: target.name, reason }) });
    } else {
      setNotice({ tone: "ok", text: formatLabel(PROJECT_DELEGATE_TEXT.done, { name: target.name, role: actorsLabel(myNextRoles) }) });
      setTargetId("");
    }
    load();
    onChanged();
  };

  return (
    <div className="space-y-3">
      <div className="card px-4 py-3">
        <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_DELEGATE_TEXT.currentPms}</p>
        {members === null && !loadError && <p role="status" className="mt-2 text-[11.5px] text-foreground-500">{PROJECT_DELEGATE_TEXT.loading}</p>}
        {loadError && <p role="alert" className="mt-2 text-[11.5px] text-rose-700">{loadError}</p>}
        <ul className="mt-2 space-y-1.5">
          {pms.map((pm) => (
            <li key={pm.userId} className="flex items-center gap-2.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2">
              <Avatar name={pm.name || "?"} size="sm" />
              <span className="truncate text-[12.5px] font-medium text-foreground-900">{pm.name}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10.5px] leading-4 text-foreground-600">{PROJECT_SETTINGS_TEXT.pmCannotBeApprover}</p>
      </div>

      <div className="card px-4 py-3">
        <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_SETTINGS_TEXT.pmChangeTitle}</p>
        {canDelegate && me?.actor === "pm" ? (
          <>
            <p className="mt-1 text-[10.5px] leading-4 text-foreground-600">{PROJECT_SETTINGS_TEXT.pmDelegateGuide}</p>
            {roleOptions.length === 0 ? (
              <p className="mt-2 text-[10.5px] leading-4 text-foreground-500">{PROJECT_DELEGATE_TEXT.noOtherRole}</p>
            ) : (
              <>
                <select className="field mt-2 text-[12px]" aria-label={PROJECT_SETTINGS_TEXT.selectNewPm} value={targetId} onChange={(e) => { setTargetId(e.target.value); setNotice(null); }}>
                  <option value="">{PROJECT_SETTINGS_TEXT.selectNewPm}</option>
                  {candidates.map((m) => <option key={m.userId} value={m.userId}>{m.name} · {actorsLabel(m.actors)}</option>)}
                </select>
                {myOtherRoles.length > 0 ? (
                  <p className="mt-2 text-[11px] font-medium text-foreground-700">{PROJECT_DELEGATE_TEXT.myNextRole}: {actorsLabel(myOtherRoles)}</p>
                ) : (
                  <label className="mt-2 block text-[11px] font-medium text-foreground-700">
                    {PROJECT_DELEGATE_TEXT.myNextRole}
                    <select className="field mt-1 text-[12px]" value={chosenRole} onChange={(e) => setNextRole(e.target.value as ProjectActor)}>
                      {roleOptions.map((a) => <option key={a} value={a}>{actorLabel(a)}</option>)}
                    </select>
                  </label>
                )}
                <button type="button" className="btn-outline mt-2 w-full justify-center whitespace-nowrap" onClick={request} disabled={busy || candidates.length === 0}>
                  <i className="ri-user-shared-line" aria-hidden="true" /> {BUTTON_TEXT.delegatePm}
                </button>
                {candidates.length === 0 && members !== null && <p className="mt-1.5 text-[10.5px] leading-4 text-foreground-500">{PROJECT_SETTINGS_TEXT.noPmCandidates}</p>}
              </>
            )}
            <p className="mt-2 text-[10.5px] leading-4 text-foreground-500">{PROJECT_DELEGATE_TEXT.addPmHint}</p>
          </>
        ) : (
          <p className="mt-1 text-[10.5px] leading-4 text-foreground-600">{PROJECT_MEMBER_TEXT.pmGuideReadOnly}</p>
        )}
        {notice && (
          <p role="status" className={`mt-2 rounded-md border px-2.5 py-2 text-[10.5px] leading-4 ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
            {notice.text}
          </p>
        )}
      </div>

      <Modal
        open={confirmOpen}
        title={PROJECT_SETTINGS_TEXT.delegateModalTitle}
        description={PROJECT_SETTINGS_TEXT.delegateModalDescription}
        onClose={() => setConfirmOpen(false)}
        width="max-w-md"
        footer={
          <>
            <button type="button" className="btn-outline whitespace-nowrap" onClick={() => setConfirmOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void delegate()}>{BUTTON_TEXT.executeDelegation}</button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <div className="rounded-lg border border-background-300 bg-background-50 px-3 py-2.5">
            <p className="text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_TEXT.previousPm}</p>
            <p className="mt-1 text-[12.5px] font-medium text-foreground-900">{me?.name ?? "-"} → {myNextRoles.length > 0 ? actorsLabel(myNextRoles) : "-"}</p>
          </div>
          <div className="flex items-center justify-center text-foreground-400"><i className="ri-arrow-right-line" aria-hidden="true" /></div>
          <div className="rounded-lg border border-primary-300 bg-primary-50 px-3 py-2.5">
            <p className="text-[10.5px] text-primary-700">{PROJECT_SETTINGS_TEXT.newPm}</p>
            <p className="mt-1 text-[12.5px] font-medium text-foreground-900">{target?.name ?? "-"}</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
