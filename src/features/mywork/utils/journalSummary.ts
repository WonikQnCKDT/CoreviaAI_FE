import type { Journal, Task } from "@/types";
import { TODAY } from "@/utils/date";

/**
 * 업무일지 요약(FR-PSN-04)의 화면 모델. 완료·진행·이슈 세 영역으로 나눈다.
 * 데모는 아래 규칙(buildJournalSummary)으로 채우고, api 모드는 AI 요약 응답(SCRUM-126)을 이 모델로 바꿔 넣는다.
 */
export type SummaryCategoryKey = "done" | "progress" | "issue";

export const SUMMARY_CATEGORIES: readonly SummaryCategoryKey[] = ["done", "progress", "issue"];

export interface JournalSummaryItem {
  id: string;
  text: string;
  /** 근거 일지 날짜(원본 링크). api 모드 AI 요약에만 있다 */
  sourceDates?: string[];
}

export interface JournalSummarySection {
  key: SummaryCategoryKey;
  items: JournalSummaryItem[];
  /** 화면에 다 보이지 않은 항목 수. 0이면 '외 n건' 안내가 없다 */
  moreCount: number;
}

export interface JournalSummaryData {
  journalCount: number;
  /** 소요 시간 합계. 데모 규칙에만 있다(AI 요약 응답에는 없음) */
  hours?: number;
  sections: JournalSummarySection[];
}

/** 영역마다 보여 줄 최대 항목 수 */
export const MAX_ITEMS_PER_SECTION = 6;

/* ===== 데모 규칙 (LLM 미사용). 본문의 표현으로 대략 나눈다 ===== */

/** 지연·리스크처럼 명확한 이슈 신호만 이슈로 분류한다 */
const ISSUE_PATTERN = /(지연|리스크|위험|블로커|병목|차질|지체|문제가|문제 발생|이슈가|미확정|인력 부족)/;

/** 완료된 작업을 나타내는 표현 */
const DONE_PATTERN = /(완료|마무리|종료|승인받|반영했|배포했)/;

/** 진척률이 이 이상인데 마감이 지난 업무는 이슈로 본다 */
const NEAR_DONE_PROGRESS = 80;

/** 업무일지 본문을 한 줄 요약으로 줄인다(40자 안팎, 최대 110자) */
export const condense = function (content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  const sentences = normalized.match(/[^.?!]+[.?!]?/g) ?? [normalized];
  let summary = "";
  for (const sentence of sentences) {
    const next = `${summary} ${sentence}`.trim();
    if (summary && next.length > 90) break;
    summary = next;
    if (summary.length >= 40) break;
  }
  const trimmed = (summary || normalized).replace(/[.\s]+$/, "");
  return trimmed.length > 110 ? `${trimmed.slice(0, 110)}…` : trimmed;
};

export const classifyJournal = function (journal: Journal, task: Task | undefined, today: string = TODAY): SummaryCategoryKey {
  if (ISSUE_PATTERN.test(journal.content)) return "issue";
  if (DONE_PATTERN.test(journal.content)) return "done";
  if (task && (task.status === "done" || journal.progress >= 100)) return "done";
  if (task && task.endDate && task.endDate < today && journal.progress >= NEAR_DONE_PROGRESS) return "issue";
  return "progress";
};

/** 업무일지를 최신순으로 완료·진행·이슈에 나눈다. 같은 날 같은 문장은 한 번만 넣는다 */
export const buildJournalSummary = function (journals: Journal[], tasks: Task[], today: string = TODAY): JournalSummaryData {
  // 같은 날짜는 받은 순서를 지킨다(0을 돌려줘야 정렬이 순서를 바꾸지 않는다)
  const ordered = journals.slice().sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  const buckets: Record<SummaryCategoryKey, JournalSummaryItem[]> = { done: [], progress: [], issue: [] };
  const seen = new Set<string>();

  ordered.forEach((journal) => {
    const text = condense(journal.content);
    if (!text) return;
    const dedupeKey = `${journal.date}|${text}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const task = journal.taskId ? tasks.find((t) => t.id === journal.taskId) : undefined;
    buckets[classifyJournal(journal, task, today)].push({ id: journal.id, text });
  });

  const hours = journals.reduce((sum, journal) => sum + journal.hours, 0);
  return {
    journalCount: journals.length,
    hours: Math.round(hours * 10) / 10,
    sections: SUMMARY_CATEGORIES.map((key) => ({
      key,
      items: buckets[key].slice(0, MAX_ITEMS_PER_SECTION),
      moreCount: Math.max(buckets[key].length - MAX_ITEMS_PER_SECTION, 0),
    })),
  };
};
