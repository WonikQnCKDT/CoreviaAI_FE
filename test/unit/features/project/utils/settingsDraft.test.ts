import { describe, expect, it } from "vitest";
import { buildSettingsInput, draftFrom } from "@/features/project/utils/settingsDraft";
import type { ServerProjectDetail, ServerProjectPhase } from "@/features/project/api/projectApi";

const detail = (overrides: Partial<ServerProjectDetail> = {}): ServerProjectDetail => ({
  id: 77,
  code: "PRT-1",
  name: "프로젝트",
  status: "planned",
  template: "itProject",
  methodology: "waterfall",
  visibility: "company",
  departments: [{ id: 2, name: "개발팀" }],
  pms: [{ id: 5, name: "홍길동" }],
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "sw",
  createdBy: 5,
  actors: ["pm", "dev", "qa"],
  features: ["wbs", "kanban"],
  progress: 0,
  version: 4,
  ...overrides,
});

const phase = (overrides: Partial<ServerProjectPhase> = {}): ServerProjectPhase => ({
  id: 1,
  name: "분석",
  stage: "analysis",
  order: 1,
  progress: 0,
  status: "notStarted",
  gateStatus: "pending",
  gateApproverUserId: null,
  gateApproverName: null,
  ...overrides,
});

const PHASES = [phase(), phase({ id: 2, name: "설계", stage: "design", order: 2 })];

describe("draftFrom", () => {
  it("서버 값으로 편집 초안을 만들고 첫 승인자 지정을 승인자 값으로 쓴다", () => {
    const draft = draftFrom({
      detail: detail(),
      phases: [phase({ gateApproverUserId: 11 }), phase({ id: 2, order: 2, gateApproverUserId: 11 })],
    });
    expect(draft).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      visibility: "company",
      methodology: "waterfall",
      actors: ["pm", "dev", "qa"],
      features: ["wbs", "kanban"],
      gateUserId: "11",
    });
  });

  it("기간이 비어 있으면 빈 문자열이고, 단계가 없으면 승인자는 빈 값이다(경계)", () => {
    const draft = draftFrom({ detail: detail({ startDate: null, endDate: null }), phases: [] });
    expect(draft.startDate).toBe("");
    expect(draft.endDate).toBe("");
    expect(draft.gateUserId).toBe("");
  });
});

describe("buildSettingsInput", () => {
  it("바뀐 것이 없으면 null을 돌려준다(저장 요청을 보내지 않는다)", () => {
    const d = detail();
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft: draftFrom({ detail: d, phases: PHASES }) })).toBeNull();
  });

  it("액터는 순서만 다르면 같은 것으로 본다", () => {
    const d = detail();
    const draft = { ...draftFrom({ detail: d, phases: PHASES }), actors: ["qa", "dev", "pm"] as const };
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft: { ...draft, actors: [...draft.actors] } })).toBeNull();
  });

  it("기간만 바꾸면 기본 정보 구역만 보내고 현재 부서 목록과 공개 범위를 함께 보낸다", () => {
    const d = detail({ departments: [{ id: 2, name: "개발팀" }, { id: 3, name: "구매팀" }] });
    const draft = { ...draftFrom({ detail: d, phases: PHASES }), endDate: "2027-01-31" };
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft })).toEqual({
      version: 4,
      basicInfo: { startDate: "2026-12-01", endDate: "2027-01-31", departmentIds: [2, 3], visibility: "company" },
    });
  });

  it("기간을 비우면 null로 보낸다(경계: 빈 문자열)", () => {
    const d = detail();
    const draft = { ...draftFrom({ detail: d, phases: PHASES }), startDate: "", endDate: "" };
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft })?.basicInfo).toMatchObject({ startDate: null, endDate: null });
  });

  it("운영 방식·기능만 바꾸면 그 구역만 보낸다", () => {
    const d = detail();
    const draft = { ...draftFrom({ detail: d, phases: PHASES }), methodology: "none" as const, features: ["wbs"] as ("wbs" | "git")[] };
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft })).toEqual({ version: 4, methodology: "none", features: ["wbs"] });
  });

  it("승인자를 비우면 userId null을 보내고, 새로 고르면 숫자 ID를 보낸다", () => {
    const d = detail();
    const withApprover = [phase({ gateApproverUserId: 11 }), phase({ id: 2, order: 2, gateApproverUserId: 11 })];
    const cleared = { ...draftFrom({ detail: d, phases: withApprover }), gateUserId: "" };
    expect(buildSettingsInput({ detail: d, phases: withApprover, draft: cleared })).toEqual({ version: 4, gateApprover: { userId: null } });
    const picked = { ...draftFrom({ detail: d, phases: PHASES }), gateUserId: "21" };
    expect(buildSettingsInput({ detail: d, phases: PHASES, draft: picked })).toEqual({ version: 4, gateApprover: { userId: 21 } });
  });
});
