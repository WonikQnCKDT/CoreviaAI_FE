import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import { fetchAllProjectMembers, type ServerProjectMember } from "@/features/project/api/projectApi";
import { MISSING_REASON_LABEL, MISSING_TARGET_LABEL, PROJECT_PROJECTDETAILMISSING_TEXT } from "@/features/project/i18n/literal/projectDetailMissing";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import {
  acceptTaskElaboration,
  buildElaborationAcceptBody,
  fetchMissingTasks,
  missingTargetPath,
  rejectTaskElaboration,
  requestTaskElaboration,
  type ElaborationAcceptBody,
  type MissingFinding,
  type TaskElaboration,
} from "@/features/task/api/missingTaskApi";
import { TASK_TASKDETAILPANEL_TEXT } from "@/features/task/i18n/literal/taskDetailPanel";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { HUB_TEXT } from "@/features/knowledge/i18n/serverHub";
import { formatLabel } from "@/shared/i18n/store";
import type { ApiFailure } from "@/shared/api/client";
import { formatDate } from "@/utils/date";

type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; items: MissingFinding[]; nextCursor: string | null; hasNext: boolean };

interface OpenDraft {
  taskId: number;
  draft: TaskElaboration;
  description: string;
  completionCriteria: string;
  acceptDescription: boolean;
  acceptCompletion: boolean;
  busy: "accept" | "reject" | null;
  error: string | null;
}

const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message ? failure.message : commonFailureMessage(failure));

const proposedDescription = (draft: TaskElaboration) =>
  [draft.goal, draft.deliverable].map((part) => part.trim()).filter((part) => part.length > 0).join("\n");

/**
 * api 모드 누락 의심 목록(FR-TSK-11). 초안은 보여 준 뒤에만, 사용자가 칸을 고르고 버튼을 눌러야 반영된다.
 * 대화형 재생성 버튼은 두지 않는다. 거절한 칸은 요청 본문에 넣지 않는다.
 */
