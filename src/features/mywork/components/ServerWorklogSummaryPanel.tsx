import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import DateBox from "@/features/mywork/components/DateBox";
import JournalSummaryCards from "@/features/mywork/components/JournalSummaryCards";
import { fetchWorklogs, type Worklog } from "@/features/mywork/api/scheduleApi";
import { summarizeWorklogs, type WorklogSummary } from "@/features/mywork/api/worklogSummaryApi";
import { JOURNAL_SUMMARY_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { interpretScheduleFailure } from "@/features/mywork/utils/scheduleRules";
import { interpretSummaryFailure, isEmptySummary, toSummaryCards, validateSummaryRange } from "@/features/mywork/utils/worklogSummaryRules";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, formatDate, weekdayOf } from "@/utils/date";

/** 처음 조회 기간: 오늘을 포함한 최근 7일(데모 업무일지 화면과 같다) */
const DEFAULT_RANGE_DAYS = 7;

type ListState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; logs: Worklog[] };
type SummaryState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; summary: WorklogSummary };

interface ServerWorklogSummaryPanelProps {
  today: string;
  /** 왼쪽에서 보고 있는 날짜(목록에서 강조) */
  selectedDate: string;
  /** 일지 목록·근거 링크를 누르면 그날 일지를 연다 */
  onSelectDate: (date: string) => void;
  /** 일지를 저장하면 올려 목록을 다시 받는다 */
  refreshKey: number;
}

/**
 * api 모드 업무일지 오른쪽 영역(Figma '업무일지 AI 요약 화면'): 조회 기간·일지 건수·AI 요약.
 * 목록은 GET /api/me/worklogs(양끝 포함), 요약은 POST /api/me/worklogs/summary(SCRUM-126, AI 초안).
 * 요약 항목마다 근거 일지 날짜를 원본 링크로 보이고, 작성하지 않은 날·내용이 빈 날·AI 경고를 함께 안내한다.
 * 본문·요약은 텍스트로만 그린다(HTML로 해석하지 않음).
 */
