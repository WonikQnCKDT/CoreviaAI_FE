import ServerDepartmentSelect from "@/features/project/components/create/ServerDepartmentSelect";
import {
  VISIBILITY_OPTIONS,
  type ProjectFormState,
} from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";

export type CodeCheckState = "idle" | "available" | "duplicate";

interface StepBasicInfoProps {
  form: ProjectFormState;
  errors: Record<string, string>;
  submitted: boolean;
  codeCheck: CodeCheckState;
  pmLabel: string;
  onCheckCode: () => void;
  onChange: (patch: Partial<ProjectFormState>) => void;
}

export default function StepBasicInfo({
  form,
  errors,
  submitted,
  codeCheck,
  pmLabel,
  onCheckCode,
  onChange,
}: StepBasicInfoProps) {
  const showError = (key: string) => submitted && Boolean(errors[key]);
  const toggleDepartment = (id: number, name: string) =>
    onChange({
      departments: form.departments.some((department) => department.id === id)
        ? form.departments.filter((department) => department.id !== id)
        : [...form.departments, { id, name }],
    });

  return (
    <div className="space-y-3.5">
      <div className="min-w-0">
        <label htmlFor="pc-name" className="mb-1.5 block text-[12px] font-medium text-foreground-700">
          {T.name} <span className="text-rose-500" aria-hidden="true">*</span>
        </label>
        <input
          id="pc-name"
          className={`field ${showError("name") ? "border-rose-400" : ""}`}
          value={form.name}
          maxLength={60}
          autoFocus
          placeholder={T.namePlaceholder}
          onChange={(event) => onChange({ name: event.target.value })}
        />
        {showError("name") && <p className="mt-1 text-[11px] text-rose-600">{errors.name}</p>}
      </div>

      <div className="min-w-0">
        <label htmlFor="pc-code" className="mb-1.5 block text-[12px] font-medium text-foreground-700">
          {T.code} <span className="text-rose-500" aria-hidden="true">*</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            id="pc-code"
            className={`field min-w-0 flex-1 font-mono ${
              showError("code") || codeCheck === "duplicate" ? "border-rose-400" : ""
            }`}
            value={form.code}
            maxLength={20}
            placeholder="PUR-2026"
            onChange={(event) => onChange({ code: event.target.value.toUpperCase() })}
          />
          <button
            type="button"
            onClick={onCheckCode}
            disabled={!form.code.trim()}
            className="btn-outline shrink-0 whitespace-nowrap disabled:cursor-not-allowed"
          >
            {T.checkCode}
          </button>
        </div>
        {showError("code") ? (
          <p className="mt-1 text-[11px] text-rose-600">{errors.code}</p>
        ) : codeCheck === "available" ? (
          <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-600">
            <i className="ri-checkbox-circle-line" aria-hidden="true" />
            {T.codeAvailable}
          </p>
        ) : codeCheck === "duplicate" ? (
          <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
            <i className="ri-error-warning-line" aria-hidden="true" />
            {T.codeTaken}
          </p>
        ) : null}
      </div>

      <div className="min-w-0">
        <span className="mb-1.5 block text-[12px] font-medium text-foreground-700">PM</span>
        <div className="field flex items-center gap-2 bg-background-100 text-foreground-600">
          <i className="ri-user-star-line text-[13px] text-primary-600" aria-hidden="true" />
          <span className="truncate text-[12.5px]">{pmLabel}</span>
        </div>
      </div>

      <div className="min-w-0">
        <span className="mb-1.5 block text-[12px] font-medium text-foreground-700">{PROJECT_CREATE_TEXT.departmentsSection}</span>
        <ServerDepartmentSelect selectedIds={form.departments.map(({ id }) => id)} onToggle={toggleDepartment} />
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="pc-start" className="mb-1.5 block text-[12px] font-medium text-foreground-700">
            {T.startDate}
          </label>
          <input
            id="pc-start"
            type="date"
            className="field"
            value={form.startDate}
            onChange={(event) => onChange({ startDate: event.target.value })}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="pc-end" className="mb-1.5 block text-[12px] font-medium text-foreground-700">
            {T.endDate}
          </label>
          <input
            id="pc-end"
            type="date"
            className={`field ${showError("endDate") ? "border-rose-400" : ""}`}
            value={form.endDate}
            onChange={(event) => onChange({ endDate: event.target.value })}
          />
          {showError("endDate") && <p className="mt-1 text-[11px] text-rose-600">{errors.endDate}</p>}
        </div>
      </div>

      <div className="min-w-0">
        <span className="mb-1.5 block text-[12px] font-medium text-foreground-700">
          {T.visibility} <span className="text-rose-500" aria-hidden="true">*</span>
        </span>
        <div className="flex flex-wrap gap-2">
          {VISIBILITY_OPTIONS.map((option) => {
            const selected = form.visibility === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => onChange({ visibility: option.key })}
                aria-pressed={selected}
                className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-[12.5px] font-medium transition ${
                  selected
                    ? "border-primary-500 bg-primary-50 text-primary-800"
                    : "border-background-300 bg-background-50 text-foreground-700 hover:border-primary-300"
                }`}
              >
                {option.label}
                {selected && <i className="ri-check-line text-[13px] text-primary-600" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {showError("visibility") && <p className="mt-1 text-[11px] text-rose-600">{errors.visibility}</p>}
      </div>
    </div>
  );
}