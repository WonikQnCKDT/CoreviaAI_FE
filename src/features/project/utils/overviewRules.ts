import type { WbsItem } from "@/features/wbs/api/wbsApi";
import type { Milestone } from "@/features/wbs/api/milestoneApi";
import type { ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { kstDateOf, kstTimeOf } from "@/features/mywork/utils/scheduleRules";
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

/** 진척률이 기간 경과율보다 이만큼(%p) 이상 뒤처지면 '위험'으로 본다(BEHIND_THRESHOLD 이상은 '주의') */
export const RISK_THRESHOLD = 20;

/** 개요 맨 위 판정. done = 완료된 프로젝트, preparing = 업무가 하나도 없음, unknown = 판정할 값이 없음 */
export type VerdictLevel = "ok" | "caution" | "risk" | "done" | "preparing" | "unknown";

export interface Verdict {
  level: VerdictLevel;
  /** 경과율 - 진척률(%p). 둘 중 하나를 모르면 null */
  gap: number | null;
  /** 종료일 - 기준일(지나면 음수). 종료일이 없으면 null */
  daysLeft: number | null;
  /** AI 분석의 프로젝트 종료 지연(영업일). 분석 전·못 받음이면 null */
  aiDelayDays: number | null;
}

/**
 * 프로젝트가 괜찮은지 한 줄 판정.
 * - 위험: 경과율보다 진척률이 20%p 이상 뒤처짐, 또는 종료일이 지났는데 완료되지 않음
 * - 주의: 10%p 이상 뒤처짐, 또는 지연 업무가 1건 이상, 또는 AI 분석에서 종료 지연이 예상됨(2026-12-18, SCRUM-155)
 * - 정상: 그 밖. 진척률·경과율·지연 수를 모두 모르면 unknown
 * - 준비 중: 업무가 하나도 없음(새 프로젝트). 아무것도 시작하지 않았는데 '정상'이라 하지 않는다. 종료일이 지났으면 위험
 */
export const projectVerdict = function ({
  progress,
  startDate,
  endDate,
  lateCount,
  taskCount = null,
  aiDelayDays = null,
  done,
  today,
}: {
  progress: number | null;
  startDate: string | null | undefined;
  endDate: string | null | undefined;
  /** 지연 업무 수. 아직 모르면 null */
  lateCount: number | null;
  /** 최하위 업무 수. 모르거나 WBS를 쓰지 않으면 null */
  taskCount?: number | null;
  /** AI 분석의 프로젝트 종료 지연(영업일). 분석 전·못 받음이면 null. 0 이하는 지연 없음 */
  aiDelayDays?: number | null;
  done: boolean;
  today: string;
}): Verdict {
  const elapsed = elapsedPercent(startDate, endDate, today);
  const gap = progress !== null && elapsed !== null ? elapsed - progress : null;
  const daysLeft = endDate ? diffDays(today, endDate) : null;
  const aiDelay = aiDelayDays !== null && aiDelayDays > 0 ? aiDelayDays : null;
  const verdict = (level: VerdictLevel): Verdict => ({ level, gap: level === "preparing" ? null : gap, daysLeft, aiDelayDays: aiDelay });
  if (done) return verdict("done");
  if (daysLeft !== null && daysLeft < 0) return verdict("risk");
  if (taskCount === 0) return verdict("preparing");
  if (gap !== null && gap >= RISK_THRESHOLD) return verdict("risk");
  if ((gap !== null && gap >= BEHIND_THRESHOLD) || (lateCount !== null && lateCount > 0) || aiDelay !== null) return verdict("caution");
  if (gap === null && lateCount === null) return verdict("unknown");
  return verdict("ok");
};

export type MyTaskTone = "late" | "today" | "upcoming" | "noDue";

export interface MyTask {
  id: number;
  name: string;
  endDate: string;
  tone: MyTaskTone;
  /** 종료일 - 기준일(지나면 음수). 종료일이 없으면 null */
  dDay: number | null;
}

const TONE_ORDER: Record<MyTaskTone, number> = { late: 0, today: 1, upcoming: 2, noDue: 3 };

/**
 * 이 프로젝트에서 내가 맡은 미완료 최하위 업무. 지연(많이 지난 순) → 오늘 마감 → 마감 가까운 순 → 종료일 없음.
 * 내 번호를 모르면 빈 목록이다.
 */
export const myTasks = function (items: WbsItem[], userId: number | null, today: string): MyTask[] {
  if (userId === null) return [];
  return leafItems(items)
    .filter((item) => item.status !== "done" && (item.assignee?.id === userId || item.assignees.some((person) => person.id === userId)))
    .map((item): MyTask => {
      const dDay = item.endDate ? diffDays(today, item.endDate) : null;
      const tone: MyTaskTone = dDay === null ? "noDue" : dDay < 0 ? "late" : dDay === 0 ? "today" : "upcoming";
      return { id: item.id, name: item.name, endDate: item.endDate, tone, dDay };
    })
    .sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || (a.dDay ?? 0) - (b.dDay ?? 0) || a.id - b.id);
};

export interface PlainTask {
  id: number;
  name: string;
  assignees: { id: number; name: string }[];
  startDate: string;
  endDate: string;
}

