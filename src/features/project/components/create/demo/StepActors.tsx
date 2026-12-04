import InfoTip from "@/components/ui/InfoTip";
import { ACTOR_ROLES } from "@/features/project/components/create/demo/wizardModel";
import GateApproverRoleSelect from "@/features/project/components/create/GateApproverRoleSelect";
import type { RoleKey } from "@/types";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface StepActorsProps {
  actors: RoleKey[];
  pmName: string;
  onToggle: (role: RoleKey) => void;
  /** 산출물 기능을 켜서 게이트 승인 역할이 필요한지 */
  needsApprover: boolean;
  approver: RoleKey | null;
  approverError?: string;
  onApproverChange: (role: RoleKey | null) => void;
}

export default function StepActors({ actors, pmName, onToggle, needsApprover, approver, approverError, onApproverChange }: StepActorsProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="text-[12px] font-medium text-foreground-700">{T.actors}</span>
        <InfoTip label={T.actors} text={T.actorsInfo} />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ACTOR_ROLES.map((role) => {
          const locked = role.key === "pm";
          const selected = locked || actors.includes(role.key);
          return (
            <div
              key={role.key}
              role={locked ? undefined : "checkbox"}
              aria-checked={locked ? true : selected}
              tabIndex={locked ? -1 : 0}
              onClick={() => {
                if (!locked) onToggle(role.key);
              }}
              onKeyDown={(event) => {
                if (locked) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggle(role.key);
                }
              }}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 transition ${
                selected ? "border-primary-400 bg-primary-50" : "border-background-300 bg-background-50"
              } ${locked ? "cursor-default" : "cursor-pointer hover:border-primary-300"}`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  selected ? "border-primary-500 bg-primary-500 text-background-50" : "border-background-400"
                }`}
              >
                {selected && <i className="ri-check-line text-[11px]" aria-hidden="true" />}
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1">
                <span className="truncate text-[12.5px] font-medium text-foreground-900">{role.label}</span>
                <span onClick={(event) => event.stopPropagation()}>
                  <InfoTip label={formatLabel(T.infoAbout, { name: role.label })} text={role.tip} />
                </span>
              </span>
              {locked && (
                <span className="flex shrink-0 items-center gap-1 rounded border border-primary-200 bg-background-50 px-1.5 py-[1px] text-[10px] font-medium text-primary-700">
                  <i className="ri-lock-line text-[10px]" aria-hidden="true" />
                  {T.auto}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-foreground-600">
        <i className="ri-user-star-line text-primary-500" aria-hidden="true" />
        {formatLabel(T.pmAutoNote, { name: pmName })}
      </p>

      {needsApprover && (
        <GateApproverRoleSelect
          options={ACTOR_ROLES.map(({ key }) => key).filter((key) => key !== "pm" && actors.includes(key))}
          value={approver}
          error={approverError}
          onChange={onApproverChange}
        />
      )}
    </div>
  );
}