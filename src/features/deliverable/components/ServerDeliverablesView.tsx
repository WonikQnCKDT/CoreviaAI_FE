import { useCallback, useEffect, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  addDeliverableVersion,
  cancelDeliverableApproval,
  createDeliverable,
  decideDeliverable,
  fetchDeliverable,
  fetchDeliverables,
  requestDeliverableApproval,
  type DeliverableDetail,
  type DeliverableSummary,
} from "@/features/deliverable/api/deliverableApi";
import { PROJECT_PROJECTDETAILDELIVERABLES_TEXT } from "@/features/project/i18n/literal/projectDetailDeliverables";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);
const numberOrNull = (value: string) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

/** api 모드 산출물 목록. 단계 전환 패널은 이 컴포넌트 밖에 그대로 둔다. */
export default function ServerDeliverablesView({ projectId }: { projectId: number }) {
  const [items, setItems] = useState<DeliverableSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [detail, setDetail] = useState<DeliverableDetail | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [fileId, setFileId] = useState("");
  const [requestApproval, setRequestApproval] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((cursor?: string | null) => {
    const controller = new AbortController();
    fetchDeliverables({ projectId, cursor, signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return;
      if (page.ok === false) {
        setError(failureText(page.failure));
        return;
      }
      setError(null);
      setItems((prev) => (cursor ? [...prev, ...page.data.items] : page.data.items));
      setNextCursor(page.data.nextCursor);
    });
    return () => controller.abort();
  }, [projectId]);

  useEffect(() => load(), [load]);

  const open = async (item: DeliverableSummary) => {
    const result = await fetchDeliverable({ projectId, deliverableId: item.id });
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setDetail(result.data);
  };

  const create = async () => {
    if (!title.trim()) return;
    setBusy(true);
    const result = await createDeliverable({
      projectId,
      title: title.trim(),
      description: description.trim(),
      phaseId: numberOrNull(phaseId),
      fileId: numberOrNull(fileId),
      requestApproval,
    });
    setBusy(false);
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setTitle("");
    setDescription("");
    setFileId("");
    setRequestApproval(false);
    load();
  };

  const addVersion = async () => {
    if (!detail) return;
    setBusy(true);
    const result = await addDeliverableVersion({
      projectId,
      deliverableId: detail.id,
      comment,
      fileId: numberOrNull(fileId),
      requestApproval,
    });
    setBusy(false);
    if (result.ok === false) {
      setError(failureText(result.failure));
      return;
    }
    setDetail(result.data);
    setComment("");
    load();
  };

  const request = async () => {
    if (!detail) return;
    const result = await requestDeliverableApproval({ projectId, deliverableId: detail.id });
    if (result.ok === false) setError(failureText(result.failure));
    else void open(detail);
  };

  const decide = async (decision: "APPROVE" | "REJECT") => {
    if (!detail?.latestRequest) return;
    const result = await decideDeliverable({ projectId, requestId: detail.latestRequest.id, decision, comment });
    if (result.ok === false) setError(failureText(result.failure));
    else void open(detail);
  };

  const cancel = async () => {
    if (!detail?.latestRequest) return;
    const result = await cancelDeliverableApproval({ projectId, requestId: detail.latestRequest.id });
    if (result.ok === false) setError(failureText(result.failure));
    else void open(detail);
  };

  return (
    <div className="space-y-3">
      <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmulGeomsu}</h3>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="card space-y-2 p-3">
        <input className="input w-full" aria-label={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.sanchulmulGeomsu} value={title} onChange={(event) => setTitle(event.target.value)} />
        <input className="input w-full" value={description} onChange={(event) => setDescription(event.target.value)} />
        <input className="input w-full" aria-label={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.dangye} value={phaseId} onChange={(event) => setPhaseId(event.target.value)} />
        <input className="input w-full" value={fileId} onChange={(event) => setFileId(event.target.value)} />
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={requestApproval} onChange={(event) => setRequestApproval(event.target.checked)} />
          {BUTTON_TEXT.approve}
        </label>
        <button type="button" className="btn-primary" disabled={busy || title.trim() === ""} onClick={() => void create()}>{BUTTON_TEXT.register}</button>
      </div>
      {items.length === 0 ? (
        <EmptyState icon="ri-file-list-3-line" title={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.jechuldoenBeojeoniEopsseupnida} />
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className="card w-full p-3 text-left" onClick={() => void open(item)}>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-foreground-600">v{item.latestVersionNo} · {item.latestRequestStatus ?? BUTTON_TEXT.cancel}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && <button type="button" className="btn-outline" onClick={() => load(nextCursor)}>{BUTTON_TEXT.add}</button>}
      {detail && (
        <section className="card space-y-2 p-3">
          <p className="text-sm font-medium">{detail.title}</p>
          <ul className="text-xs">
            {(detail.versions ?? []).map((version) => (
              <li key={version.id}>v{version.versionNo} {version.comment}</li>
            ))}
          </ul>
          <input className="input w-full" aria-label={PROJECT_PROJECTDETAILDELIVERABLES_TEXT.geomsuUigyeon} value={comment} onChange={(event) => setComment(event.target.value)} />
          <div className="flex flex-wrap gap-1">
            <button type="button" className="btn-outline" disabled={busy} onClick={() => void addVersion()}>{PROJECT_PROJECTDETAILDELIVERABLES_TEXT.saeBeojeonJechul}</button>
            <button type="button" className="btn-outline" onClick={() => void request()}>{BUTTON_TEXT.approve}</button>
            {detail.latestRequest?.status === "PENDING" && (
              <>
                <button type="button" className="btn-primary" onClick={() => void decide("APPROVE")}>{BUTTON_TEXT.approve}</button>
                <button type="button" className="btn-outline" onClick={() => void decide("REJECT")}>{BUTTON_TEXT.returnForRevision}</button>
                <button type="button" className="btn-ghost" onClick={() => void cancel()}>{BUTTON_TEXT.cancel}</button>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
