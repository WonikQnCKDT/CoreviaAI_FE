import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  fetchActionPermissions,
  updateActionPermissions,
  type ActionPermission,
  type PermissionScope,
} from "@/features/project/api/actionPermissionApi";
import { fetchProjectDetail, type ProjectActor, type ProjectFeature } from "@/features/project/api/projectApi";
import ActionPermissionTable from "@/features/project/components/settings/ActionPermissionTable";
import { ACTION_PERMISSION_TEXT } from "@/features/project/i18n/actionPermission";
import {
  buildPermissionTable,
  permissionChanges,
  permissionKey,
  type PermissionDraft,
} from "@/features/project/utils/actionPermissionRules";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";
import { formatLabel } from "@/shared/i18n/store";

interface LoadedPermissions {
  permissions: ActionPermission[];
  actors: ProjectActor[];
  features: ProjectFeature[];
}

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; data: LoadedPermissions };

type Notice = { tone: "ok" | "error"; text: string } | null;

interface ServerActionPermissionCardProps {
  projectId: number;
  /** PM이면 true. 아니면 같은 표를 읽기 전용으로 보여 준다 */
  editable: boolean;
  /** 게이트 승인 역할. 이 역할의 산출물 승인 권한은 잠근다 */
  gateApprover: ProjectActor | null;
  /** 프로젝트 액터 등 다른 설정이 바뀌면 다시 받는다. 저장하지 않은 변경은 남긴다 */
  refreshKey: number;
  /** 권한을 저장하면 서버의 프로젝트 version도 오르므로 다른 설정 카드를 다시 맞춘다 */
  onSaved: () => void;
}

/**
 * 역할별 권한 카드(FR-PRJ-15). 여러 칸을 바꾼 뒤 한 번에 저장한다.
 * 실제 기능의 허용 여부는 서버가 이 표로 판정한다. 다른 화면의 버튼은 아직 이 값으로 숨기지 않는다.
 */
const ServerActionPermissionCard = function ({ projectId, editable, gateApprover, refreshKey, onSaved }: ServerActionPermissionCardProps) {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [draft, setDraft] = useState<PermissionDraft>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const loadRef = useRef<AbortController | null>(null);
  const saveRef = useRef<AbortController | null>(null);
  const titleId = useId();

  const load = useCallback(async () => {
    loadRef.current?.abort();
    const controller = new AbortController();
    loadRef.current = controller;
    const { signal } = controller;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    const [permissions, detail] = await Promise.all([fetchActionPermissions({ projectId, signal }), fetchProjectDetail({ projectId, signal })]);
    if (signal.aborted) return;
    if (permissions.ok === false) return setState({ phase: "error", message: interpretSettingsFailure(permissions.failure).message });
    if (detail.ok === false) return setState({ phase: "error", message: interpretSettingsFailure(detail.failure).message });
    setState({ phase: "ready", data: { permissions: permissions.data, actors: detail.data.actors, features: detail.data.features } });
  }, [projectId]);

  useEffect(() => {
    void load();
    return () => loadRef.current?.abort();
  }, [load, refreshKey]);

  useEffect(() => () => saveRef.current?.abort(), []);

  const data = state.phase === "ready" ? state.data : null;
  const table = useMemo(() => (data ? buildPermissionTable(data) : null), [data]);

  if (state.phase === "error") {
    return (
      <section className="card px-4 py-6 text-center" role="alert">
        <p className="text-[12px] text-foreground-800">{ACTION_PERMISSION_TEXT.loadFailed}</p>
        <p className="mt-1 text-[11px] text-foreground-600">{state.message}</p>
        <button type="button" className="btn-outline mt-3" onClick={() => void load()}>
          {ACTION_PERMISSION_TEXT.retry}
        </button>
      </section>
    );
  }
  if (!data || !table) {
    return (
      <section className="card px-4 py-6 text-center text-[12px] text-foreground-500" role="status">
        {ACTION_PERMISSION_TEXT.loading}
      </section>
    );
  }

  // 고른 뒤 승인 역할이 바뀌어 잠긴 칸의 값은 버린다. 남겨 두면 바꿀 수도 저장할 수도 없다
  const lockedKey = gateApprover === null ? null : permissionKey({ actor: gateApprover, action: "deliverableReview" });
  const activeDraft = Object.fromEntries(Object.entries(draft).filter(([key]) => key !== lockedKey));
  const changes = permissionChanges(table, activeDraft);

  const change = (cell: ActionPermission, scope: PermissionScope) => {
    setDraft((prev) => ({ ...prev, [permissionKey(cell)]: scope }));
    setNotice(null);
  };

  const cancel = () => {
    setDraft({});
    setNotice(null);
  };

  const save = async () => {
    if (!editable || saving || changes.length === 0) return;
    setSaving(true);
    setNotice(null);
    const controller = new AbortController();
    saveRef.current = controller;
    const result = await updateActionPermissions({ projectId, changes, signal: controller.signal });
    if (controller.signal.aborted) return;
    setSaving(false);
    if (result.ok === false) {
      setNotice({ tone: "error", text: interpretSettingsFailure(result.failure).message });
      // 서버가 거부했으면 액터·권한이 그사이 바뀐 것일 수 있어 표를 다시 받는다. 고른 값은 남는다
      if (result.failure.kind === "http" && result.failure.status < 500) void load();
      return;
    }
    // 저장 전에 시작한 조회가 늦게 와서 옛 값으로 덮지 않게 한다
    loadRef.current?.abort();
    setState({ phase: "ready", data: { ...data, permissions: result.data } });
    setDraft({});
    setNotice({ tone: "ok", text: ACTION_PERMISSION_TEXT.saved });
    onSaved();
  };

  return (
    <section className="card overflow-hidden" aria-labelledby={titleId}>
      <div className="border-b border-background-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 id={titleId} className="text-[13px] font-semibold text-foreground-950">
            {ACTION_PERMISSION_TEXT.title}
          </h4>
          {!editable && <span className="text-[10.5px] text-foreground-500">{ACTION_PERMISSION_TEXT.readOnlyNote}</span>}
        </div>
        <p className="mt-1 text-[11px] leading-4 text-foreground-600">{ACTION_PERMISSION_TEXT.hint}</p>
      </div>

      <ActionPermissionTable table={table} draft={activeDraft} editable={editable} disabled={saving} gateApprover={gateApprover} onChange={change} />

      {notice && (
        <p
          role="status"
          className={`mx-4 my-3 rounded-md border px-2.5 py-2 text-[11px] leading-4 ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}
        >
          {notice.text}
        </p>
      )}

      {editable && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-background-200 px-4 py-3">
          {changes.length > 0 && <span className="mr-auto text-[11px] text-foreground-700">{formatLabel(ACTION_PERMISSION_TEXT.pending, { count: changes.length })}</span>}
          <button type="button" className="btn-outline whitespace-nowrap" onClick={cancel} disabled={saving || changes.length === 0}>
            {ACTION_PERMISSION_TEXT.cancel}
          </button>
          <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void save()} disabled={saving || changes.length === 0}>
            {saving ? ACTION_PERMISSION_TEXT.saving : ACTION_PERMISSION_TEXT.save}
          </button>
        </div>
      )}
    </section>
  );
};

export default ServerActionPermissionCard;
