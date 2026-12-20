import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import DateBox from "@/features/mywork/components/DateBox";
import { fetchWorklogs, type Worklog } from "@/features/mywork/api/scheduleApi";
import { JOURNAL_SUMMARY_TEXT, WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { interpretScheduleFailure } from "@/features/mywork/utils/scheduleRules";
import { validateWorklogRange } from "@/features/mywork/utils/worklogRangeRules";
import { notesTagSearchPath } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";
import { addDays, formatDate, weekdayOf } from "@/utils/date";

/** 처음 조회 기간: 오늘을 포함한 최근 7일 */
const DEFAULT_RANGE_DAYS = 7;

type ListState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; logs: Worklog[] };

interface ServerWorklogListPanelProps {
  today: string;
  /** 왼쪽에서 보고 있는 날짜(목록에서 강조) */
  selectedDate: string;
  /** 일지 목록을 누르면 그날 일지를 연다 */
  onSelectDate: (date: string) => void;
  /** 일지를 저장하면 올려 목록을 다시 받는다 */
  refreshKey: number;
}

/**
 * 업무일지 오른쪽 영역: 조회 기간·일지 건수·일지 목록(GET /api/me/worklogs, 양끝 포함)과 노트 화면의 업무일지 노트로 가는 버튼.
 * AI 요약은 프로젝트 보고서 탭(진행·주간 보고서)이 맡아 이 화면에서 뺐다(SCRUM-126).
 * 본문은 텍스트로만 그린다(HTML로 해석하지 않음).
 */
export default function ServerWorklogListPanel({ today, selectedDate, onSelectDate, refreshKey }: ServerWorklogListPanelProps) {
  const [from, setFrom] = useState(() => addDays(today, -(DEFAULT_RANGE_DAYS - 1)));
  const [to, setTo] = useState(today);
  const [list, setList] = useState<ListState>({ phase: "loading" });
  const listControllerRef = useRef<AbortController | null>(null);
  const rangeError = validateWorklogRange(from, to);

  const loadList = useCallback(() => {
    listControllerRef.current?.abort();
    if (validateWorklogRange(from, to)) return;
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

  useEffect(() => () => listControllerRef.current?.abort(), []);

  /** 순서가 틀린 기간은 고치지 않고 안내만 한다(조회는 막힌다) */
  const changeFrom = (value: string) => {
    if (value) setFrom(value);
  };
  const changeTo = (value: string) => {
    if (value) setTo(value);
  };

  const logs = list.phase === "ready" ? list.logs : [];

  return (
    <section className="space-y-4" aria-label={JOURNAL_SUMMARY_TEXT.rangeTitle}>
      <div className="card px-4 py-4">
        <p className="text-[12px] font-medium text-foreground-600">{JOURNAL_SUMMARY_TEXT.rangeTitle}</p>
        <div className="mt-2 flex items-center gap-2">
          <DateBox label={JOURNAL_SUMMARY_TEXT.rangeStart} value={from} onChange={changeFrom} />
          <span className="shrink-0 text-[13px] text-foreground-400" aria-hidden="true">
            ~
          </span>
          <DateBox label={JOURNAL_SUMMARY_TEXT.rangeEnd} value={to} onChange={changeTo} />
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
          <Link
            to={notesTagSearchPath("WORKLOG")}
            title={JOURNAL_SUMMARY_TEXT.openNotesHint}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-background-300 bg-background-50 px-3 py-1.5 text-[12px] font-semibold text-foreground-800 transition hover:border-primary-300 hover:bg-primary-50"
          >
            <i className="ri-sticky-note-line text-[14px] text-primary-500" aria-hidden="true" />
            {JOURNAL_SUMMARY_TEXT.openNotes}
          </Link>
        </div>
      </div>

      {!rangeError && (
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
