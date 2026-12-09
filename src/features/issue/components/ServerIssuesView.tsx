import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  createIssue,
  fetchIssues,
  ISSUE_SEVERITY_CODES,
  ISSUE_TYPE_CODES,
  nextIssueStatusCode,
  transitionIssue,
  type IssueInput,
  type IssueSeverityCode,
  type IssueTypeCode,
  type ServerIssue,
} from "@/features/issue/api/issueApi";
import { fetchAllProjectMembers, type ServerProjectMember } from "@/features/project/api/projectApi";
import { PROJECT_PROJECTDETAILISSUES_TEXT } from "@/features/project/i18n/literal/projectDetailIssues";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ISSUE_KIND_LABEL, ISSUE_SEVERITY_LABEL, ISSUE_STATUS_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";

const EMPTY_DRAFT: IssueInput = {
  issueType: "DEFECT",
  severity: "MAJOR",
  title: "",
  description: "",
  reproduceSteps: "",
  environment: "",
  assigneeUserId: null,
  dueDate: null,
  relatedTaskId: null,
  phaseId: null,
};

const issueTypeLabel = (type: string) =>
  type === "DEFECT" ? ISSUE_KIND_LABEL.defect : type === "REQUEST" ? ISSUE_KIND_LABEL.request : type === "GENERAL" ? ISSUE_KIND_LABEL.issue : type;
const issueSeverityLabel = (severity: string) =>
  severity === "CRITICAL" ? ISSUE_SEVERITY_LABEL.critical : severity === "MAJOR" ? ISSUE_SEVERITY_LABEL.high : severity === "MINOR" ? ISSUE_SEVERITY_LABEL.medium : severity === "TRIVIAL" ? ISSUE_SEVERITY_LABEL.low : severity;
const issueStatusLabel = (status: string) =>
  status === "REGISTERED" ? ISSUE_STATUS_LABEL.registered : status === "CONFIRMED" ? ISSUE_STATUS_LABEL.confirmed : status === "RESOLVING" ? ISSUE_STATUS_LABEL.fixing : status === "VERIFYING" ? ISSUE_STATUS_LABEL.verifying : status === "CLOSED" ? ISSUE_STATUS_LABEL.closed : status === "REOPENED" ? BUTTON_TEXT.reopen : status;
const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);

