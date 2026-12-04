import { describe, expect, it } from "vitest";
import { describeSettingChange, sameSet } from "@/features/project/utils/settingRules";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import type { ProjectSettingHistory } from "@/features/project/api/projectApi";

const NONE = "없음";

const history = (overrides: Partial<ProjectSettingHistory>): ProjectSettingHistory => ({
  id: 1,
  changeType: "basicInfo",
  before: null,
  after: null,
  changedBy: 5,
  changedByName: "홍길동",
  occurredAt: "2026-11-28T00:00:00Z",
  ...overrides,
});

describe("describeSettingChange", () => {
  it("기본 정보는 기간과 공개 범위를 전후로 보여 준다(빈 기간은 '없음')", () => {
    const view = describeSettingChange(
      history({
        before: { startDate: null, endDate: null, visibility: "company" },
        after: { startDate: "2026-12-01", endDate: "2026-12-31", visibility: "members" },
      }),
      NONE,
    );
    expect(view).toEqual({ label: "기본 정보", before: "없음 · 전사", after: "2026-12-01 ~ 2026-12-31 · 멤버만" });
  });

  it("운영 방식은 화면 이름으로 바꾼다", () => {
    expect(describeSettingChange(history({ changeType: "methodology", before: { methodology: "none" }, after: { methodology: "waterfall" } }), NONE)).toMatchObject({
      label: "운영 방식",
      before: "단계 없음",
      after: "폭포수",
    });
  });

  it("액터·기능은 목록을 쉼표로 잇고, 빈 목록은 '없음'이다(경계)", () => {
    expect(describeSettingChange(history({ changeType: "features", before: { features: [] }, after: { features: ["wbs", "git"] } }), NONE)).toMatchObject({
      label: "기능 모듈",
      before: "없음",
      after: "WBS·간트, Git 연동",
    });
  });

  it("게이트 승인 역할은 역할 이름으로, 사람을 지정하던 때의 이력은 지정 여부만 보여 준다", () => {
    const view = (before: Record<string, unknown> | null, after: Record<string, unknown> | null) => describeSettingChange(history({ changeType: "gateApprover", before, after }), NONE);
    expect(view({ gateApproverActor: null }, { gateApproverActor: "qa" })).toEqual({ label: "게이트 승인 역할", before: "없음", after: "QA" });
    expect(view({ gateApproverActor: "qa" }, { gateApproverActor: "biz" })).toMatchObject({ before: "QA", after: "현업 담당자" });
    expect(view({ gateApproverUserId: null }, { gateApproverUserId: 11 })).toMatchObject({ before: "없음", after: PROJECT_SETTINGS_HISTORY_TEXT.personApprover });
  });

  it("모르는 변경 종류는 서버 값을 그대로 보여 준다", () => {
    expect(describeSettingChange(history({ changeType: "NEW_KIND" }), NONE)).toEqual({ label: "NEW_KIND", before: "-", after: "-" });
  });
});

describe("sameSet", () => {
  it("순서와 중복을 무시한다", () => {
    expect(sameSet(["a", "b", "b"], ["b", "a"])).toBe(true);
  });

  it("빈 집합끼리는 같고, 한쪽만 비면 다르다(경계)", () => {
    expect(sameSet([], [])).toBe(true);
    expect(sameSet([], ["a"])).toBe(false);
  });
});
