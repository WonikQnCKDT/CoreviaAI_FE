import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import ServerIssuesView from "@/features/issue/components/ServerIssuesView";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";
import Modal from "@/components/ui/Modal";
import Avatar from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import type { Issue, IssueKind, IssueSeverity, IssueStatus, StageKey } from "@/types";
import { diffDays, formatDate, TODAY } from "@/utils/date";
import { projectStages, stageLabelIn } from "@/utils/stages";
import ActionAccessAlert from "@/features/project/components/ActionAccessAlert";
import { useActionScopes } from "@/features/project/hooks/useActionScopes";
import { canDo } from "@/features/project/utils/actionScopes";
import { canContributeToProject } from "@/utils/permission";
import {
  ISSUE_FLOW,
  ISSUE_KIND_CLASS,
  ISSUE_KIND_LABEL,
  ISSUE_SEVERITY_CLASS,
  ISSUE_SEVERITY_LABEL,
  ISSUE_STATUS_CLASS,
  ISSUE_STATUS_LABEL,
  canMoveIssue,
  canProcessIssue,
  canReopenIssue,
  nextIssueStatus,
} from "@/features/issue/utils/issue";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILISSUES_TEXT } from "@/features/project/i18n/literal/projectDetailIssues";
import { formatLabel } from "@/shared/i18n/store";


const EMPTY_FORM = {
  title: "",
  kind: "defect" as IssueKind,
  severity: "high" as IssueSeverity,
  assigneeId: "",
  dueDate: "",
  relatedTaskId: "",
  stage: "dev" as StageKey,
  reproSteps: "",
  environment: "",
};

