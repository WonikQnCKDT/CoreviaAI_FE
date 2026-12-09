import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  createIssue,
  fetchIssues,
  ISSUE_SEVERITY_CODES,
  ISSUE_STATUS_CODES,
  ISSUE_TYPE_CODES,
  nextIssueStatusCode,
  transitionIssue,
  type IssueSeverityCode,
  type IssueStatusCode,
  type IssueTypeCode,
  type ServerIssue,
} from "@/features/issue/api/issueApi";
import { ISSUE_KIND_CLASS, ISSUE_SEVERITY_CLASS, ISSUE_STATUS_CLASS } from "@/features/issue/utils/issue";
import { fetchActionPermissions, type ActionPermission } from "@/features/project/api/actionPermissionApi";
import { fetchAllProjectMembers, fetchProjectPhases, type ServerProjectMember, type ServerProjectPhase } from "@/features/project/api/projectApi";
import { useViewerAccess } from "@/features/project/hooks/useViewerAccess";
import { PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";
import { PROJECT_PROJECTDETAILISSUES_TEXT } from "@/features/project/i18n/literal/projectDetailIssues";
import { TASK_TASKFORMMODAL_TEXT } from "@/features/task/i18n/literal/taskFormModal";
import { canDo, canDoOn } from "@/features/project/utils/actionScopes";
import { fetchWbsTree, type WbsItem } from "@/features/wbs/api/wbsApi";
import { wbsViewerOf } from "@/features/wbs/utils/wbsRules";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ISSUE_STATUS_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import { formatDate, today } from "@/utils/date";

interface IssueDraft {
  issueType: IssueTypeCode;
  severity: IssueSeverityCode;
  title: string;
  description: string;
  reproduceSteps: string;
  environment: string;
  assigneeUserId: string;
  dueDate: string;
  relatedTaskId: string;
  phaseId: string;
}

const EMPTY_DRAFT: IssueDraft = {
  issueType: "DEFECT",
  severity: "MAJOR",
  title: "",
  description: "",
  reproduceSteps: "",
  environment: "",
  assigneeUserId: "",
  dueDate: "",
  relatedTaskId: "",
  phaseId: "",
};

const neutral = "border-background-300 bg-background-100 text-foreground-600";
const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);

/** 기존 라벨 키와 같으면 그 문구, 없으면 서버 코드 그대로. RESOLVING·REOPENED는 대응 키가 없다. */
const issueStatusLabel = (status: string) => {
  const key = status.toLowerCase();
  return Object.hasOwn(ISSUE_STATUS_LABEL, key) ? ISSUE_STATUS_LABEL[key as keyof typeof ISSUE_STATUS_LABEL] : status;
};

const issueTypeLabel = (type: string) => {
  if (type === "DEFECT") return PROJECT_PROJECTDETAILISSUES_TEXT.gyeolham;
  if (type === "GENERAL") return PROJECT_PROJECTDETAILISSUES_TEXT.ilbanIsyu;
  if (type === "REQUEST") return PROJECT_PROJECTDETAILISSUES_TEXT.yocheong;
  return type;
};

const issueSeverityLabel = (severity: string) => {
  if (severity === "CRITICAL") return PROJECT_PROJECTDETAILISSUES_TEXT.chimyeong;
  if (severity === "MAJOR") return PROJECT_PROJECTDETAILISSUES_TEXT.nopeum;
  if (severity === "MINOR") return PROJECT_PROJECTDETAILISSUES_TEXT.botong;
  if (severity === "TRIVIAL") return PROJECT_PROJECTDETAILISSUES_TEXT.nateum;
  return severity;
};

const typeClass = (type: string) =>
  type === "DEFECT" ? ISSUE_KIND_CLASS.defect : type === "REQUEST" ? ISSUE_KIND_CLASS.request : type === "GENERAL" ? ISSUE_KIND_CLASS.issue : neutral;

const severityClass = (severity: string) =>
  severity === "CRITICAL" ? ISSUE_SEVERITY_CLASS.critical : severity === "MAJOR" ? ISSUE_SEVERITY_CLASS.high : severity === "MINOR" ? ISSUE_SEVERITY_CLASS.medium : severity === "TRIVIAL" ? ISSUE_SEVERITY_CLASS.low : neutral;

