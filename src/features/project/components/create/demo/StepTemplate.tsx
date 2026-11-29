import { useState } from "react";
import InfoTip from "@/components/ui/InfoTip";
import StageEditorModal from "@/features/project/components/create/demo/StageEditorModal";
import {
  STAGE_LIMIT,
  TEMPLATES,
  type MethodOption,
  type ProjectFormState,
  type TemplateKey,
} from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface StepTemplateProps {
  form: ProjectFormState;
  onSelectTemplate: (key: TemplateKey) => void;
  onMethodChange: (method: MethodOption) => void;
  onStagesChange: (stages: string[]) => void;
}

const METHOD_OPTIONS: { key: MethodOption | "agile"; label: string; disabled?: boolean }[] = [
  { key: "none", get label() { return T.methodNone; } },
  { key: "waterfall", get label() { return T.methodWaterfall; } },
  { key: "agile", get label() { return T.methodAgile; }, disabled: true },
];

export default function StepTemplate({
  form,
  onSelectTemplate,
  onMethodChange,
  onStagesChange,
}: StepTemplateProps) {
  const [stageOpen, setStageOpen] = useState(false);

  return (
    <div>
      <span className="mb-1.5 block text-[12px] font-medium text-foreground-700">{T.template}</span>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label={T.templateAria}>
        {TEMPLATES.map((template) => {
          const selected = form.template === template.key;
          return (
            <div
              key={template.key}
              role="radio"
              aria-checked={selected}
              tabIndex={0}
              onClick={() => onSelectTemplate(template.key)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectTemplate(template.key);
                }
              }}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-2 p-3.5 transition ${
                selected
                  ? "border-primary-500 bg-primary-50"
                  : "border-background-300 bg-background-50 hover:border-primary-300"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  selected ? "bg-primary-100 text-primary-700" : "bg-background-100 text-foreground-500"
                }`}
              >
                <i className={`${template.icon} text-[18px]`} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1">
                  <span
                    className={`truncate text-[13px] font-semibold ${
                      selected ? "text-primary-800" : "text-foreground-900"
                    }`}
                  >
                    {template.title}
                  </span>
                  <span onClick={(event) => event.stopPropagation()}>
                    <InfoTip label={formatLabel(T.infoAbout, { name: template.title })} text={template.tip} />
                  </span>
                </span>
              </span>
              {selected && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-500 text-background-50">
                  <i className="ri-check-line text-[12px]" aria-hidden="true" />
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 rounded-xl border border-background-200 bg-background-100 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-foreground-700">
            {T.phases}
            <span className="text-[11px] font-normal tabular-nums text-foreground-500">
              {form.stages.length} / {STAGE_LIMIT}
            </span>
          </p>
          <button
            type="button"
            className="btn-outline whitespace-nowrap"
            onClick={() => setStageOpen(true)}
          >
            <i className="ri-settings-3-line" aria-hidden="true" />
            {T.phasesSetting}
          </button>
        </div>

        {form.stages.length > 0 ? (
          <div className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-1">
            {form.stages.map((stage, index) => (
              <span key={`${stage}-${index}`} className="flex shrink-0 items-center gap-1">
                <span className="whitespace-nowrap rounded-md border border-background-300 bg-background-50 px-2 py-1 text-[11.5px] font-medium text-foreground-800">
                  {stage}
                </span>
                {index < form.stages.length - 1 && (
                  <i className="ri-arrow-right-s-line text-[13px] text-foreground-400" aria-hidden="true" />
                )}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[11.5px] text-foreground-500">{T.phasesNone}</p>
        )}

      </div>

      <div className="mt-4">
        <span className="mb-1.5 block text-[12px] font-medium text-foreground-700">{T.methodology}</span>
        <div className="flex flex-wrap gap-2">
          {METHOD_OPTIONS.map((option) => {
            const selected = !option.disabled && form.method === option.key;
            return (
              <button
                key={option.key}
                type="button"
                disabled={option.disabled}
                onClick={() => {
                  if (option.disabled || option.key === "agile") return;
                  onMethodChange(option.key);
                }}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-[12.5px] font-medium transition ${
                  option.disabled
                    ? "cursor-not-allowed border-background-300 bg-background-100 text-foreground-400"
                    : selected
                      ? "cursor-pointer border-primary-500 bg-primary-50 text-primary-800"
                      : "cursor-pointer border-background-300 bg-background-50 text-foreground-700 hover:border-primary-300"
                }`}
              >
                {option.label}
                {option.disabled && <span className="text-[10.5px] font-normal text-foreground-400">{T.soon}</span>}
                {selected && <i className="ri-check-line text-[13px] text-primary-600" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {stageOpen && (
        <StageEditorModal
          stages={form.stages}
          onClose={() => setStageOpen(false)}
          onApply={(next) => {
            onStagesChange(next);
            setStageOpen(false);
          }}
        />
      )}
    </div>
  );
}