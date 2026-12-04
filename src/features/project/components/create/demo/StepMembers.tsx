import { useMemo, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import InfoTip from "@/components/ui/InfoTip";
import MemberRolePicker from "@/features/project/components/members/MemberRolePicker";
import type { RoleKey, User } from "@/types";
import type { ProjectMemberDraft } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface StepMembersProps {
  users: User[];
  currentUserId: string;
  members: ProjectMemberDraft[];
  actors: RoleKey[];
  onToggle: (userId: string) => void;
  onChangeRoles: (userId: string, roles: RoleKey[]) => void;
}

export default function StepMembers({
  users,
  currentUserId,
  members,
  actors,
  onToggle,
  onChangeRoles,
}: StepMembersProps) {
  const [query, setQuery] = useState("");

  const roleOptions = useMemo(() => actors.filter((actor) => actor !== "pm"), [actors]);
  const creator = users.find((user) => user.id === currentUserId);

  const candidates = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return users
      .filter((user) => user.active && user.id !== currentUserId)
      .filter((user) => !keyword || user.name.toLowerCase().includes(keyword));
  }, [users, currentUserId, query]);

  const selectedCount = members.length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-medium text-foreground-700">{T.members}</span>
          <InfoTip label={T.members} text={T.membersInfo} />
        </div>
        <span className="text-[11.5px] tabular-nums text-foreground-500">{formatLabel(T.membersInvited, { count: selectedCount })}</span>
      </div>

      {roleOptions.length === 0 && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] leading-4 text-amber-800">
          <i className="ri-error-warning-line mt-[1px] text-[13px]" aria-hidden="true" />
          {T.membersNeedRole}
        </p>
      )}

      <div className="relative mt-2">
        <i
          className="ri-search-line pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-foreground-400"
          aria-hidden="true"
        />
        <input
          className="field pl-8 text-[12.5px]"
          value={query}
          placeholder={T.memberSearch}
          aria-label={T.memberSearchAria}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="mt-2 overflow-hidden rounded-xl border border-background-200">
        {creator && (
          <div className="flex items-center gap-2 border-b border-background-200 bg-background-100 px-3 py-2">
            <Avatar name={creator.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium text-foreground-800">{creator.name}</span>
              <span className="block truncate text-[10.5px] text-foreground-500">{creator.dept} · {creator.job}</span>
            </span>
            <span className="shrink-0 rounded border border-primary-200 bg-background-50 px-1.5 py-[1px] text-[10px] font-medium text-primary-700">
              {T.creatorPm}
            </span>
          </div>
        )}

        {candidates.length === 0 ? (
          <p className="px-3 py-8 text-center text-[12px] text-foreground-500">{T.noResults}</p>
        ) : (
          <ul className="max-h-[300px] divide-y divide-background-200 overflow-y-auto">
            {candidates.map((user) => {
              const member = members.find((item) => item.userId === user.id);
              const disabled = roleOptions.length === 0;
              return (
                <li key={user.id} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${member ? "bg-primary-50/50" : ""}`}>
                  <button
                    type="button"
                    onClick={() => onToggle(user.id)}
                    disabled={disabled && !member}
                    aria-label={formatLabel(member ? T.memberUninvite : T.memberInvite, { name: user.name })}
                    aria-pressed={Boolean(member)}
                    className={`flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border disabled:cursor-not-allowed disabled:opacity-40 ${
                      member ? "border-primary-500 bg-primary-500 text-background-50" : "border-background-400 bg-background-50"
                    }`}
                  >
                    {member && <i className="ri-check-line text-[11px]" aria-hidden="true" />}
                  </button>
                  <Avatar name={user.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium text-foreground-900">{user.name}</span>
                    <span className="block truncate text-[10.5px] text-foreground-500">
                      {user.dept} · {user.job}
                    </span>
                  </span>
                  {member && (
                    <MemberRolePicker
                      label={formatLabel(T.memberRole, { name: user.name })}
                      options={roleOptions}
                      value={member.roles}
                      onChange={(roles) => onChangeRoles(user.id, roles)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}