export default function ServerMissingTasksView({ projectId, routeProjectId }: { projectId: number; routeProjectId: string }) {
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [members, setMembers] = useState<ServerProjectMember[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [openingTaskId, setOpeningTaskId] = useState<number | null>(null);
  const [openDraft, setOpenDraft] = useState<OpenDraft | null>(null);

  const load = useCallback(() => {
    const controller = new AbortController();
    setLoadingMore(false);
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([
      fetchMissingTasks({ projectId, signal: controller.signal }),
      fetchAllProjectMembers({ projectId, signal: controller.signal }),
    ]).then(([page, people]) => {
      if (controller.signal.aborted) return;
      if (page.ok === false) setList({ phase: "error", message: failureText(page.failure) });
      else {
        setList({ phase: "ready", ...page.data });
        if (people.ok === true) setMembers(people.data);
      }
    });
    return () => controller.abort();
  }, [projectId]);

  useEffect(() => load(), [load]);

  const loadMore = async () => {
    if (list.phase !== "ready" || !list.hasNext || !list.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const result = await fetchMissingTasks({ projectId, cursor: list.nextCursor });
    setLoadingMore(false);
    if (result.ok === false) {
      setNotice(failureText(result.failure));
      return;
    }
    setList((prev) => {
      if (prev.phase !== "ready") return prev;
      const known = new Set(prev.items.map((item) => item.id));
      return {
        ...prev,
        items: [...prev.items, ...result.data.items.filter((item) => !known.has(item.id))],
        nextCursor: result.data.nextCursor,
        hasNext: result.data.hasNext,
      };
    });
  };

  const openElaboration = async (finding: MissingFinding) => {
    if (finding.targetType !== "TASK" || openingTaskId !== null || openDraft?.busy) return;
    setNotice(null);
    setOpeningTaskId(finding.targetId);
    const result = await requestTaskElaboration({ projectId, taskId: finding.targetId });
    setOpeningTaskId(null);
    if (result.ok === false) {
      setNotice(failureText(result.failure));
      return;
    }
    setOpenDraft({
      taskId: finding.targetId,
      draft: result.data,
      description: proposedDescription(result.data),
      completionCriteria: result.data.completionConditions,
      acceptDescription: false,
      acceptCompletion: false,
      busy: null,
      error: null,
    });
  };

  const acceptBodyOf = (draft: OpenDraft): ElaborationAcceptBody =>
    buildElaborationAcceptBody({
      description: draft.acceptDescription ? draft.description : null,
      completionCriteria: draft.acceptCompletion ? draft.completionCriteria : null,
    });

  const acceptDraft = async () => {
    if (!openDraft || openDraft.busy || openDraft.draft.status !== "DRAFT") return;
    const body = acceptBodyOf(openDraft);
    if (body.description === undefined && body.completionCriteria === undefined) return;
    setOpenDraft({ ...openDraft, busy: "accept", error: null });
    const result = await acceptTaskElaboration({
      projectId,
      taskId: openDraft.taskId,
      draftId: openDraft.draft.id,
      description: body.description ?? null,
      completionCriteria: body.completionCriteria ?? null,
    });
    if (result.ok === false) {
      setOpenDraft((prev) => (prev ? { ...prev, busy: null, error: failureText(result.failure) } : prev));
      return;
    }
    setOpenDraft(null);
  };

  const rejectDraft = async () => {
    if (!openDraft || openDraft.busy) return;
    setOpenDraft({ ...openDraft, busy: "reject", error: null });
    const result = await rejectTaskElaboration({ projectId, taskId: openDraft.taskId, draftId: openDraft.draft.id });
    if (result.ok === false) {
      setOpenDraft((prev) => (prev ? { ...prev, busy: null, error: failureText(result.failure) } : prev));
      return;
    }
    setOpenDraft(null);
  };

  if (list.phase === "loading") {
    return (
      <p role="status" className="py-10 text-center text-[13px] text-foreground-500">
        {HUB_TEXT.loading}
      </p>
    );
  }
  if (list.phase === "error") {
    return (
      <EmptyState
        tone="danger"
        icon="ri-error-warning-line"
        title={PROJECT_PROJECTDETAILMISSING_TEXT.nurakUisimEopmu}
        description={list.message || HUB_TEXT.failed}
        action={
          <button type="button" className="btn-outline" onClick={load}>
            {BUTTON_TEXT.retry}
          </button>
        }
      />
    );
  }

  const nameOf = (userId: number | null) => {
    if (userId === null) return PROJECT_PROJECTDETAILMISSING_TEXT.damdangjaMijijeong;
    return members.find((member) => member.userId === userId)?.name ?? String(userId);
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILMISSING_TEXT.nurakUisimEopmu}</h3>
        <p className="mt-0.5 text-[11.5px] text-foreground-500">
          {PROJECT_PROJECTDETAILMISSING_TEXT.pmeunPeurojekteuJeoncheHangmokeulJohoeha}{" "}
          {PROJECT_PROJECTDETAILMISSING_TEXT.membeoneunBoninegeBaejeongdoenHangmokman}
        </p>
      </div>

      {notice && (
        <p role="alert" className="rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-[12px] text-rose-700">
          {notice}
          <button type="button" className="ml-2 underline underline-offset-2" onClick={() => setNotice(null)}>
            {BUTTON_TEXT.close}
          </button>
        </p>
      )}

      {list.items.length === 0 ? (
        <EmptyState
          icon="ri-checkbox-circle-line"
          title={PROJECT_PROJECTDETAILMISSING_TEXT.nurakUisimHangmokiEopsseupnida}
          description={PROJECT_PROJECTDETAILMISSING_TEXT.hyeonjaeGijuneuroHwakindoenNurakUisimEop}
        />
      ) : (
        <section className="card overflow-hidden">
          <ul className="divide-y divide-background-200">
            {list.items.map((finding) => {
              const draftOpen = openDraft?.taskId === finding.targetId && finding.targetType === "TASK";
              const acceptBody = draftOpen && openDraft ? acceptBodyOf(openDraft) : {};
              const canAccept = acceptBody.description !== undefined || acceptBody.completionCriteria !== undefined;
              return (
                <li key={finding.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start gap-2.5">
                    <Link to={missingTargetPath(routeProjectId, finding)} className="min-w-0 flex-1 rounded-md hover:bg-background-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge className="border-background-300 bg-background-100 text-foreground-600">{MISSING_REASON_LABEL[finding.reason]}</Badge>
                        <Badge className="border-background-300 bg-background-100 text-foreground-600">{MISSING_TARGET_LABEL[finding.targetType]}</Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-foreground-600">
                        {formatLabel(PROJECT_PROJECTDETAILMISSING_TEXT.gijunil, {})}
                        {formatDate(finding.detectedOn)}
                      </p>
                      <p className="text-[10.5px] text-foreground-500">{nameOf(finding.assigneeUserId)}</p>
                    </Link>
                    {finding.targetType === "TASK" && !draftOpen && (
                      <button
                        type="button"
                        className="btn-outline py-1.5 text-[11px]"
                        disabled={openingTaskId !== null || openDraft !== null}
                        onClick={() => void openElaboration(finding)}
                      >
                        {openingTaskId === finding.targetId ? HUB_TEXT.loading : BUTTON_TEXT.generateDraft}
                      </button>
                    )}
                  </div>
                  {draftOpen && openDraft && (
                    <div className="mt-3 space-y-2 rounded-lg border border-background-200 bg-background-50 p-3">
                      <p className="text-[11px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILMISSING_TEXT.aiDraft}</p>
                      <DraftField label={PROJECT_PROJECTDETAILMISSING_TEXT.goal} value={openDraft.draft.goal} />
                      <DraftField label={PROJECT_PROJECTDETAILMISSING_TEXT.deliverable} value={openDraft.draft.deliverable} />
                      <DraftField label={PROJECT_PROJECTDETAILMISSING_TEXT.completionConditions} value={openDraft.draft.completionConditions} />
                      <div>
                        <p className="text-[10.5px] font-medium text-foreground-500">{PROJECT_PROJECTDETAILMISSING_TEXT.questions}</p>
                        {openDraft.draft.questions.length === 0 ? (
                          <p className="text-[12px] text-foreground-600">{TASK_TASKDETAILPANEL_TEXT.eopseum}</p>
                        ) : (
                          <ul className="list-disc pl-4 text-[12px] text-foreground-800">
                            {openDraft.draft.questions.map((question) => (
                              <li key={question}>{question}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {openDraft.draft.status === "DRAFT" && (
                        <>
                          <AcceptField
                            label={TASK_TASKDETAILPANEL_TEXT.seolmyeong}
                            checked={openDraft.acceptDescription}
                            value={openDraft.description}
                            disabled={openDraft.busy !== null}
                            onChecked={(acceptDescription) => setOpenDraft({ ...openDraft, acceptDescription })}
                            onValue={(description) => setOpenDraft({ ...openDraft, description })}
                          />
                          <AcceptField
                            label={TASK_TASKDETAILPANEL_TEXT.wanryoJogeon}
                            checked={openDraft.acceptCompletion}
                            value={openDraft.completionCriteria}
                            disabled={openDraft.busy !== null}
                            onChecked={(acceptCompletion) => setOpenDraft({ ...openDraft, acceptCompletion })}
                            onValue={(completionCriteria) => setOpenDraft({ ...openDraft, completionCriteria })}
                          />
                          {openDraft.error && (
                            <p role="alert" className="text-[12px] text-rose-700">
                              {openDraft.error}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            <button type="button" className="btn-primary py-1.5 text-[11px]" disabled={!canAccept || openDraft.busy !== null} onClick={() => void acceptDraft()}>
                              {BUTTON_TEXT.applyDraft}
                            </button>
                            <button type="button" className="btn-outline py-1.5 text-[11px]" disabled={openDraft.busy !== null} onClick={() => void rejectDraft()}>
                              {BUTTON_TEXT.reject}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {list.hasNext && list.nextCursor && (
            <button type="button" className="btn-ghost w-full py-2 text-[12px]" disabled={loadingMore} onClick={() => void loadMore()}>
              {loadingMore ? PROJECT_SETTINGS_HISTORY_TEXT.loadingMore : PROJECT_SETTINGS_HISTORY_TEXT.loadMore}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function DraftField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10.5px] font-medium text-foreground-500">{label}</p>
      <p className="whitespace-pre-wrap text-[12px] text-foreground-800">{value || TASK_TASKDETAILPANEL_TEXT.eopseum}</p>
    </div>
  );
}

function AcceptField({
  label,
  checked,
  value,
  disabled,
  onChecked,
  onValue,
}: {
  label: string;
  checked: boolean;
  value: string;
  disabled: boolean;
  onChecked: (checked: boolean) => void;
  onValue: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center gap-1.5 text-[12px] text-foreground-800">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChecked(event.target.checked)} />
        {label}
      </span>
      <textarea
        className="input min-h-16 w-full text-[12px]"
        maxLength={2000}
        value={value}
        disabled={disabled || !checked}
        onChange={(event) => onValue(event.target.value)}
      />
    </label>
  );
}
