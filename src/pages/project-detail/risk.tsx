import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import EmptyState from "@/components/ui/EmptyState";
import type { RiskSuggestion } from "@/types";
import { addDays, formatDate, TODAY } from "@/utils/date";
import { STAGE_LABEL, riskLevel } from "@/utils/ui";
import { affectedMilestones, impactOf, riskFactors, topRippleTasks } from "@/features/risk/utils/risk";
import { PRIORITY_LABEL } from "@/utils/ui";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILRISK_TEXT } from "@/features/project/i18n/literal/projectDetailRisk";
import { useAuth } from "@/features/auth/authContext";
import ServerOverloadPanel from "@/features/risk/components/ServerOverloadPanel";
import { OVERLOAD_TEXT } from "@/features/risk/i18n/ko";
import { isProjectPm } from "@/utils/permission";


function DemoRiskPage() {
  const { projectId } = useParams();
  const { projects, tasks, issues, users, currentUser, riskSettings, riskSuggestions, decideRiskSuggestion, openTask } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const isPm = project?.pmId === currentUser.id;
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<RiskSuggestion | null>(null);
  const [editAssignee, setEditAssignee] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [notice, setNotice] = useState("");

  const projectTasks = useMemo(() => tasks.filter((t) => t.projectId === projectId), [tasks, projectId]);

  const factors = useMemo(
    () => (project ? riskFactors(project, tasks, issues, users, riskSettings) : []),
    [project, tasks, issues, users, riskSettings],
  );
  const ripple = useMemo(() => topRippleTasks(projectTasks, 5), [projectTasks]);
  const activeTaskId = selectedTaskId || ripple[0]?.task.id || null;
  const impacts = useMemo(() => (activeTaskId ? impactOf(activeTaskId, tasks) : []), [activeTaskId, tasks]);
  const milestones = useMemo(() => (project ? affectedMilestones(project, impacts) : []), [project, impacts]);
  const rootTask = projectTasks.find((t) => t.id === activeTaskId);
  const suggestions = riskSuggestions.filter((r) => r.projectId === projectId);

  if (!project) return null;

  const level = riskLevel(project.riskScore);
  const gradeLabel = level === "danger" ? PROJECT_PROJECTDETAILRISK_TEXT.wiheom : level === "caution" ? PROJECT_PROJECTDETAILRISK_TEXT.juui : PROJECT_PROJECTDETAILRISK_TEXT.jeongsang;
  const gradeClass = level === "danger" ? "text-rose-600" : level === "caution" ? "text-amber-600" : "text-emerald-600";
  const scoreColor = level === "danger" ? "bg-rose-500" : level === "caution" ? "bg-amber-500" : "bg-emerald-500";

  const decide = (suggestion: RiskSuggestion, decision: "approved" | "rejected") => {
    if (!isPm) {
      setNotice(PROJECT_PROJECTDETAILRISK_TEXT.daeeungJeanSeunginGeojeoleunPmmanSuhaeng);
      return;
    }
    decideRiskSuggestion(suggestion.id, decision);
    setNotice(decision === "approved" ? PROJECT_PROJECTDETAILRISK_TEXT.jeaneulSeunginhaessseupnidaGwanryeonIlje : PROJECT_PROJECTDETAILRISK_TEXT.jeaneulGeojeolhaessseupnidaGijonDeiteone);
  };

  const saveEditedApproval = () => {
    if (!editTarget) return;
    const override: { assigneeId?: string | null; endDate?: string } = {};
    if (editTarget.proposed.assigneeId !== undefined || editAssignee) override.assigneeId = editAssignee || null;
    if (editTarget.proposed.endDate !== undefined || editEndDate) override.endDate = editEndDate;
    decideRiskSuggestion(editTarget.id, "approved", override);
    setEditTarget(null);
    setNotice(PROJECT_PROJECTDETAILRISK_TEXT.sujeongHuSeunginhaessseupnidaByeongyeong);
  };

  const verifySelected = (taskId: string) => {
    setSelectedTaskId(taskId);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILRISK_TEXT.aiRiseukeu}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.iljeongJiyeonByeongmokInryeokPyeonjungPa}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Badge className="border-amber-200 bg-amber-50 text-amber-700"><i className="ri-flask-line" /> {PROJECT_PROJECTDETAILRISK_TEXT.saempeulGyeolgwaDemo}</Badge>
          <Badge className="border-background-300 bg-background-100 text-foreground-600">{PROJECT_PROJECTDETAILRISK_TEXT.majimakGyesan}{formatDate(TODAY)} 09:00</Badge>
        </div>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-[12px] text-primary-800">
          <i className="ri-information-line mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer opacity-60"><i className="ri-close-line" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[320px_1fr]">
        <section className="card px-4 py-4">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILRISK_TEXT.peurojekteuRiseukeuJeomsu}</p>
            <span className="rounded border border-background-300 bg-background-100 px-1.5 py-[1px] text-[9.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.gyuchikGibanSaempeul}</span>
          </div>
          <div className="mt-2 flex items-end gap-1.5">
            <span className="text-[46px] font-semibold leading-none text-foreground-950">{project.riskScore}</span>
            <span className="pb-1 text-[13px] text-foreground-500">/ 100</span>
            <span className={`pb-1.5 text-[15px] font-semibold ${gradeClass}`}>{gradeLabel}</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-background-300">
            <div className={`h-2 rounded-full ${scoreColor}`} style={{ width: `${project.riskScore}%` }} />
          </div>
          <p className="mt-1.5 text-[10.5px] text-foreground-500">
            {PROJECT_PROJECTDETAILRISK_TEXT.siljeGyesanGyeolgwagaAninDemoSaempeulJeo}{riskSettings.thresholds.caution}{PROJECT_PROJECTDETAILRISK_TEXT.jeom}{riskSettings.thresholds.danger}{PROJECT_PROJECTDETAILRISK_TEXT.jeomeunHwakjeongYogusahangiAninDemoSeolj}</p>

          <div className="mt-3 border-t border-background-200 pt-2.5">
            <p className="mb-1.5 text-[11px] font-semibold text-foreground-700">{PROJECT_PROJECTDETAILRISK_TEXT.juyoGiyeoYoin3gae}</p>
            <ul className="space-y-1.5">
              {factors.slice(0, 3).map((factor) => (
                <li key={factor.key} className="rounded-md border border-background-200 bg-background-50 px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-foreground-800">
                      <span className={`h-1.5 w-1.5 rounded-full ${factor.tone === "danger" ? "bg-rose-500" : factor.tone === "caution" ? "bg-amber-500" : "bg-emerald-500"}`} />
                      {factor.label}
                    </span>
                    <span className="text-[11.5px] font-semibold text-foreground-900">{factor.value}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-foreground-500">{factor.detail}</span>
                    <Link to={`/projects/${project.id}/wbs`} className="shrink-0 text-[10px] font-medium text-primary-600 hover:underline">{PROJECT_PROJECTDETAILRISK_TEXT.geungeoBogi}</Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3 rounded-md border border-dashed border-background-300 bg-background-100 px-2.5 py-2">
            <p className="text-[10px] font-semibold text-foreground-600">{PROJECT_PROJECTDETAILRISK_TEXT.demoGyesanSeoljeongHwakjeongAnim}</p>
            <p className="mt-0.5 text-[10px] leading-4 text-foreground-500">
              {PROJECT_PROJECTDETAILRISK_TEXT.gajungchiIljeong}{riskSettings.weights.schedule} {PROJECT_PROJECTDETAILRISK_TEXT.byeongmok}{riskSettings.weights.bottleneck} {PROJECT_PROJECTDETAILRISK_TEXT.inryeok}{riskSettings.weights.workload} {PROJECT_PROJECTDETAILRISK_TEXT.pageup}{riskSettings.weights.impact}
            </p>
          </div>
        </section>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {factors.map((factor) => (
              <div key={factor.key} className="card px-3 py-2.5">
                <p className="text-[10.5px] text-foreground-500">{factor.label}</p>
                <p className={`mt-0.5 text-[18px] font-semibold ${factor.tone === "danger" ? "text-rose-600" : factor.tone === "caution" ? "text-amber-600" : "text-emerald-600"}`}>{factor.value}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] leading-4 text-foreground-500">{factor.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section className="card overflow-hidden">
              <div className="border-b border-background-200 px-3.5 py-2.5">
                <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILRISK_TEXT.pageupryeokiKeunJakeopSangwi5gae}</p>
                <p className="mt-0.5 text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.huhaengJakeopSuwaYesangJakeopryangGijun}</p>
              </div>
              {ripple.length === 0 ? (
                <EmptyState icon="ri-node-tree" title={PROJECT_PROJECTDETAILRISK_TEXT.uijonGwangyegaEopsseupnida} />
              ) : (
                <ul className="divide-y divide-background-200">
                  {ripple.map((item, index) => {
                    const assignee = users.find((u) => u.id === item.task.assigneeId);
                    return (
                      <li key={item.task.id}>
                        <button
                          type="button"
                          onClick={() => verifySelected(item.task.id)}
                          className={`flex w-full cursor-pointer items-center gap-2 px-3.5 py-2 text-left transition ${
                            activeTaskId === item.task.id ? "bg-primary-50/60" : "hover:bg-background-100"
                          }`}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-background-200 text-[10px] font-semibold text-foreground-600">{index + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12px] font-medium text-foreground-900">{item.task.name}</span>
                            <span className="mt-0.5 block text-[10px] text-foreground-500">
                              {STAGE_LABEL[item.task.stage || "analysis"]} {PROJECT_PROJECTDETAILRISK_TEXT.huhaeng}{item.downstreamCount}{PROJECT_PROJECTDETAILRISK_TEXT.gaeNujeokYesangJakeopryang}{item.estimate}{PROJECT_PROJECTDETAILRISK_TEXT.inil}</span>
                          </span>
                          {assignee && <Avatar name={assignee.name} size="xs" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card px-3.5 py-3">
              <div className="flex items-center gap-1.5">
                <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILRISK_TEXT.seontaekJakeopYeonghyangBunseok}</p>
                <Badge className="border-primary-200 bg-primary-50 text-primary-700">{PROJECT_PROJECTDETAILRISK_TEXT.gyuchikGiban}</Badge>
              </div>
              {!rootTask ? (
                <EmptyState icon="ri-node-tree" title={PROJECT_PROJECTDETAILRISK_TEXT.jakeopeulSeontaekhaeJuseyo} />
              ) : (
                <div className="mt-2">
                  <div className="rounded-md border border-background-200 bg-background-100 px-2.5 py-2">
                    <button type="button" onClick={() => openTask(rootTask.id)} className="cursor-pointer text-left text-[12px] font-semibold text-foreground-900 hover:text-primary-700">
                      {rootTask.name} <i className="ri-external-link-line text-[10px]" />
                    </button>
                    <p className="mt-0.5 text-[10.5px] text-foreground-500">
                      {PROJECT_PROJECTDETAILRISK_TEXT.gijonJongryoil}{formatDate(rootTask.endDate)} {PROJECT_PROJECTDETAILRISK_TEXT.yesangJongryoil}{formatDate(rootTask.endDate < TODAY ? TODAY : rootTask.endDate)}
                    </p>
                  </div>

                  <p className="mt-2 text-[10.5px] font-semibold text-foreground-600">{PROJECT_PROJECTDETAILRISK_TEXT.yeonghyangbatneunHuhaengJakeop}{impacts.length}{PROJECT_PROJECTDETAILRISK_TEXT.geon}</p>
                  {impacts.length === 0 ? (
                    <p className="mt-1 text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.huhaengJakeopiEopsseupnida}</p>
                  ) : (
                    <ul className="mt-1 max-h-[150px] space-y-1 overflow-y-auto">
                      {impacts.map((impact) => (
                        <li key={impact.task.id} className="flex items-center justify-between gap-2 rounded border border-background-200 px-2 py-1 text-[10.5px]">
                          <span className="min-w-0 flex-1 truncate text-foreground-800">{impact.task.name}</span>
                          <span className="shrink-0 text-rose-600">+{impact.delayDays}{PROJECT_PROJECTDETAILRISK_TEXT.il}</span>
                          <span className="shrink-0 text-foreground-500">{formatDate(impact.expectedEnd)}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="mt-2 text-[10.5px] font-semibold text-foreground-600">{PROJECT_PROJECTDETAILRISK_TEXT.yeonghyangbatneunMailseuton}</p>
                  {milestones.length === 0 ? (
                    <p className="mt-1 text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.jiyeoniYesangdoeneunMailseutoniEopsseupn}</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {milestones.map((m) => (
                        <li key={m.milestone.id} className="flex flex-wrap items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] text-amber-800">
                          <i className="ri-flag-2-line" />
                          <span className="font-medium">{m.milestone.name}</span>
                          <span>{formatDate(m.milestone.date)} → {formatDate(m.expectedDate)}</span>
                          <span className="font-semibold">(+{m.delayDays}{PROJECT_PROJECTDETAILRISK_TEXT.il2}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </div>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-3.5 py-2.5">
              <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILRISK_TEXT.pmDaeeungJean}</p>
              <Badge className="border-amber-200 bg-amber-50 text-amber-700">{PROJECT_PROJECTDETAILRISK_TEXT.llmYeongyeokDemoChoan}</Badge>
              <span className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.seunginJeoneneunDeiteogaByeongyeongdoeji}</span>
              {!isPm && <Badge className="ml-auto border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.pmmanCheoriGaneung}</Badge>}
            </div>
            {suggestions.length === 0 ? (
              <EmptyState icon="ri-lightbulb-line" title={PROJECT_PROJECTDETAILRISK_TEXT.daeeungJeaniEopsseupnida} />
            ) : (
              <ul className="divide-y divide-background-200">
                {suggestions.map((suggestion) => {
                  const task = projectTasks.find((t) => t.id === suggestion.taskId);
                  return (
                    <li key={suggestion.id} className="px-3.5 py-3">
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[12.5px] font-semibold text-foreground-900">{suggestion.title}</span>
                            {suggestion.status === "pending" && <Badge className="border-primary-200 bg-primary-50 text-primary-700">{PROJECT_PROJECTDETAILRISK_TEXT.geomtoDaegi}</Badge>}
                            {suggestion.status === "approved" && <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">{PROJECT_PROJECTDETAILRISK_TEXT.seungindoem}</Badge>}
                            {suggestion.status === "rejected" && <Badge className="border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.geojeoldoem}</Badge>}
                          </div>
                          <p className="mt-0.5 text-[11px] text-foreground-600">{PROJECT_PROJECTDETAILRISK_TEXT.daesangEopmu}{task?.name || suggestion.taskId}</p>
                          <p className="mt-1 text-[11px] leading-5 text-foreground-700">{suggestion.reason}</p>
                          <ul className="mt-1.5 flex flex-wrap gap-1.5">
                            {suggestion.changes.map((change, index) => (
                              <li key={index} className="rounded border border-background-300 bg-background-50 px-2 py-1 text-[10.5px] text-foreground-700">
                                {change.label}: <span className="text-foreground-500 line-through">{change.before}</span> → <span className="font-semibold text-primary-700">{change.after}</span>
                              </li>
                            ))}
                          </ul>
                          {suggestion.decidedAt && (
                            <p className="mt-1 text-[10px] text-foreground-500">
                              {suggestion.status === "approved" ? PROJECT_PROJECTDETAILRISK_TEXT.seungin : PROJECT_PROJECTDETAILRISK_TEXT.geojeol} · {users.find((u) => u.id === suggestion.decidedBy)?.name} · {suggestion.decidedAt.slice(0, 16).replace("T", " ")}
                            </p>
                          )}
                        </div>
                        {suggestion.status === "pending" && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button type="button" className="btn-primary py-1.5 text-[11px]" onClick={() => decide(suggestion, "approved")} disabled={!isPm}><i className="ri-check-line" /> {BUTTON_TEXT.approve}</button>
                            <button
                              type="button"
                              className="btn-outline py-1.5 text-[11px]"
                              disabled={!isPm}
                              onClick={() => {
                                setEditTarget(suggestion);
                                setEditAssignee(suggestion.proposed.assigneeId || "");
                                setEditEndDate(suggestion.proposed.endDate || "");
                              }}
                            >
                              <i className="ri-edit-line" /> {BUTTON_TEXT.approveWithEdit}
                            </button>
                            <button type="button" className="btn-ghost py-1.5 text-[11px] text-rose-600" onClick={() => decide(suggestion, "rejected")} disabled={!isPm}><i className="ri-close-line" /> {BUTTON_TEXT.reject}</button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <p className="rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-[10.5px] leading-4 text-foreground-500">
            {PROJECT_PROJECTDETAILRISK_TEXT.jeomsuGamjiJipgyeneunGyuchikGibanDemoimy}</p>
        </div>
      </div>

      <Modal
        open={Boolean(editTarget)}
        title={PROJECT_PROJECTDETAILRISK_TEXT.jeanSujeongHuSeungin}
        description={PROJECT_PROJECTDETAILRISK_TEXT.byeongyeongGapseulJojeonghaeSeunginhapni}
        onClose={() => setEditTarget(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setEditTarget(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={saveEditedApproval}>{BUTTON_TEXT.approveWithEdit}</button>
          </>
        }
      >
        {editTarget && (
          <div className="space-y-3">
            <p className="rounded-md bg-background-100 px-3 py-2 text-[11.5px] text-foreground-700">{editTarget.title}</p>
            {editTarget.proposed.endDate !== undefined && (
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILRISK_TEXT.byeongyeongJongryoil}</span>
                <input type="date" className="field text-[12.5px]" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} />
                <span className="mt-1 block text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.jeangaps}{formatDate(editTarget.proposed.endDate)} {PROJECT_PROJECTDETAILRISK_TEXT.huhaengJakeopYeonghyangiHamkkeBanyeongdo}</span>
              </label>
            )}
            {editTarget.proposed.assigneeId !== undefined && (
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILRISK_TEXT.byeongyeongDamdangja}</span>
                <select className="field text-[12.5px]" value={editAssignee} onChange={(e) => setEditAssignee(e.target.value)}>
                  {project.members.map((m) => {
                    const user = users.find((u) => u.id === m.userId);
                    return <option key={m.userId} value={m.userId}>{user?.name} · {user?.roleLabel}</option>;
                  })}
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILRISK_TEXT.useonsunwiSeontaek}</span>
              <select className="field text-[12.5px]" value={editTarget.proposed.priority || "normal"} onChange={() => undefined} disabled>
                <option value="high">{PRIORITY_LABEL.high}</option>
                <option value="normal">{PRIORITY_LABEL.normal}</option>
                <option value="low">{PRIORITY_LABEL.low}</option>
              </select>
              <span className="mt-1 block text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.iJeaneneunUseonsunwiByeongyeongiPohamdoe}</span>
            </label>
            <p className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILRISK_TEXT.yesangBanyeongil}{formatDate(addDays(TODAY, 0))} {PROJECT_PROJECTDETAILRISK_TEXT.cheoriIryeokiTaimraineGirokdoepnida}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
/**
 * api 모드 서버 프로젝트는 서버가 계산한 리스크만 보인다(데모 계산을 섞지 않는다).
 * 지금은 인력 편중(FR-AIR-03)만 있고, 일정 지연·병목·대응 제안은 준비 중으로 안내한다.
 */
function ServerRiskPage({ projectId, viewerIsPm }: { projectId: number; viewerIsPm: boolean }) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-foreground-950">{OVERLOAD_TEXT.pageTitle}</h2>
        <p className="mt-0.5 text-[12px] text-foreground-500">{OVERLOAD_TEXT.pageDescription}</p>
      </div>
      <ServerOverloadPanel projectId={projectId} viewerIsPm={viewerIsPm} />
    </div>
  );
}

export default function RiskPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  if (mode === "api" && project?.serverId !== undefined) {
    return <ServerRiskPage projectId={project.serverId} viewerIsPm={isProjectPm(project, currentUser.id)} />;
  }
  return <DemoRiskPage />;
}