/** api 모드 이슈 목록·등록·상태 전이. 데모 저장소는 쓰지 않는다. */
export default function ServerIssuesView({ projectId }: { projectId: number }) {
  const [items, setItems] = useState<ServerIssue[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [members, setMembers] = useState<ServerProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<IssueInput>(EMPTY_DRAFT);
  const [selected, setSelected] = useState<ServerIssue | null>(null);
  const [saveToKnowledgeHub, setSaveToKnowledgeHub] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback((cursor?: string | null) => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      fetchIssues({ projectId, cursor, signal: controller.signal }),
      cursor ? Promise.resolve(null) : fetchAllProjectMembers({ projectId, signal: controller.signal }),
    ]).then(([page, memberPage]) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (page.ok === false) {
        setError(failureText(page.failure));
        return;
      }
      setError(null);
      setItems((prev) => (cursor ? [...prev, ...page.data.items] : page.data.items));
      setNextCursor(page.data.nextCursor);
      if (memberPage && memberPage.ok === true) setMembers(memberPage.data);
    });
    return () => controller.abort();
  }, [projectId]);

  useEffect(() => load(), [load]);

  const nameOf = (userId: number | null) =>
    members.find((member) => member.userId === userId)?.name ?? PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong;

  const submit = async () => {
    if (!draft.title.trim()) {
      setError(PROJECT_PROJECTDETAILISSUES_TEXT.jemokeulIpryeokhaeJuseyo);
      return;
    }
    if (draft.issueType === "DEFECT" && (!draft.reproduceSteps.trim() || !draft.environment.trim())) {
      setError(PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhameunJaehyeonJeolchareulPilsuroIpr);
      return;
    }
    setBusy(true);
    const result = await createIssue({ projectId, input: draft });
    setBusy(false);
    if (result.ok === false || result.data === null) {
      if (result.ok === false) setError(failureText(result.failure));
      return;
    }
    setItems((prev) => [result.data, ...prev.filter((item) => item.id !== result.data.id)]);
    setFormOpen(false);
    setDraft(EMPTY_DRAFT);
    setNotice(PROJECT_PROJECTDETAILISSUES_TEXT.isyugaDeungrokdoeeossseupnidaSangseHwamy);
  };

  const move = async (issue: ServerIssue) => {
    const status = nextIssueStatusCode(issue.status);
    if (!status) return;
    setBusy(true);
    const result = await transitionIssue({
      projectId,
      issueId: issue.id,
      input: { status, version: issue.version, comment, saveToKnowledgeHub },
    });
    setBusy(false);
    if (result.ok === false || result.data === null) {
      if (result.ok === false) setError(failureText(result.failure));
      return;
    }
    setItems((prev) => prev.map((item) => (item.id === result.data.id ? result.data : item)));
    setSelected(result.data);
    setComment("");
    setSaveToKnowledgeHub(false);
    setNotice(formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1SangtaeroByeongyeonghaessseupnida, { p1: issueStatusLabel(result.data.status) }));
  };

  const next = selected ? nextIssueStatusCode(selected.status) : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILISSUES_TEXT.isyuGyeolhamDeungrok}</h3>
        <button type="button" className="btn-primary" onClick={() => setFormOpen(true)}>{PROJECT_PROJECTDETAILISSUES_TEXT.deungrok}</button>
      </div>
      {notice && <p className="text-xs text-foreground-700">{notice}</p>}
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      {!loading && items.length === 0 ? (
        <EmptyState icon="ri-bug-line" title={PROJECT_PROJECTDETAILISSUES_TEXT.deungrokdoenIsyugaEopsseupnida} description={PROJECT_PROJECTDETAILISSUES_TEXT.gyeolhamIlbanIsyuYocheongeulDeungrokhamy} />
      ) : (
        <section className="card overflow-hidden">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}</th>
                <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}</th>
                <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.sangtae}</th>
                <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}</th>
                <th className="th">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((issue) => (
                <tr key={issue.id} className="cursor-pointer border-b border-background-200 last:border-0" onClick={() => setSelected(issue)}>
                  <td className="td text-xs">{issueTypeLabel(issue.issueType)}</td>
                  <td className="td text-sm">{issue.title}</td>
                  <td className="td text-xs">{issueStatusLabel(issue.status)}{issue.reopenCount > 0 ? ` ${issue.reopenCount}` : ""}</td>
                  <td className="td text-xs">{nameOf(issue.assigneeUserId)}</td>
                  <td className="td text-xs">{issue.dueDate ?? PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {nextCursor && (
            <div className="border-t border-background-200 px-4 py-3 text-center">
              <button type="button" className="btn-outline" onClick={() => load(nextCursor)}>{BUTTON_TEXT.add}</button>
            </div>
          )}
        </section>
      )}

      <Modal
        open={formOpen}
        title={PROJECT_PROJECTDETAILISSUES_TEXT.isyuGyeolhamDeungrok}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setFormOpen(false)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void submit()}>{BUTTON_TEXT.register}</button>
          </>
        }
      >
        <div className="space-y-2 text-sm">
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong}
            <select className="input mt-1 w-full" value={draft.issueType} onChange={(event) => setDraft({ ...draft, issueType: event.target.value as IssueTypeCode })}>
              {ISSUE_TYPE_CODES.map((type) => <option key={type} value={type}>{issueTypeLabel(type)}</option>)}
            </select>
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.simgakdo}
            <select className="input mt-1 w-full" value={draft.severity} onChange={(event) => setDraft({ ...draft, severity: event.target.value as IssueSeverityCode })}>
              {ISSUE_SEVERITY_CODES.map((severity) => <option key={severity} value={severity}>{issueSeverityLabel(severity)}</option>)}
            </select>
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.jemok}
            <input className="input mt-1 w-full" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}
            <select className="input mt-1 w-full" value={draft.assigneeUserId ?? ""} onChange={(event) => setDraft({ ...draft, assigneeUserId: event.target.value === "" ? null : Number(event.target.value) })}>
              <option value="">{PROJECT_PROJECTDETAILISSUES_TEXT.mijijeong}</option>
              {members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
            </select>
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan}
            <input className="input mt-1 w-full" type="date" value={draft.dueDate ?? ""} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value || null })} />
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}
            <input className="input mt-1 w-full" value={draft.relatedTaskId ?? ""} onChange={(event) => setDraft({ ...draft, relatedTaskId: event.target.value === "" ? null : Number(event.target.value) })} />
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}
            <input className="input mt-1 w-full" value={draft.phaseId ?? ""} onChange={(event) => setDraft({ ...draft, phaseId: event.target.value === "" ? null : Number(event.target.value) })} />
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.jaehyeonJeolcha}
            <textarea className="input mt-1 w-full" value={draft.reproduceSteps} onChange={(event) => setDraft({ ...draft, reproduceSteps: event.target.value })} />
          </label>
          <label className="block">{PROJECT_PROJECTDETAILISSUES_TEXT.hwangyeong}
            <input className="input mt-1 w-full" value={draft.environment} onChange={(event) => setDraft({ ...draft, environment: event.target.value })} />
          </label>
        </div>
      </Modal>

      <Modal
        open={selected !== null}
        title={selected ? selected.title : PROJECT_PROJECTDETAILISSUES_TEXT.isyuSangse}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="btn-outline" onClick={() => setSelected(null)}>{BUTTON_TEXT.close}</button>
              {next && (
                <button type="button" className="btn-primary" disabled={busy} onClick={() => void move(selected)}>
                  {formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.p1RoByeongyeong, { p1: issueStatusLabel(next) })}
                </button>
              )}
            </>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-2 text-sm">
            <p>{issueTypeLabel(selected.issueType)} · {issueSeverityLabel(selected.severity)} · {issueStatusLabel(selected.status)}</p>
            <p>{PROJECT_PROJECTDETAILISSUES_TEXT.damdangja}: {nameOf(selected.assigneeUserId)}</p>
            <p>{PROJECT_PROJECTDETAILISSUES_TEXT.gwanryeonJakeop}: {selected.relatedTaskName ?? PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum}</p>
            <p>{PROJECT_PROJECTDETAILISSUES_TEXT.dangye}: {selected.phaseName ?? PROJECT_PROJECTDETAILISSUES_TEXT.miipryeok}</p>
            <p>{formatLabel(PROJECT_PROJECTDETAILISSUES_TEXT.jaeopeunP1Hoe, { p1: String(selected.reopenCount) })}</p>
            {selected.reproduceSteps && <p className="whitespace-pre-wrap">{selected.reproduceSteps}</p>}
            {selected.environment && <p>{selected.environment}</p>}
            {next === "CLOSED" && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={saveToKnowledgeHub} onChange={(event) => setSaveToKnowledgeHub(event.target.checked)} />
                {PROJECT_PROJECTDETAILISSUES_TEXT.jonggyeoldoenIsyureulJisikHeobeueJeojang}
              </label>
            )}
            <input className="input w-full" value={comment} onChange={(event) => setComment(event.target.value)} />
          </div>
        )}
      </Modal>
    </div>
  );
}
