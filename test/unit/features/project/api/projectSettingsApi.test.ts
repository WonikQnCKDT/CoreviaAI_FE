import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchProjectSettingHistories, updateProjectSettings, type ProjectSettingsInput } from "@/features/project/api/projectApi";

const ok = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 200 });

const fail = (status: number, code: string | null, message: string) =>
  new Response(JSON.stringify({ success: false, response: null, error: { code, message, status } }), { status });

/** BE ProjectDetailResponse 형식 */
const detailDto = (overrides: Record<string, unknown> = {}) => ({
  id: 77,
  code: "PRT-2026-001",
  name: "서버 프로젝트",
  status: "PLANNED",
  template: "IT_PROJECT",
  methodology: "WATERFALL",
  visibility: "COMPANY",
  departments: [{ id: 2, name: "개발팀" }],
  pms: [{ id: 5, name: "홍길동" }],
  startDate: "2026-12-01",
  endDate: null,
  createdAt: "2026-11-26T00:00:00Z",
  departmentType: "SW",
  createdBy: 5,
  actors: ["PM", "DEVELOPER"],
  features: ["WBS"],
  progress: 0,
  updatedAt: "2026-11-27T00:00:00Z",
  version: 4,
  ...overrides,
});

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const lastRequest = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, { method: string; body?: string }];
  return { url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined };
};

describe("updateProjectSettings (PATCH /settings)", () => {
  it("요청에 넣은 구역만 보내고 값은 서버 DTO 이름으로 바꾼다", async () => {
    fetchMock.mockResolvedValueOnce(ok(detailDto({ version: 5, methodology: "AGILE", features: ["WBS", "GIT"] })));
    const input: ProjectSettingsInput = {
      version: 4,
      methodology: "agile",
      actors: ["pm", "dev", "dev"],
      features: ["wbs", "git"],
    };

    const result = await updateProjectSettings({ projectId: 77, input });

    expect(lastRequest()).toEqual({
      url: "/api/projects/77/settings",
      method: "PATCH",
      body: { version: 4, methodology: "AGILE", actors: ["PM", "DEVELOPER"], features: ["WBS", "GIT"] },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.version).toBe(5);
  });

  it("기본 정보는 기간·주관 부서 전체·공개 범위를 함께 보내고, 빈 기간은 null로 보낸다", async () => {
    fetchMock.mockResolvedValueOnce(ok(detailDto()));

    await updateProjectSettings({
      projectId: 77,
      input: {
        version: 4,
        basicInfo: { startDate: "", endDate: "2026-12-31", departmentIds: [2, 3], visibility: "members" },
      },
    });

    expect(lastRequest().body).toEqual({
      version: 4,
      basicInfo: { startDate: null, endDate: "2026-12-31", departmentIds: [2, 3], visibility: "MEMBERS_ONLY" },
    });
  });

  it("게이트 승인자를 비우면 userId: null을 보낸다(생략과 다르다)", async () => {
    fetchMock.mockResolvedValueOnce(ok(detailDto()));

    await updateProjectSettings({ projectId: 77, input: { version: 4, gateApprover: { userId: null } } });

    expect(lastRequest().body).toEqual({ version: 4, gateApprover: { userId: null } });
  });

  it("실패하면 서버 error.code를 담은 failure를 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(fail(409, "METHODOLOGY_CHANGE_NOT_ALLOWED", "업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다"));

    const result = await updateProjectSettings({ projectId: 77, input: { version: 4, methodology: "none" } });

    expect(result).toEqual({
      ok: false,
      failure: {
        kind: "http",
        status: 409,
        code: "METHODOLOGY_CHANGE_NOT_ALLOWED",
        message: "업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다",
      },
    });
  });
});

describe("fetchProjectSettingHistories (GET /setting-histories)", () => {
  it("커서와 크기를 쿼리로 보내고 변경 전·후 값을 화면 값으로 바꾼다", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        items: [
          {
            id: 9,
            changeType: "BASIC_INFO",
            before: { startDate: null, endDate: null, departmentIds: [2], visibility: "COMPANY" },
            after: { startDate: "2026-12-01", endDate: "2026-12-31", departmentIds: [2], visibility: "MEMBERS_ONLY" },
            changedBy: 5,
            changedByName: "홍길동",
            occurredAt: "2026-11-28T01:00:00Z",
          },
          {
            id: 8,
            changeType: "FEATURES",
            before: { features: ["WBS"] },
            after: { features: ["WBS", "GIT"] },
            changedBy: 5,
            changedByName: "홍길동",
            occurredAt: "2026-11-28T00:00:00Z",
          },
        ],
        nextCursor: "8",
        hasNext: true,
      }),
    );

    const result = await fetchProjectSettingHistories({ projectId: 77, cursor: "10", size: 2 });

    expect(lastRequest()).toMatchObject({ url: "/api/projects/77/setting-histories?cursor=10&size=2", method: "GET" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.hasNext).toBe(true);
    expect(result.data.nextCursor).toBe("8");
    expect(result.data.items[0]).toMatchObject({
      id: 9,
      changeType: "basicInfo",
      before: { startDate: null, endDate: null, departmentIds: [2], visibility: "company" },
      after: { startDate: "2026-12-01", endDate: "2026-12-31", visibility: "members" },
    });
    expect(result.data.items[1]).toMatchObject({ changeType: "features", after: { features: ["wbs", "git"] } });
  });

  it("모르는 변경 종류는 서버 값을 그대로 두고, 값이 없는 쪽은 null로 둔다", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        items: [
          { id: 3, changeType: "NEW_KIND", before: null, after: { methodology: "AGILE" }, changedBy: 5, changedByName: "홍길동", occurredAt: "2026-11-28T00:00:00Z" },
        ],
        nextCursor: null,
        hasNext: false,
      }),
    );

    const result = await fetchProjectSettingHistories({ projectId: 77 });

    expect(result.ok && result.data.items[0]).toMatchObject({ changeType: "NEW_KIND", before: null, after: { methodology: "agile" } });
    expect(lastRequest().url).toBe("/api/projects/77/setting-histories?size=20");
  });

  it("값이 숫자가 아닌 departmentIds 항목은 버린다", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        items: [
          { id: 4, changeType: "BASIC_INFO", before: { departmentIds: [2, "x", null] }, after: null, changedBy: 5, changedByName: "홍", occurredAt: "2026-11-28T00:00:00Z" },
        ],
        nextCursor: null,
        hasNext: false,
      }),
    );

    const result = await fetchProjectSettingHistories({ projectId: 77 });

    expect(result.ok && result.data.items[0].before).toEqual({ departmentIds: [2] });
  });
});
