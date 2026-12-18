import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiFailure, ApiResult } from "@/shared/api/client";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import { fetchWbsTree, type WbsItem } from "@/features/wbs/api/wbsApi";
import { fetchMilestones, type Milestone } from "@/features/wbs/api/milestoneApi";
import { fetchRiskScore, type RiskScore } from "@/features/risk/api/riskScoreApi";
import { RISK_BRIEF_TEXT } from "@/features/risk/i18n/ko";
import { fetchMissingTasks, type MissingFindingPage } from "@/features/task/api/missingTaskApi";
import { fetchIssues, type ServerIssue } from "@/features/issue/api/issueApi";
import { fetchBoardPosts } from "@/features/board/api/boardPostApi";
import { fetchProjectCalendar, type ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { interpretProjectCalendarFailure } from "@/features/project/utils/projectCalendarRules";
import { AGENDA_DAYS } from "@/features/project/utils/overviewRules";
import { kstDayStart } from "@/features/mywork/utils/scheduleRules";
import { addDays } from "@/utils/date";

/** 한 영역의 불러오기 상태. off = 그 기능을 쓰지 않는 프로젝트라 부르지 않음 */
export type SectionState<T> =
  | { phase: "off" }
  | { phase: "loading" }
  | { phase: "forbidden" }
  | { phase: "error"; message: string }
  | { phase: "ready"; data: T };

/** 개요 이슈 카드에 쓰려고 받는 이슈 페이지 상한. 넘으면 일부만 센다(truncated) */
export const OVERVIEW_ISSUE_PAGE_MAX = 5;
/** 누락 의심은 첫 페이지만 받는다(개요에는 몇 건만 보이고 전체는 누락 의심 화면에서 본다) */
export const OVERVIEW_MISSING_SIZE = 20;

const failureMessage = (failure: ApiFailure) => commonFailureMessage(failure);

const toState = function <T>(result: ApiResult<T>): SectionState<T> {
  if (result.ok === true) return { phase: "ready", data: result.data };
  if (result.failure.kind === "http" && result.failure.status === 403) return { phase: "forbidden" };
  return { phase: "error", message: failureMessage(result.failure) };
};

/** 영역 하나를 불러온다. enabled가 false면 부르지 않고 off로 둔다. 다시 시도는 reload */
const useSection = function <T>(load: ((signal: AbortSignal) => Promise<SectionState<T>>) | null, key: string) {
  const [state, setState] = useState<SectionState<T>>(load ? { phase: "loading" } : { phase: "off" });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const enabled = load !== null;

  useEffect(() => {
    const current = loadRef.current;
    if (!current) {
      setState({ phase: "off" });
      return;
    }
    const controller = new AbortController();
    setState({ phase: "loading" });
    void current(controller.signal).then((next) => {
      if (!controller.signal.aborted) setState(next);
    });
    return () => controller.abort();
  }, [key, attempt, enabled]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
};

export interface OverviewIssues {
  issues: ServerIssue[];
  /** 상한까지만 받아 일부만 셌는지 */
  truncated: boolean;
}

interface Options {
  /** API 프로젝트 번호(api: 서버 ID, 데모: 데모 API 번호) */
  projectNumber: number;
  wbsOn: boolean;
  issueOn: boolean;
  boardOn: boolean;
  calendarOn: boolean;
  /** 기준일(한국 날짜). 캘린더는 기준일부터 AGENDA_DAYS일을 받는다 */
  today: string;
}

/**
 * 프로젝트 개요(FR-DSH-01)에 필요한 서버 데이터. 영역마다 따로 불러와 하나가 실패해도 다른 영역은 보인다.
 * - WBS 업무 트리·마일스톤·인력 편중: 두 모드 모두 API(데모는 데모 API가 같은 형식으로 답한다)
 * - 프로젝트 캘린더(다가오는 일정): 두 모드 모두 API. 기능이 꺼졌으면(404 FEATURE_DISABLED) off
 * - 누락 의심·이슈·고정 공지(게시판의 고정 글): 두 모드 모두 API(2026-12-18, 데모도 데모 API로 같은 코드를 탄다)
 */
export const useProjectOverviewData = function ({ projectNumber, wbsOn, issueOn, boardOn, calendarOn, today }: Options) {
  const base = `${projectNumber}`;

  const tree = useSection<WbsItem[]>(
    wbsOn ? async (signal) => toState(await fetchWbsTree({ projectId: projectNumber, signal })) : null,
    `${base}#tree`,
  );
  const milestones = useSection<Milestone[]>(
    wbsOn ? async (signal) => toState(await fetchMilestones({ projectId: projectNumber, signal })) : null,
    `${base}#milestones`,
  );
  // AI 리스크 요약(10 GET risk-score, 업무 상세 없이). 분석 전이면 data가 null. 서버에 API가 아직 없으면(404) 그렇게 알린다
  const risk = useSection<RiskScore | null>(async (signal) => {
    const result = await fetchRiskScore({ projectId: projectNumber, includeTasks: false, signal });
    if (result.ok !== true && result.failure.kind === "http" && result.failure.status === 404) return { phase: "error", message: RISK_BRIEF_TEXT.cardApiMissing };
    return toState(result);
  }, `${base}#risk`);
  const missing = useSection<MissingFindingPage>(async (signal) => {
    const result: ApiResult<MissingFindingPage> = await fetchMissingTasks({ projectId: projectNumber, size: OVERVIEW_MISSING_SIZE, signal });
    return toState(result);
  }, `${base}#missing`);
  const issues = useSection<OverviewIssues>(
    issueOn
      ? async (signal) => {
          const collected: ServerIssue[] = [];
          let cursor: string | null = null;
          for (let page = 0; page < OVERVIEW_ISSUE_PAGE_MAX; page += 1) {
            const result = await fetchIssues({ projectId: projectNumber, cursor, signal });
            if (result.ok !== true) return toState(result);
            collected.push(...result.data.items);
            if (!result.data.hasNext || !result.data.nextCursor) return { phase: "ready", data: { issues: collected, truncated: false } };
            cursor = result.data.nextCursor;
          }
          return { phase: "ready", data: { issues: collected, truncated: true } };
        }
      : null,
    `${base}#issues`,
  );

  const calendar = useSection<ProjectCalendarItem[]>(
    calendarOn
      ? async (signal) => {
          const result = await fetchProjectCalendar({ projectId: projectNumber, from: kstDayStart(today), to: kstDayStart(addDays(today, AGENDA_DAYS)), signal });
          if (result.ok === true) return { phase: "ready", data: result.data };
          if (result.failure.kind === "http" && result.failure.status === 404 && result.failure.code === "FEATURE_DISABLED") return { phase: "off" };
          return { phase: "error", message: interpretProjectCalendarFailure(result.failure)?.message ?? failureMessage(result.failure) };
        }
      : null,
    `${base}#calendar#${today}`,
  );

  // 고정 공지: 게시판 첫 쪽의 고정 글(서버가 고정 글부터 준다). 없으면 null. 기능이 꺼졌으면(404 FEATURE_DISABLED) off
  const notice = useSection<string | null>(
    boardOn
      ? async (signal) => {
          const result = await fetchBoardPosts({ projectId: projectNumber, signal });
          if (result.ok === true) return { phase: "ready", data: result.data.items.find((post) => post.pinned)?.title.trim() || null };
          if (result.failure.kind === "http" && result.failure.status === 404 && result.failure.code === "FEATURE_DISABLED") return { phase: "off" };
          return toState<string | null>({ ok: false, failure: result.failure });
        }
      : null,
    `${base}#notice`,
  );

  return { tree, milestones, risk, missing, issues, calendar, notice };
};
