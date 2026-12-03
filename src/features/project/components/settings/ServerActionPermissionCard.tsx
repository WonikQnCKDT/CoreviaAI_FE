import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  fetchActionPermissions,
  updateActionPermissions,
  type ActionPermission,
  type PermissionScope,
} from "@/features/project/api/actionPermissionApi";
import { fetchProjectDetail, type ProjectActor, type ProjectFeature } from "@/features/project/api/projectApi";
import { ACTION_PERMISSION_TEXT, PERMISSION_LOCK_LABEL, PERMISSION_SCOPE_LABEL, PROJECT_ACTION_LABEL } from "@/features/project/i18n/actionPermission";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import {
  buildPermissionTable,
  permissionChanges,
  permissionKey,
  permissionLock,
  type PermissionDraft,
} from "@/features/project/utils/actionPermissionRules";
import { actorLabel } from "@/features/project/utils/memberRules";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";
import { formatLabel } from "@/shared/i18n/store";

interface LoadedPermissions {
  permissions: ActionPermission[];
  actors: ProjectActor[];
  features: ProjectFeature[];
}

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; data: LoadedPermissions };

type Notice = { tone: "ok" | "error"; text: string } | null;

const SCOPES: PermissionScope[] = ["all", "own", "none"];

interface ServerActionPermissionCardProps {
  projectId: number;
  /** PM이면 true. 아니면 같은 표를 읽기 전용으로 보여 준다 */
  editable: boolean;
  /** 프로젝트 액터 등 다른 설정이 바뀌면 다시 받는다. 저장하지 않은 변경은 남긴다 */
  refreshKey: number;
  /** 권한을 저장하면 서버의 프로젝트 version도 오르므로 다른 설정 카드를 다시 맞춘다 */
  onSaved: () => void;
}

/**
 * 역할별 권한 카드(FR-PRJ-15). 여러 칸을 바꾼 뒤 한 번에 저장한다.
 * 서버가 이 표를 아직 실제 기능에 쓰지 않으므로(2026-12-03) 화면도 이 값으로 버튼을 숨기지 않는다.
 */
const ServerActionPermissionCard = function ({ projectId, editable, refreshKey, onSaved }: ServerActionPermissionCardProps) {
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

  const changes = permissionChanges(table, draft);
  const changedKeys = new Set(changes.map(permissionKey));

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

  const renderCell = (cell: ActionPermission | null) => {
    if (cell === null) return <span className="text-foreground-500">{ACTION_PERMISSION_TEXT.noCell}</span>;
    const lock = permissionLock(cell);
    if (lock !== null) {
      return (
        <span className="inline-flex items-center gap-1 text-foreground-600" title={PERMISSION_LOCK_LABEL[lock]}>
          {PERMISSION_SCOPE_LABEL[cell.scope]}
          <i className="ri-lock-2-line" aria-hidden="true" />
          <span className="sr-only">{PERMISSION_LOCK_LABEL[lock]}</span>
        </span>
      );
    }
    if (!editable) return PERMISSION_SCOPE_LABEL[cell.scope];
    const changed = changedKeys.has(permissionKey(cell));
    return (
      <span className="inline-flex items-center gap-1">
        <select
          className={`field w-[76px] text-[12px] ${changed ? "border-primary-500 font-semibold" : ""}`}
          aria-label={formatLabel(ACTION_PERMISSION_TEXT.cellLabel, { action: PROJECT_ACTION_LABEL[cell.action], actor: actorLabel(cell.actor) })}
          value={draft[permissionKey(cell)] ?? cell.scope}
          disabled={saving}
          onChange={(e) => change(cell, e.target.value as PermissionScope)}
        >
          {SCOPES.map((scope) => (
            <option key={scope} value={scope}>
              {PERMISSION_SCOPE_LABEL[scope]}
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
    <section className="card overflow-hidden" aria-labelledby={titleId}>
      <div className="border-b border-background-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 id={titleId} className="text-[13px] font-semibold text-foreground-950">
            {ACTION_PERMISSION_TEXT.title}
          </h4>
          {!editable && <span className="text-[10.5px] text-foreground-500">{ACTION_PERMISSION_TEXT.readOnlyNote}</span>}
        </div>
        <p className="mt-1 text-[11px] leading-4 text-foreground-600">{ACTION_PERMISSION_TEXT.hint}</p>
        <p className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-4 text-amber-900">
          <i className="ri-information-line" aria-hidden="true" />
          {ACTION_PERMISSION_TEXT.notApplied}
        </p>
      </div>

      {table.groups.length === 0 ? (
        <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{ACTION_PERMISSION_TEXT.empty}</p>
      ) : (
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
      )}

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
