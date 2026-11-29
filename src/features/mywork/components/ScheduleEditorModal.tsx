import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_SCHEDULEEDITORMODAL_TEXT } from "@/features/mywork/i18n/literal/scheduleEditorModal";


export interface ScheduleFormValue {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  type: "personal" | "meeting";
}

interface ScheduleEditorModalProps {
  open: boolean;
  mode: "create" | "edit";
  initial: ScheduleFormValue;
  onClose: () => void;
  onSave: (value: ScheduleFormValue) => void;
  onDelete?: () => void;
}

export default function ScheduleEditorModal({
  open,
  mode,
  initial,
  onClose,
  onSave,
  onDelete,
}: ScheduleEditorModalProps) {
  const [value, setValue] = useState<ScheduleFormValue>(initial);
  const [error, setError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const initialKey = JSON.stringify(initial);

  useEffect(() => {
    if (!open) return;
    setValue(initial);
    setError("");
    setDeleteConfirm(false);
    // initialKey로 초기값 변화를 감지합니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialKey]);

  const patch = (next: Partial<ScheduleFormValue>) => setValue((prev) => ({ ...prev, ...next }));

  const submit = () => {
    if (!value.title.trim()) {
      setError(MYWORK_SCHEDULEEDITORMODAL_TEXT.iljeongJemokeulIpryeokhaeJuseyo);
      return;
    }
    if (!value.date) {
      setError(MYWORK_SCHEDULEEDITORMODAL_TEXT.iljeongNaljjareulSeontaekhaeJuseyo);
      return;
    }
    if (value.endTime <= value.startTime) {
      setError(MYWORK_SCHEDULEEDITORMODAL_TEXT.jongryoSiganiSijakSiganbodaPpareugeonaGa);
      return;
    }
    onSave({ ...value, title: value.title.trim() });
  };

  return (
    <Modal
      open={open}
      title={mode === "edit" ? MYWORK_SCHEDULEEDITORMODAL_TEXT.iljeongSujeong : MYWORK_SCHEDULEEDITORMODAL_TEXT.iljeongChuga}
      description={
        mode === "edit"
          ? MYWORK_SCHEDULEEDITORMODAL_TEXT.seontaekhanIljeonguiNaeyongeulSujeonghag
          : MYWORK_SCHEDULEEDITORMODAL_TEXT.seontaekhanNaljjawaSiganiJadongeuroIprye
      }
      onClose={onClose}
      footer={
        <>
          {mode === "edit" && onDelete && (
            <div className="mr-auto">
              {deleteConfirm ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[11.5px] text-foreground-600">{MYWORK_SCHEDULEEDITORMODAL_TEXT.iIljeongeulSakjehalkkayo}</span>
                  <button type="button" className="btn-outline whitespace-nowrap text-rose-600" onClick={onDelete}>
                    {BUTTON_TEXT.delete}
                  </button>
                  <button type="button" className="btn-ghost whitespace-nowrap" onClick={() => setDeleteConfirm(false)}>
                    {BUTTON_TEXT.cancel}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-ghost whitespace-nowrap text-rose-600 hover:bg-rose-50"
                  onClick={() => setDeleteConfirm(true)}
                >
                  <i className="ri-delete-bin-line" aria-hidden="true" /> {BUTTON_TEXT.deleteSchedule}
                </button>
              )}
            </div>
          )}
          <button type="button" className="btn-outline whitespace-nowrap" onClick={onClose}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="button" className="btn-primary whitespace-nowrap" onClick={submit}>
            <i className="ri-save-line" aria-hidden="true" /> {mode === "edit" ? BUTTON_TEXT.saveChanges : BUTTON_TEXT.saveSchedule}
          </button>
        </>
      }
    >
      <div className="space-y-3.5">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">
            {MYWORK_SCHEDULEEDITORMODAL_TEXT.jemok}<span className="text-rose-500">*</span>
          </span>
          <input
            className="field"
            value={value.title}
            placeholder={MYWORK_SCHEDULEEDITORMODAL_TEXT.yeChigwaYeyak}
            autoFocus
            onChange={(event) => patch({ title: event.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_SCHEDULEEDITORMODAL_TEXT.naljja}</span>
            <input
              type="date"
              className="field"
              value={value.date}
              onChange={(event) => patch({ date: event.target.value })}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_SCHEDULEEDITORMODAL_TEXT.gubun}</span>
            <select
              className="field"
              value={value.type}
              onChange={(event) => patch({ type: event.target.value as "personal" | "meeting" })}
            >
              <option value="personal">{MYWORK_SCHEDULEEDITORMODAL_TEXT.gaeinIljeong}</option>
              <option value="meeting">{MYWORK_SCHEDULEEDITORMODAL_TEXT.hoeui}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_SCHEDULEEDITORMODAL_TEXT.sijak}</span>
            <input
              type="time"
              className="field"
              value={value.startTime}
              onChange={(event) => patch({ startTime: event.target.value })}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_SCHEDULEEDITORMODAL_TEXT.jongryo}</span>
            <input
              type="time"
              className="field"
              value={value.endTime}
              onChange={(event) => patch({ endTime: event.target.value })}
            />
          </label>
        </div>
        {error && (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{error}</p>
        )}
      </div>
    </Modal>
  );
}