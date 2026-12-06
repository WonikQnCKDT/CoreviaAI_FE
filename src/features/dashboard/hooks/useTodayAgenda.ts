import { useCallback, useEffect, useState } from "react";
import { fetchCalendarItems, fetchEvents, fetchWorklogDates } from "@/features/mywork/api/scheduleApi";
import { kstDayStart, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import { addDays } from "@/utils/date";

export interface AgendaItem {
  key: string;
  title: string;
  /** 시작 시각(HH:mm, 한국 시간). 종일이면 null */
  time: string | null;
  /** 분 단위 길이. 종일이면 null */
  minutes: number | null;
}

export type TodayAgendaState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: AgendaItem[]; worklogWritten: boolean };

const minutesBetween = (startAt: string, endAt: string) => Math.max(0, Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60000));

/**
 * 오늘의 일정(개인 일정 + 프로젝트 회의)과 오늘 업무일지 작성 여부. 내 업무 화면과 같은 API(06-2)를 쓴다.
 * 오늘은 호출하는 쪽이 정한다(api 모드 한국 날짜, 데모 모드 데모 기준일).
 */
export const useTodayAgenda = function (today: string) {
  const [state, setState] = useState<TodayAgendaState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const from = kstDayStart(today);
    const to = kstDayStart(addDays(today, 1));
    setState({ phase: "loading" });
    void Promise.all([fetchEvents({ from, to, signal }), fetchCalendarItems({ from, to, signal }), fetchWorklogDates({ from: today, to: today, signal })]).then(([events, calendar, worklogs]) => {
      if (signal.aborted) return;
      if (events.ok === false || calendar.ok === false || worklogs.ok === false) return setState({ phase: "error" });
      const items: AgendaItem[] = [
        ...events.data.items.map((event) => ({
          key: `event-${event.id}`,
          title: event.title,
          time: event.allDay ? null : kstTimeOf(event.startAt),
          minutes: event.allDay ? null : minutesBetween(event.startAt, event.endAt),
          sortAt: event.allDay ? "" : event.startAt,
        })),
        ...calendar.data.items
          .filter((item) => item.source === "MEETING")
          .map((item) => ({ key: `meeting-${item.id}`, title: item.title, time: kstTimeOf(item.startAt), minutes: minutesBetween(item.startAt, item.endAt), sortAt: item.startAt })),
      ]
        // 종일 일정 먼저, 그다음 시작 시각 순
        .sort((a, b) => a.sortAt.localeCompare(b.sortAt) || a.title.localeCompare(b.title, "ko"))
        .map(({ sortAt: _sortAt, ...item }) => item);
      setState({ phase: "ready", items, worklogWritten: worklogs.data.includes(today) });
    });
    return () => controller.abort();
  }, [today, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
};
