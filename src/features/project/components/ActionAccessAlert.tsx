import type { ActionAccess } from "@/features/project/hooks/useActionScopes";
import { ACTION_ACCESS_TEXT } from "@/features/project/i18n/actionPermission";

/** 권한을 확인하지 못해 버튼이 없는 이유와 다시 시도. 확인했으면 아무것도 그리지 않는다 */
export default function ActionAccessAlert({ access }: { access: ActionAccess }) {
  if (!access.failed) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
      <span>{ACTION_ACCESS_TEXT.failed}</span>
      <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={access.retry}>
        {ACTION_ACCESS_TEXT.retry}
      </button>
    </div>
  );
}
