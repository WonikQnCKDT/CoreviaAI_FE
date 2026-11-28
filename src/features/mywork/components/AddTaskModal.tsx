import { useState } from "react";
import Modal from "@/components/ui/Modal";
import InfoTip from "@/components/ui/InfoTip";
import { EFFORT_TOOLTIP, effortDetailText } from "@/features/task/utils/effort";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";
import type { Priority } from "@/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_ADDTASKMODAL_TEXT } from "@/features/mywork/i18n/literal/addTaskModal";


interface AddTaskModalProps {
  open: boolean;
  onClose: () => void;
}

export default function AddTaskModal({ open, onClose }: AddTaskModalProps) {
  const { addTask, currentUser } = useDemoStore();
  const [name, setName] = useState("");
  const [dueDate, setDueDate] = useState(TODAY);
  const [priority, setPriority] = useState<Priority>("normal");
  const [estimate, setEstimate] = useState(1);
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const reset = () => {
    setName("");
    setDueDate(TODAY);
    setPriority("normal");
    setEstimate(1);
    setDescription("");
    setError("");
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      setError(MYWORK_ADDTASKMODAL_TEXT.halIlIreumeulIpryeokhaeJuseyo);
      return;
    }
    if (!dueDate) {
      setError(MYWORK_ADDTASKMODAL_TEXT.magamileulSeontaekhaeJuseyo);
      return;
    }
    addTask({
      projectId: null,
      level: 2,
      stage: null,
      name: name.trim(),
      assigneeId: currentUser.id,
      startDate: TODAY,
      endDate: dueDate,
      estimate,
      priority,
      description: description.trim(),
      personal: true,
    });
    reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      title={MYWORK_ADDTASKMODAL_TEXT.gaeinHalIlChuga}
      description={MYWORK_ADDTASKMODAL_TEXT.naeEopmuemanPyosidoeneunGaeinHalIlipnida}
      onClose={() => {
        setError("");
        onClose();
      }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="button" className="btn-primary" onClick={handleSubmit}>
            <i className="ri-add-line" />
            {BUTTON_TEXT.addTodo}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">
            {MYWORK_ADDTASKMODAL_TEXT.halIlIreum}<span className="text-rose-500">*</span>
          </span>
          <input
            className="field"
            value={name}
            maxLength={80}
            placeholder={MYWORK_ADDTASKMODAL_TEXT.yeJuganRiseukeuRibyuJaryoJeongri}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_ADDTASKMODAL_TEXT.magamil}</span>
            <input type="date" className="field" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_ADDTASKMODAL_TEXT.useonsunwi}</span>
            <select
              className="field"
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority)}
            >
              <option value="high">{MYWORK_ADDTASKMODAL_TEXT.nopeum}</option>
              <option value="normal">{MYWORK_ADDTASKMODAL_TEXT.botong}</option>
              <option value="low">{MYWORK_ADDTASKMODAL_TEXT.nateum}</option>
            </select>
          </label>
        </div>
        <label className="block">
          <span className="mb-1 flex items-center gap-1 text-[11.5px] font-medium text-foreground-700">
            {MYWORK_ADDTASKMODAL_TEXT.yesangJakeopryangInil}<InfoTip label={MYWORK_ADDTASKMODAL_TEXT.yesangJakeopryangSeolmyeong} text={EFFORT_TOOLTIP()} />
          </span>
          <input
            type="number"
            min={0.5}
            step={0.5}
            className="field"
            value={estimate}
            onChange={(event) => setEstimate(Number(event.target.value))}
          />
          <span className="mt-1 block text-[10.5px] leading-4 text-foreground-500">
            {effortDetailText(estimate)}
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_ADDTASKMODAL_TEXT.memo}</span>
          <textarea
            className="field resize-none"
            rows={3}
            maxLength={500}
            value={description}
            placeholder={MYWORK_ADDTASKMODAL_TEXT.pilyohanNaeyongeulGandanhiJeokeoJuseyoSe}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{error}</p>
        )}
      </div>
    </Modal>
  );
}