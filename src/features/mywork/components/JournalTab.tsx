import { useEffect, useRef, useState } from "react";
import { useDemoStore } from "@/stores/DemoStore";
import { addDays, formatDate, TODAY, weekdayOf } from "@/utils/date";
import { PriorityBadge } from "@/components/ui/Badge";
import ProgressBar from "@/components/ui/ProgressBar";
import EmptyState from "@/components/ui/EmptyState";
import InfoTip from "@/components/ui/InfoTip";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MYWORK_JOURNALTAB_TEXT } from "@/features/mywork/i18n/literal/journalTab";
import { JOURNAL_SUMMARY_TEXT } from "@/features/mywork/i18n/ko";
import JournalSummaryCards from "@/features/mywork/components/JournalSummaryCards";
import { buildJournalSummary, type JournalSummaryData } from "@/features/mywork/utils/journalSummary";
import { formatLabel } from "@/shared/i18n/store";

/** 처음 조회 기간: 오늘을 포함한 최근 7일 */
const DEFAULT_RANGE_DAYS = 7;
/** 데모 요약의 '분석 중' 표시 시간. AI 요약(SCRUM-126)이 붙으면 실제 응답 대기로 바뀐다 */
const DEMO_SUMMARY_DELAY_MS = 700;

interface DateBoxProps {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}

