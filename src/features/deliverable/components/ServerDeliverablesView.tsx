import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/features/auth/authContext";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import {
  cancelDeliverableApproval,
  createDeliverable,
  createDeliverableVersion,
  decideDeliverableApproval,
  fetchDeliverable,
  fetchDeliverables,
  requestDeliverableApproval,
  type DeliverableDecision,
  type DeliverableDetail,
  type DeliverableRequestStatus,
  type DeliverableSummary,
  type DeliverableVersion,
} from "@/features/deliverable/api/deliverableApi";
import { uploadProjectFile } from "@/features/file/api/projectFileApi";
import { fileFailureMessage, uploadBlockReason } from "@/features/file/utils/projectFileRules";
import { DELIVERABLE_STATUS_CLASS, DELIVERABLE_STATUS_LABEL } from "@/features/gate/utils/deliverable";
import { kstDateOf } from "@/features/mywork/utils/scheduleRules";
import { fetchProjectPhases, type ServerProjectPhase } from "@/features/project/api/projectApi";
import { PROJECT_FEATURE_LABEL, PROJECT_FEATURE_OFF_TEXT } from "@/features/project/i18n/ko";
import { PROJECT_PROJECTDETAILDELIVERABLES_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailDeliverables";
import type { ApiFailure } from "@/shared/api/client";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { COMMON_UI_TEXT } from "@/shared/i18n/catalog/common";
import { formatLabel } from "@/shared/i18n/store";
import { useRequestKey } from "@/hooks/useRequestKey";

type ListState =
  | { phase: "loading" }
  | { phase: "forbidden" }
  | { phase: "unavailable" }
  | { phase: "error"; message: string }
  | { phase: "ready"; items: DeliverableSummary[]; nextCursor: string | null };

type Notice = { error: boolean; message: string } | null;
type ReviewChoice = "approved" | "rejected";
type Dialog =
  | { kind: "create" }
  | { kind: "version"; id: number; title: string; versionNo: number | null }
  | { kind: "review"; id: number; title: string; requestId: number };

const failureText = (failure: ApiFailure) => (failure.kind === "http" && failure.message ? failure.message : commonFailureMessage(failure));

const dateText = (value: string) => (value && !Number.isNaN(Date.parse(value)) ? kstDateOf(value) : "");

const statusView = (status: DeliverableRequestStatus | null): { label: string; className: string } => {
  if (status === "PENDING") return { label: DELIVERABLE_STATUS_LABEL.submitted, className: DELIVERABLE_STATUS_CLASS.submitted };
  if (status === "APPROVED") return { label: DELIVERABLE_STATUS_LABEL.approved, className: DELIVERABLE_STATUS_CLASS.approved };
  if (status === "REJECTED") return { label: DELIVERABLE_STATUS_LABEL.rejected, className: DELIVERABLE_STATUS_CLASS.rejected };
  if (status === "CANCELLED") return { label: BUTTON_TEXT.cancel, className: DELIVERABLE_STATUS_CLASS.pending };
  return { label: DELIVERABLE_STATUS_LABEL.pending, className: DELIVERABLE_STATUS_CLASS.pending };
};

const byVersionDesc = (versions: DeliverableVersion[]) => [...versions].sort((a, b) => (b.versionNo ?? -1) - (a.versionNo ?? -1));

const canAskApproval = (status: DeliverableRequestStatus | null, versionNo: number | null) =>
  (versionNo ?? 0) > 0 && (status === null || status === "REJECTED" || status === "CANCELLED");

/**
 * api 모드 산출물 목록. 단계 전환은 이 화면에서 막지 않고, 위의 ProjectPhaseGatePanel이 그대로 담당한다.
 * 등록·버전·승인 요청은 서버가 성공한 뒤에만 목록을 다시 받는다.
 */
export default function ServerDeliverablesView({
  projectId,
  canSubmit,
  canReview,
}: {
  projectId: number;
  canSubmit: boolean;
  canReview: boolean;
}) {
  const versionKey = useRequestKey();
  const { account } = useAuth();
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [phases, setPhases] = useState<ServerProjectPhase[]>([]);
  const [phaseError, setPhaseError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DeliverableDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [comment, setComment] = useState("");
  const [phaseId, setPhaseId] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<number | null>(null);
  const [requestApproval, setRequestApproval] = useState(true);
  const [reviewChoice, setReviewChoice] = useState<ReviewChoice>("approved");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const listController = useRef<AbortController | null>(null);
  const detailToken = useRef(0);
  const mounted = useRef(true);

  const applyPage = useCallback((items: DeliverableSummary[], nextCursor: string | null, append: boolean) => {
    setList((prev) => {
      if (append && prev.phase === "ready") {
        const known = new Set(prev.items.map((item) => item.id));
        return { phase: "ready", items: [...prev.items, ...items.filter((item) => !known.has(item.id))], nextCursor };
      }
      return { phase: "ready", items, nextCursor };
    });
  }, []);

  const load = useCallback(() => {
    listController.current?.abort();
    const controller = new AbortController();
    listController.current = controller;
    const { signal } = controller;
    setLoadingMore(false);
    setList((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    Promise.all([fetchDeliverables({ projectId, signal }), fetchProjectPhases({ projectId, signal })]).then(([page, phasePage]) => {
      if (signal.aborted || !mounted.current) return;
      if (phasePage.ok === true) {
        setPhases(phasePage.data);
        setPhaseError("");
      } else setPhaseError(failureText(phasePage.failure));
      if (page.ok === false) {
        const status = page.failure.kind === "http" ? page.failure.status : null;
        if (status === 403) setList({ phase: "forbidden" });
        else if (status === 404) setList({ phase: "unavailable" });
        else setList({ phase: "error", message: failureText(page.failure) });
        return;
      }
      applyPage(page.data.items, page.data.nextCursor, false);
    });
  }, [applyPage, projectId]);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => {
      mounted.current = false;
      listController.current?.abort();
      detailToken.current += 1;
    };
  }, [load]);

  const loadDetail = async (id: number) => {
    const token = ++detailToken.current;
    setOpenId(id);
    setDetailLoading(true);
    setDetailError("");
    const result = await fetchDeliverable({ projectId, deliverableId: id });
    if (!mounted.current || detailToken.current !== token) return null;
    setDetailLoading(false);
    if (result.ok === false) {
      setDetail(null);
      setDetailError(failureText(result.failure));
      return null;
    }
    if (result.data === null) {
      setDetail(null);
      setDetailError(AUTH_TEXT.unknown);
      return null;
    }
    setDetail(result.data);
    return result.data;
  };

  const toggleDetail = (id: number) => {
    if (openId === id) {
      detailToken.current += 1;
      setOpenId(null);
      setDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }
    void loadDetail(id);
  };

  const loadMore = async () => {
    const signal = listController.current?.signal;
    if (list.phase !== "ready" || !list.nextCursor || loadingMore || !signal) return;
    setLoadingMore(true);
    const result = await fetchDeliverables({ projectId, cursor: list.nextCursor, signal });
    if (signal.aborted || !mounted.current) return;
    setLoadingMore(false);
    if (result.ok === false) {
      setNotice({ error: true, message: failureText(result.failure) });
      return;
    }
    applyPage(result.data.items, result.data.nextCursor, true);
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setComment("");
    setPhaseId(0);
    setFile(null);
    setUploadedFileId(null);
    setRequestApproval(true);
    setReviewChoice("approved");
    setFormError("");
  };

  const openCreate = () => {
    resetForm();
    setDialog({ kind: "create" });
  };

  const openVersion = (item: DeliverableSummary) => {
    resetForm();
    setDialog({ kind: "version", id: item.id, title: item.title, versionNo: item.latestVersionNo });
  };

  const openReview = (item: DeliverableSummary, requestId: number) => {
    resetForm();
    setDialog({ kind: "review", id: item.id, title: item.title, requestId });
  };

  const pickFile = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.target.files?.[0] ?? null);
    setUploadedFileId(null);
    event.target.value = "";
  };

  const ensureFileId = async (): Promise<number | null> => {
    if (uploadedFileId !== null) return uploadedFileId;
    if (!file) {
      setFormError(TEXT.paileulSeontaekhamyeonPailmyeongiGirokdo);
      return null;
    }
    const blocked = uploadBlockReason(file);
    if (blocked) {
      setFormError(blocked);
      return null;
    }
    const uploaded = await uploadProjectFile({ projectId, file });
    if (!mounted.current) return null;
    if (uploaded.ok === false) {
      setFormError(fileFailureMessage(uploaded.failure));
      return null;
    }
    setUploadedFileId(uploaded.data.id);
    return uploaded.data.id;
  };

  const afterWrite = async (ok: boolean, failure?: ApiFailure, success?: string) => {
    if (!mounted.current) return;
    setBusy(false);
    if (!ok) {
      const message = failure ? failureText(failure) : AUTH_TEXT.unknown;
      setFormError(message);
      setNotice({ error: true, message });
      return;
    }
    const refreshId = openId;
    setNotice(success ? { error: false, message: success } : null);
    setDialog(null);
    resetForm();
    load();
    if (refreshId !== null) await loadDetail(refreshId);
  };

  const submitCreate = async () => {
    if (!canSubmit || busy || !title.trim() || phaseId <= 0) return;
    setBusy(true);
    setFormError("");
    const fileId = await ensureFileId();
    if (fileId === null) {
      if (mounted.current) setBusy(false);
      return;
    }
    const result = await createDeliverable({
      projectId,
      input: { title, description, phaseId, fileId, requestApproval },
    });
    await afterWrite(result.ok === true, result.ok === false ? result.failure : undefined);
  };

  const submitVersion = async () => {
    if (!canSubmit || busy || dialog?.kind !== "version") return;
    const deliverableId = dialog.id;
    setBusy(true);
    setFormError("");
    const fileId = await ensureFileId();
    if (fileId === null) {
      if (mounted.current) setBusy(false);
      return;
    }
    const input = { comment, fileId, requestApproval };
    const result = await createDeliverableVersion({
      projectId,
      deliverableId,
      input,
      requestId: versionKey.keyFor(JSON.stringify({ deliverableId, ...input })),
    });
    if (result.ok === true) versionKey.done();
    await afterWrite(result.ok === true, result.ok === false ? result.failure : undefined);
  };

  const submitApprovalRequest = async (id: number) => {
    if (!canSubmit || busy) return;
    setBusy(true);
    const result = await requestDeliverableApproval({ projectId, deliverableId: id });
    await afterWrite(result.ok === true, result.ok === false ? result.failure : undefined);
  };

  const submitReview = async () => {
    if (!canReview || busy || dialog?.kind !== "review") return;
    if (!comment.trim()) {
      setFormError(TEXT.geomsuUigyeoneunPilsuipnida);
      return;
    }
    const requestId = dialog.requestId;
    setBusy(true);
    setFormError("");
    const decision: DeliverableDecision = reviewChoice === "approved" ? "APPROVE" : "REJECT";
    const result = await decideDeliverableApproval({ projectId, requestId, decision, comment });
    const success = reviewChoice === "approved" ? TEXT.sanchulmuleulSeunginhaessseupnida : TEXT.sanchulmuleulBanryeohaessseupnidaSayugaG;
    await afterWrite(result.ok === true, result.ok === false ? result.failure : undefined, success);
  };

  const submitCancel = async (requestId: number) => {
    if (!canSubmit || busy) return;
    setBusy(true);
    const result = await cancelDeliverableApproval({ projectId, requestId });
    await afterWrite(result.ok === true, result.ok === false ? result.failure : undefined);
  };

  const viewerId = account?.userId ?? null;
  const phaseName = (id: number | null) => phases.find((phase) => phase.id === id)?.name ?? "";

  if (list.phase === "loading") {
    return (
      <section aria-busy="true" aria-label={TEXT.sanchulmulGeomsu} className="card px-4 py-8">
        <h3 className="text-[14px] font-semibold text-foreground-950">{TEXT.sanchulmulGeomsu}</h3>
      </section>
    );
  }
  if (list.phase === "forbidden") {
    return <EmptyState icon="ri-lock-line" title={COMMON_UI_TEXT.noAccessTitle} description={COMMON_UI_TEXT.noAccessDescription} />;
  }
  if (list.phase === "unavailable") {
    return (
      <EmptyState
        icon="ri-file-list-3-line"
        title={PROJECT_FEATURE_OFF_TEXT.title}
        description={formatLabel(PROJECT_FEATURE_OFF_TEXT.description, { feature: PROJECT_FEATURE_LABEL.deliverable })}
      />
    );
  }
  if (list.phase === "error") {
    return (
      <div className="card">
        <EmptyState
          tone="danger"
          icon="ri-error-warning-line"
          title={TEXT.sanchulmulGeomsu}
          description={list.message}
          action={
            <button type="button" className="btn-outline" onClick={load}>
              {BUTTON_TEXT.retry}
            </button>
          }
        />
      </div>
    );
  }

  const { items, nextCursor } = list;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-semibold text-foreground-950">{TEXT.sanchulmulGeomsu}</h3>
        {canSubmit && (
          <button type="button" className="btn-primary ml-auto py-1.5" onClick={openCreate}>
            <i className="ri-add-line" /> {BUTTON_TEXT.register}
          </button>
        )}
      </div>

      {notice && (
        <div
          role={notice.error ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] ${notice.error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-primary-200 bg-primary-50 text-primary-800"}`}
        >
          <span className="flex-1">{notice.message}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer opacity-60" aria-label={BUTTON_TEXT.closeNotice}>
            <i className="ri-close-line" />
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card">
          <EmptyState icon="ri-file-list-3-line" title={TEXT.sanchulmulGeomsu} description={TEXT.sanchulmulMokrokiJeonguidoemyeonGeomsuHe} />
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const status = statusView(item.latestRequestStatus);
            const opened = openId === item.id;
            const shown = opened && detail?.id === item.id ? detail : null;
            const requestId = shown?.approval?.requestId ?? null;
            const requestedBy = shown?.approval?.requestedBy ?? null;
            const ownRequest = viewerId !== null && requestedBy === viewerId;
            const versions = shown ? byVersionDesc(shown.versions) : [];
            const updated = dateText(item.updatedAt);
            return (
              <article key={item.id} className="card px-4 py-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-foreground-950">{item.title}</span>
                      <Badge className={status.className}>{status.label}</Badge>
                      <Badge className="border-background-300 bg-background-50 text-foreground-600">
                        {TEXT.hyeonjae}
                        {item.latestVersionNo ?? "-"}
                      </Badge>
                      {phaseName(item.phaseId) && <span className="text-[11px] text-foreground-500">{phaseName(item.phaseId)}</span>}
                    </div>
                    {item.description && <p className="mt-1 text-[12px] leading-5 text-foreground-700">{item.description}</p>}
                    {updated && <p className="mt-1 text-[11px] text-foreground-500">{updated}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canSubmit && (
                      <button type="button" className="btn-outline py-1.5" onClick={() => openVersion(item)}>
                        <i className="ri-upload-2-line" /> {BUTTON_TEXT.submitNewVersion}
                      </button>
                    )}
                    {canSubmit && canAskApproval(item.latestRequestStatus, item.latestVersionNo) && (
                      <button type="button" className="btn-primary py-1.5" disabled={busy} onClick={() => void submitApprovalRequest(item.id)}>
                        {BUTTON_TEXT.submit}
                      </button>
                    )}
                    <button type="button" className="btn-ghost py-1.5" onClick={() => toggleDetail(item.id)}>
                      <i className={opened ? "ri-arrow-up-s-line" : "ri-history-line"} /> {BUTTON_TEXT.history}
                    </button>
                  </div>
                </div>

                {opened && (
                  <div className="mt-2.5 rounded-lg border border-background-200 bg-background-100 px-3 py-2">
                    <p className="mb-1.5 text-[10.5px] font-semibold text-foreground-600">{TEXT.beojeonIryeokChoesinBeojeonIryeokYuji}</p>
                    {detailLoading && <p className="text-[11px] text-foreground-500" aria-busy="true">{BUTTON_TEXT.history}</p>}
                    {detailError && <p className="text-[11px] text-rose-600">{detailError}</p>}
                    {shown && versions.length === 0 && <p className="text-[11px] text-foreground-500">{TEXT.jechuldoenBeojeoniEopsseupnida}</p>}
                    {shown && versions.length > 0 && (
                      <ul className="space-y-1.5">
                        {versions.map((version, index) => (
                          <li key={`${version.versionNo ?? "v"}-${version.fileId ?? index}`} className="flex flex-wrap items-center gap-2 text-[11px]">
                            <Badge className="border-background-300 bg-background-50 text-foreground-700">{version.versionNo ?? "-"}</Badge>
                            {version.fileId !== null && <span className="text-foreground-800">{version.fileId}</span>}
                            {(version.createdByName || version.createdBy !== null) && (
                              <span className="text-foreground-500">{version.createdByName || version.createdBy}</span>
                            )}
                            {version.comment && <span className="text-foreground-500">· {version.comment}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {shown?.approval && (shown.approval.comment || shown.approval.status) && (
                      <p className="mt-1.5 rounded-md border border-background-200 bg-background-50 px-2.5 py-1.5 text-[11px] leading-4 text-foreground-700">
                        <span className="font-semibold text-foreground-800">{TEXT.geomsuUigyeon}</span>
                        {shown.approval.status && <span> · {statusView(shown.approval.status).label}</span>}
                        {shown.approval.comment && <span> · {shown.approval.comment}</span>}
                      </p>
                    )}
                    {shown && item.latestRequestStatus === "PENDING" && requestId !== null && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {canReview && !ownRequest && (
                          <button type="button" className="btn-primary py-1.5" disabled={busy} onClick={() => openReview(item, requestId)}>
                            {BUTTON_TEXT.review}
                          </button>
                        )}
                        {canSubmit && (requestedBy === null || ownRequest) && (
                          <button type="button" className="btn-outline py-1.5" disabled={busy} onClick={() => void submitCancel(requestId)}>
                            {BUTTON_TEXT.cancel}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {nextCursor && (
        <div className="text-center">
          <button type="button" className="btn-outline" onClick={() => void loadMore()} disabled={loadingMore} aria-busy={loadingMore}>
            {BUTTON_TEXT.expand}
          </button>
        </div>
      )}

      <Modal
        open={dialog?.kind === "create"}
        title={TEXT.sanchulmulGeomsu}
        onClose={() => setDialog(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDialog(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy || !title.trim() || phaseId <= 0} onClick={() => void submitCreate()}>
              {BUTTON_TEXT.register}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.sanchulmulGeomsu}</span>
            <input className="field text-[12px]" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.jechulMemo}</span>
            <textarea className="field min-h-[70px] text-[12px]" value={description} maxLength={4000} onChange={(event) => setDescription(event.target.value)} placeholder={TEXT.byeongyeongSahanginaGeomsuYocheongSahang} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.dangye}</span>
            <select className="field text-[12px]" value={phaseId || ""} onChange={(event) => setPhaseId(Number(event.target.value))}>
              <option value="">{TEXT.seontaek}</option>
              {phases.map((phase) => (
                <option key={phase.id} value={phase.id}>{phase.name}</option>
              ))}
            </select>
          </label>
          {phaseError && <p className="text-[11px] text-rose-600">{phaseError}</p>}
          <FileField file={file} onPick={pickFile} />
          <ApprovalCheck checked={requestApproval} onChange={setRequestApproval} />
          {formError && <p className="text-[11px] text-rose-600">{formError}</p>}
        </div>
      </Modal>

      <Modal
        open={dialog?.kind === "version"}
        title={dialog?.kind === "version" ? formatLabel(TEXT.p1SaeBeojeonJechul, { p1: dialog.title }) : TEXT.saeBeojeonJechul}
        description={TEXT.jechulSiJadongeuroDaeumBeojeoniBuyeodoep}
        onClose={() => setDialog(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDialog(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void submitVersion()}>
              <i className="ri-upload-2-line" /> {BUTTON_TEXT.submit}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-md border border-background-200 bg-background-100 px-3 py-2 text-[11px] text-foreground-600">
            {TEXT.hyeonjaeBeojeon}
            <span className="font-semibold text-foreground-900">{dialog?.kind === "version" ? (dialog.versionNo ?? "-") : "-"}</span>
          </div>
          <FileField file={file} onPick={pickFile} />
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.jechulMemo}</span>
            <textarea className="field min-h-[70px] text-[12px]" value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} placeholder={TEXT.byeongyeongSahanginaGeomsuYocheongSahang} />
          </label>
          <ApprovalCheck checked={requestApproval} onChange={setRequestApproval} />
          {formError && <p className="text-[11px] text-rose-600">{formError}</p>}
        </div>
      </Modal>

      <Modal
        open={dialog?.kind === "review"}
        title={dialog?.kind === "review" ? formatLabel(TEXT.p1Geomsu, { p1: dialog.title }) : TEXT.geomsu}
        description={TEXT.seunginTtoneunBanryeowaHamkkeGeomsuUigye}
        onClose={() => setDialog(null)}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDialog(null)}>{BUTTON_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void submitReview()}>{BUTTON_TEXT.saveReview}</button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-1.5">
            {(["approved", "rejected"] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setReviewChoice(choice)}
                className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-[12px] font-medium ${
                  reviewChoice === choice
                    ? choice === "approved"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-background-300 bg-background-50 text-foreground-600"
                }`}
              >
                {choice === "approved" ? BUTTON_TEXT.approve : BUTTON_TEXT.returnForRevision}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.geomsuUigyeon}<span className="text-rose-500">*</span></span>
            <textarea className="field min-h-[90px] text-[12px]" value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} placeholder={TEXT.geomsuGyeolgwawaSayureulIpryeokhaseyo} />
          </label>
          {formError && <p className="text-[11px] text-rose-600">{formError}</p>}
          {account?.name && <p className="rounded-md bg-background-100 px-2.5 py-1.5 text-[10.5px] text-foreground-500">{TEXT.geomsuja2}{account.name}</p>}
        </div>
      </Modal>
    </div>
  );
}

function FileField({ file, onPick }: { file: File | null; onPick: (event: ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TEXT.paileulSeontaekhamyeonPailmyeongiGirokdo}</span>
      <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-background-300 bg-background-100 px-3 py-3 text-[11.5px] text-foreground-600">
        <i className="ri-upload-2-line" /> {file?.name || TEXT.paileulSeontaekhamyeonPailmyeongiGirokdo}
        <input type="file" className="hidden" onChange={onPick} />
      </label>
    </label>
  );
}

function ApprovalCheck({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-[12px] text-foreground-700">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {BUTTON_TEXT.review}
    </label>
  );
}
