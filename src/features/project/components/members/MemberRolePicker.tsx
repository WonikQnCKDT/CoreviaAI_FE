import type { ProjectActor } from "@/features/project/api/projectApi";
import { PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";
import { actorLabel, sortActors } from "@/features/project/utils/memberRules";
import { formatLabel } from "@/shared/i18n/store";

interface MemberRolePickerProps<T extends ProjectActor> {
  /** 누구의 역할인지(스크린 리더용 묶음 이름) */
  label: string;
  options: readonly T[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  disabled?: boolean;
  /** 켜거나 끌 수 없는 역할(마지막 PM의 PM, 게이트 승인자의 PM) */
  lockedActors?: readonly T[];
}

/** 멤버 한 명이 맡을 역할을 여러 개 고른다. 모두 끄면 하나 이상 고르라고 알린다(보내기는 부르는 쪽이 막는다). */
export default function MemberRolePicker<T extends ProjectActor>({ label, options, value, onChange, disabled = false, lockedActors = [] }: MemberRolePickerProps<T>) {
  const toggle = (actor: T) => onChange(value.includes(actor) ? value.filter((item) => item !== actor) : sortActors([...value, actor]));
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {sortActors(options).map((actor) => {
          const checked = value.includes(actor);
          const locked = disabled || lockedActors.includes(actor);
          return (
            <label
              key={actor}
              className={`inline-flex min-h-7 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11.5px] focus-within:ring-2 focus-within:ring-primary-200 ${
                checked ? "border-primary-400 bg-primary-50 text-foreground-900" : "border-background-300 bg-background-50 text-foreground-700"
              } ${locked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-primary-300"}`}
            >
              <input type="checkbox" className="h-3.5 w-3.5 accent-primary-600" checked={checked} disabled={locked} onChange={() => toggle(actor)} />
              {actorLabel(actor)}
            </label>
          );
        })}
      </div>
      {value.length === 0 && (
        <p role="alert" className="mt-1 text-[11px] text-rose-700">
          {PROJECT_MEMBER_TEXT.roleRequired}
        </p>
      )}
      {value.length > 1 && (
        <p className="mt-1 text-[11px] text-foreground-600">{formatLabel(PROJECT_MEMBER_TEXT.primaryRole, { role: actorLabel(sortActors(value)[0]) })}</p>
      )}
    </fieldset>
  );
}
