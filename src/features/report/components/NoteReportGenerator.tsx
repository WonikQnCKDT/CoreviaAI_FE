import { ProcessingSpinner } from "@/components/ui/ProcessingStatus";
import { useCallback, useEffect, useRef, useState } from "react";
import { createReportDraft, fetchReportSources, REPORT_NOTE_MAX, type NoteReport, type NoteReportKind, type ReportSource } from "@/features/report/api/noteReportApi";
import ReportEditorModal, { type EditorSource } from "@/features/report/components/ReportEditorModal";
import { REPORT_GEN_TEXT as T, REPORT_KIND_TEXT } from "@/features/report/i18n/ko";
import { NOTE_TAG_LABEL } from "@/features/note/i18n/ko";
import { commonFailureText, formatDay, isHttp, KIND_TAG, mondayOf, shiftDays } from "@/features/report/utils/reportRules";
import { TONE } from "@/features/risk/utils/riskFormat";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 노트로 만드는 보고서(진행·주간·회의록)의 자료 고르기와 초안 생성(명세 11 sources·drafts).
 * 프로젝트 노트는 처음부터 골라 두고, 개인 노트는 사용자가 따로 고른다(selectedByDefault).
 * 초안 생성은 호출마다 새 초안이 생기므로 진행 중에는 버튼을 막고, 창을 닫으면 요청을 취소한다.
 */

type Sources = { status: "loading" } | { status: "error"; failure: ApiFailure } | { status: "ready"; personal: ReportSource[]; project: ReportSource[] };

interface Props {
  projectId: number;
  projectName: string;
  projectStart: string;
  kind: NoteReportKind;
  today: string;
  /** 만들 수 없는 이유(보관·권한 등). 있으면 버튼을 막고 안내한다 */
  blockedReason: string | null;
  authorName: (id: number | null) => string;
  onSaved: (report: NoteReport) => void;
}

const draftFailureText = (failure: ApiFailure) => {
  if (failure.kind === "timeout" || isHttp(failure, 504)) return T.aiTimeout;
  if (isHttp(failure, 502) || isHttp(failure, 503)) return T.aiFailed;
  if (isHttp(failure, 400)) return T.invalid;
  if (isHttp(failure, 403)) return T.forbidden;
  if (isHttp(failure, 404, "NOTE_NOT_FOUND")) return T.noteNotFound;
  if (isHttp(failure, 409, "REQUEST_ID_CONFLICT")) return T.conflict;
  return commonFailureText(failure);
};