const statusClass = (status: string) => {
  const key = status.toLowerCase();
  return Object.hasOwn(ISSUE_STATUS_CLASS, key) ? ISSUE_STATUS_CLASS[key as keyof typeof ISSUE_STATUS_CLASS] : neutral;
};

const taskChoicesOf = (items: WbsItem[]): { id: number; name: string }[] =>
  items.flatMap((item) => [{ id: item.id, name: item.name }, ...taskChoicesOf(item.subtasks)]);

const optionalId = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const id = Number(trimmed);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * api 모드 이슈(FR-ISS-01·02): 목록, 등록, 다음 상태 전이, 종결에서 재오픈, 종결 시 지식 허브 저장.
 * 데모 저장소는 쓰지 않는다. 오류는 ApiFailure message를 보여 준다.
 */
export default function ServerIssuesView({ projectId }: { projectId: number }) {
  const { userId, readOnly } = useViewerAccess(projectId);
  const [items, setItems] = useState<ServerIssue[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [members, setMembers] = useState<ServerProjectMember[]>([]);
  const [permissions, setPermissions] = useState<ActionPermission[]>([]);
  const [phases, setPhases] = useState<ServerProjectPhase[]>([]);
  const [tasks, setTasks] = useState<{ id: number; name: string }[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<"" | IssueStatusCode>("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<IssueDraft>(EMPTY_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [saveToKnowledgeHub, setSaveToKnowledgeHub] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const listController = useRef<AbortController | null>(null);
  const todayText = today();

  const load = useCallback((cursor?: string | null) => {
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    const { signal } = controller;
    if (!cursor) setLoading(true);
    Promise.all([
      fetchIssues({ projectId, status: statusFilter || null, cursor, signal }),
      cursor ? Promise.resolve(null) : fetchAllProjectMembers({ projectId, signal }),
      cursor ? Promise.resolve(null) : fetchActionPermissions({ projectId, signal }),
    ]).then(([page, memberPage, permissionPage]) => {
      if (signal.aborted) return;
      setLoading(false);
      if (page.ok === false) {
        if (!cursor) setItems([]);
        setError(failureText(page.failure));
        return;
      }
      if (memberPage && memberPage.ok === false) {
        setError(failureText(memberPage.failure));
        return;
      }
      if (permissionPage && permissionPage.ok === false) {
        setError(failureText(permissionPage.failure));
        return;
      }
      setError("");
      setItems((prev) => (cursor ? [...prev, ...page.data.items.filter((item) => !prev.some((known) => known.id === item.id))] : page.data.items));
      setNextCursor(page.data.hasNext ? page.data.nextCursor : null);
      if (memberPage && memberPage.ok === true) setMembers(memberPage.data);
      if (permissionPage && permissionPage.ok === true) setPermissions(permissionPage.data);
    });
  }, [projectId, statusFilter]);

  useEffect(() => {
    load();
    return () => listController.current?.abort();
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    fetchProjectPhases({ projectId, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted && result.ok === true) setPhases(result.data);
    });
    fetchWbsTree({ projectId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) setTasks(taskChoicesOf(result.data));
    });
    return () => controller.abort();
  }, [projectId]);

  const viewer = wbsViewerOf({ members, userId, readOnly, permissions });
  const canCreate = canDo(viewer.scopes, "issueEdit");
  const selected = items.find((issue) => issue.id === selectedId) ?? null;
  const next = selected ? nextIssueStatusCode(selected.status) : null;
  const canTransition = (issue: ServerIssue) => canDoOn(viewer.scopes, "issueWorkflow", issue.assigneeUserId !== null && issue.assigneeUserId === userId);
  const nameOf = (id: number | null) => (id === null ? PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong : members.find((member) => member.userId === id)?.name ?? String(id));

  const replaceIssue = (issue: ServerIssue) => {
    setItems((prev) => prev.map((item) => (item.id === issue.id ? issue : item)));
    setSelectedId(issue.id);
  };

  const submit = async () => {
    if (!canCreate || busy) return;
    const nextErrors: Record<string, string> = {};
    if (!draft.title.trim()) nextErrors.title = PROJECT_PROJECTDETAILISSUES_TEXT.jemokeulIpryeokhaeJuseyo;
    if (!draft.dueDate) nextErrors.dueDate = PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihaneulSeontaekhaeJuseyo;
    if (draft.issueType === "DEFECT" && !draft.reproduceSteps.trim()) nextErrors.reproduceSteps = PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhameunJaehyeonJeolchareulPilsuroIpr;
    if (draft.issueType === "DEFECT" && !draft.environment.trim()) nextErrors.environment = BUTTON_TEXT.required;
    if (draft.relatedTaskId.trim() && optionalId(draft.relatedTaskId) === null) nextErrors.relatedTaskId = BUTTON_TEXT.required;
    if (draft.phaseId.trim() && optionalId(draft.phaseId) === null) nextErrors.phaseId = BUTTON_TEXT.required;
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    const result = await createIssue({
      projectId,
      input: {
        issueType: draft.issueType,
        severity: draft.severity,
        title: draft.title,
        description: draft.description,
        reproduceSteps: draft.reproduceSteps,
        environment: draft.environment,
        assigneeUserId: optionalId(draft.assigneeUserId),
        dueDate: draft.dueDate || null,
        relatedTaskId: optionalId(draft.relatedTaskId),
        phaseId: optionalId(draft.phaseId),
      },
    });
    setBusy(false);
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    if (result.data === null) return;
    const created = result.data;
    if (!statusFilter || created.status === statusFilter) {
      setItems((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    }
    setFormOpen(false);
    setDraft(EMPTY_DRAFT);
    setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.isyugaDeungrokdoeeossseupnidaSangseHwamy);
  };

  const move = async (issue: ServerIssue) => {
    const status = nextIssueStatusCode(issue.status);
    if (!status || busy || !canTransition(issue)) return;
    setBusy(true);
    const result = await transitionIssue({
      projectId,
      issueId: issue.id,
      input: { status, version: issue.version, comment, saveToKnowledgeHub },
    });
    setBusy(false);
    if (result.ok === false) {
      setError(failureText(result.failure));
      if (result.failure.kind === "http" && result.failure.status === 409) load();
      return;
    }
    if (result.data === null) return;
    const moved = result.data;
    if (statusFilter && moved.status !== statusFilter) {
      setItems((prev) => prev.filter((item) => item.id !== moved.id));
      setSelectedId(null);
    } else {
      replaceIssue(moved);
    }
    setComment("");
    setSaveToKnowledgeHub(false);
    if (status === "REOPENED") setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.isyureulJaeopeunhaessseupnidaJaeopeunHoe);
    else if (status === "CLOSED" && moved.knowledgeNoteId !== null) setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.jonggyeoldoenIsyureulJisikHeobeueJeojang);
    else setNotice(formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1SangtaeroByeongyeonghaessseupnida, { p1: issueStatusLabel(moved.status) }));
  };

  return (
    <div className="space-y-3">
      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-[12px] text-primary-800">
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer text-primary-500">{BUTTON_TEXT.close}</button>
        </div>
      )}
      {error && <p role="alert" className="text-[12px] text-rose-700">{error}</p>}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-background-200 px-3 py-2.5">
          <select className="field w-auto py-1.5 text-[12px]" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "" | IssueStatusCode)}>
            <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.jeoncheSangtae}</option>
            {ISSUE_STATUS_CODES.map((status) => <option key={status} value={status}>{issueStatusLabel(status)}</option>)}
          </select>
          {canCreate && (
            <button type="button" className="btn-primary ml-auto py-1.5" onClick={() => { setDraft(EMPTY_DRAFT); setFieldErrors({}); setFormOpen(true); }}>
              {BUTTON_TEXT.createIssue}
            </button>
          )}
        </div>
        {!loading && items.length === 0 ? (
          <EmptyState
            icon="ri-bug-line"
            title={statusFilter ? PROJECT_PROJECTDETAILISSUES_TEXT.jogeoneMatneunIsyugaEopsseupnida : PROJECT_PROJECTDETAILISSUES_TEXT.deungrokdoenIsyugaEopsseupnida}
            description={canCreate ? PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhamIlbanIsyuYocheongeulDeungrokhamy : undefined}
            action={error ? <button type="button" className="btn-outline" onClick={() => load()}>{BUTTON_TEXT.retry}</button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse">
              <thead>
                <tr>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.sangtae}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}</th>
                  <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeun}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((issue) => {
                  const overdue = issue.status !== "CLOSED" && issue.dueDate !== null && issue.dueDate < todayText;
                  return (
                    <tr key={issue.id} onClick={() => { setSelectedId(issue.id); setComment(""); setSaveToKnowledgeHub(false); }} className="cursor-pointer border-b border-background-200 last:border-0 hover:bg-background-100">
                      <td className="td"><Badge className={typeClass(issue.issueType)}>{issueTypeLabel(issue.issueType)}</Badge></td>
                      <td className="td"><Badge className={severityClass(issue.severity)}>{issueSeverityLabel(issue.severity)}</Badge></td>
                      <td className="td"><span className="block max-w-[280px] truncate font-medium text-foreground-900">{issue.title}</span></td>
                      <td className="td"><Badge className={statusClass(issue.status)}>{issueStatusLabel(issue.status)}</Badge></td>
                      <td className="td text-[12px]">{nameOf(issue.assigneeUserId)}</td>
                      <td className={`td text-[11.5px] ${overdue ? "font-semibold text-rose-600" : "text-foreground-700"}`}>{formatDate(issue.dueDate)}</td>
                      <td className="td text-[12px]">{issue.relatedTaskName ?? PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</td>
                      <td className="td text-[12px]">{issue.phaseName ?? PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</td>
                      <td className="td text-[11.5px]">{issue.reopenCount}{PROJECT_PROJECTDETAILISSUES_TEXT.hoe}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {nextCursor && (
          <div className="border-t border-background-200 px-4 py-3 text-center">
            <button type="button" className="btn-outline" onClick={() => load(nextCursor)}>{PROJECT_MEMBER_TEXT.loadMore}</button>
          </div>
        )}
      </section>

      <Modal
        open={formOpen}
        title={PROJECT_PROJECTDETAILISSUES_TEXT.isyuGyeolhamDeungrok}
        description={PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeongSimgakdoJemokJochiGihaneunPilsui}
        onClose={() => setFormOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void submit()}>{BUTTON_TEXT.register}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}</span>
              <select className="field text-[12.5px]" value={draft.issueType} onChange={(event) => setDraft({ ...draft, issueType: event.target.value as IssueTypeCode })}>
                {ISSUE_TYPE_CODES.map((type) => <option key={type} value={type}>{issueTypeLabel(type)}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}</span>
              <select className="field text-[12.5px]" value={draft.severity} onChange={(event) => setDraft({ ...draft, severity: event.target.value as IssueSeverityCode })}>
                {ISSUE_SEVERITY_CODES.map((severity) => <option key={severity} value={severity}>{issueSeverityLabel(severity)}</option>)}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}</span>
            <input className="field text-[12.5px]" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.yeMembeoJeonyongPeurojekteuJeopgeunSi403} />
            {fieldErrors.title && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.title}</span>}
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TASK_TASKFORMMODAL_TEXT.seolmyeong}</span>
            <textarea className="field min-h-[72px] text-[12.5px]" value={draft.description} maxLength={4000} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</span>
              <select className="field text-[12.5px]" value={draft.assigneeUserId} onChange={(event) => setDraft({ ...draft, assigneeUserId: event.target.value })}>
                <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong}</option>
                {members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</span>
              <input type="date" className="field text-[12.5px]" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} />
              {fieldErrors.dueDate && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.dueDate}</span>}
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}</span>
              {tasks ? (
                <select className="field text-[12.5px]" value={draft.relatedTaskId} onChange={(event) => setDraft({ ...draft, relatedTaskId: event.target.value })}>
                  <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</option>
                  {tasks.map((task) => <option key={task.id} value={task.id}>{task.name}</option>)}
                </select>
              ) : (
                <input className="field text-[12.5px]" inputMode="numeric" value={draft.relatedTaskId} onChange={(event) => setDraft({ ...draft, relatedTaskId: event.target.value })} />
              )}
              {fieldErrors.relatedTaskId && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.relatedTaskId}</span>}
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}</span>
              {phases.length > 0 ? (
                <select className="field text-[12.5px]" value={draft.phaseId} onChange={(event) => setDraft({ ...draft, phaseId: event.target.value })}>
                  <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</option>
                  {phases.map((phase) => <option key={phase.id} value={phase.id}>{phase.name}</option>)}
                </select>
              ) : (
                <input className="field text-[12.5px]" inputMode="numeric" value={draft.phaseId} onChange={(event) => setDraft({ ...draft, phaseId: event.target.value })} />
              )}
              {fieldErrors.phaseId && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.phaseId}</span>}
            </label>
          </div>
          {draft.issueType === "DEFECT" && (
            <>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.jaehyeonJeolcha}</span>
                <textarea className="field min-h-[92px] text-[12.5px]" value={draft.reproduceSteps} maxLength={4000} onChange={(event) => setDraft({ ...draft, reproduceSteps: event.target.value })} placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.m1MembeoJeonyongPeurojekteuJeopgeun2403O} />
                {fieldErrors.reproduceSteps && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.reproduceSteps}</span>}
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILISSUES_TEXT.hwangyeong}</span>
                <input className="field text-[12.5px]" value={draft.environment} maxLength={500} onChange={(event) => setDraft({ ...draft, environment: event.target.value })} placeholder={PROJECT_PROJECTDETAILISSUES_TEXT.yeChrome131Windows11Sanaemang} />
                {fieldErrors.environment && <span className="mt-1 block text-[11px] text-rose-600">{fieldErrors.environment}</span>}
              </label>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={selected !== null}
        title={selected ? formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1Sangse, { p1: issueTypeLabel(selected.issueType) }) : PROJECT_PROJECTDETAILISSUES_TEXT.isyuSangse}
        onClose={() => setSelectedId(null)}
        width="max-w-2xl"
        footer={
          selected ? (
            <>
              <button type="button" className="btn-outline" onClick={() => setSelectedId(null)}>{BUTTON_TEXT.close}</button>
              {next && canTransition(selected) && (
                <button type="button" className="btn-primary" disabled={busy} onClick={() => void move(selected)}>
                  {next === "REOPENED" ? BUTTON_TEXT.reopen : formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1RoByeongyeong, { p1: issueStatusLabel(next) })}
                </button>
              )}
            </>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-3 text-[12px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge className={typeClass(selected.issueType)}>{issueTypeLabel(selected.issueType)}</Badge>
              <Badge className={severityClass(selected.severity)}>{issueSeverityLabel(selected.severity)}</Badge>
              <Badge className={statusClass(selected.status)}>{issueStatusLabel(selected.status)}</Badge>
              {selected.reopenCount > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-700">{selected.reopenCount}{PROJECT_PROJECTDETAILISSUES_TEXT.hoe}</Badge>}
            </div>
            <h3 className="text-[15px] font-semibold text-foreground-950">{selected.title}</h3>
            <div className="grid grid-cols-1 gap-y-2 rounded-lg border border-background-200 bg-background-100 px-3.5 py-3 sm:grid-cols-2">
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</span> {nameOf(selected.assigneeUserId)}</p>
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.deungrokja}</span> {nameOf(selected.reporterUserId)}</p>
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</span> {formatDate(selected.dueDate)}</p>
              <p><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}</span> {selected.phaseName ?? PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
              <p className="sm:col-span-2"><span className="text-foreground-500">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}</span> {selected.relatedTaskName ?? PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</p>
            </div>
            {selected.description && <p className="whitespace-pre-wrap text-foreground-700">{selected.description}</p>}
            {(selected.issueType === "DEFECT" || selected.reproduceSteps || selected.environment) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-background-200 px-3.5 py-3">
                  <p className="font-semibold text-foreground-800">{PROJECT_PROJECTDETAILISSUES_TEXT.jaehyeonJeolcha}</p>
                  <p className="mt-1 whitespace-pre-wrap text-foreground-700">{selected.reproduceSteps || PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
                </div>
                <div className="rounded-lg border border-background-200 px-3.5 py-3">
                  <p className="font-semibold text-foreground-800">{PROJECT_PROJECTDETAILISSUES_TEXT.balsaengHwangyeong}</p>
                  <p className="mt-1 whitespace-pre-wrap text-foreground-700">{selected.environment || PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
                </div>
              </div>
            )}
            {selected.knowledgeNoteId !== null && <p>{PROJECT_PROJECTDETAILISSUES_TEXT.kbMunseoBogi} #{selected.knowledgeNoteId}</p>}
            {next === "CLOSED" && canTransition(selected) && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={saveToKnowledgeHub} onChange={(event) => setSaveToKnowledgeHub(event.target.checked)} />
                {BUTTON_TEXT.saveToKb}
              </label>
            )}
            {next && canTransition(selected) && (
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{BUTTON_TEXT.addComment}</span>
                <input className="field text-[12.5px]" value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} />
              </label>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
