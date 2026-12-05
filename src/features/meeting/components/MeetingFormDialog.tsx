import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/react";
import { Badge } from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import type { MeetingDraft, MeetingInput } from "@/features/meeting/api/meetingApi";
import { MEETING_FORM_TEXT } from "@/features/meeting/i18n/ko";
import { interpretAiDraftFailure, mergeDraftIntoForm, validateMeetingForm, type ActionRow, type MeetingForm } from "@/features/meeting/utils/meetingRules";
import { kstInstant } from "@/features/mywork/utils/scheduleRules";
import type { ApiResult } from "@/shared/api/client";
import type { ServerProjectMember } from "@/features/project/api/projectApi";
import NoteEditor from "@/features/note/components/NoteEditor";
import type { Note } from "@/features/note/types";

interface Props {
  mode: "create" | "edit";
  initial: MeetingForm;
  members: ServerProjectMember[];
  /** 수정할 회의록에 이미 있는 사내 사용자(지금은 멤버가 아닐 수 있다). 말없이 빠지지 않게 선택지에 남긴다 */
  existingPeople?: { userId: number; name: string }[];
  submitting: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (input: MeetingInput) => void;
  /** AI 회의록 정리(08 ai-draft). 주면 내용 옆에 'AI 정리' 버튼을 보인다. 결과는 확인 후 폼에 넣을 때만 반영된다 */
  onAiDraft?: (request: { title: string; heldAt: string; meetingText: string; signal: AbortSignal }) => Promise<ApiResult<MeetingDraft>>;
}

type AiState = { phase: "idle" } | { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; draft: MeetingDraft } | { phase: "applied" };

