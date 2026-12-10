import { useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import type { MeetingActionItem } from "@/features/meeting/api/meetingApi";
import { MEETING_TASK_TEXT } from "@/features/meeting/i18n/ko";
import { convertFormFrom, validateConvertForm, type ConvertForm } from "@/features/meeting/utils/meetingRules";
import type { ServerProjectMember, ServerProjectPhase } from "@/features/project/api/projectApi";

interface Props {
  item: MeetingActionItem;
  members: ServerProjectMember[];
  /** 폭포수 단계(없으면 단계 선택을 숨긴다) */
  phases: ServerProjectPhase[];
  submitting: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (value: { assigneeUserId: number | null; dueDate: string; estimatedEffort: number | null; phaseId: number | null }) => void;
}

/** 액션아이템 → WBS 업무(FR-DOC-03). 담당자·기한은 액션아이템 값을 기본으로 두고 PM이 고쳐서 승인한다 */
export default function ActionItemTaskDialog({ item, members, phases, submitting, error, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<ConvertForm>(() => convertFormFrom(item, phases[0]?.id ?? null));
  const [localError, setLocalError] = useState("");
  const set = <K extends keyof ConvertForm>(key: K, value: ConvertForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const checked = validateConvertForm(form);
    if (checked.ok === false) {
      setLocalError(checked.message);
      return;
    }
    setLocalError("");
    onSubmit(checked.value);
  };

  const fieldClass = "field mt-1 w-full text-[13px]";
  const shown = localError || error;
  // 담당자가 멤버 목록에 없으면(비활성 등) 값이 사라지지 않게 선택지에 남긴다
  const people = [...members.map((m) => ({ userId: m.userId, name: m.name }))];
  if (item.assigneeUserId !== null && !people.some((p) => p.userId === item.assigneeUserId)) people.push({ userId: item.assigneeUserId, name: item.assigneeName });

  return (
    <Modal
      open
      title={MEETING_TASK_TEXT.title}
      description={MEETING_TASK_TEXT.description}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>{MEETING_TASK_TEXT.cancel}</button>
          <button type="submit" form="action-item-task-form" className="btn-primary" disabled={submitting}>
            {submitting ? MEETING_TASK_TEXT.submitting : MEETING_TASK_TEXT.submit}
          </button>
        </>
      }
    >
      <form id="action-item-task-form" className="space-y-3" onSubmit={submit} noValidate>
        <div>
          <p className="text-[12px] font-medium text-foreground-700">{MEETING_TASK_TEXT.content}</p>
          <p className="mt-1 break-words text-[13px] text-foreground-900">{item.content}</p>
        </div>
        <label className="block text-[12px] font-medium text-foreground-700">
          {MEETING_TASK_TEXT.assignee}
          <select className={fieldClass} value={form.assigneeUserId ?? ""} onChange={(e) => set("assigneeUserId", e.target.value ? Number(e.target.value) : null)}>
            <option value="">{MEETING_TASK_TEXT.unassigned}</option>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.name || `#${p.userId}`}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[12px] font-medium text-foreground-700">
            {MEETING_TASK_TEXT.dueDate}
            <input type="date" className={fieldClass} value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </label>
          <label className="block text-[12px] font-medium text-foreground-700">
            {MEETING_TASK_TEXT.effort}
            <input type="number" min={0.1} step={0.5} inputMode="decimal" className={fieldClass} value={form.effort} onChange={(e) => set("effort", e.target.value)} />
          </label>
        </div>
        {phases.length > 0 && (
          <label className="block text-[12px] font-medium text-foreground-700">
            {MEETING_TASK_TEXT.phase}
            <select className={fieldClass} value={form.phaseId ?? ""} onChange={(e) => set("phaseId", e.target.value ? Number(e.target.value) : null)}>
              {phases.map((phase) => <option key={phase.id} value={phase.id}>{phase.name}</option>)}
            </select>
          </label>
        )}
        {shown && <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{shown}</p>}
      </form>
    </Modal>
  );
}
