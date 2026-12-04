import { Fragment } from "react";
import type { ActionPermission, PermissionScope } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor } from "@/features/project/api/projectApi";
import { ACTION_PERMISSION_TEXT, PERMISSION_LOCK_LABEL, PERMISSION_SCOPE_LABEL, PROJECT_ACTION_LABEL } from "@/features/project/i18n/actionPermission";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { permissionKey, permissionLock, type PermissionDraft, type PermissionTable } from "@/features/project/utils/actionPermissionRules";
import { actorLabel } from "@/features/project/utils/memberRules";
import { formatLabel } from "@/shared/i18n/store";

const SCOPES: PermissionScope[] = ["all", "own", "none"];

interface ActionPermissionTableProps {
  table: PermissionTable;
  draft: PermissionDraft;
  editable: boolean;
  disabled?: boolean;
  /** 게이트 승인 역할. 이 역할의 산출물 승인 권한은 바꿀 수 없다 */
  gateApprover: ProjectActor | null;
  onChange: (cell: ActionPermission, scope: PermissionScope) => void;
}

/** 역할별 권한 표(FR-PRJ-15). 멤버·설정 카드와 프로젝트 생성 화면이 같이 쓴다. */
const ActionPermissionTable = function ({ table, draft, editable, disabled = false, gateApprover, onChange }: ActionPermissionTableProps) {
  if (table.groups.length === 0) return <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{ACTION_PERMISSION_TEXT.empty}</p>;

  const renderCell = (cell: ActionPermission | null) => {
    if (cell === null) return <span className="text-foreground-500">{ACTION_PERMISSION_TEXT.noCell}</span>;
    const scope = draft[permissionKey(cell)] ?? cell.scope;
    const lock = permissionLock(cell, gateApprover);
    if (lock !== null) {
      return (
        <span className="inline-flex items-center gap-1 text-foreground-600" title={PERMISSION_LOCK_LABEL[lock]}>
          {PERMISSION_SCOPE_LABEL[lock === "gateApprover" ? scope : cell.scope]}
          <i className="ri-lock-2-line" aria-hidden="true" />
          <span className="sr-only">{PERMISSION_LOCK_LABEL[lock]}</span>
        </span>
      );
    }
    if (!editable) return PERMISSION_SCOPE_LABEL[cell.scope];
    const changed = scope !== cell.scope;
    return (
      <span className="inline-flex items-center gap-1">
        <select
          className={`field w-[76px] text-[12px] ${changed ? "border-primary-500 font-semibold" : ""}`}
          aria-label={formatLabel(ACTION_PERMISSION_TEXT.cellLabel, { action: PROJECT_ACTION_LABEL[cell.action], actor: actorLabel(cell.actor) })}
          value={scope}
          disabled={disabled}
          onChange={(e) => onChange(cell, e.target.value as PermissionScope)}
        >
          {SCOPES.map((value) => (
            <option key={value} value={value}>
              {PERMISSION_SCOPE_LABEL[value]}
            </option>
          ))}
        </select>
        {/* 표시가 생겨도 표 너비가 흔들리지 않게 자리를 늘 둔다 */}
        <span className="inline-block w-3 text-primary-600">
          {changed && <i className="ri-pencil-fill" role="img" aria-label={ACTION_PERMISSION_TEXT.changed} title={ACTION_PERMISSION_TEXT.changed} />}
        </span>
      </span>
    );
  };

  return (
    <div className="relative overflow-x-auto" role="group" aria-label={ACTION_PERMISSION_TEXT.tableLabel} tabIndex={0}>
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr>
            <th scope="col" className="th sticky left-0 z-10 min-w-[120px]">
              {ACTION_PERMISSION_TEXT.actionColumn}
            </th>
            {table.actors.map((actor) => (
              <th key={actor} scope="col" className="th min-w-[112px] whitespace-nowrap">
                {actorLabel(actor)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.groups.map(({ feature, rows }) => (
            <Fragment key={feature ?? "common"}>
              <tr className="border-t border-background-200 bg-background-100">
                <th scope="colgroup" colSpan={table.actors.length + 1} className="px-3 py-1.5 text-left text-[11px] font-semibold text-foreground-700">
                  <span className="sticky left-3">{feature === null ? ACTION_PERMISSION_TEXT.commonGroup : PROJECT_FEATURE_LABEL[feature]}</span>
                </th>
              </tr>
              {rows.map(({ action, cells }) => (
                <tr key={action} className="border-t border-background-200">
                  <th scope="row" className="sticky left-0 z-10 bg-background-50 px-3 py-1.5 text-left font-medium text-foreground-900">
                    {PROJECT_ACTION_LABEL[action]}
                  </th>
                  {cells.map((cell, index) => (
                    <td key={table.actors[index]} className="whitespace-nowrap px-3 py-1.5 text-foreground-900">
                      {renderCell(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ActionPermissionTable;
