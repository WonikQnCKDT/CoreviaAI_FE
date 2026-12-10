import { apiRequest, type ApiResult } from "@/shared/api/client";

/**
 * AI 업무일지 요약 API (Confluence 06-2 'POST /api/me/worklogs/summary', FR-PSN-04, SCRUM-126).
 * 본인 일지만 대상이고, 결과는 저장된 업무 데이터가 아니라 AI 초안이다(원본 일지는 바뀌지 않는다).
 * 기준: BE develop WorklogSummaryRequest·WorklogSummaryResponse.
 */

interface SummaryItemDto {
  text?: unknown;
  sourceWorklogIds?: unknown;
}

interface SummarySourceDto {
  worklogId?: unknown;
  date?: unknown;
  url?: unknown;
}

interface WorklogSummaryDto {
  aiDraftId?: unknown;
  completed?: unknown;
  inProgress?: unknown;
  issues?: unknown;
  warnings?: unknown;
  sources?: unknown;
  missingDates?: unknown;
  insufficientDates?: unknown;
}

export interface WorklogSummaryItem {
  text: string;
  /** 근거 일지의 날짜(오름차순, 중복 없음). 원본 링크로 그날 일지를 연다 */
  sourceDates: string[];
}

export interface WorklogSummary {
  /** AI 초안 ID. 요약할 본문이 없으면 null(AI를 부르지 않음) */
  aiDraftId: number | null;
  completed: WorklogSummaryItem[];
  inProgress: WorklogSummaryItem[];
  issues: WorklogSummaryItem[];
  warnings: string[];
  /** 기간 중 일지를 쓰지 않은 날 */
  missingDates: string[];
  /** 일지는 있지만 본문이 비어 있는 날 */
  insufficientDates: string[];
}

/**
 * 서버는 AI 호출 전후 30초 예산을 넘기면 504로 끊는다. 그보다 먼저 브라우저가 끊지 않도록 여유를 둔다.
 */
export const WORKLOG_SUMMARY_TIMEOUT_MS = 45_000;

/** 기간은 양끝 포함 366일 이내(서버 WorklogSummaryRequest.MAX_RANGE_DAYS) */
export const WORKLOG_SUMMARY_MAX_DAYS = 366;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const dates = (value: unknown): string[] =>
  [...new Set(array(value).filter((d): d is string => typeof d === "string" && DATE_PATTERN.test(d)))].sort();
const strings = (value: unknown): string[] => array(value).filter((s): s is string => typeof s === "string" && s.trim() !== "");

/** 응답을 화면 모델로 바꾼다. 근거 일지 ID는 sources의 날짜로 바꾼다(모르는 ID는 버린다) */
export const toWorklogSummary = function (dto: WorklogSummaryDto): WorklogSummary {
  const dateById = new Map<number, string>();
  array(dto.sources).forEach((raw) => {
    const source = (raw ?? {}) as SummarySourceDto;
    if (typeof source.worklogId === "number" && typeof source.date === "string" && DATE_PATTERN.test(source.date)) {
      dateById.set(source.worklogId, source.date);
    }
  });
  const items = (value: unknown): WorklogSummaryItem[] =>
    array(value)
      .map((raw) => {
        const item = (raw ?? {}) as SummaryItemDto;
        const text = typeof item.text === "string" ? item.text.trim() : "";
        const sourceDates = dates(array(item.sourceWorklogIds).map((id) => (typeof id === "number" ? dateById.get(id) : undefined)));
        return { text, sourceDates };
      })
      .filter((item) => item.text !== "");
  return {
    aiDraftId: typeof dto.aiDraftId === "number" ? dto.aiDraftId : null,
    completed: items(dto.completed),
    inProgress: items(dto.inProgress),
    issues: items(dto.issues),
    warnings: strings(dto.warnings),
    missingDates: dates(dto.missingDates),
    insufficientDates: dates(dto.insufficientDates),
  };
};

/** POST /api/me/worklogs/summary — 기간 [from, to] 본인 일지를 완료·진행·이슈로 요약한다 */
export const summarizeWorklogs = async function ({ from, to, signal }: { from: string; to: string; signal?: AbortSignal }): Promise<ApiResult<WorklogSummary>> {
  const result = await apiRequest<WorklogSummaryDto>({
    method: "POST",
    path: "/me/worklogs/summary",
    body: { from, to },
    signal,
    timeoutMs: WORKLOG_SUMMARY_TIMEOUT_MS,
  });
  if (result.ok === false) return result;
  if (!result.data || typeof result.data !== "object") return { ok: false, failure: { kind: "http", status: 200, code: null, message: null } };
  return { ok: true, data: toWorklogSummary(result.data) };
};
