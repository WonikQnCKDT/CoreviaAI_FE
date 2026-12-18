import { describe, expect, it } from "vitest";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import type { MyOverload } from "@/features/mywork/api/myRiskApi";
import type { MyWeeklyLoadState } from "@/features/mywork/hooks/useMyWeeklyLoad";
import { monthDayWeekday } from "@/features/dashboard/utils/dateText";
import { MY_RISK_TEXT as T } from "@/features/mywork/i18n/ko";
import { RISK_DASHBOARD_TEXT } from "@/features/risk/i18n/ko";
import { riskLineOf } from "@/features/mywork/utils/riskLine";
import { formatLabel } from "@/shared/i18n/store";

type Judgment = NonNullable<TodoItem["risk"]>["delayJudgment"];

const todo = (overrides: Partial<TodoItem> = {}): TodoItem => ({
  id: 1, source: "personal", key: "personal-1", title: "t", dueDate: null, done: false,
  projectId: null, taskStatus: null, urgency: 4, overdue: false, ...overrides,
});
const judged = (delayJudgment: Judgment | null, extra: Partial<TodoItem> = {}) =>
  todo({ source: "task", projectId: 7, risk: delayJudgment === null ? null : { snapshotId: 1, baseDate: "2026-12-16", delayJudgment }, ...extra });
const load = (overrides: Partial<MyOverload> = {}): MyWeeklyLoadState => ({
  phase: "ready",
  data: {
    baseDate: "2026-12-16", startDate: "2026-12-14", endDate: "2026-12-20", workdays: 2, status: "ready", thresholdPercent: 100,
    requiredMd: 1, availableMd: 2, excessMd: -1, loadPct: 50, overloaded: false, tasks: [], hasRestrictedTasks: false, ...overrides,
  },
});
const over = load({ requiredMd: 3.7, excessMd: 1.7, loadPct: 185, overloaded: true });
const date = monthDayWeekday("2026-12-16");
const part = (judgment: string, count: number) => formatLabel(T.riskJudgedPart, { judgment, count });

describe("riskLineOf — 배너 AI 리스크 문장", () => {
  it("지연 발생·지연 위험 판정과 과부하가 함께 있으면 한 문장으로, 버튼을 둔다", () => {
    const line = riskLineOf([judged("delayOccurred"), judged("delayRisk"), judged("delayRisk"), judged("normal")], over);
    expect(line).toEqual({
      tone: "risk",
      canShowRisk: true,
      text: formatLabel(T.riskBoth, { date, judged: `${part(RISK_DASHBOARD_TEXT.judgeDelayOccurred, 1)} · ${part(RISK_DASHBOARD_TEXT.judgeDelayRisk, 2)}`, value: "185" }),
    });
  });

  it("판정만 있으면 판정 문장, 과부하만 있으면 버튼 없는 공수 문장", () => {
    expect(riskLineOf([judged("delayRisk")], load())).toMatchObject({ tone: "risk", canShowRisk: true, text: formatLabel(T.riskJudged, { date, judged: part(RISK_DASHBOARD_TEXT.judgeDelayRisk, 1) }) });
    expect(riskLineOf([judged("normal")], over)).toMatchObject({ tone: "risk", canShowRisk: false, text: formatLabel(T.riskLoad, { date, value: "185" }) });
  });

  it("완료한 업무의 판정과 진척 부족은 위험으로 세지 않는다", () => {
    expect(riskLineOf([judged("delayRisk", { done: true }), judged("progressBehind")], load())).toMatchObject({ tone: "calm", text: formatLabel(T.riskCalmBoth, { date }) });
  });

  it("위험이 없을 때: 공수 정상·공수 실패·공수 받는 중을 나눠 알린다", () => {
    expect(riskLineOf([judged("normal")], load())?.text).toBe(formatLabel(T.riskCalmBoth, { date }));
    expect(riskLineOf([judged("normal")], { phase: "error", failure: { kind: "network" } })?.text).toBe(formatLabel(T.riskCalmLoadFailed, { date }));
    expect(riskLineOf([judged("normal")], { phase: "loading" })?.text).toBe(formatLabel(T.riskCalm, { date }));
  });

  it("분석 전이면 '위험 없음'이 아니라 분석 전, 확인 실패면 확인하지 못함", () => {
    const noInput = load({ status: "noInput", requiredMd: null, availableMd: null, excessMd: null, loadPct: null, overloaded: null });
    expect(riskLineOf([judged(null)], noInput)).toMatchObject({ tone: "unknown", text: T.riskNotAnalyzed });
    expect(riskLineOf([judged(null)], { phase: "error", failure: { kind: "network" } })).toMatchObject({ tone: "unknown", text: T.riskUnknown });
  });

  it("배정 업무가 없고 공수도 계산되지 않으면 문장을 두지 않는다(개인 할 일만·빈 목록)", () => {
    expect(riskLineOf([todo()], { phase: "loading" })).toBeNull();
    expect(riskLineOf([], { phase: "idle" })).toBeNull();
  });
});