export default function IssuesPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects, issues, tasks, users, currentUser, addIssue, moveIssueStatus, reopenIssue, saveIssueToKnowledge, openTask } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const participant = canContributeToProject(project, currentUser);
  const access = useActionScopes(project);
  const canCreate = canDo(access.scopes, "issueEdit");
  const member = project?.members.find(({ userId }) => userId === currentUser.id);
  const viewer = { userId: currentUser.id, roles: member ? [member.role, ...(member.roles ?? [])] : [], scopes: access.scopes };
  const projectIssues = useMemo(
    () => issues.filter((i) => i.projectId === projectId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [issues, projectId],
  );
  const projectTasks = tasks.filter((t) => t.projectId === projectId);

  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | IssueKind>("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | IssueSeverity>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | IssueStatus>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const selected = projectIssues.find((i) => i.id === selectedId) || null;

  const filtered = projectIssues.filter((issue) => {
    if (kindFilter !== "all" && issue.kind !== kindFilter) return false;
    if (severityFilter !== "all" && issue.severity !== severityFilter) return false;
    if (statusFilter !== "all" && issue.status !== statusFilter) return false;
    if (query.trim() && !issue.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const counts = {
    open: projectIssues.filter((i) => i.status !== "closed").length,
    defect: projectIssues.filter((i) => i.kind === "defect" && i.status !== "closed").length,
    overdue: projectIssues.filter((i) => i.status !== "closed" && i.dueDate < TODAY).length,
  };

  const resetForm = () => {
    setForm({ ...EMPTY_FORM, stage: project?.stage || "dev" });
    setErrors({});
  };

  const submit = () => {
    // 등록 창을 연 뒤 프로젝트에서 빠지거나 권한이 바뀌었을 수 있어 저장할 때도 확인한다
    if (!canCreate) return;
    const nextErrors: Record<string, string> = {};
    if (!form.title.trim()) nextErrors.title = PROJECT_PROJECTDETAILISSUES_TEXT.jemokeulIpryeokhaeJuseyo;
    if (!form.kind) nextErrors.kind = PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeongeulSeontaekhaeJuseyo;
    if (!form.severity) nextErrors.severity = PROJECT_PROJECTDETAILISSUES_TEXT.simgakdoreulSeontaekhaeJuseyo;
    if (form.kind === "defect" && !form.reproSteps.trim()) nextErrors.reproSteps = PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhameunJaehyeonJeolchareulPilsuroIpr;
    if (!form.dueDate) nextErrors.dueDate = PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihaneulSeontaekhaeJuseyo;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!projectId) return;
    addIssue({
      projectId,
      title: form.title.trim(),
      kind: form.kind,
      severity: form.severity,
      assigneeId: form.assigneeId || null,
      dueDate: form.dueDate,
      relatedTaskId: form.relatedTaskId || null,
      stage: form.stage,
      reproSteps: form.reproSteps,
      environment: form.environment,
    });
    setFormOpen(false);
    setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.isyugaDeungrokdoeeossseupnidaSangseHwamy);
    resetForm();
    setTimeout(() => setNotice(""), 4000);
  };

  const handleMove = (issue: Issue) => {
    const check = canMoveIssue(issue, viewer);
    if (!check.allowed) {
      setNotice(check.reason);
      return;
    }
    const next = nextIssueStatus(issue.status);
    moveIssueStatus(issue.id);
    setNotice(next ? formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1SangtaeroByeongyeonghaessseupnida, { p1: ISSUE_STATUS_LABEL[next] }) : "");
  };

  const handleReopen = (issue: Issue) => {
    if (!canReopenIssue(issue, viewer)) {
      setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeunGwonhaniEopsseupnidaGyeolhameunQ);
      return;
    }
    reopenIssue(issue.id);
    setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.isyureulJaeopeunhaessseupnidaJaeopeunHoe);
  };

  const handleKb = (issue: Issue) => {
    if (!participant) return;
    if (issue.kbDocId) {
      setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.imiJisikHeobeueJeojangdoenIsyuipnida);
      return;
    }
    saveIssueToKnowledge(issue.id);
    setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.jonggyeoldoenIsyureulJisikHeobeueJeojang);
  };

  if (mode === "api") {
    const serverId = project ? projectNumberOf(project, mode) : undefined;
    if (!project || serverId === undefined) return null;
    return <ServerIssuesView key={serverId} projectId={serverId} project={project} />;
  }
  if (!project) return null;
  const stages = projectStages(project);

  return (
    <div className="space-y-3">
      <ActionAccessAlert access={access} />
      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-[12px] text-primary-800">
          <i className="ri-information-line mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer text-primary-500">
            <i className="ri-close-line" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="card px-3.5 py-2.5">
          <p className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.mijonggyeolIsyu}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-foreground-950">{counts.open}{PROJECT_PROJECTDETAILISSUES_TEXT.geon}</p>
        </div>
        <div className="card px-3.5 py-2.5">
          <p className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.mijonggyeolGyeolham}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-rose-600">{counts.defect}{PROJECT_PROJECTDETAILISSUES_TEXT.geon}</p>
        </div>
        <div className="card px-3.5 py-2.5">
          <p className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.gihanGyeonggwa}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-amber-600">{counts.overdue}{PROJECT_PROJECTDETAILISSUES_TEXT.geon}</p>
        </div>
        <div className="card px-3.5 py-2.5">
          <p className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeunBalsaeng}</p>
          <p className="mt-0.5 text-[19px] font-semibold text-foreground-950">
            {projectIssues.reduce((sum, i) => sum + i.reopenCount, 0)}{PROJECT_PROJECTDETAILISSUES_TEXT.hoe}</p>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <select className="field w-auto py-1.5 text-[12px]" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}>
              <option value="all">{PROJECT_PROJECTDETAILISSUES_TEXT.jeoncheYuhyeong}</option>
              <option value="defect">{PROJECT_PROJECTDETAILISSUES_TEXT.gyeolham}</option>
              <option value="issue">{PROJECT_PROJECTDETAILISSUES_TEXT.ilbanIsyu}</option>
              <option value="request">{PROJECT_PROJECTDETAILISSUES_TEXT.yocheong}</option>
            </select>
            <select className="field w-auto py-1.5 text-[12px]" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}>
              <option value="all">{PROJECT_PROJECTDETAILISSUES_TEXT.jeoncheSimgakdo}</option>
              <option value="critical">{PROJECT_PROJECTDETAILISSUES_TEXT.chimyeong}</option>
              <option value="high">{PROJECT_PROJECTDETAILISSUES_TEXT.nopeum}</option>
              <option value="medium">{PROJECT_PROJECTDETAILISSUES_TEXT.botong}</option>
              <option value="low">{PROJECT_PROJECTDETAILISSUES_TEXT.nateum}</option>
            </select>
            <select className="field w-auto py-1.5 text-[12px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
              <option value="all">{PROJECT_PROJECTDETAILISSUES_TEXT.jeoncheSangtae}</option>
              {ISSUE_FLOW.map((status) => (
                <option key={status} value={status}>{ISSUE_STATUS_LABEL[status]}</option>
              ))}
            </select>
            <div className="relative">
              <i className="ri-search-line pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-foreground-400" />
              <input
                className="field w-[190px] py-1.5 pl-8 text-[12px]"
                placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.jemokGeomsaek}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
          {canCreate && (
            <button type="button" className="btn-primary ml-auto py-1.5" onClick={() => { resetForm(); setFormOpen(true); }}>
              <i className="ri-add-line" /> {BUTTON_TEXT.createIssue}
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon="ri-bug-line"
            title={projectIssues.length === 0 ? PROJECT_PROJECTDETAILISSUES_TEXT.deungrokdoenIsyugaEopsseupnida : PROJECT_PROJECTDETAILISSUES_TEXT.jogeoneMatneunIsyugaEopsseupnida}
            description={projectIssues.length === 0 ? (canCreate ? PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhamIlbanIsyuYocheongeulDeungrokhamy : undefined) : PROJECT_PROJECTDETAILISSUES_TEXT.pilteoreulChogihwahageonaDareunGeomsaeke}
            action={
              projectIssues.length === 0 ? (
                canCreate && (
                  <button type="button" className="btn-primary" onClick={() => { resetForm(); setFormOpen(true); }}>
                    <i className="ri-add-line" /> {BUTTON_TEXT.createIssue}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => { setKindFilter("all"); setSeverityFilter("all"); setStatusFilter("all"); setQuery(""); }}
                >
                  {BUTTON_TEXT.resetFilters}
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse">
              <thead>
                <tr>
                  <th className="th w-[76px]">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}</th>
                  <th className="th w-[70px]">{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}</th>
                  <th className="th w-[82px]">{PROJECT_PROJECTDETAILISSUES_TEXT.sangtae}</th>
                  <th className="th w-[92px]">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</th>
                  <th className="th w-[92px]">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</th>
                  <th className="th w-[78px]">{PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeun}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((issue) => {
                  const assignee = users.find((u) => u.id === issue.assigneeId);
                  const overdue = issue.status !== "closed" && issue.dueDate < TODAY;
                  return (
                    <tr
                      key={issue.id}
                      onClick={() => setSelectedId(issue.id)}
                      className="cursor-pointer border-b border-background-200 last:border-0 hover:bg-background-100"
                    >
                      <td className="td">
                        <Badge className={ISSUE_KIND_CLASS[issue.kind]}>{ISSUE_KIND_LABEL[issue.kind]}</Badge>
                      </td>
                      <td className="td">
                        <span className="block max-w-[420px] truncate font-medium text-foreground-900">{issue.title}</span>
                        <span className="mt-0.5 block text-[10.5px] text-foreground-500">
                          {stageLabelIn(project, issue.stage) && `${stageLabelIn(project, issue.stage)} · `}{PROJECT_PROJECTDETAILISSUES_TEXT.deungrok}{formatDate(issue.createdAt)}
                        </span>
                      </td>
                      <td className="td">
                        <Badge className={ISSUE_SEVERITY_CLASS[issue.severity]}>{ISSUE_SEVERITY_LABEL[issue.severity]}</Badge>
                      </td>
                      <td className="td">
                        <Badge className={ISSUE_STATUS_CLASS[issue.status]}>{ISSUE_STATUS_LABEL[issue.status]}</Badge>
                      </td>
                      <td className="td">
                        <span className="flex items-center gap-1.5 text-[12px]">
                          {assignee ? <Avatar name={assignee.name} size="xs" /> : <span className="text-foreground-400">-</span>}
                          {assignee?.name || PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong}
                        </span>
                      </td>
                      <td className={`td text-[11.5px] ${overdue ? "font-semibold text-rose-600" : "text-foreground-700"}`}>
                        {formatDate(issue.dueDate)}
                        {overdue && <span className="ml-1 text-[10px]">D+{Math.abs(diffDays(TODAY, issue.dueDate))}</span>}
                      </td>
                      <td className="td text-[11.5px] text-foreground-600">{issue.reopenCount}{PROJECT_PROJECTDETAILISSUES_TEXT.hoe}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-[11px] text-foreground-600">
        <i className="ri-shield-check-line text-primary-600" />
        {PROJECT_PROJECTDETAILISSUES_TEXT.gwonhanGyuchikGyeolhamGeomjeungJonggyeol}</div>

      <Modal
        open={formOpen}
        title={PROJECT_PROJECTDETAILISSUES_TEXT.isyuGyeolhamDeungrok}
        description={PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeongSimgakdoJemokJochiGihaneunPilsui}
        onClose={() => setFormOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" onClick={submit}><i className="ri-save-line" /> {BUTTON_TEXT.register}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}<span className="text-rose-500">*</span></span>
              <select className="field text-[12.5px]" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as IssueKind })}>
                <option value="defect">{PROJECT_PROJECTDETAILISSUES_TEXT.gyeolham}</option>
                <option value="issue">{PROJECT_PROJECTDETAILISSUES_TEXT.ilbanIsyu}</option>
                <option value="request">{PROJECT_PROJECTDETAILISSUES_TEXT.yocheong}</option>
              </select>
              {errors.kind && <span className="mt-1 block text-[11px] text-rose-600">{errors.kind}</span>}
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}<span className="text-rose-500">*</span></span>
              <select className="field text-[12.5px]" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as IssueSeverity })}>
                <option value="critical">{PROJECT_PROJECTDETAILISSUES_TEXT.chimyeong}</option>
                <option value="high">{PROJECT_PROJECTDETAILISSUES_TEXT.nopeum}</option>
                <option value="medium">{PROJECT_PROJECTDETAILISSUES_TEXT.botong}</option>
                <option value="low">{PROJECT_PROJECTDETAILISSUES_TEXT.nateum}</option>
              </select>
              {errors.severity && <span className="mt-1 block text-[11px] text-rose-600">{errors.severity}</span>}
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}<span className="text-rose-500">*</span></span>
            <input className="field text-[12.5px]" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.yeMembeoJeonyongPeurojekteuJeopgeunSi403} />
            {errors.title && <span className="mt-1 block text-[11px] text-rose-600">{errors.title}</span>}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</span>
              <select className="field text-[12.5px]" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong}</option>
                {project.members.map((member) => {
                  const user = users.find((u) => u.id === member.userId);
                  return <option key={member.userId} value={member.userId}>{user?.name} · {user?.roleLabel}</option>;
                })}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}<span className="text-rose-500">*</span></span>
              <input type="date" className="field text-[12.5px]" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              {errors.dueDate && <span className="mt-1 block text-[11px] text-rose-600">{errors.dueDate}</span>}
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}</span>
              <select className="field text-[12.5px]" value={form.relatedTaskId} onChange={(e) => setForm({ ...form, relatedTaskId: e.target.value })}>
                <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</option>
                {projectTasks.map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}
              </select>
            </label>
            {stages.length > 0 && <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}</span>
              <select className="field text-[12.5px]" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as StageKey })}>
                {stages.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}
              </select>
            </label>}
          </div>
          {form.kind === "defect" && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jaehyeonJeolcha}<span className="text-rose-500">*</span></span>
                <textarea
                  className="field min-h-[92px] text-[12.5px]"
                  value={form.reproSteps}
                  maxLength={500}
                  onChange={(e) => setForm({ ...form, reproSteps: e.target.value })}
                  placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.m1MembeoJeonyongPeurojekteuJeopgeun2403O}
                />
                {errors.reproSteps && <span className="mt-1 block text-[11px] text-rose-600">{errors.reproSteps}</span>}
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.hwangyeong}</span>
                <input className="field text-[12.5px]" value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value })} placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.yeChrome131Windows11Sanaemang} />
              </label>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(selected)}
        title={selected ? formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1Sangse, { p1: ISSUE_KIND_LABEL[selected.kind] }) : PROJECT_PROJECTDETAILISSUES_TEXT.isyuSangse}
        onClose={() => setSelectedId(null)}
        width="max-w-2xl"
        footer={
          selected ? (
            <>
              <button type="button" className="btn-outline" onClick={() => setSelectedId(null)}>{BUTTON_TEXT.close}</button>
              {selected.kbDocId ? (
                <Link to={`/knowledge?doc=${selected.kbDocId}`} className="btn-outline"><i className="ri-book-read-line" /> {PROJECT_PROJECTDETAILISSUES_TEXT.kbMunseoBogi}</Link>
              ) : participant && selected.status === "closed" ? (
                <button type="button" className="btn-outline" onClick={() => handleKb(selected)}><i className="ri-bookmark-line" /> {BUTTON_TEXT.saveToKb}</button>
              ) : null}
              {!canProcessIssue(viewer, selected) ? null : selected.status === "closed" ? (
                <button type="button" className="btn-primary" onClick={() => handleReopen(selected)}><i className="ri-restart-line" /> {BUTTON_TEXT.reopen}</button>
              ) : (
                <button type="button" className="btn-primary" onClick={() => handleMove(selected)}>
                  <i className="ri-arrow-right-line" /> {nextIssueStatus(selected.status) ? formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1RoByeongyeong, { p1: ISSUE_STATUS_LABEL[nextIssueStatus(selected.status)!] }) : PROJECT_PROJECTDETAILISSUES_TEXT.jonggyeol}
                </button>
              )}
            </>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge className={ISSUE_KIND_CLASS[selected.kind]}>{ISSUE_KIND_LABEL[selected.kind]}</Badge>
                <Badge className={ISSUE_SEVERITY_CLASS[selected.severity]}>{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}{ISSUE_SEVERITY_LABEL[selected.severity]}</Badge>
                <Badge className={ISSUE_STATUS_CLASS[selected.status]}>{ISSUE_STATUS_LABEL[selected.status]}</Badge>
                {selected.reopenCount > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeun}{selected.reopenCount}{PROJECT_PROJECTDETAILISSUES_TEXT.hoe}</Badge>}
              </div>
              <h3 className="mt-1.5 text-[15px] font-semibold text-foreground-950">{selected.title}</h3>
            </div>

            <div className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg border border-background-200 bg-background-100 px-3.5 py-3 text-[12px] sm:grid-cols-2">
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</span><span className="font-medium text-foreground-900">{users.find((u) => u.id === selected.assigneeId)?.name || PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong}</span></p>
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.deungrokja}</span><span className="font-medium text-foreground-900">{users.find((u) => u.id === selected.reporterId)?.name || "-"}</span></p>
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</span><span className="font-medium text-foreground-900">{formatDate(selected.dueDate)}</span></p>
              {stages.length > 0 && <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}</span><span className="font-medium text-foreground-900">{stageLabelIn(project, selected.stage)}</span></p>}
              <p className="sm:col-span-2">
                <span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}</span>
                {selected.relatedTaskId ? (
                  <button type="button" onClick={() => { openTask(selected.relatedTaskId!); setSelectedId(null); }} className="cursor-pointer font-medium text-primary-700 hover:underline">
                    {tasks.find((t) => t.id === selected.relatedTaskId)?.name || selected.relatedTaskId}
                  </button>
                ) : (
                  <span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</span>
                )}
              </p>
            </div>

            <div className="rounded-lg border border-background-200 px-3.5 py-3">
              <p className="mb-2 text-[11.5px] font-semibold text-foreground-800">{PROJECT_PROJECTDETAILISSUES_TEXT.cheoriSangtae}</p>
              <ol className="flex flex-wrap items-center gap-1.5">
                {ISSUE_FLOW.map((status) => {
                  const currentIndex = ISSUE_FLOW.indexOf(selected.status);
                  const index = ISSUE_FLOW.indexOf(status);
                  const done = index < currentIndex;
                  const current = index === currentIndex;
                  return (
                    <li key={status} className="flex items-center gap-1.5">
                      <span
                        className={`flex items-center gap-1 rounded-full border px-2 py-[3px] text-[10.5px] font-medium ${
                          current
                            ? "border-primary-300 bg-primary-50 text-primary-700"
                            : done
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-background-300 bg-background-50 text-foreground-500"
                        }`}
                      >
                        {done ? <i className="ri-check-line" /> : <span>{index + 1}</span>}
                        {ISSUE_STATUS_LABEL[status]}
                      </span>
                      {index < ISSUE_FLOW.length - 1 && <i className="ri-arrow-right-s-line text-[11px] text-foreground-300" />}
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-[11px] text-foreground-500">
                {canMoveIssue(selected, viewer).allowed
                  ? PROJECT_PROJECTDETAILISSUES_TEXT.daeumSangtaeroJinhaenghalSuIssseupnidaJo
                  : canMoveIssue(selected, viewer).reason}
              </p>
            </div>

            {selected.kind === "defect" && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-background-200 px-3.5 py-3">
                  <p className="text-[11.5px] font-semibold text-foreground-800">{PROJECT_PROJECTDETAILISSUES_TEXT.jaehyeonJeolcha}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-5 text-foreground-700">{selected.reproSteps || PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
                </div>
                <div className="rounded-lg border border-background-200 px-3.5 py-3">
                  <p className="text-[11.5px] font-semibold text-foreground-800">{PROJECT_PROJECTDETAILISSUES_TEXT.balsaengHwangyeong}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[11.5px] leading-5 text-foreground-700">{selected.environment || PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-background-200 bg-background-100 px-3.5 py-2.5 text-[11px] leading-5 text-foreground-600">
              {PROJECT_PROJECTDETAILISSUES_TEXT.deungrok2}{formatDate(selected.createdAt)}
              {selected.closedAt && formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.jonggyeolP1, { p1: formatDate(selected.closedAt) })}
              {selected.closedBy && ` (${users.find((u) => u.id === selected.closedBy)?.name})`}
              {selected.reopenCount > 0 && formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeunP1Hoe, { p1: selected.reopenCount })}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}