/** 회의록 작성·수정. 사내 참석자·담당자는 프로젝트 멤버 목록에서만 고른다(데모 사용자 ID를 보내지 않는다) */
export default function MeetingFormDialog({ mode, initial, members, existingPeople = [], submitting, error, onClose, onSubmit, onAiDraft }: Props) {
  const [form, setForm] = useState<MeetingForm>(initial);
  const [localError, setLocalError] = useState("");
  const [ai, setAi] = useState<AiState>({ phase: "idle" });
  const aiController = useRef<AbortController | null>(null);
  const editorRef = useRef<Editor | null>(null);
  // 창을 닫으면 진행 중인 AI 요청을 멈춘다
  useEffect(() => () => aiController.current?.abort(), []);
  const set = <K extends keyof MeetingForm>(key: K, value: MeetingForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const setAction = (index: number, patch: Partial<ActionRow>) =>
    setForm((prev) => ({ ...prev, actions: prev.actions.map((a, i) => (i === index ? { ...a, ...patch } : a)) }));
  const setDecision = (index: number, value: string) =>
    setForm((prev) => ({ ...prev, decisions: prev.decisions.map((d, i) => (i === index ? value : d)) }));

  // 멤버 먼저, 그다음 멤버가 아닌 기존 사람. 같은 사람(참석자이자 담당자)은 한 번만
  const people = [...members.map((m) => ({ userId: m.userId, name: m.name })), ...existingPeople].filter(
    (p, i, all) => all.findIndex((q) => q.userId === p.userId) === i,
  );

  const toggleMember = (userId: number) =>
    set("memberIds", form.memberIds.includes(userId) ? form.memberIds.filter((id) => id !== userId) : [...form.memberIds, userId]);

  const runAi = async () => {
    if (!onAiDraft) return;
    const content = editorRef.current?.getMarkdown() ?? form.content;
    if (!form.title.trim() || !content.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(form.date) || !/^\d{2}:\d{2}$/.test(form.time)) {
      setAi({ phase: "error", message: MEETING_FORM_TEXT.aiNeedsText });
      return;
    }
    aiController.current?.abort();
    const controller = new AbortController();
    aiController.current = controller;
    setAi({ phase: "loading" });
    const result = await onAiDraft({ title: form.title, heldAt: kstInstant(form.date, form.time), meetingText: content, signal: controller.signal });
    if (controller.signal.aborted) return;
    setAi(result.ok === true ? { phase: "ready", draft: result.data } : { phase: "error", message: interpretAiDraftFailure(result.failure) });
  };

  const applyAi = () => {
    if (ai.phase !== "ready") return;
    const next = mergeDraftIntoForm(form, ai.draft, people.map((p) => p.userId));
    setForm(next);
    setAi({ phase: "applied" });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const checked = validateMeetingForm({ ...form, content: editorRef.current?.getMarkdown() ?? form.content }, people.map((p) => p.userId));
    if (checked.ok === false) {
      setLocalError(checked.message);
      return;
    }
    setLocalError("");
    onSubmit(checked.input);
  };

  const fieldClass = "field mt-1 w-full text-[13px]";
  const shown = localError || error;

  return (
    <Modal
      open
      title={mode === "create" ? MEETING_FORM_TEXT.createTitle : MEETING_FORM_TEXT.editTitle}
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>{MEETING_FORM_TEXT.cancel}</button>
          <button type="submit" form="meeting-form" className="btn-primary" disabled={submitting}>
            {submitting ? MEETING_FORM_TEXT.saving : MEETING_FORM_TEXT.save}
          </button>
        </div>
      }
    >
      <form id="meeting-form" className="space-y-3" onSubmit={submit} noValidate>
        <label className="block text-[12px] font-medium text-foreground-700">
          {MEETING_FORM_TEXT.title}
          <input className={fieldClass} maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12px] font-medium text-foreground-700">
            {MEETING_FORM_TEXT.date}
            <input type="date" className={fieldClass} value={form.date} onChange={(e) => set("date", e.target.value)} />
          </label>
          <label className="block text-[12px] font-medium text-foreground-700">
            {MEETING_FORM_TEXT.time}
            <input type="time" className={fieldClass} value={form.time} onChange={(e) => set("time", e.target.value)} />
          </label>
        </div>

        <fieldset>
          <legend className="text-[12px] font-medium text-foreground-700">{MEETING_FORM_TEXT.members}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {people.map((m) => (
              <label key={m.userId} className="flex items-center gap-1 rounded-md border border-background-300 px-2 py-1 text-[12px]">
                <input type="checkbox" checked={form.memberIds.includes(m.userId)} onChange={() => toggleMember(m.userId)} />
                {m.name || `#${m.userId}`}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-[12px] font-medium text-foreground-700">
          {MEETING_FORM_TEXT.externals}
          <textarea className={fieldClass} rows={2} value={form.externals} onChange={(e) => set("externals", e.target.value)} />
        </label>

        <div className="space-y-1.5">
          <div className="flex items-end justify-between gap-2">
            <span className="text-[12px] font-medium text-foreground-700">{MEETING_FORM_TEXT.content}</span>
            {onAiDraft && (
              <button type="button" className="btn-outline py-1 text-[12px]" onClick={() => void runAi()} disabled={submitting || ai.phase === "loading"}>
                <i className="ri-sparkling-2-line" aria-hidden="true" /> {ai.phase === "loading" ? MEETING_FORM_TEXT.aiOrganizing : MEETING_FORM_TEXT.aiOrganize}
              </button>
            )}
          </div>
          <div className="rounded-md border border-background-300 px-3 py-2" aria-label={MEETING_FORM_TEXT.content}>
            <NoteEditor
              note={{ id: `meeting-${mode}-${form.date}`, ownerId: "", title: form.title, markdown: form.content, folderId: null, order: 0, tags: [], links: [], createdAt: "", updatedAt: "" } satisfies Note}
              hideTitle
              bodyLabel={MEETING_FORM_TEXT.content}
              onTitleChange={() => undefined}
              onMarkdownChange={(markdown) => set("content", markdown)}
              onDirty={() => undefined}
              onEditorReady={(editor) => { editorRef.current = editor; }}
            />
          </div>
          {ai.phase === "loading" && <p role="status" className="text-[12px] text-foreground-500">{MEETING_FORM_TEXT.aiOrganizing}</p>}
          {ai.phase === "error" && <p role="alert" className="text-[12px] text-rose-700">{ai.message}</p>}
          {ai.phase === "applied" && <p role="status" className="text-[12px] text-emerald-700">{MEETING_FORM_TEXT.aiApplied}</p>}
          {ai.phase === "ready" && (
            <section aria-label={MEETING_FORM_TEXT.aiDraftTitle} className="space-y-2 rounded-md border border-violet-200 bg-violet-50/40 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <h4 className="text-[12.5px] font-semibold text-foreground-900">{MEETING_FORM_TEXT.aiDraftTitle}</h4>
                <Badge className="border-violet-200 bg-violet-50 text-violet-700">{MEETING_FORM_TEXT.aiDraftBadge}</Badge>
              </div>
              {ai.draft.warnings.map((w, i) => <p key={i} className="text-[11.5px] text-amber-800">{w}</p>)}
              {ai.draft.summary && (
                <p className="whitespace-pre-wrap break-words text-[12px] text-foreground-700"><span className="font-medium">{MEETING_FORM_TEXT.aiSummary}: </span>{ai.draft.summary}</p>
              )}
              {ai.draft.decisions.length > 0 && (
                <div>
                  <p className="text-[11.5px] font-medium text-foreground-600">{MEETING_FORM_TEXT.decisions}</p>
                  <ul className="list-disc pl-5 text-[12px] text-foreground-700">{ai.draft.decisions.map((d, i) => <li key={i} className="break-words">{d}</li>)}</ul>
                </div>
              )}
              {ai.draft.actionItems.length > 0 && (
                <div>
                  <p className="text-[11.5px] font-medium text-foreground-600">{MEETING_FORM_TEXT.actionItems}</p>
                  <ul className="list-disc pl-5 text-[12px] text-foreground-700">
                    {ai.draft.actionItems.map((a, i) => (
                      <li key={i} className="break-words">
                        {a.content}
                        {a.assigneeUserId !== null && ` · ${people.find((p) => p.userId === a.assigneeUserId)?.name ?? `#${a.assigneeUserId}`}`}
                        {a.dueDate && ` · ${a.dueDate}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {ai.draft.decisions.length === 0 && ai.draft.actionItems.length === 0 && <p className="text-[12px] text-foreground-500">{MEETING_FORM_TEXT.aiEmpty}</p>}
              <div className="flex justify-end gap-1.5">
                <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => setAi({ phase: "idle" })}>{MEETING_FORM_TEXT.aiDiscard}</button>
                <button type="button" className="btn-primary py-1 text-[12px]" onClick={applyAi} disabled={ai.draft.decisions.length === 0 && ai.draft.actionItems.length === 0}>
                  {MEETING_FORM_TEXT.aiApply}
                </button>
              </div>
            </section>
          )}
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-[12px] font-medium text-foreground-700">{MEETING_FORM_TEXT.decisions}</legend>
          {form.decisions.map((d, i) => (
            <input key={i} className="field w-full text-[13px]" maxLength={1000} aria-label={`${MEETING_FORM_TEXT.decisions} ${i + 1}`} value={d}
              onChange={(e) => setDecision(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  set("decisions", [...form.decisions.slice(0, i + 1), "", ...form.decisions.slice(i + 1)]);
                }
              }}
            />
          ))}
          <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => set("decisions", [...form.decisions, ""])}>+ {MEETING_FORM_TEXT.decisions}</button>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-[12px] font-medium text-foreground-700">{MEETING_FORM_TEXT.actionItems}</legend>
          {form.actions.map((a, i) => (
            <div key={i} className="grid grid-cols-[1fr_130px_130px_auto] items-center gap-1.5">
              <input className="field text-[13px]" maxLength={1000} aria-label={`${MEETING_FORM_TEXT.actionContent} ${i + 1}`} value={a.content} onChange={(e) => setAction(i, { content: e.target.value })} />
              <select className="field text-[12px]" aria-label={`${MEETING_FORM_TEXT.actionAssignee} ${i + 1}`} value={a.assigneeUserId ?? ""} onChange={(e) => setAction(i, { assigneeUserId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">-</option>
                {people.map((m) => <option key={m.userId} value={m.userId}>{m.name || `#${m.userId}`}</option>)}
              </select>
              <input type="date" className="field text-[12px]" aria-label={`${MEETING_FORM_TEXT.actionDue} ${i + 1}`} value={a.dueDate} onChange={(e) => setAction(i, { dueDate: e.target.value })} />
              <button type="button" className="btn-ghost px-2 py-1 text-[12px] text-rose-600" aria-label={`${MEETING_FORM_TEXT.removeAction} ${i + 1}`}
                onClick={() => set("actions", form.actions.filter((_, j) => j !== i))}>
                {MEETING_FORM_TEXT.removeAction}
              </button>
            </div>
          ))}
          <button type="button" className="btn-ghost py-1 text-[12px]" onClick={() => set("actions", [...form.actions, { content: "", assigneeUserId: null, dueDate: "" }])}>
            + {MEETING_FORM_TEXT.addAction}
          </button>
        </fieldset>

        {shown && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{shown}</p>}
      </form>
    </Modal>
  );
}
