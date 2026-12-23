import { useMemo, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import ServerDeliverablesView from "@/features/deliverable/components/ServerDeliverablesView";
import ProjectPhaseGatePanel from "@/features/project/components/ProjectPhaseGatePanel";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import type { Deliverable, StageKey } from "@/types";
import { projectStages, stageLabel } from "@/utils/stages";
import { diffDays, formatDate, TODAY } from "@/utils/date";
import { DELIVERABLE_STATUS_CLASS, DELIVERABLE_STATUS_LABEL, blockingDeliverables, nextStage } from "@/features/gate/utils/deliverable";
import { gateApproverUsers, gateStageInfo, submitterOf } from "@/features/gate/utils/gate";
import ActionAccessAlert from "@/features/project/components/ActionAccessAlert";
import { useActionScopes } from "@/features/project/hooks/useActionScopes";
import { canDo, canDoOn } from "@/features/project/utils/actionScopes";
import { canReviewDeliverable } from "@/utils/permission";
import GateApproverPanel from "@/features/gate/components/GateApproverPanel";
import { ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILDELIVERABLES_TEXT } from "@/features/project/i18n/literal/projectDetailDeliverables";
import { formatLabel } from "@/shared/i18n/store";


export default function DeliverablesPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const {
    projects,
    deliverables,
    gateRecords,
    users,
    currentUser,
    addDeliverableVersion,
    reviewDeliverable,
    advanceProjectStage,
  } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const isPm = project?.pmId === currentUser.id;
  const access = useActionScopes(project);
  /** 본인 범위면 내가 제출한 산출물과 아직 아무도 제출하지 않은 산출물만 */
  const canSubmit = (item: Deliverable) => canDoOn(access.scopes, "deliverableSubmit", [null, currentUser.id].includes(submitterOf(item)));
  const canReviewItem = (item: Deliverable) =>
    item.status === "submitted" && canDo(access.scopes, "deliverableReview") && canReviewDeliverable(project, currentUser, submitterOf(item));

  const [stage, setStage] = useState<StageKey>(project?.stage || "analysis");
  const [versionTarget, setVersionTarget] = useState<Deliverable | null>(null);
  const [versionNote, setVersionNote] = useState("");
  const [versionFile, setVersionFile] = useState("");
  const [versionError, setVersionError] = useState("");
  const [reviewTarget, setReviewTarget] = useState<Deliverable | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "rejected">("approved");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const showNotice = (message: string, error = false) => {
    setNotice(message);
    setNoticeError(error);
  };

  const projectDeliverables = useMemo(
    () => deliverables.filter((d) => d.projectId === projectId),
    [deliverables, projectId],
  );
  const stageItems = projectDeliverables.filter((d) => d.stage === stage);
  const blockers = project ? blockingDeliverables(project.id, project.stage, deliverables) : [];
  const records = gateRecords.filter((g) => g.projectId === projectId);

  if (mode === "api") {
    const fromProject = project ? projectNumberOf(project, mode) : undefined;
    const paramId = Number(projectId);
    const apiProjectId = fromProject ?? (Number.isInteger(paramId) && paramId > 0 ? paramId : undefined);
    const me = project?.members.find(({ userId }) => userId === currentUser.id);
    const myActors = me ? [me.role, ...(me.roles ?? [])] : [];
    // 서버와 같은 규칙: 단계 시작·완료는 PM의 설정 권한, 게이트 판정은 PM이 아닌 산출물 검토 권한자
    const isProjectPm = myActors.includes("pm");
    return (
      <div className="space-y-3">
        <ProjectPhaseGatePanel
          projectId={apiProjectId ?? paramId}
          canManagePhases={isProjectPm && canDo(access.scopes, "projectSettings")}
          gateActors={!isProjectPm && canDo(access.scopes, "deliverableReview") ? myActors : []}
        />
        {apiProjectId !== undefined && (
          <ServerDeliverablesView
            key={`${apiProjectId}-${currentUser.id}`}
            projectId={apiProjectId}
            canSubmit={canDo(access.scopes, "deliverableSubmit")}
            canReview={canDo(access.scopes, "deliverableReview")}
          />
        )}
      </div>
    );
  }
  if (!project) return null;

  const stageGate = gateStageInfo(project, project.stage, deliverables, gateRecords);
  const approverNames = gateApproverUsers(project, users).map(({ name }) => name).join(", ");

  const submitVersion = () => {
    // 창을 연 뒤 권한이 바뀌었을 수 있어 저장할 때도 확인한다
    if (!versionTarget || !canSubmit(versionTarget)) return;
    if (!versionFile.trim()) {
      setVersionError(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.rokeolDemoPailmyeongeulIpryeokhageonaPai);
      return;
    }
    addDeliverableVersion(versionTarget.id, { note: versionNote.trim(), fileName: versionFile.trim() });
    setVersionTarget(null);
    setVersionNote("");
    setVersionFile("");
    setVersionError("");
    showNotice(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.saeBeojeoneulJechulhaessseupnidaIjeonBeo);
  };

  const submitReview = () => {
    if (!reviewTarget || !canReviewItem(reviewTarget)) return;
    if (!reviewComment.trim()) {
      setReviewError(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuUigyeoneunPilsuipnida);
      return;
    }
    reviewDeliverable(reviewTarget.id, reviewDecision, reviewComment.trim());
    setReviewTarget(null);
    setReviewComment("");
    setReviewError("");
    showNotice(reviewDecision === "approved" ? PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmuleulSeunginhaessseupnida : PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmuleulBanryeohaessseupnidaSayugaG);
  };

  const handleAdvance = () => {
    if (!isPm) {
      showNotice(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.dangyeJeonhwaneunPeurojekteuPmmanSuhaeng);
      return;
    }
    const result = advanceProjectStage(project.id);
    showNotice(result.message, !result.ok);
    if (result.ok) {
      const next = nextStage(project);
      if (next) setStage(next);
    }
  };

  return (
    <div className="space-y-3">
      <ActionAccessAlert access={access} />
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmulGeomsu}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.dangyebyeolPilsuSanchulmuliModuSeungindo}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Badge className="border-primary-200 bg-primary-50 text-primary-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.hyeonjaeDangye}{stageLabel(project.stage)}</Badge>
          <Badge className={stageGate.state.className}>{stageGate.state.label}</Badge>
          <button type="button" className="btn-primary py-1.5" onClick={handleAdvance} disabled={!isPm}>
            <i className="ri-arrow-right-double-line" /> {BUTTON_TEXT.advanceStage}
          </button>
        </div>
      </div>

      {notice && (
        <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] ${noticeError ? "border-rose-200 bg-rose-50 text-rose-800" : "border-primary-200 bg-primary-50 text-primary-800"}`}>
          <i className="ri-information-line mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => showNotice("")} className="cursor-pointer opacity-60"><i className="ri-close-line" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <div className="card px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {projectStages(project).map((s, index) => {
                const items = projectDeliverables.filter((d) => d.stage === s.key && d.required);
                const approved = items.filter((d) => d.status === "approved").length;
                const active = stage === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setStage(s.key)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                      active ? "border-primary-300 bg-primary-50 text-primary-700" : "border-background-300 bg-background-50 text-foreground-600 hover:border-background-400"
                    }`}
                  >
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-background-200 text-[9.5px]">{index + 1}</span>
                    {s.label}
                    <span className={`text-[10px] ${active ? "text-primary-600" : "text-foreground-400"}`}>{approved}/{items.length}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {blockers.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-rose-800">
                <i className="ri-lock-2-line" /> {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.daeumDangyeJeonhwanChadanPilsuSanchulmul}{blockers.length}{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geonMiseungin}</p>
              <p className="mt-1 text-[11px] leading-5 text-rose-700">{blockers.map((b) => `${b.name}(${DELIVERABLE_STATUS_LABEL[b.status]})`).join(", ")}</p>
            </div>
          )}

          {stageItems.length === 0 ? (
            <div className="card"><EmptyState icon="ri-file-list-3-line" title={formatLabel(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.p1DangyeSanchulmuliEopsseupnida, { p1: stageLabel(stage) })} description={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmulMokrokiJeonguidoemyeonGeomsuHe} /></div>
          ) : (
            <div className="space-y-2.5">
              {stageItems.map((item) => {
                const canReview = canReviewItem(item);
                const delayed = item.actualDate && item.actualDate > item.plannedDate;
                return (
                  <article key={item.id} className="card px-4 py-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-foreground-950">{item.name}</span>
                          {item.required ? <Badge className="border-rose-200 bg-rose-50 text-rose-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.pilsu}</Badge> : <Badge className="border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.seontaek}</Badge>}
                          <Badge className={DELIVERABLE_STATUS_CLASS[item.status]}>{DELIVERABLE_STATUS_LABEL[item.status]}</Badge>
                          <Badge className="border-background-300 bg-background-50 text-foreground-600">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.hyeonjae}{item.currentVersion}</Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-foreground-500">
                          {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuja}{approverNames || "-"} {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.gyehoek}{formatDate(item.plannedDate)} {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.silje}{formatDate(item.actualDate)}
                          {delayed && <span className="ml-1 font-medium text-amber-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.gyehoekDaebi}{diffDays(item.plannedDate, item.actualDate!)}{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.ilJiyeon}</span>}
                        </p>
                        {item.reviewComment && (
                          <p className="mt-1.5 rounded-md border border-background-200 bg-background-100 px-2.5 py-1.5 text-[11px] leading-4 text-foreground-700">
                            <span className="font-semibold text-foreground-800">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuUigyeon}</span> · {item.reviewComment}
                            {item.reviewedBy && <span className="text-foreground-500"> — {users.find((u) => u.id === item.reviewedBy)?.name}, {formatDate(item.reviewedAt)}</span>}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canSubmit(item) && (
                          <button type="button" className="btn-outline py-1.5" onClick={() => { setVersionTarget(item); setVersionNote(""); setVersionFile(""); setVersionError(""); }}>
                            <i className="ri-upload-2-line" /> {BUTTON_TEXT.submitNewVersion}
                          </button>
                        )}
                        {canReview && (
                          <>
                            <button type="button" className="btn-primary py-1.5" onClick={() => { setReviewTarget(item); setReviewDecision("approved"); setReviewComment(""); setReviewError(""); }}>{BUTTON_TEXT.review}</button>
                          </>
                        )}
                        <button type="button" className="btn-ghost py-1.5" onClick={() => setExpanded(expanded === item.id ? null : item.id)}>
                          <i className={expanded === item.id ? "ri-arrow-up-s-line" : "ri-history-line"} /> {BUTTON_TEXT.history} {item.versions.length}
                        </button>
                      </div>
                    </div>

                    {expanded === item.id && (
                      <div className="mt-2.5 rounded-lg border border-background-200 bg-background-100 px-3 py-2">
                        <p className="mb-1.5 text-[10.5px] font-semibold text-foreground-600">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.beojeonIryeokChoesinBeojeonIryeokYuji}</p>
                        {item.versions.length === 0 ? (
                          <p className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.jechuldoenBeojeoniEopsseupnida}</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {[...item.versions].reverse().map((version) => (
                              <li key={version.id} className="flex flex-wrap items-center gap-2 text-[11px]">
                                <Badge className="border-background-300 bg-background-50 text-foreground-700">{version.version}</Badge>
                                <span className="text-foreground-800">{version.fileName}</span>
                                <span className="flex items-center gap-1 text-foreground-500">
                                  <Avatar name={users.find((u) => u.id === version.submitterId)?.name || "?"} size="xs" />
                                  {users.find((u) => u.id === version.submitterId)?.name}
                                </span>
                                <span className="text-foreground-500">{formatDate(version.submittedAt)}</span>
                                {version.note && <span className="text-foreground-500">· {version.note}</span>}
                                <span className="rounded bg-background-200 px-1 text-[9.5px] text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.rokeolDemo}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="card px-4 py-3">
            <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geiteuSeunginja}</p>
            <div className="mt-2.5">
              <GateApproverPanel project={project} />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="border-b border-background-200 px-4 py-2.5">
              <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geiteuGyeolgwaGirok}</p>
            </div>
            <ul className="max-h-[300px] divide-y divide-background-200 overflow-y-auto">
              {records.length === 0 && <li className="px-4 py-6 text-center text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.girokiEopsseupnida}</li>}
              {records.map((record) => (
                <li key={record.id} className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Badge className={record.decision === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}>
                      {record.decision === "approved" ? PROJECT_PROJECTDETAILDELIVERABLES_TEXT.seungin : PROJECT_PROJECTDETAILDELIVERABLES_TEXT.chadan}
                    </Badge>
                    <span className="text-[11.5px] font-medium text-foreground-900">{stageLabel(record.stage)} {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.dangye}</span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-4 text-foreground-600">{record.comment}</p>
                  <p className="mt-0.5 text-[10px] text-foreground-500">
                    {record.approverRole ? ROLE_LABEL[record.approverRole] : users.find((u) => u.id === record.approverId)?.name || "-"} · {record.decidedAt.slice(0, 10)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-4 text-amber-800">
            {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.pailEoprodeuneunRokeolDemoipnidaSeobeoeJ}</p>
        </div>
      </div>

      <Modal
        open={Boolean(versionTarget)}
        title={versionTarget ? formatLabel(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.p1SaeBeojeonJechul, { p1: versionTarget.name }) : PROJECT_PROJECTDETAILDELIVERABLES_TEXT.saeBeojeonJechul}
        description={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.ijeonBeojeonIryeokeunYujidoepnidaRokeolD}
        onClose={() => setVersionTarget(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setVersionTarget(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={submitVersion}><i className="ri-upload-2-line" /> {BUTTON_TEXT.submit}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-md border border-background-200 bg-background-100 px-3 py-2 text-[11px] text-foreground-600">
            {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.hyeonjaeBeojeon}<span className="font-semibold text-foreground-900">{versionTarget?.currentVersion}</span> {PROJECT_PROJECTDETAILDELIVERABLES_TEXT.jechulSiJadongeuroDaeumBeojeoniBuyeodoep}</div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.pailSeontaekRokeolDemo}</span>
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-background-300 bg-background-100 px-3 py-3 text-[11.5px] text-foreground-600">
              <i className="ri-upload-2-line" /> {versionFile || PROJECT_PROJECTDETAILDELIVERABLES_TEXT.paileulSeontaekhamyeonPailmyeongiGirokdo}
              <input
                type="file"
                className="hidden"
                onChange={(e) => setVersionFile(e.target.files?.[0]?.name || "")}
              />
            </label>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.jechulMemo}</span>
            <textarea className="field min-h-[70px] text-[12px]" value={versionNote} maxLength={300} onChange={(e) => setVersionNote(e.target.value)} placeholder={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.byeongyeongSahanginaGeomsuYocheongSahang} />
          </label>
          {versionError && <p className="text-[11px] text-rose-600">{versionError}</p>}
        </div>
      </Modal>

      <Modal
        open={Boolean(reviewTarget)}
        title={reviewTarget ? formatLabel(PROJECT_PROJECTDETAILDELIVERABLES_TEXT.p1Geomsu, { p1: reviewTarget.name }) : PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsu}
        description={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.seunginTtoneunBanryeowaHamkkeGeomsuUigye}
        onClose={() => setReviewTarget(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setReviewTarget(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={submitReview}>{BUTTON_TEXT.saveReview}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-1.5">
            {(["approved", "rejected"] as const).map((decision) => (
              <button
                key={decision}
                type="button"
                onClick={() => setReviewDecision(decision)}
                className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-[12px] font-medium ${
                  reviewDecision === decision
                    ? decision === "approved"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-background-300 bg-background-50 text-foreground-600"
                }`}
              >
                {decision === "approved" ? BUTTON_TEXT.approve : BUTTON_TEXT.returnForRevision}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuUigyeon}<span className="text-rose-500">*</span></span>
            <textarea className="field min-h-[90px] text-[12px]" value={reviewComment} maxLength={500} onChange={(e) => setReviewComment(e.target.value)} placeholder={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuGyeolgwawaSayureulIpryeokhaseyo} />
          </label>
          {reviewError && <p className="text-[11px] text-rose-600">{reviewError}</p>}
          <p className="rounded-md bg-background-100 px-2.5 py-1.5 text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuja2}{users.find((u) => u.id === currentUser.id)?.name} · {formatDate(TODAY)}</p>
        </div>
      </Modal>
    </div>
  );
}