export default function ServerWorklogSummaryPanel({ today, selectedDate, onSelectDate, refreshKey }: ServerWorklogSummaryPanelProps) {
  const [from, setFrom] = useState(() => addDays(today, -(DEFAULT_RANGE_DAYS - 1)));
  const [to, setTo] = useState(today);
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const [summary, setSummary] = useState<SummaryState>({ phase: "idle" });
  const listControllerRef = useRef<AbortController | null>(null);
  const summaryControllerRef = useRef<AbortController | null>(null);
  const rangeError = validateSummaryRange(from, to);

  const loadList = useCallback(() => {
    listControllerRef.current?.abort();
    if (validateSummaryRange(from, to)) return;
    const controller = new AbortController();
    listControllerRef.current = controller;
    setList({ phase: "loading" });
    fetchWorklogs({ from, to, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setList(
        result.ok === true
          ? { phase: "ready", logs: [...result.data].reverse() }
          : { phase: "error", message: interpretScheduleFailure("load", result.failure).message },
      );
    });
  }, [from, to]);

  useEffect(() => {
    loadList();
  }, [loadList, refreshKey]);

  useEffect(
    () => () => {
      listControllerRef.current?.abort();
      summaryControllerRef.current?.abort();
    },
    [],
  );

  const closeSummary = () => {
    summaryControllerRef.current?.abort();
    setSummary({ phase: "idle" });
  };

  /** 기간을 바꾸면 이전 요약은 다른 기간의 것이라 닫는다. 시작이 종료를 넘으면 반대쪽을 같이 옮긴다 */
  const changeFrom = (value: string) => {
    if (!value) return;
    setFrom(value);
    if (value > to) setTo(value);
    closeSummary();
  };
  const changeTo = (value: string) => {
    if (!value) return;
    setTo(value);
    if (value < from) setFrom(value);
    closeSummary();
  };

  const summarize = async () => {
    if (rangeError || summary.phase === "loading") return;
    summaryControllerRef.current?.abort();
    const controller = new AbortController();
    summaryControllerRef.current = controller;
    setSummary({ phase: "loading" });
    const result = await summarizeWorklogs({ from, to, signal: controller.signal });
    if (controller.signal.aborted) return;
    setSummary(result.ok === true ? { phase: "ready", summary: result.data } : { phase: "error", message: interpretSummaryFailure(result.failure) });
  };

  const logs = list.phase === "ready" ? list.logs : [];
  const summarizing = summary.phase === "loading";

  const renderSummary = (data: WorklogSummary) => {
    const notes = [
      ...data.warnings,
      ...(data.missingDates.length > 0
        ? [formatLabel(JOURNAL_SUMMARY_TEXT.missingDates, { count: data.missingDates.length, dates: data.missingDates.join(", ") })]
        : []),
      ...(data.insufficientDates.length > 0
        ? [formatLabel(JOURNAL_SUMMARY_TEXT.insufficientDates, { count: data.insufficientDates.length, dates: data.insufficientDates.join(", ") })]
        : []),
    ];
    return (
      <>
        {isEmptySummary(data) ? (
          <div className="card">
            <EmptyState icon="ri-file-text-line" title={JOURNAL_SUMMARY_TEXT.noContent} />
          </div>
        ) : (
          <JournalSummaryCards data={toSummaryCards(data, logs.length)} onClose={closeSummary} onOpenSource={onSelectDate} />
        )}
        {notes.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3" aria-label={JOURNAL_SUMMARY_TEXT.warningsTitle}>
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-800">
              <i className="ri-error-warning-line" aria-hidden="true" />
              {JOURNAL_SUMMARY_TEXT.warningsTitle}
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12px] leading-5 text-amber-900">
              {/* AI 경고는 같은 문구가 반복될 수 있어 순서로 구분한다(목록은 응답마다 새로 그린다) */}
              {notes.map((note, index) => (
                <li key={index} className="break-words">
                  {note}
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  };

  return (
    <section className="space-y-4" aria-label={JOURNAL_SUMMARY_TEXT.resultTitle}>
      <div className="card px-4 py-4">
        <p className="text-[12px] font-medium text-foreground-600">{JOURNAL_SUMMARY_TEXT.rangeTitle}</p>
        <div className="mt-2 flex items-center gap-2">
          <DateBox label={JOURNAL_SUMMARY_TEXT.rangeStart} value={from} max={to} onChange={changeFrom} />
          <span className="shrink-0 text-[13px] text-foreground-400" aria-hidden="true">
            ~
          </span>
          <DateBox label={JOURNAL_SUMMARY_TEXT.rangeEnd} value={to} min={from} onChange={changeTo} />
        </div>
        {rangeError && (
          <p role="alert" className="mt-2 text-[11.5px] text-rose-600">
            {rangeError}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[12.5px] text-foreground-500">
            {/* 건수 숫자만 굵게 보인다(Figma). 문구 안의 {count} 자리를 기준으로 나눈다 */}
            {JOURNAL_SUMMARY_TEXT.journalCount.split("{count}").map((part, index) => (
              <span key={index}>
                {index > 0 && <span className="font-semibold tabular-nums text-foreground-900">{list.phase === "ready" ? logs.length : "-"}</span>}
                {part}
              </span>
            ))}
          </p>
          <button
            type="button"
            onClick={() => void summarize()}
            disabled={summarizing || Boolean(rangeError)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-background-300 bg-background-50 px-3 py-1.5 text-[12px] font-semibold text-foreground-800 transition hover:border-primary-300 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <i
              className={summarizing ? "ri-loader-4-line animate-spin text-[14px] text-primary-500 motion-reduce:animate-none" : "ri-sparkling-2-line text-[14px] text-primary-500"}
              aria-hidden="true"
            />
            {summarizing ? JOURNAL_SUMMARY_TEXT.summarizing : JOURNAL_SUMMARY_TEXT.summarize}
          </button>
        </div>
      </div>

      {summary.phase === "loading" && (
        <div className="card px-5 py-6" role="status">
          <p className="flex items-center gap-2 text-[12px] font-medium text-foreground-800">
            <i className="ri-loader-4-line animate-spin text-primary-500 motion-reduce:animate-none" aria-hidden="true" />
            {JOURNAL_SUMMARY_TEXT.analyzing}
          </p>
          <div className="mt-3 space-y-2" aria-hidden="true">
            <div className="h-2.5 w-3/4 animate-pulse rounded bg-background-200 motion-reduce:animate-none" />
            <div className="h-2.5 w-full animate-pulse rounded bg-background-200 motion-reduce:animate-none" />
            <div className="h-2.5 w-2/3 animate-pulse rounded bg-background-200 motion-reduce:animate-none" />
          </div>
        </div>
      )}

      {summary.phase === "error" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] text-rose-700">
          <span>{summary.message}</span>
          <span className="flex shrink-0 items-center gap-3">
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => void summarize()}>
              {WORKLOG_TEXT.retry}
            </button>
            <button type="button" className="underline underline-offset-2" onClick={closeSummary}>
              {JOURNAL_SUMMARY_TEXT.backToList}
            </button>
          </span>
        </div>
      )}

      {summary.phase === "ready" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-background-200 bg-background-100 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground-900">
              <i className="ri-sparkling-2-line text-[14px] text-primary-500" aria-hidden="true" />
              {JOURNAL_SUMMARY_TEXT.resultTitle}
            </p>
            <button
              type="button"
              onClick={closeSummary}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-background-300 bg-background-50 px-2.5 py-1.5 text-[11.5px] font-medium text-foreground-700 transition hover:border-primary-300 hover:bg-primary-50"
            >
              <i className="ri-arrow-left-line text-[13px]" aria-hidden="true" />
              {JOURNAL_SUMMARY_TEXT.backToList}
            </button>
          </div>
          {renderSummary(summary.summary)}
        </div>
      )}

      {(summary.phase === "idle" || summary.phase === "error") && !rangeError && (
        <div className="space-y-3">
          {list.phase === "loading" && (
            <p role="status" className="py-8 text-center text-[13px] text-foreground-500">
              {WORKLOG_TEXT.loading}
            </p>
          )}
          {list.phase === "error" && (
            <div className="card">
              <EmptyState
                tone="danger"
                icon="ri-error-warning-line"
                title={JOURNAL_SUMMARY_TEXT.listLoadFailed}
                description={list.message}
                action={
                  <button type="button" className="btn-outline" onClick={loadList}>
                    {WORKLOG_TEXT.retry}
                  </button>
                }
              />
            </div>
          )}
          {list.phase === "ready" && logs.length === 0 && (
            <div className="card">
              <EmptyState icon="ri-file-text-line" title={JOURNAL_SUMMARY_TEXT.listEmpty} description={JOURNAL_SUMMARY_TEXT.emptyHint} />
            </div>
          )}
          {logs.map((log) => (
            <button
              key={log.logDate}
              type="button"
              aria-label={formatLabel(JOURNAL_SUMMARY_TEXT.openLog, { date: log.logDate })}
              aria-current={log.logDate === selectedDate ? "date" : undefined}
              onClick={() => onSelectDate(log.logDate)}
              className={`card block w-full cursor-pointer px-4 py-3 text-left transition hover:border-primary-300 ${
                log.logDate === selectedDate ? "border-primary-400" : ""
              }`}
            >
              <span className="flex items-center gap-2 text-[12px] font-semibold text-foreground-950">
                {formatDate(log.logDate)}
                <span className="text-[11px] font-normal text-foreground-500">{weekdayOf(log.logDate)}</span>
              </span>
              <span className="mt-1.5 line-clamp-3 block whitespace-pre-wrap break-words text-[12.5px] leading-6 text-foreground-700">
                {log.content.trim() === "" ? JOURNAL_SUMMARY_TEXT.emptyContent : log.content}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
