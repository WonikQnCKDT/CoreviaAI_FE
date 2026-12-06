import { useEffect, useMemo, useRef, useState } from "react";
import { NOTE_ASSISTANT_TEXT as A } from "@/features/note/i18n/ko";
import { answerQuestion, summarizeNote, type AssistantDocument } from "@/features/note/utils/noteAssistant";
import { formatLabel } from "@/shared/i18n/store";

export type AssistantTab = "ask" | "summary";
type Scope = "all" | "hub" | "note";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  lines: string[];
  sources: AssistantDocument[];
}

interface NoteAssistantPanelProps {
  tab: AssistantTab;
  onTabChange: (tab: AssistantTab) => void;
  onClose: () => void;
  /** 지식 허브 문서(승인 버전·회사 문서) */
  hubDocuments: AssistantDocument[];
  /** 지금 보고 있는 노트·문서. 없으면 null */
  current: AssistantDocument | null;
  /** 근거 문서를 연다 */
  onOpenSource: (doc: AssistantDocument) => void;
  notify: (message: string) => void;
}

const QUESTION_MAX = 500;
const SCOPES: { key: Scope; label: () => string }[] = [
  { key: "all", label: () => A.scopeAll },
  { key: "hub", label: () => A.scopeHub },
  { key: "note", label: () => A.scopeNote },
];

/**
 * 노트 오른쪽 AI 도우미(Figma 'AI 질문'·'AI 요약'). 두 모드 모두 규칙 기반이며 실제 AI 모델은 연결하지 않았고,
 * 질문과 본문을 서버로 보내지 않는다(이 화면 안에서 계산).
 */
