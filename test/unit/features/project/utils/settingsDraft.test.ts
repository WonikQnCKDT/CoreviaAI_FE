import { describe, expect, it } from "vitest";
import { buildSettingsInput, draftFrom } from "@/features/project/utils/settingsDraft";
import type { ServerProjectDetail } from "@/features/project/api/projectApi";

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

describe("draftFrom", () => {
  it("서버 값으로 편집 초안을 만든다", () => {
    const draft = draftFrom(detail());
    expect(draft).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      visibility: "company",
      methodology: "waterfall",
      actors: ["pm", "dev", "qa"],
      features: ["wbs", "kanban"],
    });
  });

  it("기간이 비어 있으면 빈 문자열이다(경계)", () => {
    const draft = draftFrom(detail({ startDate: null, endDate: null }));
    expect(draft.startDate).toBe("");
    expect(draft.endDate).toBe("");
  });
});

describe("buildSettingsInput", () => {
  it("바뀐 것이 없으면 null을 돌려준다(저장 요청을 보내지 않는다)", () => {
    const d = detail();
    expect(buildSettingsInput({ detail: d, draft: draftFrom(d) })).toBeNull();
  });

  it("액터는 순서만 다르면 같은 것으로 본다", () => {
    const d = detail();
    const draft = { ...draftFrom(d), actors: ["qa", "dev", "pm"] as const };
    expect(buildSettingsInput({ detail: d, draft: { ...draft, actors: [...draft.actors] } })).toBeNull();
  });

  it("기간만 바꾸면 기본 정보 구역만 보내고 현재 부서 목록과 공개 범위를 함께 보낸다", () => {
    const d = detail({ departments: [{ id: 2, name: "개발팀" }, { id: 3, name: "구매팀" }] });
    const draft = { ...draftFrom(d), endDate: "2027-01-31" };
    expect(buildSettingsInput({ detail: d, draft })).toEqual({
      version: 4,
      basicInfo: { startDate: "2026-12-01", endDate: "2027-01-31", departmentIds: [2, 3], visibility: "company" },
    });
  });

  it("기간을 비우면 null로 보낸다(경계: 빈 문자열)", () => {
    const d = detail();
    const draft = { ...draftFrom(d), startDate: "", endDate: "" };
    expect(buildSettingsInput({ detail: d, draft })?.basicInfo).toMatchObject({ startDate: null, endDate: null });
  });

  it("운영 방식·기능만 바꾸면 그 구역만 보낸다", () => {
    const d = detail();
    const draft = { ...draftFrom(d), methodology: "none" as const, features: ["wbs"] as ("wbs" | "git")[] };
    expect(buildSettingsInput({ detail: d, draft })).toEqual({ version: 4, methodology: "none", features: ["wbs"] });
  });
});
