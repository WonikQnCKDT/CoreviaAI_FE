import { useEffect, useState } from "react";
import { fetchCalendarItems, fetchEvents } from "@/features/mywork/api/scheduleApi";
import { projectItemLink } from "@/features/mywork/utils/calendarLinks";
import { kstDateOf, kstDayStart } from "@/features/mywork/utils/scheduleRules";
import type { LinkCandidate } from "@/features/note/types";
import { addDays } from "@/utils/date";

/** 오늘 앞뒤로 찾는 기간(서버 조회 한도 366일 안) */
const PAST_DAYS = 182;
const FUTURE_DAYS = 183;

export type LinkTargetsState = { status: "loading" } | { status: "failed" } | { status: "ready"; targets: LinkCandidate[] };

/**
 * 노트에 연결할 수 있는 업무·마일스톤·개인 일정(GET /me/calendar, /me/events, 오늘 앞뒤 약 6개월).
 * 업무는 칸반의 업무 상세, 마일스톤은 WBS의 그 행, 일정은 내 업무 캘린더의 일정 상세로 연다(캘린더와 같은 주소).
 * 서버 연결 API에 이름 조회가 없어서, 연결된 항목의 이름도 여기서 찾는다(기간 밖이면 이름을 모른다).
 */
export const useLinkTargets = function (today: string): LinkTargetsState {
  const [state, setState] = useState<LinkTargetsState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const range = { from: kstDayStart(addDays(today, -PAST_DAYS)), to: kstDayStart(addDays(today, FUTURE_DAYS)), signal: controller.signal };
    setState({ status: "loading" });
    void Promise.all([fetchCalendarItems(range), fetchEvents(range)]).then(([items, events]) => {
      if (controller.signal.aborted) return;
      if (!items.ok || !events.ok) {
        setState({ status: "failed" });
        return;
      }
      const projectTargets = items.data.items
        .filter((item) => item.source === "TASK" || item.source === "MILESTONE")
        .map((item): LinkCandidate => ({
          kind: item.source === "TASK" ? "task" : "milestone",
          id: String(item.id),
          name: item.title,
          // 종일 항목은 끝 시각이 다음 날 0시라 하루 앞이 마지막 날이다
          detail: item.allDay ? addDays(kstDateOf(item.endAt), -1) : kstDateOf(item.endAt),
          href: projectItemLink(item),
        }));
      const scheduleTargets = events.data.items.map((event): LinkCandidate => {
        const date = kstDateOf(event.startAt);
        return { kind: "schedule", id: String(event.id), name: event.title, detail: date, href: `/?tab=calendar&date=${encodeURIComponent(date)}&schedule=${event.id}` };
      });
      setState({ status: "ready", targets: [...projectTargets, ...scheduleTargets] });
    });
    return () => controller.abort();
  }, [today]);

  return state;
};