export default function NoteAssistantPanel({ tab, onTabChange, onClose, hubDocuments, current, onOpenSource, notify }: NoteAssistantPanelProps) {
  const [scope, setScope] = useState<Scope>("all");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [summaryKey, setSummaryKey] = useState(0);
  const nextId = useRef(1);
  const listEnd = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEnd.current?.scrollIntoView?.({ block: "end" });
  }, [messages]);

  const ask = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    if (text.length > QUESTION_MAX) return notify(A.questionTooLong);
    const documents = scope === "note" ? (current ? [current] : []) : scope === "hub" ? hubDocuments : [...(current ? [current] : []), ...hubDocuments.filter((doc) => doc.id !== current?.id)];
    const answer = answerQuestion(text, documents);
    const userId = nextId.current++;
    const answerId = nextId.current++;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: "user", text, lines: [], sources: [] },
      { id: answerId, role: "assistant", text: answer.lines.length > 0 ? A.answerIntro : A.noEvidence, lines: answer.lines, sources: answer.sources },
    ]);
    setQuestion("");
  };

  // summaryKey는 "다시 요약"을 눌렀을 때 다시 계산하려는 값이다
  const summary = useMemo(() => (current ? { ...summarizeNote(current.content), key: summaryKey } : null), [current, summaryKey]);

  const copySummary = async () => {
    if (!summary || summary.points.length === 0) return;
    try {
      await navigator.clipboard.writeText(summary.points.map((point) => `- ${point}`).join("\n"));
      notify(A.copied);
    } catch {
      notify(A.copyFailed);
    }
  };

  return (
    <aside aria-label={A.panelTitle} className="flex w-[320px] shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface max-lg:fixed max-lg:inset-y-16 max-lg:right-0 max-lg:z-50 max-lg:rounded-none">
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle px-3 py-2">
        <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-fg">
          <i className="ri-sparkling-2-line text-[14px] text-fg-subtle" aria-hidden="true" /> {A.panelTitle}
        </h2>
        <button type="button" onClick={onClose} aria-label={A.close} title={A.close} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong hover:text-fg">
          <i className="ri-close-line text-[14px]" aria-hidden="true" />
        </button>
      </div>
      <p className="border-b border-line-subtle bg-surface-subtle px-3 py-1.5 text-[10.5px] text-fg-subtle">{A.ruleBased}</p>
      <div role="tablist" aria-label={A.panelTitle} className="flex gap-1 border-b border-line-subtle px-2">
        {(["ask", "summary"] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => onTabChange(key)}
            className={`-mb-px min-h-8 cursor-pointer border-b-2 px-2.5 text-[12px] ${tab === key ? "border-action-primary font-semibold text-fg-strong" : "border-transparent text-fg-subtle hover:text-fg"}`}
          >
            {key === "ask" ? A.tabAsk : A.tabSummary}
          </button>
        ))}
      </div>

      {tab === "ask" ? (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3" aria-live="polite">
            {messages.length === 0 && (
              <div>
                <p className="mb-2 text-[11.5px] font-medium text-fg-muted">{A.examples}</p>
                <ul className="space-y-1">
                  {[A.example1, A.example2, A.example3].map((example) => (
                    <li key={example}>
                      <button type="button" className="w-full cursor-pointer rounded-md border border-line px-2.5 py-1.5 text-left text-[12px] text-fg hover:bg-surface-hover" onClick={() => ask(example)}>
                        {example}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {messages.map((message) => (
              <div key={message.id} className={message.role === "user" ? "ml-6 rounded-lg bg-action-soft px-3 py-2" : "mr-2 rounded-lg border border-line px-3 py-2"}>
                <p className="mb-0.5 text-[10.5px] font-semibold text-fg-subtle">{message.role === "user" ? A.you : A.assistant}</p>
                <p className="whitespace-pre-wrap text-[12.5px] text-fg">{message.text}</p>
                {message.lines.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[12px] text-fg">
                    {message.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
                {message.sources.length > 0 && (
                  <div className="mt-2">
                    <p className="text-[10.5px] font-semibold text-fg-subtle">{A.sources}</p>
                    <ul className="mt-0.5 space-y-0.5">
                      {message.sources.map((source) => (
                        <li key={source.id}>
                          <button type="button" className="cursor-pointer text-left text-[11.5px] text-fg-selected underline" onClick={() => onOpenSource(source)}>
                            {source.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
            <div ref={listEnd} />
          </div>
          <form
            className="space-y-2 border-t border-line-subtle px-3 py-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(question);
            }}
          >
            <fieldset className="flex flex-wrap items-center gap-1">
              <legend className="sr-only">{A.scope}</legend>
              {SCOPES.map((item) => (
                <label key={item.key} className={`inline-flex min-h-6 cursor-pointer items-center rounded-full border px-2 text-[11px] ${scope === item.key ? "border-action-primary bg-action-soft font-semibold text-fg-selected" : "border-line text-fg-muted"}`}>
                  <input type="radio" name="note-assistant-scope" className="sr-only" checked={scope === item.key} onChange={() => setScope(item.key)} />
                  {item.label()}
                </label>
              ))}
            </fieldset>
            <div className="flex gap-1.5">
              <input className="field min-w-0 flex-1 text-[12.5px]" value={question} maxLength={QUESTION_MAX + 1} placeholder={A.placeholder} aria-label={A.placeholder} onChange={(event) => setQuestion(event.target.value)} />
              <button type="submit" className="btn-primary shrink-0 px-2.5" aria-label={A.send} title={A.send} disabled={!question.trim()}>
                <i className="ri-send-plane-2-line" aria-hidden="true" />
              </button>
            </div>
          </form>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {!summary ? (
            <p className="text-[12px] text-fg-subtle">{A.summaryNoNote}</p>
          ) : (
            <section aria-label={A.summaryTitle}>
              <p className="mb-0.5 truncate text-[12.5px] font-semibold text-fg-strong">{current?.title}</p>
              <p className="mb-2 text-[10.5px] text-fg-subtle">{formatLabel(A.summaryMeta, { count: summary.characters })}</p>
              <h3 className="mb-1 text-[11.5px] font-semibold text-fg-muted">{A.summaryTitle}</h3>
              {summary.points.length === 0 ? (
                <p className="text-[12px] text-fg-subtle">{A.summaryEmpty}</p>
              ) : (
                <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-fg">
                  {summary.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex gap-1.5">
                <button type="button" className="btn-outline h-8 text-[12px]" disabled={summary.points.length === 0} onClick={() => void copySummary()}>
                  <i className="ri-file-copy-line" aria-hidden="true" /> {A.copy}
                </button>
                <button type="button" className="btn-outline h-8 text-[12px]" onClick={() => setSummaryKey((value) => value + 1)}>
                  <i className="ri-refresh-line" aria-hidden="true" /> {A.again}
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </aside>
  );
}
