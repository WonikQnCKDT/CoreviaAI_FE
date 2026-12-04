import type { ProjectActor } from "@/features/project/api/projectApi";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { actorLabel } from "@/features/project/utils/memberRules";

interface GateApproverRoleSelectProps<T extends ProjectActor> {
  /** 참여 역할 중 PM을 뺀 것 */
  options: readonly T[];
  value: T | null;
  error?: string;
  disabled?: boolean;
  onChange: (actor: T | null) => void;
}

const ERROR_ID = "create-gate-approver-error";

/** 생성 화면의 게이트 승인 역할(FR-PRJ-01 보완). 산출물·게이트 기능을 켰을 때만 보여 준다. */
const GateApproverRoleSelect = function <T extends ProjectActor>({ options, value, error, disabled = false, onChange }: GateApproverRoleSelectProps<T>) {
  return (
    <div className="mt-4">
      <label htmlFor="create-gate-approver" className="mb-1 block text-[12px] font-medium text-foreground-800 after:ml-0.5 after:text-rose-500 after:content-['*']">
        {PROJECT_CREATE_TEXT.approver}
      </label>
      <select
        id="create-gate-approver"
        className={`field text-[12.5px] ${error ? "border-rose-300" : ""}`}
        value={value ?? ""}
        disabled={disabled || options.length === 0}
        aria-required="true"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? ERROR_ID : undefined}
        onChange={(event) => onChange(options.find((actor) => actor === event.target.value) ?? null)}
      >
        <option value="">{options.length === 0 ? PROJECT_CREATE_TEXT.approverNeedsActor : PROJECT_CREATE_TEXT.approverPlaceholder}</option>
        {options.map((actor) => (
          <option key={actor} value={actor}>
            {actorLabel(actor)}
          </option>
        ))}
      </select>
      {error && (
        <p id={ERROR_ID} role="alert" className="mt-1 text-[11px] text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
};

export default GateApproverRoleSelect;
