import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import { completeProject, fetchProjectDetail, reopenProject } from "@/features/project/api/projectApi";
import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";
import { completionFailureView } from "@/features/project/utils/projectCompletion";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

interface Props {
  /** 서버 프로젝트 번호 */
  projectId: number;
  /** 화면 라우트 id. 남은 업무 안내의 WBS 링크에 쓴다 */
  routeProjectId: string;
  /** complete: 완료 버튼, reopen: 다시 진행 버튼 */
  action: "complete" | "reopen";
  /** 바뀐 뒤(또는 버전 충돌 뒤) 화면 프로젝트를 다시 받는다 */
  onChanged: () => void;
}

type Notice = { tone: "success" | "error"; text: string; wbsLink: boolean } | null;

/**
 * 프로젝트 완료·다시 진행 버튼과 확인 창(SCRUM-133). 개요 안내와 멤버·설정 카드가 같이 쓴다.
 * 화면 프로젝트에는 version이 없어 상세를 먼저 받아 그 version으로 요청한다. 권한·완료 조건의 최종 판정은 서버가 한다.
 */
export default function ProjectCompletionAction({ projectId, routeProjectId, action, onChanged }: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const complete = action === "complete";

  const run = async () => {
    if (busy) return;
    setConfirmOpen(false);
    setNotice(null);
    setBusy(true);
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const detail = await fetchProjectDetail({ projectId, signal });
    const result =
      detail.ok === true ? await (complete ? completeProject : reopenProject)({ projectId, version: detail.data.version, signal }) : detail;
    if (signal.aborted) return;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: complete ? T.completed : T.reopened, wbsLink: false });
      onChanged();
      return;
    }
    if (result.failure.kind === "aborted") return;
    const view = completionFailureView(result.failure);
    setNotice({ tone: "error", text: view.message, wbsLink: view.activeTasks });
    if (view.reload) onChanged();
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        className={complete ? "btn-primary whitespace-nowrap" : "btn-outline whitespace-nowrap"}
        onClick={() => {
          setNotice(null);
          setConfirmOpen(true);
        }}
        disabled={busy}
      >
        <i className={complete ? "ri-flag-line" : "ri-restart-line"} aria-hidden="true" /> {complete ? T.completeButton : T.reopenButton}
      </button>
      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={`rounded-md px-2.5 py-2 text-[11px] leading-4 ${notice.tone === "error" ? "border border-rose-200 bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}
        >
          {notice.text}{" "}
          {notice.wbsLink && (
            <Link to={`/projects/${routeProjectId}/wbs`} className="font-medium underline underline-offset-2">
              {T.openWbs}
            </Link>
          )}
        </p>
      )}

      <Modal
        open={confirmOpen}
        title={complete ? T.completeModalTitle : T.reopenModalTitle}
        onClose={() => setConfirmOpen(false)}
        width="max-w-md"
        footer={
          <>
            <button type="button" className="btn-outline whitespace-nowrap" onClick={() => setConfirmOpen(false)}>
              {BUTTON_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void run()}>
              {complete ? T.completeConfirm : T.reopenConfirm}
            </button>
          </>
        }
      >
        <p className="text-[12px] leading-5 text-foreground-700">{complete ? T.completeModalDescription : T.reopenModalDescription}</p>
      </Modal>
    </div>
  );
}
