import { createPortal } from "react-dom";
import { useState } from "react";
import { STAGE_LIMIT } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";
import { toStageKeys } from "@/utils/stages";

interface StageEditorModalProps {
  stages: string[];
  onClose: () => void;
  onApply: (next: string[]) => void;
}

export default function StageEditorModal({ stages, onClose, onApply }: StageEditorModalProps) {
  const [list, setList] = useState<string[]>(stages.length > 0 ? [...stages] : []);

  const rename = (index: number, name: string) => {
    setList((prev) => prev.map((item, i) => (i === index ? name : item)));
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    setList((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const remove = (index: number) => {
    setList((prev) => prev.filter((_, i) => i !== index));
  };

  const add = () => {
    if (list.length >= STAGE_LIMIT) return;
    setList((prev) => {
      let n = prev.length + 1;
      while (prev.includes(formatLabel(T.phaseDefault, { n }))) n += 1;
      return [...prev, formatLabel(T.phaseDefault, { n })];
    });
  };

  const names = list.map((stage, index) => stage.trim() || formatLabel(T.phaseDefault, { n: index + 1 }));
  const duplicated = toStageKeys(names).length < names.length;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-foreground-950/50 px-0 py-0 sm:items-center sm:px-4 sm:py-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={T.phasesSetting}
        className="dialog-enter flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-background-300 bg-background-50 shadow-panel sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-background-200 px-4 py-3">
          <div>
            <h3 className="text-[14px] font-semibold text-foreground-950">{T.phasesSetting}</h3>
            <p className="text-[11px] text-foreground-500 tabular-nums">{formatLabel(T.phasesCount, { count: list.length, max: STAGE_LIMIT })}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={T.close}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-500 hover:bg-background-200 hover:text-foreground-900"
          >
            <i className="ri-close-line text-[17px]" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {list.length === 0 ? (
            <div className="rounded-lg border border-dashed border-background-300 bg-background-100 px-3 py-6 text-center">
              <p className="text-[12px] text-foreground-500">{T.phasesEmpty}</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {list.map((stage, index) => (
                <li key={index} className="flex items-center gap-1.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-background-100 text-[11px] font-semibold text-foreground-600 tabular-nums">
                    {index + 1}
                  </span>
                  <input
                    value={stage}
                    maxLength={20}
                    placeholder={T.phaseName}
                    aria-label={formatLabel(T.phaseNameAria, { n: index + 1 })}
                    onChange={(event) => rename(index, event.target.value)}
                    className="field min-w-0 flex-1 text-[12.5px]"
                  />
                  <button
                    type="button"
                    aria-label={T.phaseUp}
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-background-300 text-foreground-600 hover:bg-background-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <i className="ri-arrow-up-line text-[13px]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={T.phaseDown}
                    onClick={() => move(index, 1)}
                    disabled={index === list.length - 1}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-background-300 text-foreground-600 hover:bg-background-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <i className="ri-arrow-down-line text-[13px]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={T.phaseDelete}
                    onClick={() => remove(index)}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-background-300 text-foreground-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <i className="ri-delete-bin-line text-[13px]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={add}
            disabled={list.length >= STAGE_LIMIT}
            className="btn-outline mt-3 w-full whitespace-nowrap disabled:cursor-not-allowed"
          >
            <i className="ri-add-line" aria-hidden="true" />
            {T.phaseAdd}
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-background-200 px-4 py-3">
          <p role="alert" className="mr-auto text-[11px] text-rose-600">
            {duplicated ? T.phaseDuplicate : ""}
          </p>
          <button type="button" className="btn-outline whitespace-nowrap" onClick={onClose}>
            {T.cancel}
          </button>
          <button
            type="button"
            className="btn-primary whitespace-nowrap"
            disabled={duplicated}
            onClick={() => onApply(names)}
          >
            {T.apply}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}