function SourceGroup({
  title,
  icon,
  badge,
  items,
  selected,
  tag,
  authorName,
  onToggle,
}: {
  title: string;
  icon: string;
  badge: string;
  items: ReportSource[];
  selected: Set<number>;
  tag: string;
  authorName: Props["authorName"];
  onToggle: (id: number) => void;
}) {
  return (
    <section className="mt-3">
      <h4 className="flex items-center justify-between text-[12px] font-semibold text-foreground-800">
        <span className="inline-flex items-center gap-1.5">
          <i className={icon} aria-hidden="true" /> {title}
        </span>
        <span className="text-[11px] font-normal text-foreground-500">{formatLabel(T.groupCount, { count: items.length })}</span>
      </h4>
      {items.length === 0 ? (
        <p className="mt-1.5 rounded-lg border border-dashed border-background-300 px-3 py-3 text-[11.5px] text-foreground-500">{formatLabel(T.emptyGroup, { tag })}</p>
      ) : (
        <ul className="mt-1.5 max-h-72 divide-y divide-background-200 overflow-y-auto rounded-lg border border-background-200 bg-background-100">
          {items.map((item) => (
            <li key={item.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-background-200/60">
                <input type="checkbox" className="h-4 w-4 shrink-0" checked={selected.has(item.id)} onChange={() => onToggle(item.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-foreground-900">{item.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                    <span className="rounded border border-background-300 bg-background-50 px-1.5 py-0.5 font-medium text-foreground-700">{badge}</span>
                    <span className="text-foreground-500">#{tag}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-foreground-500">{formatLabel(T.sourceMeta, { date: formatDay(item.date), author: authorName(item.authorId) })}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function NoteReportGenerator({ projectId, projectName, projectStart, kind, today, blockedReason, authorName, onSaved }: Props) {
  const thisWeek = mondayOf(today);
  const [week, setWeek] = useState(thisWeek);
  const [sources, setSources] = useState<Sources>({ status: "loading" });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<EditorSource | null>(null);
  const generation = useRef<AbortController | null>(null);
  const tag = NOTE_TAG_LABEL[KIND_TAG[kind]];
  const weekParam = kind === "WEEKLY" ? week : undefined;

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setSources({ status: "loading" });
    const query = { projectId, kind, week: weekParam, signal: controller.signal };
    Promise.all([fetchReportSources({ ...query, personal: true }), fetchReportSources({ ...query, personal: false })]).then(([personal, project]) => {
      if (controller.signal.aborted) return;
      if (personal.ok === false) return setSources({ status: "error", failure: personal.failure });
      if (project.ok === false) return setSources({ status: "error", failure: project.failure });
      setSources({ status: "ready", personal: personal.data, project: project.data });
      setSelected(new Set([...personal.data, ...project.data].filter((item) => item.selectedByDefault).map((item) => item.id)));
    });
    return () => controller.abort();
  }, [projectId, kind, weekParam, attempt]);

  // 화면을 떠나면 진행 중인 생성 요청을 취소한다
  useEffect(() => () => generation.current?.abort(), []);

  const shown = sources.status === "ready" ? [...sources.personal, ...sources.project] : [];
  const picked = shown.filter((item) => selected.has(item.id));
  const dates = picked.map((item) => item.date).filter(Boolean).sort();
  const period =
    kind === "WEEKLY"
      ? { start: week, end: shiftDays(week, 6) }
      : dates.length === 0
        ? null
        : { start: dates[0], end: kind === "PROGRESS" ? today : dates[dates.length - 1] };

  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const generate = async () => {
    if (generation.current || blockedReason) return;
    if (picked.length === 0) return setNotice(T.selectSome);
    if (picked.length > REPORT_NOTE_MAX) return setNotice(formatLabel(T.tooMany, { max: REPORT_NOTE_MAX }));
    setNotice("");
    const controller = new AbortController();
    generation.current = controller;
    setEditor({ phase: "generating", kind });
    const result = await createReportDraft({ projectId, kind, week: weekParam, noteIds: picked.map((item) => item.id), signal: controller.signal });
    generation.current = null;
    if (controller.signal.aborted) return;
    if (result.ok === true) return setEditor({ phase: "ready", report: result.data });
    setEditor(null);
    setNotice(draftFailureText(result.failure));
    if (isHttp(result.failure, 404, "NOTE_NOT_FOUND") || isHttp(result.failure, 409, "REQUEST_ID_CONFLICT")) reload();
  };

  const closeEditor = () => {
    generation.current?.abort();
    generation.current = null;
    setEditor(null);
  };

  const busy = editor?.phase === "generating";
  const canNext = shiftDays(week, 7) <= today;
  const canPrev = shiftDays(week, 6) >= projectStart;

  return (
    <div className="card px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-background-200 pb-3">
        <div>
          <p className="text-[11.5px] font-medium text-foreground-600">{T.period}</p>
          <p className="mt-1 text-[14px] font-semibold text-foreground-950">
            {period ? formatLabel(T.periodValue, { start: formatDay(period.start), end: formatDay(period.end) }) : T.periodPending}
          </p>
          <p className="mt-1 text-[11px] text-foreground-500">{REPORT_KIND_TEXT[`${kind}_period`]}</p>
          {kind === "WEEKLY" && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className="btn-outline py-1 text-[11.5px]" onClick={() => setWeek(shiftDays(week, -7))} disabled={!canPrev}>
                <i className="ri-arrow-left-s-line" aria-hidden="true" /> {T.prevWeek}
              </button>
              <button type="button" className="btn-outline py-1 text-[11.5px]" onClick={() => setWeek(shiftDays(week, 7))} disabled={!canNext}>
                {T.nextWeek} <i className="ri-arrow-right-s-line" aria-hidden="true" />
              </button>
              <button type="button" className="btn-outline py-1 text-[11.5px]" onClick={() => setWeek(thisWeek)} disabled={week === thisWeek}>
                {T.thisWeek}
              </button>
            </div>
          )}
        </div>
        <button type="button" className="btn-primary" onClick={() => void generate()} disabled={Boolean(blockedReason) || busy || sources.status !== "ready"} aria-busy={busy}>
          {busy ? <ProcessingSpinner /> : <i className="ri-sparkling-2-line" aria-hidden="true" />} {busy ? T.generating : T.generate}
        </button>
      </div>

      {blockedReason && <p className={`mt-3 rounded-lg border px-3 py-2 text-[12px] ${TONE.neutral}`}>{blockedReason}</p>}
      {notice && (
        <p role="alert" className={`mt-3 rounded-lg border px-3 py-2 text-[12px] ${TONE.danger}`}>
          {notice}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-foreground-950">
          {T.sources}{" "}
          {sources.status === "ready" && <span className="text-[11.5px] font-normal text-foreground-500">{formatLabel(T.selectedCount, { selected: picked.length, total: shown.length })}</span>}
        </h3>
        {sources.status === "ready" && shown.length > 0 && (
          <div className="flex gap-1">
            <button type="button" className="rounded px-2 py-1 text-[11.5px] font-semibold text-foreground-700 hover:bg-background-200" onClick={() => setSelected(new Set(shown.map((item) => item.id)))}>
              {T.selectAll}
            </button>
            <button type="button" className="rounded px-2 py-1 text-[11.5px] font-semibold text-foreground-700 hover:bg-background-200" onClick={() => setSelected(new Set())}>
              {T.clearAll}
            </button>
          </div>
        )}
      </div>
      <p className="mt-0.5 text-[11px] text-foreground-600">{formatLabel(T.sourceTag, { tag })}</p>

      {sources.status === "loading" && (
        <p role="status" className="py-8 text-center text-[12px] text-foreground-500">
          {T.sourcesLoading}
        </p>
      )}
      {sources.status === "error" && (
        <div className="mt-3 space-y-2">
          <p role="alert" className={`rounded-lg border px-3 py-2 text-[12px] ${TONE.danger}`}>
            {T.sourcesFailed} {commonFailureText(sources.failure)}
          </p>
          <button type="button" className="btn-outline py-1 text-[12px]" onClick={reload}>
            {T.retry}
          </button>
        </div>
      )}
      {sources.status === "ready" && (
        <>
          <SourceGroup title={T.personalGroup} icon="ri-lock-line" badge={T.personalBadge} items={sources.personal} selected={selected} tag={tag} authorName={authorName} onToggle={toggle} />
          <SourceGroup title={T.projectGroup} icon="ri-file-text-line" badge={T.projectBadge} items={sources.project} selected={selected} tag={tag} authorName={authorName} onToggle={toggle} />
          <p className="mt-2 text-[11px] text-foreground-500">{shown.length === 0 ? formatLabel(T.tagHint, { tag }) : T.hint}</p>
          {kind !== "MEETING" && period && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-foreground-600">
              <i className="ri-alarm-warning-line" aria-hidden="true" /> {formatLabel(T.riskIncluded, { start: formatDay(period.start), end: formatDay(period.end) })}
            </p>
          )}
        </>
      )}

      {editor && (
        <ReportEditorModal
          projectId={projectId}
          projectName={projectName}
          source={editor}
          onClose={closeEditor}
          onSaved={(report) => {
            setEditor(null);
            onSaved(report);
          }}
        />
      )}
    </div>
  );
}
