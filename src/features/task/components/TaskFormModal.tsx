import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import InfoTip from "@/components/ui/InfoTip";
import { EFFORT_TOOLTIP, effortDetailText } from "@/features/task/utils/effort";
import { useDemoStore } from "@/stores/DemoStore";
import { addDays, TODAY } from "@/utils/date";
import { stageLabel } from "@/utils/stages";
import { ROLE_LABEL } from "@/utils/ui";
import AssigneeMultiSelect from "@/features/task/components/AssigneeMultiSelect";
import type { Priority, StageKey } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { TASK_TASKFORMMODAL_TEXT } from "@/features/task/i18n/literal/taskFormModal";
import { formatLabel } from "@/shared/i18n/store";


interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  stage: StageKey;
  parentId: string | null;
  parentName?: string;
}

export default function TaskFormModal({ open, onClose, projectId, stage, parentId, parentName }: TaskFormModalProps) {
  const { projects, users, addTask } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const members = (project?.members || []).map((m) => ({
    userId: m.userId,
    role: m.role,
    name: users.find((u) => u.id === m.userId)?.name || "",
  }));
  const assigneeOptions = members.map((member) => ({
    id: member.userId,
    name: member.name,
    roleLabel: ROLE_LABEL[member.role],
    dept: users.find((u) => u.id === member.userId)?.dept,
  }));

  const [form, setForm] = useState({
    name: "",
    assigneeIds: [] as string[],
    startDate: TODAY,
    endDate: addDays(TODAY, 7),
    estimate: 2,
    priority: "normal" as Priority,
    description: "",
  });
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm({
        name: "",
        assigneeIds: [],
        startDate: TODAY,
        endDate: addDays(TODAY, 7),
        estimate: 2,
        priority: "normal",
        description: "",
      });
      setError("");
    }
  }, [open]);

  const submit = () => {
    if (!form.name.trim()) {
      setError(TASK_TASKFORMMODAL_TEXT.eopmumyeongeulIpryeokhaeJuseyo);
      return;
    }
    if (!form.startDate || !form.endDate) {
      setError(TASK_TASKFORMMODAL_TEXT.sijakilgwaJongryoileulIpryeokhaeJuseyo);
      return;
    }
    if (form.endDate < form.startDate) {
      setError(TASK_TASKFORMMODAL_TEXT.jongryoiliSijakilbodaPpareupnida);
      return;
    }
    if (form.estimate <= 0) {
      setError(TASK_TASKFORMMODAL_TEXT.yesangJakeopryangeun0bodaKeoyaHapnida);
      return;
    }
    addTask({
      projectId,
      parentId,
      level: parentId ? 3 : 2,
      stage,
      name: form.name.trim(),
      assigneeIds: form.assigneeIds,
      startDate: form.startDate,
      endDate: form.endDate,
      estimate: form.estimate,
      priority: form.priority,
      description: form.description.trim(),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      title={parentId ? TASK_TASKFORMMODAL_TEXT.hawijakeopChuga : TASK_TASKFORMMODAL_TEXT.jakeopChuga}
      description={formatLabel(TASK_TASKFORMMODAL_TEXT.p1DangyeP2EEopmureulChugahapnida, { p1: stageLabel(stage), p2: parentName ? formatLabel(TASK_TASKFORMMODAL_TEXT.sangwiP1, { p1: parentName }) : "" })}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="button" className="btn-primary" onClick={submit}>
            <i className="ri-add-line" />
            {BUTTON_TEXT.addTask}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">
            {TASK_TASKFORMMODAL_TEXT.eopmumyeong}<span className="text-rose-500">*</span>
          </span>
          <input
            className="field"
            value={form.name}
            maxLength={80}
            placeholder={TASK_TASKFORMMODAL_TEXT.yeTonghapgeomsaekApiSeongneungJeomgeom}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="block sm:col-span-2">
            <span className="mb-1 flex items-center gap-1 text-[11.5px] font-medium text-foreground-700">
              {TASK_TASKFORMMODAL_TEXT.damdangja}<span className="text-[10.5px] font-normal text-foreground-500">{TASK_TASKFORMMODAL_TEXT.yeoreoMyeongSeontaekGaneung}</span>
            </span>
            <AssigneeMultiSelect
              members={assigneeOptions}
              value={form.assigneeIds}
              onChange={(next) => setForm({ ...form, assigneeIds: next })}
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TASK_TASKFORMMODAL_TEXT.useonsunwi}</span>
            <select
              className="field"
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value as Priority })}
            >
              <option value="high">{TASK_TASKFORMMODAL_TEXT.nopeum}</option>
              <option value="normal">{TASK_TASKFORMMODAL_TEXT.botong}</option>
              <option value="low">{TASK_TASKFORMMODAL_TEXT.nateum}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TASK_TASKFORMMODAL_TEXT.sijakil}</span>
            <input
              type="date"
              className="field"
              value={form.startDate}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TASK_TASKFORMMODAL_TEXT.jongryoil}</span>
            <input
              type="date"
              className="field"
              value={form.endDate}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
            />
          </label>
        </div>
        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-[11.5px] font-medium text-foreground-700">
            {TASK_TASKFORMMODAL_TEXT.yesangJakeopryangInil}<InfoTip label={TASK_TASKFORMMODAL_TEXT.yesangJakeopryangSeolmyeong} text={EFFORT_TOOLTIP()} />
          </span>
          <input
            type="number"
            min={0.5}
            step={0.5}
            className="field"
            value={form.estimate}
            onChange={(event) => setForm({ ...form, estimate: Number(event.target.value) })}
          />
          <span className="mt-1 block text-[10.5px] leading-4 text-foreground-500">
            {effortDetailText(form.estimate)} {TASK_TASKFORMMODAL_TEXT.iljeongGigangwaneunByeolgaeroGyesandoepn}</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{TASK_TASKFORMMODAL_TEXT.seolmyeong}</span>
          <textarea
            className="field resize-none"
            rows={2}
            maxLength={500}
            value={form.description}
            placeholder={TASK_TASKFORMMODAL_TEXT.eopmuBeomwinaChamgoSahangeulJeokeoJuseyo}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
          />
        </label>
        {error && <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{error}</p>}
      </div>
    </Modal>
  );
}