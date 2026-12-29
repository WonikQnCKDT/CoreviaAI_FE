import { ProcessingSteps, ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { PROCESSING_TEXT as P } from "@/shared/i18n/processingLabels";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { askAssistant, confirmAssistantAction, rejectAssistantAction, type AssistantReply } from "@/features/assistant/api/assistantApi"; // [추가 1] 승인·거절 함수
import { ASSISTANT_SIDE_BY_SIDE_MIN, ASSISTANT_WIDTH_DEFAULT, ASSISTANT_WIDTH_MAX, ASSISTANT_WIDTH_MIN, useAssistant } from "@/features/assistant/assistantContext";
import AssistantCards, { type CardTarget } from "@/features/assistant/components/AssistantCards";
import PresentationViewer from "@/features/assistant/components/PresentationViewer";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { useAuth } from "@/features/auth/authContext";
import { createNote } from "@/features/note/api/noteApi";
import { savedNoteOf } from "@/features/assistant/utils/savedNote";
import { isPresentationCommand } from "@/features/assistant/utils/presentation";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { useRequestKey } from "@/hooks/useRequestKey";

const QUESTION_MAX = 500;
/** 키보드로 폭을 바꿀 때 한 번에 움직이는 양(px) */
const RESIZE_STEP = 24;

type SaveState = { status: "saving" } | { status: "saved"; noteId: string } | { status: "failed" };

/** [추가 2] 챗봇이 제안한 노트 저장(승인 카드)의 진행 상태. 아직 누르지 않았으면 null */
type ActionState =
  | { status: "working" }
  | { status: "saved"; noteId: number | null }
  | { status: "rejected" }
  | { status: "expired" }
  | { status: "failed" };

interface Exchange {
  id: number;
  question: string;
  /** 답을 기다리는 중이면 pending */
  status: "pending" | "done" | "failed" | "timeout";
  reply: AssistantReply | null;
  streamedAnswer: string;
  progress: string;
  noteId: number | null;
  save: SaveState | null;
  /** [추가 2] 저장 제안 승인 카드의 상태 */
  action: ActionState | null;
}

interface Suggestion {
  text: () => string;
  tag: () => string;
  icon: string;
}

const SUGGESTIONS: Suggestion[] = [
  { text: () => T.suggestFile, tag: () => T.tagFile, icon: "ri-file-search-line" },
  { text: () => T.suggestNote, tag: () => T.tagNote, icon: "ri-sticky-note-line" },
  { text: () => T.suggestSchedule, tag: () => T.tagSchedule, icon: "ri-calendar-event-line" },
  { text: () => T.suggestKb, tag: () => T.tagKb, icon: "ri-book-open-line" },
];

/**
 * 모든 화면에서 쓰는 AI 도우미 패널(SCRUM-203). 상단바 버튼이나 Ctrl/⌘+K로 열고, 화면을 옮겨도 대화가 남는다.
 * API 모드는 SSE로 진행 상태와 답 조각을 표시하고, 데모 모드는 규칙 기반 API 응답을 쓴다.
 * 답 아래 카드는 서버가 돌려준 출처로만 그린다.
 */
export default function AssistantPanel() {
  const { open, setOpen, note, width, setWidth } = useAssistant();
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [withNote, setWithNote] = useState(true);
  const [status, setStatus] = useState("");
  const [presenting, setPresenting] = useState(false);
  const nextId = useRef(1);
  const controller = useRef<AbortController | null>(null);
  /** 같은 틱에 두 번 눌러도 한 번만 보내게 하는 표시(상태는 다음 렌더에야 바뀐다) */
  const asking = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const listEnd = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const pending = exchanges.some((item) => item.status === "pending");
  const noteContext = withNote ? note : null;

  // 노트를 바꾸면 "열린 노트 빼기"를 풀어 새 노트를 다시 맥락으로 쓴다
  useEffect(() => setWithNote(true), [note?.noteId]);

  // Ctrl/⌘+K: 어느 화면에서든 연다(열려 있으면 닫는다)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setOpen((prev) => !prev);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  // 열면 입력칸으로, 닫으면 열기 전 자리로 초점을 돌려준다
  useEffect(() => {
    if (open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      inputRef.current?.focus();
    } else if (opener.current?.isConnected) {
      opener.current.focus();
      opener.current = null;
    }
  }, [open]);

  useEffect(() => {
    listEnd.current?.scrollIntoView?.({ block: "end" });
  }, [exchanges]);

  // 패널이 사라지면(로그아웃 등) 기다리던 질문을 멈춘다
  useEffect(() => () => controller.current?.abort(), []);

  const patch = (id: number, next: Partial<Exchange>) => setExchanges((prev) => prev.map((item) => (item.id === id ? { ...item, ...next } : item)));

  const ask = async (raw: string, noteId = noteContext?.noteId ?? null) => {
    const question = raw.trim();
    if (!question) return;
    // 이스터 에그: 서버에 묻지 않고 대화에도 남기지 않은 채 발표자료를 연다
    if (isPresentationCommand(question)) {
      setStatus("");
      setInput("");
      setPresenting(true);
      return;
    }
    if (asking.current) return;
    if (question.length > QUESTION_MAX) return setStatus(T.questionTooLong);
    setStatus("");
    setInput("");
    const id = nextId.current++;
    setExchanges((prev) => [...prev, { id, question, status: "pending", reply: null, streamedAnswer: "", progress: "", noteId, save: null, action: null }]); // [추가 3] action: null
    const abort = new AbortController();
    controller.current = abort;
    asking.current = true;
    const result = await askAssistant(question, noteId, abort.signal, (update) => {
      setExchanges((prev) => prev.map((item) => item.id !== id ? item : update.type === "delta" ? { ...item, streamedAnswer: item.streamedAnswer + update.text } : { ...item, progress: update.message }));
    });
    if (controller.current === abort) {
      controller.current = null;
      asking.current = false;
    }
    if (result.ok === true) {
      patch(id, { status: "done", reply: result.data });
      // SCRUM-204: 서버가 이동 안내를 주면 해당 프로젝트의 리스크 보고서 탭으로 이동한다. 화면 프로젝트 목록에서 못 찾으면 이동하지 않는다
      const navigation = result.data.navigation;
      if (navigation?.target === "RISK_REPORT") {
        const project = findProjectByNumber(projects, navigation.projectId, mode);
        if (project) navigate(`/projects/${encodeURIComponent(project.id)}/report`);
      }
      return;
    }
    // 화면을 떠나 멈춘 질문은 표시할 곳이 없다
    if (result.failure.kind === "aborted") return;
    patch(id, { status: result.failure.kind === "timeout" ? "timeout" : "failed" });
  };

  const targetOf: CardTarget = useCallback(
    (card) => {
      if (card.type === "kb") return `/notes?entry=${card.registrationId}`;
      if (card.type === "company") return `/notes?company=${card.companyNoteId}`;
      if (card.type === "note") return `/notes?note=${card.noteId}`;
      const project = card.projectId === null ? null : findProjectByNumber(projects, card.projectId, mode);
      if (card.type === "file") return project ? `/projects/${encodeURIComponent(project.id)}/files` : null;
      if (card.projectId === null) return "/calendar";
      return project ? `/projects/${encodeURIComponent(project.id)}/calendar` : null;
    },
    [projects, mode],
  );

  const openPath = (path: string) => {
    navigate(path);
    if (window.innerWidth < ASSISTANT_SIDE_BY_SIDE_MIN) setOpen(false);
  };

  const noteKey = useRequestKey();
  const saveAsNote = async (exchange: Exchange) => {
    if (!exchange.reply || exchange.save?.status === "saving" || exchange.save?.status === "saved") return;
    patch(exchange.id, { save: { status: "saving" } });
    const { title, content } = savedNoteOf(exchange.question, exchange.reply);
    const requestId = noteKey.keyFor(JSON.stringify({ action: "assistant-note", exchangeId: exchange.id, title, content }));
    const result = await createNote({ folderId: null, title, content, requestId });
    if (result.ok) noteKey.done();
    patch(exchange.id, { save: result.ok ? { status: "saved", noteId: result.data.id } : { status: "failed" } });
    setStatus(result.ok ? T.saved : T.saveFailed);
  };

  // [추가 4] 챗봇이 제안한 노트 저장을 승인하거나 거절한다. 승인해야 비로소 개인 노트(수신함)가 만들어진다(SCRUM-204)
  const decideAction = async (exchange: Exchange, decision: "confirm" | "reject") => {
    const pendingAction = exchange.reply?.pendingAction;
    const current = exchange.action?.status;
    if (!pendingAction || current === "working" || current === "saved" || current === "rejected" || current === "expired") return;
    patch(exchange.id, { action: { status: "working" } });
    const result = await (decision === "confirm" ? confirmAssistantAction : rejectAssistantAction)(pendingAction.actionId);
    if (result.ok === true) { // [수정] result.ok → result.ok === true (이 프로젝트 타입 설정에서는 이렇게 써야 실패 경우로 좁혀진다)
      patch(exchange.id, { action: decision === "confirm" ? { status: "saved", noteId: result.data.noteId } : { status: "rejected" } });
      setStatus(decision === "confirm" ? T.actionDone : T.actionRejected);
      return;
    }
    // 404는 시간이 지났거나 이미 처리된 제안이다. 다시 눌러도 같으므로 안내만 한다
    const expired = result.failure.kind === "http" && result.failure.status === 404;
    patch(exchange.id, { action: { status: expired ? "expired" : "failed" } });
    setStatus(expired ? T.actionExpired : T.actionFailed);
  };

  const copy = async (reply: AssistantReply) => {
    try {
      await navigator.clipboard.writeText(reply.answer);
      setStatus(T.copied);
    } catch {
      setStatus(T.copyFailed);
    }
  };

  // 왼쪽 가장자리를 끌어 폭을 바꾼다. 패널은 오른쪽에 붙어 있으므로 폭 = 창 폭 - 포인터 위치
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    const onMove = (move: PointerEvent) => setWidth(window.innerWidth - move.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const suggestions = note ? [{ text: () => T.suggestSummary, tag: () => T.tagSummary, icon: "ri-sparkling-2-line" }, ...SUGGESTIONS] : SUGGESTIONS;

  return (
    <aside
      aria-label={T.panelTitle}
      hidden={!open}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setOpen(false);
        }
      }}
      style={{ "--assistant-w": `${width}px` } as CSSProperties}
      // hidden 속성만으로는 display 클래스(flex)에 덮여 숨겨지지 않으므로 닫히면 hidden 클래스로 바꾼다
      className={`fixed inset-y-0 right-0 z-40 w-full flex-col border-l border-background-300 bg-background-50 shadow-panel sm:w-[var(--assistant-w)] ${open ? "flex" : "hidden"}`}
    >
      {/* 폭 조절: 끌기, 화살표(←넓게 →좁게)·Home·End, 두 번 누르면 기본 폭. 화면을 다 덮는 좁은 화면에서는 숨긴다 */}
      <div
        role="separator"
        tabIndex={0}
        aria-label={T.resize}
        aria-orientation="vertical"
        aria-valuemin={ASSISTANT_WIDTH_MIN}
        aria-valuemax={ASSISTANT_WIDTH_MAX}
        aria-valuenow={width}
        title={T.resizeHint}
        onPointerDown={startResize}
        onDoubleClick={() => setWidth(ASSISTANT_WIDTH_DEFAULT)}
        onKeyDown={(event) => {
          const next = { ArrowLeft: width + RESIZE_STEP, ArrowRight: width - RESIZE_STEP, Home: ASSISTANT_WIDTH_MIN, End: ASSISTANT_WIDTH_MAX }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          setWidth(next);
        }}
        className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize justify-center focus-visible:outline-none sm:flex"
      >
        <span className="h-full w-0.5 bg-transparent transition-colors group-hover:bg-primary-400 group-focus-visible:bg-primary-500" />
      </div>
      <header className="flex items-center gap-2 border-b border-background-200 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white">
          <i className="ri-sparkling-2-fill text-[15px]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold leading-5 text-foreground-950">{T.panelTitle}</h2>
          <p className="truncate text-[11px] leading-4 text-foreground-500">{T.scope}</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label={T.close} title={T.close} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 hover:text-foreground-900">
          <i className="ri-close-line text-[16px]" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {exchanges.length === 0 ? (
          <div>
            <p className="text-[18px] font-semibold leading-7 text-foreground-950">{T.greeting}</p>
            <p className="mt-1 text-[12.5px] leading-5 text-foreground-600">{T.greetingBody}</p>
            <p className="mb-2 mt-5 text-[11.5px] font-semibold text-foreground-500">{T.suggestions}</p>
            <ul className="space-y-1.5">
              {suggestions.map((item) => (
                <li key={item.text()}>
                  <button type="button" onClick={() => void ask(item.text())} className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-left hover:border-primary-300 hover:bg-primary-50/40">
                    <i className={`${item.icon} text-[16px] text-primary-600`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-[12.5px] text-foreground-900">{item.text()}</span>
                    <span className="shrink-0 rounded bg-background-100 px-1.5 py-[1px] text-[10.5px] text-foreground-500">{item.tag()}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol className="space-y-5">
            {exchanges.map((exchange) => {
              const save = exchange.save;
              const action = exchange.action; // [추가 5]
              return (
              <li key={exchange.id} className="space-y-2.5">
                <div className="ml-10 rounded-xl rounded-tr-sm bg-primary-600 px-3.5 py-2 text-[12.5px] leading-5 text-white">
                  <span className="sr-only">{T.you}: </span>
                  {exchange.question}
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-foreground-500">
                    <i className="ri-sparkling-2-fill text-primary-600" aria-hidden="true" /> {T.assistant}
                  </p>
                  {exchange.status === "pending" && (
                    <>
                      <ProcessingSteps title={P.assistantTitle} steps={[P.questionPrepared, exchange.progress || T.thinking, P.answerReview]} activeIndex={1} compact />
                      {exchange.streamedAnswer && <p className="mt-2 whitespace-pre-wrap text-[13px] leading-[21px] text-foreground-900">{exchange.streamedAnswer}</p>}
                    </>
                  )}
                  {(exchange.status === "failed" || exchange.status === "timeout") && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800">
                      <p>{exchange.status === "timeout" ? T.askTimeout : T.askFailed}</p>
                      <button type="button" disabled={pending} onClick={() => void ask(exchange.question, exchange.noteId)} className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold underline disabled:cursor-default disabled:opacity-50">
                        <i className="ri-refresh-line" aria-hidden="true" /> {T.retry}
                      </button>
                    </div>
                  )}
                  {exchange.status === "done" && exchange.reply && (
                    <>
                      {exchange.reply.steps.length > 0 && (
                        <ul aria-label={T.steps} className="mb-2 flex flex-wrap gap-1">
                          {exchange.reply.steps.map((step) => (
                            <li key={step.label} className="inline-flex items-center gap-1 rounded-full border border-background-200 bg-background-100 px-2 py-[2px] text-[10.5px] text-foreground-600">
                              <i className={step.done ? "ri-check-line text-emerald-600" : "ri-loader-4-line"} aria-hidden="true" /> {step.label}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="whitespace-pre-wrap text-[13px] leading-[21px] text-foreground-900">{exchange.reply.answer.trim() || T.noEvidence}</p>
                      <AssistantCards cards={exchange.reply.cards} targetOf={targetOf} onOpen={openPath} />
                      {/* [추가 6] 챗봇이 제안한 노트 저장 승인 카드. 서버가 저장 제안을 줬을 때만 보인다 */}
                      {exchange.reply.pendingAction && (
                        <div role="group" aria-label={T.actionTitle} className="mt-2 rounded-lg border border-primary-200 bg-primary-50/50 px-3 py-2.5">
                          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-primary-800">
                            <i className="ri-sticky-note-add-line" aria-hidden="true" /> {T.actionTitle}
                          </p>
                          <p className="mt-1 break-words text-[12.5px] leading-5 text-foreground-900">{formatLabel(T.actionQuestion, { title: exchange.reply.pendingAction.title })}</p>
                          {action?.status === "saved" ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-emerald-700">
                              <span className="inline-flex items-center gap-1">
                                <i className="ri-check-line" aria-hidden="true" /> {T.actionDone}
                              </span>
                              {action.noteId !== null && (
                                <button type="button" onClick={() => openPath(`/notes?note=${encodeURIComponent(String(action.noteId))}`)} className="inline-flex cursor-pointer items-center gap-1 font-semibold underline">
                                  {T.openSaved}
                                </button>
                              )}
                            </div>
                          ) : action?.status === "rejected" ? (
                            <p className="mt-1.5 text-[12px] text-foreground-600">{T.actionRejected}</p>
                          ) : action?.status === "expired" ? (
                            <p className="mt-1.5 text-[12px] text-rose-700">{T.actionExpired}</p>
                          ) : (
                            <>
                              <p className="mt-0.5 text-[11px] text-foreground-500">{T.actionHint}</p>
                              {action?.status === "failed" && <p className="mt-1 text-[12px] text-rose-700">{T.actionFailed}</p>}
                              <div className="mt-2 flex gap-2">
                                <button type="button" disabled={action?.status === "working"} onClick={() => void decideAction(exchange, "confirm")} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-primary-600 px-2.5 text-[11.5px] font-medium text-white hover:bg-primary-700 disabled:cursor-wait disabled:opacity-60">
                                  <i className="ri-check-line" aria-hidden="true" /> {action?.status === "working" ? T.actionWorking : T.actionConfirm}
                                </button>
                                <button type="button" disabled={action?.status === "working"} onClick={() => void decideAction(exchange, "reject")} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-background-300 px-2.5 text-[11.5px] font-medium text-foreground-700 hover:bg-background-100 disabled:cursor-wait disabled:opacity-60">
                                  {T.actionReject}
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="min-w-0 flex-1 text-[10.5px] text-foreground-400">{exchange.reply.aiGenerated ? T.aiGenerated : T.ruleBased}</p>
                        {save?.status === "saved" ? (
                          <button type="button" onClick={() => openPath(`/notes?note=${encodeURIComponent(save.noteId)}`)} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium text-emerald-700 hover:bg-emerald-50">
                            <i className="ri-check-line" aria-hidden="true" /> {T.openSaved}
                          </button>
                        ) : (
                          <button type="button" disabled={save?.status === "saving"} onClick={() => void saveAsNote(exchange)} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium text-primary-700 hover:bg-primary-50 disabled:cursor-wait disabled:opacity-60">
                            <i className="ri-sticky-note-add-line" aria-hidden="true" /> {save?.status === "saving" ? T.saving : T.saveNote}
                          </button>
                        )}
                        <button type="button" onClick={() => exchange.reply && void copy(exchange.reply)} aria-label={T.copy} title={T.copy} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-foreground-500 hover:bg-background-100">
                          <i className="ri-file-copy-line" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </li>
              );
            })}
          </ol>
        )}
        <div ref={listEnd} />
      </div>

      <form
        className="border-t border-background-200 px-4 pb-3 pt-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(input);
        }}
      >
        {noteContext && (
          <p className="mb-2 inline-flex max-w-full items-center gap-1 rounded-full border border-primary-200 bg-primary-50 py-[2px] pl-2 pr-1 text-[11px] text-primary-800">
            <i className="ri-sticky-note-line" aria-hidden="true" />
            <span className="min-w-0 truncate">{formatLabel(T.contextNote, { title: noteContext.title })}</span>
            <button type="button" onClick={() => setWithNote(false)} aria-label={T.contextRemove} title={T.contextRemove} className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-primary-100">
              <i className="ri-close-line" aria-hidden="true" />
            </button>
          </p>
        )}
        <div className="flex items-center gap-2 rounded-xl border border-background-300 bg-background-50 px-3 py-2 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-100">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={QUESTION_MAX + 1}
            placeholder={T.placeholder}
            aria-label={T.placeholder}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void ask(input);
              }
            }}
            className="block max-h-32 min-h-6 flex-1 resize-none bg-transparent py-1 text-[13px] leading-6 text-foreground-950 outline-none placeholder:text-foreground-400"
          />
          <button type="submit" disabled={!input.trim() || pending} aria-busy={pending} aria-label={T.send} title={T.send} className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:cursor-default disabled:bg-background-200 disabled:text-foreground-400">
            {pending ? <ProcessingSpinner className="text-[16px]" /> : <i className="ri-arrow-up-line text-[16px]" aria-hidden="true" />}
          </button>
        </div>
        <p className="mt-1.5 hidden text-right text-[10.5px] text-foreground-400 sm:block">{T.hint}</p>
        <p role="status" className="sr-only">
          {status}
        </p>
        {status && (
          <p aria-hidden="true" className="mt-1 text-[11px] text-foreground-600">
            {status}
          </p>
        )}
      </form>
      <PresentationViewer
        open={presenting}
        onClose={() => {
          setPresenting(false);
          inputRef.current?.focus();
        }}
      />
    </aside>
  );
}
