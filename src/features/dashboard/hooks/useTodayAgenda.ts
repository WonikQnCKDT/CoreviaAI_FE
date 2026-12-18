import { useCallback, useEffect, useState } from "react";
import { fetchCalendarItems, fetchEvents, fetchWorklogDates } from "@/features/mywork/api/scheduleApi";
import { kstDateOf, kstDayStart, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
import { addDays } from "@/utils/date";

export interface AgendaItem {
  key: string;
  title: string;
  /** 시작일(한국 날짜). 오늘 이전에 시작해 오늘까지 이어지는 일정은 시작일이 오늘보다 앞선다 */
  date: string;
  /** 시작 시각(HH:mm, 한국 시간). 종일이면 null */
  time: string | null;
  /** 분 단위 길이. 종일이면 null */
  minutes: number | null;
}

export type TodayAgendaState =
  | { phase: "loading" }
  | { phase: "error" }
  | { phase: "ready"; items: AgendaItem[]; next: AgendaItem | null; worklogWritten: boolean };

/** 오늘 일정이 없을 때 다음 일정을 찾는 범위(오늘 다음 날부터 며칠) */
export const AGENDA_LOOKAHEAD_DAYS = 7;

const minutesBetween = (startAt: string, endAt: string) => Math.max(0, Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60000));

/**
 * 오늘의 일정(개인 일정 + 프로젝트 회의), 오늘 일정이 없을 때 볼 다음 일정, 오늘 업무일지 작성 여부.
 * 내 업무 화면과 같은 API(06-2)를 쓴다. 오늘은 호출하는 쪽이 정한다(api 모드 한국 날짜, 데모 모드 데모 기준일).
 * 주말·휴일처럼 오늘 일정이 비는 날에도 다음 할 일이 보이도록 오늘부터 7일 뒤까지 한 번에 받는다.
 */
export const useTodayAgenda = function (today: string) {
  const [state, setState] = useState<TodayAgendaState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const from = kstDayStart(today);
    const tomorrow = kstDayStart(addDays(today, 1));
    const to = kstDayStart(addDays(today, AGENDA_LOOKAHEAD_DAYS + 1));
    setState({ phase: "loading" });
    void Promise.all([fetchEvents({ from, to, signal }), fetchCalendarItems({ from, to, signal }), fetchWorklogDates({ from: today, to: today, signal })]).then(([events, calendar, worklogs]) => {
      if (signal.aborted) return;
      if (events.ok === false || calendar.ok === false || worklogs.ok === false) return setState({ phase: "error" });
      const all = [
        ...events.data.items.map((event) => ({
          key: `event-${event.id}`,
          title: event.title,
          date: kstDateOf(event.startAt),
          time: event.allDay ? null : kstTimeOf(event.startAt),
          minutes: event.allDay ? null : minutesBetween(event.startAt, event.endAt),
          startAt: event.startAt,
        })),
        ...calendar.data.items
          .filter((item) => item.source === "MEETING")
          .map((item) => ({ key: `meeting-${item.id}`, title: item.title, date: kstDateOf(item.startAt), time: kstTimeOf(item.startAt), minutes: minutesBetween(item.startAt, item.endAt), startAt: item.startAt })),
      ]
        // 시작 시각 순. 종일 일정은 그날 0시에 시작하므로 같은 날의 시각 일정보다 앞선다
        .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.title.localeCompare(b.title, "ko"));
      const strip = ({ startAt: _startAt, ...item }: (typeof all)[number]): AgendaItem => item;
      const items = all.filter((item) => Date.parse(item.startAt) < Date.parse(tomorrow)).map(strip);
      const upcoming = all.find((item) => Date.parse(item.startAt) >= Date.parse(tomorrow));
      setState({ phase: "ready", items, next: upcoming ? strip(upcoming) : null, worklogWritten: worklogs.data.includes(today) });
    });
    return () => controller.abort();
  }, [today, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
};
