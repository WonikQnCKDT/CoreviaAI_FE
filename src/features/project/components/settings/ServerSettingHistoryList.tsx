import { useCallback, useEffect, useId, useRef, useState } from "react";
import { fetchProjectSettingHistories, type ProjectSettingHistory } from "@/features/project/api/projectApi";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import { formatOccurredAt } from "@/features/project/utils/memberRules";
import { describeSettingChange } from "@/features/project/utils/settingRules";
import { formatLabel } from "@/shared/i18n/store";

/** 한 번에 받는 이력 수 */
export const SETTING_HISTORY_PAGE_SIZE = 20;

type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; items: ProjectSettingHistory[]; nextCursor: string | null; hasNext: boolean; moreFailed: boolean };

interface ServerSettingHistoryListProps {
  projectId: number;
  /** 값이 바뀌면 처음부터 다시 받는다(설정 저장 직후) */
  refreshKey: number;
}

/** 설정 변경 이력 (GET .../setting-histories, 최신순 커서 목록). 변경 전·후 값과 처리자·일시를 보여 준다. */
const ServerSettingHistoryList = function ({ projectId, refreshKey }: ServerSettingHistoryListProps) {
  const [state, setState] = useState<ListState>({ phase: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const titleId = useId();

  const reload = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    fetchProjectSettingHistories({ projectId, size: SETTING_HISTORY_PAGE_SIZE, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        setState({ phase: "error", message: PROJECT_SETTINGS_HISTORY_TEXT.failed });
        return;
      }
      const { items, nextCursor, hasNext } = result.data;
      setState({ phase: "ready", items, nextCursor, hasNext, moreFailed: false });
    });
  }, [projectId]);

  useEffect(() => {
    reload();
    return () => controllerRef.current?.abort();
  }, [reload, refreshKey]);

  const loadMore = () => {
    if (state.phase !== "ready" || !state.hasNext || !state.nextCursor || loadingMore) return;
    const { nextCursor } = state;
    setLoadingMore(true);
    fetchProjectSettingHistories({ projectId, cursor: nextCursor, size: SETTING_HISTORY_PAGE_SIZE }).then((result) => {
      setLoadingMore(false);
      setState((prev) => {
        if (prev.phase !== "ready") return prev;
        if (result.ok === false) return { ...prev, moreFailed: true };
        // 같은 이력이 두 번 오지 않도록 id로 거른다
        const seen = new Set(prev.items.map(({ id }) => id));
        const { items, nextCursor: next, hasNext } = result.data;
        return { ...prev, items: [...prev.items, ...items.filter(({ id }) => !seen.has(id))], nextCursor: next, hasNext, moreFailed: false };
      });
    });
  };

  return (
    <section className="card overflow-hidden" aria-labelledby={titleId}>
      <div className="border-b border-background-200 px-4 py-3">
        <h4 id={titleId} className="text-[13px] font-semibold text-foreground-950">
          {PROJECT_SETTINGS_HISTORY_TEXT.title}
        </h4>
        <p className="mt-0.5 text-[10.5px] text-foreground-500">{PROJECT_SETTINGS_HISTORY_TEXT.description}</p>
      </div>

      {state.phase === "loading" && (
        <p role="status" className="px-4 py-6 text-center text-[12px] text-foreground-500">
          {PROJECT_SETTINGS_HISTORY_TEXT.loading}
        </p>
      )}

      {state.phase === "error" && (
        <div role="alert" className="px-4 py-6 text-center">
          <p className="text-[12px] text-foreground-800">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={reload}>
            {PROJECT_SETTINGS_HISTORY_TEXT.retry}
          </button>
        </div>
      )}

      {state.phase === "ready" && state.items.length === 0 && (
        <p className="px-4 py-6 text-center text-[12px] text-foreground-500">{PROJECT_SETTINGS_HISTORY_TEXT.empty}</p>
      )}

      {state.phase === "ready" && state.items.length > 0 && (
        <>
          <ol className="divide-y divide-background-200">
            {state.items.map((history) => {
              const view = describeSettingChange(history, PROJECT_SETTINGS_HISTORY_TEXT.noValue);
              return (
                <li key={history.id} className="space-y-0.5 px-4 py-2 text-[11.5px]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-foreground-900">{view.label}</span>
                    <time className="ml-auto text-[10.5px] text-foreground-500" dateTime={history.occurredAt}>
                      {formatOccurredAt({ iso: history.occurredAt })}
                    </time>
                  </div>
                  <p className="text-foreground-700">
                    {view.before} <span aria-hidden="true">→</span> {view.after}
                  </p>
                  <p className="text-[10.5px] text-foreground-500">
                    {formatLabel(PROJECT_SETTINGS_HISTORY_TEXT.by, { name: history.changedByName || PROJECT_SETTINGS_HISTORY_TEXT.unknownName })}
                  </p>
                </li>
              );
            })}
          </ol>
          {state.moreFailed && (
            <p role="alert" className="px-4 pt-2 text-[11px] text-rose-700">
              {PROJECT_SETTINGS_HISTORY_TEXT.failed}
            </p>
          )}
          {state.hasNext && (
            <div className="px-4 py-3 text-center">
              <button type="button" className="btn-outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? PROJECT_SETTINGS_HISTORY_TEXT.loadingMore : PROJECT_SETTINGS_HISTORY_TEXT.loadMore}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default ServerSettingHistoryList;
