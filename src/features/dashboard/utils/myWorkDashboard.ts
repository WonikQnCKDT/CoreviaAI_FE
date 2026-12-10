import type { TodoItem } from "@/features/mywork/api/todoApi";
import { addDays, diffDays, startOfWeek } from "@/utils/date";

/**
 * 전체 현황 › 내 업무 현황의 계산. 내 할 일 목록(개인 할 일 + 배정 업무)에서 숫자를 낸다.
 * 오늘은 호출하는 쪽이 정한다(api 모드 한국 날짜, 데모 모드 데모 기준일). 주는 월요일에 시작한다.
 */

export const FIRST_TASKS_MAX = 3;
export const UPCOMING_MAX = 5;

export interface FirstTask {
  item: TodoItem;
  /** 마감이 지난 날 수(오늘 마감이면 0) */
  lateDays: number;
}

export interface WeekDay {
  date: string;
  /** 그날 마감인 할 일 수(완료 포함) */
  count: number;
  isToday: boolean;
}

export interface MyWorkSummary {
  /** 마감이 지난 미완료, 오래된 순 */
  overdue: TodoItem[];
  dueToday: TodoItem[];
  /** 이번 주(월~일) 마감 중 남은 것 / 전체 / 완료 */
  weekRemaining: number;
  weekTotal: number;
  weekDone: number;
  firstTasks: FirstTask[];
  status: { done: number; onTime: number; late: number; total: number; percent: number };
  /** 오늘 이후 마감인 미완료, 가까운 순 */
  upcoming: { item: TodoItem; daysLeft: number }[];
  week: WeekDay[];
  /** 배정 업무가 있는 프로젝트 번호(처음 나온 순) */
  projectIds: number[];
}

const byDue = (a: TodoItem, b: TodoItem) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || a.title.localeCompare(b.title, "ko") || a.key.localeCompare(b.key);

export const summarizeMyWork = function (active: TodoItem[], done: TodoItem[], today: string): MyWorkSummary {
  const open = active.filter((item) => !item.done);
  const overdue = open.filter((item) => item.dueDate !== null && item.dueDate < today).sort(byDue);
  const dueToday = open.filter((item) => item.dueDate === today).sort(byDue);
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (item: TodoItem) => item.dueDate !== null && item.dueDate >= weekStart && item.dueDate <= weekEnd;
  const weekRemaining = open.filter(inWeek).length;
  const weekDone = done.filter(inWeek).length;
  const firstTasks = [...overdue, ...dueToday].slice(0, FIRST_TASKS_MAX).map((item) => ({ item, lateDays: Math.max(0, diffDays(item.dueDate ?? today, today)) }));
  const late = overdue.length;
  const total = open.length + done.length;
  const upcoming = open
    .filter((item) => item.dueDate !== null && item.dueDate >= today)
    .sort(byDue)
    .slice(0, UPCOMING_MAX)
    .map((item) => ({ item, daysLeft: diffDays(today, item.dueDate ?? today) }));
  const all = [...open, ...done];
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    return { date, count: all.filter((item) => item.dueDate === date).length, isToday: date === today };
  });
  const projectIds = [...new Set(open.map((item) => item.projectId).filter((id): id is number => id !== null))];
  return {
    overdue,
    dueToday,
    weekRemaining,
    weekTotal: weekRemaining + weekDone,
    weekDone,
    firstTasks,
    status: { done: done.length, onTime: open.length - late, late, total, percent: total === 0 ? 0 : Math.round((done.length / total) * 100) },
    upcoming,
    week,
    projectIds,
  };
};
