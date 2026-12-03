import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchActionPermissions, updateActionPermissions } from "@/features/project/api/actionPermissionApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const PATH = "/api/projects/77/action-permissions";
const row = (overrides: Record<string, unknown> = {}) => ({ actor: "DEVELOPER", action: "WBS_EDIT", feature: "WBS", pmRequired: true, pmOnly: false, scope: "OWN", ...overrides });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("행위 권한 API (FR-PRJ-15)", () => {
  it("조회 결과를 화면 모델로 바꾸고, 공통 작업의 feature는 null로 둔다", async () => {
    stubFetch({ [`GET ${PATH}`]: () => jsonOk([row(), row({ actor: "PM", action: "MEMBER_MANAGE", feature: null, pmOnly: true, scope: "ALL" })]) });
    expect(await fetchActionPermissions({ projectId: 77 })).toEqual({
      ok: true,
      data: [
        { actor: "dev", action: "wbsEdit", feature: "wbs", pmRequired: true, pmOnly: false, scope: "own" },
        { actor: "pm", action: "memberManage", feature: null, pmRequired: true, pmOnly: true, scope: "all" },
      ],
    });
  });

  it("모르는 액터·행위·기능·범위가 있는 행은 뺀다(객체 속성 이름도 값으로 읽지 않는다)", async () => {
    stubFetch({
      [`GET ${PATH}`]: () =>
        jsonOk([row({ actor: "VENDOR" }), row({ action: "constructor" }), row({ feature: "CHAT" }), row({ scope: "TEAM" }), row({ scope: null }), row()]),
    });
    const result = await fetchActionPermissions({ projectId: 77 });
    expect(result.ok && result.data).toHaveLength(1);
  });

  it("빈 응답은 빈 표로 본다", async () => {
    stubFetch({ [`GET ${PATH}`]: () => jsonOk(null) });
    expect(await fetchActionPermissions({ projectId: 77 })).toEqual({ ok: true, data: [] });
  });

  it("바꾼 칸만 서버 이름으로 보내고 실패는 그대로 돌려준다", async () => {
    const { calls } = stubFetch({ [`PATCH ${PATH}`]: () => jsonFail(403, "프로젝트 PM만 할 수 있는 작업입니다") });
    const result = await updateActionPermissions({ projectId: 77, changes: [{ actor: "biz", action: "deliverableReview", scope: "none" }] });
    expect(calls[0].body).toEqual({ changes: [{ actor: "BUSINESS_OWNER", action: "DELIVERABLE_REVIEW", scope: "NONE" }] });
    expect(result).toMatchObject({ ok: false, failure: { kind: "http", status: 403 } });
  });
});
