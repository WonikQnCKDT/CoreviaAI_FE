import { apiRequest, type ApiResult } from "@/shared/api/client";

/** 주간 리포트 초안(FR-RPT-01). 수치는 서버 집계이고 draftText만 AI 문장이다. */

export interface WeeklyReportTaskLine {
  id: number;
  name: string;
  progress: number;
  status: string;
  endDate: string | null;
}

export interface WeeklyReportMilestoneLine {
  id: number;
  name: string;
  date: string | null;
}

export interface WeeklyReportIssueLine {
  id: number;
  title: string;
  severity: string;
  status: string;
}

export interface WeeklyReportDraft {
  startDate: string;
  endDate: string;
  progress: number;
  phaseName: string;
  doneThisWeek: WeeklyReportTaskLine[];
  inProgressThisWeek: WeeklyReportTaskLine[];
  nextWeek: WeeklyReportTaskLine[];
  milestones: WeeklyReportMilestoneLine[];
  issues: WeeklyReportIssueLine[];
  delayCount: number;
  bottleneckCount: number;
  overloadCount: number;
  worklogCount: number;
  draftText: string | null;
  requests: string[];
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const numberOf = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const dateOf = (value: unknown) => (typeof value === "string" && value ? value : null);

const tasksOf = (value: unknown): WeeklyReportTaskLine[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "number") return [];
    return [{
      id: row.id,
      name: text(row.name),
      progress: numberOf(row.progress),
      status: text(row.status),
      endDate: dateOf(row.endDate),
    }];
  });
};

export const toWeeklyReportDraft = (value: unknown): WeeklyReportDraft | null => {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.startDate !== "string" || typeof row.endDate !== "string") return null;
  const requests = Array.isArray(row.requests) ? row.requests.filter((item): item is string => typeof item === "string") : [];
  const milestones = Array.isArray(row.milestones)
    ? row.milestones.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const milestone = item as Record<string, unknown>;
      if (typeof milestone.id !== "number") return [];
      return [{ id: milestone.id, name: text(milestone.name), date: dateOf(milestone.date) }];
    })
    : [];
  const issues = Array.isArray(row.issues)
    ? row.issues.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const issue = item as Record<string, unknown>;
      if (typeof issue.id !== "number") return [];
      return [{ id: issue.id, title: text(issue.title), severity: text(issue.severity), status: text(issue.status) }];
    })
    : [];
  return {
    startDate: row.startDate,
    endDate: row.endDate,
    progress: numberOf(row.progress),
    phaseName: text(row.phaseName),
    doneThisWeek: tasksOf(row.doneThisWeek),
    inProgressThisWeek: tasksOf(row.inProgressThisWeek),
    nextWeek: tasksOf(row.nextWeek),
    milestones,
    issues,
    delayCount: numberOf(row.delayCount),
    bottleneckCount: numberOf(row.bottleneckCount),
    overloadCount: numberOf(row.overloadCount),
    worklogCount: numberOf(row.worklogCount),
    draftText: typeof row.draftText === "string" && row.draftText ? row.draftText : null,
    requests,
  };
};

export const createWeeklyReportDraft = async function (
  projectId: number,
  startDate: string,
  endDate: string,
): Promise<ApiResult<WeeklyReportDraft>> {
  const result = await apiRequest<unknown>({
    method: "POST",
    path: `/projects/${projectId}/weekly-report-drafts`,
    body: { startDate, endDate },
    timeoutMs: 35_000,
  });
  if ("failure" in result) return { ok: false, failure: result.failure };
  const draft = toWeeklyReportDraft(result.data);
  if (!draft) return { ok: false, failure: { kind: "http", status: 200, code: null, message: null } };
  return { ok: true, data: draft };
};