const plain = (item: WbsItem): PlainTask => ({ id: item.id, name: item.name, assignees: item.assignees, startDate: item.startDate, endDate: item.endDate });

/** 담당자가 없는 미완료 최하위 업무. 종료일 가까운 순(종료일 없으면 뒤) */
export const unassignedTasks = function (items: WbsItem[]): PlainTask[] {
  return leafItems(items)
    .filter((item) => item.status !== "done" && item.assignees.length === 0 && !item.assignee)
    .map(plain)
    .sort((a, b) => (a.endDate || "9999").localeCompare(b.endDate || "9999") || a.id - b.id);
};

export interface NotStartedTask extends PlainTask {
  /** 시작일에서 지난 일수(1 이상) */
  daysSinceStart: number;
}

/** 시작 안 됨: 시작일이 기준일보다 앞서는데 아직 할 일 상태이고 진척률이 0인 최하위 업무. 오래된 순 */
export const notStartedTasks = function (items: WbsItem[], today: string): NotStartedTask[] {
  return leafItems(items)
    .filter((item) => item.status === "todo" && item.progress === 0 && item.startDate && item.startDate < today)
    .map((item) => ({ ...plain(item), daysSinceStart: diffDays(item.startDate, today) }))
    .sort((a, b) => b.daysSinceStart - a.daysSinceStart || a.id - b.id);
};

/** 다가오는 것에 보일 기간(기준일 포함 일수) */
export const AGENDA_DAYS = 14;

export type AgendaKind = "milestone" | "event" | "task";

export interface AgendaItem {
  key: string;
  kind: AgendaKind;
  /** 한국 날짜 */
  date: string;
  title: string;
  /** 시간이 있는 일정의 시작 시각 HH:mm. 종일·업무·마일스톤은 null */
  time: string | null;
  /** 지난 마일스톤인데 미완료 업무가 남은 것 */
  late: boolean;
  /** 업무 번호(업무일 때) */
  taskId: number | null;
}

/** 캘린더 일정 하나를 개요용으로: 한국 날짜 시작·마지막 날, 시간 일정이면 시작 시각 */
export interface AgendaEvent {
  id: number;
  title: string;
  startDate: string;
  endDate: string;
  time: string | null;
}

const KIND_ORDER: Record<AgendaKind, number> = { milestone: 0, event: 1, task: 2 };

/**
 * 앞으로 AGENDA_DAYS일(기준일 포함) 안의 마일스톤·캘린더 일정·업무 마감. 날짜 → 마일스톤·일정·업무 → 시각 순.
 * - 마일스톤: 기간 안의 미완료 것과, 이미 지났지만 미완료 업무가 남은 것(맨 앞, late)
 * - 일정: 기간과 겹치는 것. 이미 시작해 이어지는 일정은 기준일에 둔다
 * - 업무: 기간 안에 끝나는 미완료 최하위 업무(지난 업무는 '막혀 있는 것'에서 본다)
 */
export const upcomingAgenda = function ({
  milestones,
  items,
  events,
  today,
  days = AGENDA_DAYS,
}: {
  milestones: TimelineMilestone[];
  items: WbsItem[];
  events: AgendaEvent[];
  today: string;
  days?: number;
}): AgendaItem[] {
  const last = addDays(today, days - 1);
  const inWindow = (date: string) => date >= today && date <= last;
  const list: AgendaItem[] = [
    ...milestones
      .filter((m) => m.state === "late" || (m.state === "upcoming" && inWindow(m.targetDate)))
      .map((m) => ({ key: `m${m.id}`, kind: "milestone" as const, date: m.targetDate, title: m.name, time: null, late: m.state === "late", taskId: null })),
    ...events
      .filter((event) => event.startDate <= last && event.endDate >= today)
      .map((event) => ({
        key: `e${event.id}`,
        kind: "event" as const,
        date: event.startDate < today ? today : event.startDate,
        title: event.title,
        time: event.startDate < today ? null : event.time,
        late: false,
        taskId: null,
      })),
    ...leafItems(items)
      .filter((item) => item.status !== "done" && item.endDate && inWindow(item.endDate))
      .map((item) => ({ key: `t${item.id}`, kind: "task" as const, date: item.endDate, title: item.name, time: null, late: false, taskId: item.id })),
  ];
  return list.sort(
    (a, b) => a.date.localeCompare(b.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.time ?? "").localeCompare(b.time ?? "") || a.key.localeCompare(b.key),
  );
};

/** 캘린더 응답 중 직접 등록한 일정만 개요용으로 바꾼다(업무 기간은 WBS 업무로 따로 본다). 종일 일정의 끝은 배타적이라 하루 당긴다 */
export const toAgendaEvents = function (items: readonly ProjectCalendarItem[]): AgendaEvent[] {
  return items
    .filter((item) => item.source === "event")
    .map((item) => {
      const startDate = kstDateOf(item.startAt);
      const lastMs = Date.parse(item.endAt) - (item.allDay ? 1 : 0);
      const endDate = lastMs < Date.parse(item.startAt) ? startDate : kstDateOf(new Date(lastMs).toISOString());
      return { id: item.id, title: item.title, startDate, endDate, time: item.allDay ? null : kstTimeOf(item.startAt) };
    });
};