/** 날짜를 크게 보여 주고 칸 전체를 눌러 고르는 입력. 실제 입력은 투명한 date input이 받는다 */
function DateBox({ label, value, min, max, onChange }: DateBoxProps) {
  return (
    <label className="relative block min-w-0 flex-1 cursor-pointer rounded-xl border border-background-200 bg-background-50 px-3.5 py-3 transition hover:border-primary-300 focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100">
      <i className="ri-calendar-line text-[15px] text-foreground-400" aria-hidden="true" />
      <span className="mt-1.5 block text-[14px] font-medium tabular-nums text-foreground-950" aria-hidden="true">
        {formatDate(value)}
      </span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

export default function JournalTab({ focusRequest }: { focusRequest: number }) {
  const { journals, tasks, projects, currentUser, addJournal, setTaskStatus, openTask } = useDemoStore();
  const [startDate, setStartDate] = useState(() => addDays(TODAY, -(DEFAULT_RANGE_DAYS - 1)));
  const [endDate, setEndDate] = useState(TODAY);
  const [form, setForm] = useState({
    date: TODAY,
    content: "",
    taskId: "",
    progress: 0,
    hours: 1,
  });
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<JournalSummaryData | null>(null);
  const [loading, setLoading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const summaryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (focusRequest > 0) {
      setForm((prev) => ({ ...prev, date: TODAY }));
      textareaRef.current?.focus();
    }
  }, [focusRequest]);

  // 화면을 떠나면 남은 요약 타이머를 정리한다
  useEffect(
    () => () => {
      if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
    },
    [],
  );

  const linkableTasks = tasks.filter((t) => t.assigneeId === currentUser.id);
  const selectedTask = tasks.find((t) => t.id === form.taskId);

  const scopedJournals = journals
    .filter((j) => j.userId === currentUser.id && j.date >= startDate && j.date <= endDate)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const resetSummary = () => {
    if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
    summaryTimerRef.current = null;
    setLoading(false);
    setSummary(null);
  };

  /** 시작일이 종료일보다 늦어지면 종료일을 같이 옮긴다(반대도 같다). 빈 값은 무시한다 */
  const handleStartChange = (value: string) => {
    if (!value) return;
    setStartDate(value);
    if (value > endDate) setEndDate(value);
    resetSummary();
  };

  const handleEndChange = (value: string) => {
    if (!value) return;
    setEndDate(value);
    if (value < startDate) setStartDate(value);
    resetSummary();
  };

  const handleSubmit = () => {
    if (!form.content.trim()) {
      setError(MYWORK_JOURNALTAB_TEXT.suhaengNaeyongeulIpryeokhaeJuseyo);
      return;
    }
    if (form.hours <= 0) {
      setError(MYWORK_JOURNALTAB_TEXT.soyoSiganeul05siganIsangIpryeokhaeJuseyo);
      return;
    }
    if (form.progress < 0 || form.progress > 100) {
      setError(MYWORK_JOURNALTAB_TEXT.jincheokryuleun0100SairoIpryeokhaeJuseyo);
      return;
    }
    addJournal({
      date: form.date,
      content: form.content.trim(),
      taskId: form.taskId || null,
      progress: form.progress,
      hours: form.hours,
    });
    setForm({ date: form.date, content: "", taskId: "", progress: 0, hours: 1 });
    setError("");
    // 기간 밖 날짜로 쓰면 그 날짜가 보이도록 기간을 옮긴다
    if (form.date < startDate || form.date > endDate) {
      setStartDate(addDays(form.date, -(DEFAULT_RANGE_DAYS - 1)));
      setEndDate(form.date);
    }
    resetSummary();
  };

  const buildSummary = () => {
    if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
    const target = scopedJournals;
    setSummary(null);
    setLoading(true);
    summaryTimerRef.current = window.setTimeout(() => {
      summaryTimerRef.current = null;
      setLoading(false);
      setSummary(buildJournalSummary(target, tasks));
    }, DEMO_SUMMARY_DELAY_MS);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <section className="card lg:col-span-2">
        <div className="border-b border-background-200 px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground-950">
            <i className="ri-edit-2-line text-primary-500" />
            {MYWORK_JOURNALTAB_TEXT.eopmuiljiJakseong}<InfoTip text={MYWORK_JOURNALTAB_TEXT.jincheokryuleulIpryeokhamyeonYeongyeoldo} />
          </h2>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_JOURNALTAB_TEXT.naljja}</span>
              <input
                type="date"
                className="field"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_JOURNALTAB_TEXT.soyoSigan}</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                className="field"
                value={form.hours}
                onChange={(event) => setForm({ ...form, hours: Number(event.target.value) })}
              />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_JOURNALTAB_TEXT.suhaengNaeyong}</span>
            <textarea
              ref={textareaRef}
              rows={5}
              maxLength={500}
              className="field resize-none"
              placeholder={MYWORK_JOURNALTAB_TEXT.oneulSuhaenghanEopmuwaJinhaengSanghwange}
              value={form.content}
              onChange={(event) => setForm({ ...form, content: event.target.value })}
            />
            <span className="mt-1 block text-right text-[10.5px] text-foreground-400">{form.content.length}/500</span>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{MYWORK_JOURNALTAB_TEXT.yeongyeolEopmu}</span>
            <select
              className="field"
              value={form.taskId}
              onChange={(event) => {
                const taskId = event.target.value;
                const task = tasks.find((t) => t.id === taskId);
                setForm({ ...form, taskId, progress: task ? task.progress : 0 });
              }}
            >
              <option value="">{MYWORK_JOURNALTAB_TEXT.yeongyeolhajiAnheum}</option>
              {linkableTasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.name}
                </option>
              ))}
            </select>
          </label>
          {selectedTask && (
            <div className="rounded-lg border border-background-200 bg-background-100 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] text-foreground-600">
                <i className="ri-link-m" />
                {projects.find((p) => p.id === selectedTask.projectId)?.name || MYWORK_JOURNALTAB_TEXT.gaeinHalIl} {MYWORK_JOURNALTAB_TEXT.hyeonjae}{selectedTask.progress}%
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={form.progress}
                  onChange={(event) => setForm({ ...form, progress: Number(event.target.value) })}
                  className="w-full cursor-pointer accent-primary-500"
                />
                <span className="w-10 shrink-0 text-right text-[12px] font-semibold tabular-nums text-foreground-900">
                  {form.progress}%
                </span>
              </div>
            </div>
          )}
          {error && <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{error}</p>}
          <button type="button" className="btn-primary w-full whitespace-nowrap" onClick={handleSubmit}>
            <i className="ri-save-line" />
            {BUTTON_TEXT.saveJournal}
          </button>
        </div>
      </section>

      <section className="space-y-4 lg:col-span-3">
        <div className="card px-4 py-4">
          <p className="text-[12px] font-medium text-foreground-600">{JOURNAL_SUMMARY_TEXT.rangeTitle}</p>
          <div className="mt-2 flex items-center gap-2">
            <DateBox label={JOURNAL_SUMMARY_TEXT.rangeStart} value={startDate} max={endDate} onChange={handleStartChange} />
            <span className="shrink-0 text-[13px] text-foreground-400" aria-hidden="true">
              ~
            </span>
            <DateBox label={JOURNAL_SUMMARY_TEXT.rangeEnd} value={endDate} min={startDate} onChange={handleEndChange} />
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-foreground-500">
              {/* 건수 숫자만 굵게 보인다(Figma). 문구 안의 {count} 자리를 기준으로 나눈다 */}
              {JOURNAL_SUMMARY_TEXT.journalCount.split("{count}").map((part, index) => (
                <span key={index}>
                  {index > 0 && <span className="font-semibold tabular-nums text-foreground-900">{scopedJournals.length}</span>}
                  {part}
                </span>
              ))}
            </p>
            <button
              type="button"
              onClick={buildSummary}
              disabled={loading}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-background-300 bg-background-50 px-3 py-1.5 text-[12px] font-semibold text-foreground-800 transition hover:border-primary-300 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <i
                className={loading ? "ri-loader-4-line animate-spin text-[14px] text-primary-500" : "ri-sparkling-2-line text-[14px] text-primary-500"}
                aria-hidden="true"
              />
              {loading ? JOURNAL_SUMMARY_TEXT.summarizing : JOURNAL_SUMMARY_TEXT.summarize}
            </button>
          </div>
        </div>

        {loading && (
          <div className="card px-5 py-6" role="status">
            <p className="flex items-center gap-2 text-[12px] font-medium text-foreground-800">
              <i className="ri-loader-4-line animate-spin text-primary-500" aria-hidden="true" />
              {JOURNAL_SUMMARY_TEXT.analyzing}
            </p>
            <div className="mt-3 space-y-2" aria-hidden="true">
              <div className="h-2.5 w-3/4 animate-pulse rounded bg-background-200" />
              <div className="h-2.5 w-full animate-pulse rounded bg-background-200" />
              <div className="h-2.5 w-2/3 animate-pulse rounded bg-background-200" />
            </div>
          </div>
        )}

        {!loading && summary && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-background-200 bg-background-100 px-3.5 py-2.5">
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground-900">
                <i className="ri-sparkling-2-line text-[14px] text-primary-500" aria-hidden="true" />
                {JOURNAL_SUMMARY_TEXT.resultTitle}
              </p>
              <button
                type="button"
                onClick={resetSummary}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-background-300 bg-background-50 px-2.5 py-1.5 text-[11.5px] font-medium text-foreground-700 transition hover:border-primary-300 hover:bg-primary-50"
              >
                <i className="ri-arrow-left-line text-[13px]" aria-hidden="true" />
                {JOURNAL_SUMMARY_TEXT.backToList}
              </button>
            </div>
            <JournalSummaryCards data={summary} onClose={resetSummary} />
          </div>
        )}

        {!loading && !summary && (
        <div className="space-y-3">
          {scopedJournals.length === 0 ? (
            <div className="card">
              <EmptyState
                icon="ri-file-text-line"
                title={MYWORK_JOURNALTAB_TEXT.seontaekhanGiganeJakseongdoenEopmuiljiga}
                description={JOURNAL_SUMMARY_TEXT.emptyHint}
              />
            </div>
          ) : (
            scopedJournals.map((journal) => {
              const task = tasks.find((t) => t.id === journal.taskId);
              const project = task ? projects.find((p) => p.id === task.projectId) : null;
              return (
                <article key={journal.id} id={`journal-${journal.id}`} className="card px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[12px] font-semibold text-foreground-950">
                      {formatDate(journal.date)}
                      <span className="text-[11px] font-normal text-foreground-500">{weekdayOf(journal.date)}{MYWORK_JOURNALTAB_TEXT.yoil}</span>
                      <span className="text-[11px] font-normal text-foreground-500">· {journal.hours}{MYWORK_JOURNALTAB_TEXT.sigan}</span>
                    </p>
                    {task && <PriorityBadge priority={task.priority} />}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-6 text-foreground-700">{journal.content}</p>
                  {task && (
                    <div className="mt-2.5 rounded-lg border border-background-200 bg-background-100 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="flex cursor-pointer items-center gap-1.5 text-left text-[11.5px] font-medium text-primary-700 hover:text-primary-800"
                        >
                          <i className="ri-link-m" />
                          {task.name}
                          <span className="font-normal text-foreground-500">· {project?.name || MYWORK_JOURNALTAB_TEXT.gaeinHalIl}</span>
                        </button>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-foreground-500">{MYWORK_JOURNALTAB_TEXT.jincheok}{journal.progress}%</span>
                          {task.status !== "done" ? (
                            <button
                              type="button"
                              className="cursor-pointer whitespace-nowrap text-[11.5px] font-medium text-emerald-700 hover:text-emerald-800"
                              onClick={() => setTaskStatus(task.id, "done")}
                            >
                              {BUTTON_TEXT.completeLinkedTask}
                            </button>
                          ) : (
                            <span className="whitespace-nowrap text-[11.5px] font-medium text-emerald-700">{MYWORK_JOURNALTAB_TEXT.wanryodoenEopmu}</span>
                          )}
                        </div>
                      </div>
                      <ProgressBar value={journal.progress} className="mt-2" />
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
        )}
      </section>
    </div>
  );
}
