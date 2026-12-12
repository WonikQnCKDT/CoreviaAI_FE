import type { WbsItem } from "@/features/wbs/api/wbsApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import { addDays, diffDays } from "@/utils/date";

/**
 * 프로젝트 개요(FR-DSH-01) 계산 규칙. 날짜는 모두 YYYY-MM-DD(한국 날짜) 문자열이고 기준일(today)은 호출하는 쪽이 넘긴다.
 */

/** 기간 경과율(%). 시작일·종료일이 없거나 순서가 맞지 않으면 null. 시작 전 0, 종료 후 100 */
export const elapsedPercent = function (startDate: string | null | undefined, endDate: string | null | undefined, today: string): number | null {
  if (!startDate || !endDate) return null;
  const total = diffDays(startDate, endDate);
  if (total < 0) return null;
  if (today <= startDate) return 0;
  if (today >= endDate) return 100;
  return Math.round((diffDays(startDate, today) / total) * 100);
};

/** 진척률이 기간 경과율보다 이만큼(%p) 이상 뒤처지면 '뒤처짐'으로 보인다 */
export const BEHIND_THRESHOLD = 10;

export interface LateTask {
  id: number;
  name: string;
  assignees: { id: number; name: string }[];
  endDate: string;
  daysLate: number;
}

/** 최하위 업무(하위작업이 없는 업무) 전체. 트리 순서대로 */
export const leafItems = function (items: WbsItem[]): WbsItem[] {
  return items.flatMap((item) => (item.subtasks.length > 0 ? leafItems(item.subtasks) : [item]));
};

/** 지연 업무: 완료되지 않은 최하위 업무 중 종료일이 기준일보다 앞선 것. 많이 지난 순 */
export const lateTasks = function (items: WbsItem[], today: string): LateTask[] {
  return leafItems(items)
    .filter((item) => item.status !== "done" && item.endDate && item.endDate < today)
    .map((item) => ({ id: item.id, name: item.name, assignees: item.assignees, endDate: item.endDate, daysLate: diffDays(item.endDate, today) }))
    .sort((a, b) => b.daysLate - a.daysLate || a.id - b.id);
};

/** 트리에 나오는 담당자 이름(사용자 번호 → 이름). 누락 의심 응답에는 이름이 없어 여기서 찾는다 */
export const assigneeNames = function (items: WbsItem[]): Map<number, string> {
  const names = new Map<number, string>();
  const walk = (list: WbsItem[]) =>
    list.forEach((item) => {
      item.assignees.forEach((person) => names.set(person.id, person.name));
      walk(item.subtasks);
    });
  walk(items);
  return names;
};

/** 업무 번호 → 이름(트리 전체) */
export const taskNames = function (items: WbsItem[]): Map<number, string> {
  const names = new Map<number, string>();
  const walk = (list: WbsItem[]) =>
    list.forEach((item) => {
      names.set(item.id, item.name);
      walk(item.subtasks);
    });
  walk(items);
  return names;
};

export type MilestoneState = "done" | "late" | "upcoming";

export interface TimelineMilestone {
  id: number;
  name: string;
  targetDate: string;
  /** 목표일 - 기준일(지나면 음수) */
  dDay: number;
  state: MilestoneState;
  incompleteTaskCount: number;
}

/**
 * 일정 흐름용 마일스톤. 목표일 순.
 * - 위험(late): 서버가 지연으로 본 것, 또는 목표일이 지났는데 미완료 연결 업무가 남은 것
 * - 완료(done): 목표일이 지났고 미완료 연결 업무가 없는 것
 * - 예정(upcoming): 그 밖(목표일 당일 포함)
 */
export const milestoneTimeline = function (milestones: Milestone[], today: string): TimelineMilestone[] {
  return [...milestones]
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.id - b.id)
    .map((milestone) => {
      const dDay = diffDays(today, milestone.targetDate);
      const late = milestone.delayed || (dDay < 0 && milestone.incompleteTaskCount > 0);
      const state: MilestoneState = late ? "late" : dDay < 0 ? "done" : "upcoming";
      return { id: milestone.id, name: milestone.name, targetDate: milestone.targetDate, dDay, state, incompleteTaskCount: milestone.incompleteTaskCount };
    });
};

/** 타임라인에 보일 마일스톤 수 */
export const TIMELINE_MAX = 6;

/**
 * 타임라인에 보일 마일스톤. 위험은 모두 남기고, 나머지는 다가오는 것 → 최근 지난 것 순으로 채워 목표일 순으로 돌려준다.
 * 가려진 수(hidden)도 돌려준다.
 */
export const visibleTimeline = function (timeline: TimelineMilestone[], max = TIMELINE_MAX): { items: TimelineMilestone[]; hidden: number } {
  if (timeline.length <= max) return { items: timeline, hidden: 0 };
  const late = timeline.filter((m) => m.state === "late");
  const upcoming = timeline.filter((m) => m.state === "upcoming");
  const done = timeline.filter((m) => m.state === "done").reverse();
  const picked = [...late, ...upcoming, ...done].slice(0, Math.max(max, late.length));
  const ids = new Set(picked.map((m) => m.id));
  const items = timeline.filter((m) => ids.has(m.id));
  return { items, hidden: timeline.length - items.length };
};

export interface TrendBucket {
  /** 몇 주 전(0 = 이번 주, 기준일 포함 최근 7일) */
  weeksAgo: number;
  count: number;
}

/** 최근 4주 등록 건수. 각 주는 기준일에서 7일씩 끊는다(기준일 포함). 오래된 주가 앞 */
export const weeklyTrend = function (dates: string[], today: string, weeks = 4): TrendBucket[] {
  return Array.from({ length: weeks }, (_, index) => weeks - 1 - index).map((weeksAgo) => {
    const end = addDays(today, -7 * weeksAgo);
    const start = addDays(end, -6);
    return { weeksAgo, count: dates.filter((date) => date >= start && date <= end).length };
  });
};
