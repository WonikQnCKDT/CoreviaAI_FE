import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerUsersPanel from "@/features/admin/components/ServerUsersPanel";
import { AuthContext } from "@/features/auth/authContext";
import {
  ADDITIONAL_ROLE_TEXT,
  ADMIN_NOTICE_TEXT,
  ADMIN_TEXT,
  HISTORY_ACTION_TEXT,
  HISTORY_FIELD_TEXT,
} from "@/features/admin/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { fakeAuth, jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const adminAccount = {
  userId: 1,
  loginId: "admin.sys",
  name: "관리자",
  systemRole: "admin" as const,
  mustChangePassword: false,
};

const userDto = (overrides: Record<string, unknown> = {}) => ({
  id: 7,
  loginId: "hong.gd",
  name: "홍길동",
  systemRole: "USER",
  status: "ACTIVE",
  departmentId: 3,
  departmentName: "개발팀",
  jobTitle: "백엔드 개발",
  lastLoginAt: "2026-11-20T09:00:00Z",
  createdAt: "2026-11-12T03:00:00Z",
  updatedAt: "2026-11-12T03:00:00Z",
  ...overrides,
});

const renderPanel = () =>
  render(
    <AuthContext.Provider value={fakeAuth("api", { account: adminAccount })}>
      <ServerUsersPanel />
    </AuthContext.Provider>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServerUsersPanel 사용자·조직 관리 (FR-ADM-02, SCRUM-97)", () => {
  it("사용자 목록을 조회하고 비활성화 확인 시 PATCH /api/admin/users/{id}/status(INACTIVE)를 호출한다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/admin/departments": () =>
        jsonOk({ items: [{ id: 3, parentId: null, name: "개발팀", status: "ACTIVE", activeMemberCount: 1 }], nextCursor: null, hasNext: false }),
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/status": () => jsonOk(userDto({ status: "INACTIVE" })),
    });

    renderPanel();
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    // 좁은 폭용 부서 줄(이름 아래)도 DOM에 있으므로 부서 칸 안에서 찾는다(jsdom은 컨테이너 쿼리로 숨기지 않는다)
    expect(within(row.querySelector(".users-col-dept") as HTMLElement).getByText("개발팀")).toBeTruthy();

    fireEvent.click(within(row).getByRole("button", { name: BUTTON_TEXT.deactivate }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.deactivate }));

    await waitFor(() => expect(within(row).getByRole("button", { name: BUTTON_TEXT.activate })).toBeTruthy());
    expect(unexpected).toEqual([]);
    expect(calls.find((c) => c.method === "PATCH" && c.path === "/api/admin/users/7/status")).toMatchObject({
      body: { status: "INACTIVE" },
    });
  });

  it("시스템 역할을 변경하고 확인하면 PATCH /api/admin/users/{id}/system-role을 호출한다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/admin/departments": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/system-role": () => jsonOk(userDto({ systemRole: "EXECUTIVE" })),
    });

    renderPanel();
    const roleSelect = (await screen.findByLabelText("홍길동 시스템 역할")) as HTMLSelectElement;
    fireEvent.change(roleSelect, { target: { value: "exec" } });

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /변경/ }));

    await waitFor(() => expect(roleSelect.value).toBe("exec"));
    expect(unexpected).toEqual([]);
    expect(calls.find((c) => c.method === "PATCH" && c.path === "/api/admin/users/7/system-role")).toMatchObject({
      body: { systemRole: "EXECUTIVE" },
    });
  });

  it("변경 이력 버튼을 누르면 GET /api/admin/users/{id}/histories로 전·후 변경 값을 조회한다", async () => {
    const { unexpected } = stubFetch({
      "GET /api/admin/departments": () => jsonOk({ items: [], nextCursor: null, hasNext: false }),
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "GET /api/admin/users/7/histories": () =>
        jsonOk({
          items: [
            {
              id: 101,
              action: "SYSTEM_ROLE_CHANGED",
              actorId: 1,
              actorName: "관리자",
              ipAddress: "127.0.0.1",
              occurredAt: "2026-11-21T09:00:00Z",
              details: { systemRole: { before: "USER", after: "EXECUTIVE" } },
            },
          ],
          nextCursor: null,
          hasNext: false,
        }),
    });

    renderPanel();
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: BUTTON_TEXT.history }));

    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(/관리자/)).toBeTruthy();
    expect(within(dialog).getByText(/일반 사용자/)).toBeTruthy();
    expect(within(dialog).getByText(/경영진/)).toBeTruthy();
    expect(unexpected).toEqual([]);
  });
});

describe("ServerUsersPanel 지식 허브 관리자 지정 (FR-ADM-13, SCRUM-196)", () => {
  const HUB = "KNOWLEDGE_HUB_ADMIN";
  const emptyDepartments = () => jsonOk({ items: [], nextCursor: null, hasNext: false });
  const hubSwitch = (name: string) => screen.findByRole("switch", { name: `${name} 지식 허브 관리자` });

  it("켜면 다른 추가 역할을 지키며 PATCH additional-roles로 저장하고, 상태·안내를 바꾼다", async () => {
    const { calls, unexpected } = stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto({ additionalRoles: ["FUTURE_ROLE"] })], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => jsonOk(userDto({ additionalRoles: ["FUTURE_ROLE", HUB] })),
    });
    renderPanel();
    const toggle = await hubSwitch("홍길동");
    expect(toggle.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(calls.filter((c) => c.method === "PATCH")).toEqual([
      expect.objectContaining({ path: "/api/admin/users/7/additional-roles", body: { roles: ["FUTURE_ROLE", HUB] } }),
    ]);
    expect(screen.getByRole("status").textContent).toContain(formatLabel(ADMIN_NOTICE_TEXT.hubAdminGranted, { name: "홍길동" }));
    expect(unexpected).toEqual([]);
  });

  it("끄면 지식 허브 관리자만 빼고 저장하며, 비활성 사용자·본인 줄도 누를 수 있다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () =>
        jsonOk({
          items: [userDto({ status: "INACTIVE", additionalRoles: [HUB] }), userDto({ id: 1, loginId: "admin.sys", name: "관리자", systemRole: "SYSTEM_ADMIN" })],
          nextCursor: null,
          hasNext: false,
        }),
      "PATCH /api/admin/users/7/additional-roles": () => jsonOk(userDto({ status: "INACTIVE", additionalRoles: [] })),
    });
    renderPanel();
    const toggle = await hubSwitch("홍길동");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect((await hubSwitch("관리자")).hasAttribute("disabled")).toBe(false);

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ roles: [] });
    expect(screen.getByRole("status").textContent).toContain(formatLabel(ADMIN_NOTICE_TEXT.hubAdminRevoked, { name: "홍길동" }));
  });

  it("저장 중에는 다시 눌러도 요청을 한 번만 보낸다", async () => {
    let release: (response: Response) => void = () => undefined;
    const { calls } = stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => new Promise<Response>((resolve) => (release = resolve)),
    });
    renderPanel();
    const toggle = await hubSwitch("홍길동");
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.hasAttribute("disabled")).toBe(true));
    fireEvent.click(toggle);
    expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1);

    release(jsonOk(userDto({ additionalRoles: [HUB] })));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(toggle.hasAttribute("disabled")).toBe(false);
  });

  it("404면 그 줄에 서버 메시지를 보이고 그 사용자를 다시 받아 값을 맞춘다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => jsonFail(404, "사용자를 찾을 수 없습니다"),
      "GET /api/admin/users/7": () => jsonOk(userDto({ additionalRoles: [HUB] })),
    });
    renderPanel();
    const toggle = await hubSwitch("홍길동");
    fireEvent.click(toggle);

    // 좁은 폭용 오류 줄(이름 아래)도 DOM에 있으므로 지식 허브 칸 안에서 찾는다
    const hubCell = toggle.closest("td") as HTMLElement;
    expect((await within(hubCell).findByRole("alert")).textContent).toBe("사용자를 찾을 수 없습니다");
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(calls.some((c) => c.method === "GET" && c.path === "/api/admin/users/7")).toBe(true);
  });

  it("400이면 메시지만 보이고 값은 그대로이며, 다시 누르면 메시지를 지운다", async () => {
    let attempt = 0;
    stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => (++attempt === 1 ? jsonFail(400, "추가 역할 값을 확인해 주세요") : jsonOk(userDto({ additionalRoles: [HUB] }))),
    });
    renderPanel();
    const toggle = await hubSwitch("홍길동");
    fireEvent.click(toggle);
    const hubCell = toggle.closest("td") as HTMLElement;
    expect((await within(hubCell).findByRole("alert")).textContent).toBe("추가 역할 값을 확인해 주세요");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.getAttribute("aria-describedby")).toBe("hub-error-7");

    fireEvent.click(toggle);
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
    expect(within(hubCell).queryByRole("alert")).toBeNull();
  });

  it("필터를 바꿔 목록을 새로 받으면 이전 줄의 오류 메시지는 남지 않는다", async () => {
    stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => jsonFail(400, "추가 역할 값을 확인해 주세요"),
    });
    renderPanel();
    fireEvent.click(await hubSwitch("홍길동"));
    // 지식 허브 칸과 좁은 폭용 줄에 같은 메시지가 있다
    expect((await screen.findAllByText("추가 역할 값을 확인해 주세요")).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByRole("combobox", { name: ADMIN_TEXT.colStatus }), { target: { value: "active" } });
    await waitFor(() => expect(screen.queryAllByText("추가 역할 값을 확인해 주세요")).toEqual([]));
    expect(await hubSwitch("홍길동")).toBeTruthy();
  });

  it("변경 이력에 추가 역할 변경을 '없음 → 지식 허브 관리자'로 보인다", async () => {
    stubFetch({
      "GET /api/admin/departments": emptyDepartments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "GET /api/admin/users/7/histories": () =>
        jsonOk({
          items: [
            {
              id: 102,
              action: "USER_ADDITIONAL_ROLES_CHANGED",
              actorUserId: 1,
              actorName: "관리자",
              ipAddress: "127.0.0.1",
              occurredAt: "2026-12-02T09:00:00Z",
              details: { additionalRoles: { before: [], after: [HUB, "FUTURE_ROLE"] } },
            },
          ],
          nextCursor: null,
          hasNext: false,
        }),
    });
    renderPanel();
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: BUTTON_TEXT.history }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(HISTORY_ACTION_TEXT.USER_ADDITIONAL_ROLES_CHANGED)).toBeTruthy();
    const change = within(dialog).getByText(HISTORY_FIELD_TEXT.additionalRoles).closest("li") as HTMLElement;
    expect(change.textContent).toBe(`${HISTORY_FIELD_TEXT.additionalRoles} ${ADMIN_TEXT.none}→${ADDITIONAL_ROLE_TEXT[HUB]}, FUTURE_ROLE`);
  });
});

describe("좁은 폭의 사용자 표 (SCRUM-97)", () => {
  // jsdom은 컨테이너 쿼리를 계산하지 않으므로, 숨김 순서를 정하는 클래스와 숨긴 값을 대신 보일 줄이 붙었는지 확인한다
  it("만료일·부서·직무·지식 허브·마지막 로그인 열에 숨김 클래스가 붙고, 숨긴 값은 계정 유형·이름 아래 줄로 준비된다", async () => {
    stubFetch({
      "GET /api/admin/departments": () =>
        jsonOk({ items: [{ id: 3, parentId: null, name: "개발팀", status: "ACTIVE", activeMemberCount: 1 }], nextCursor: null, hasNext: false }),
      "GET /api/admin/users": () =>
        jsonOk({
          items: [
            userDto({ accountType: "EXTERNAL", externalExpiresOn: "2027-06-30", externalProjectIds: [5] }),
            userDto({ id: 8, loginId: "kim.cs", name: "김철수", jobTitle: null, lastLoginAt: null }),
          ],
          nextCursor: null,
          hasNext: false,
        }),
    });
    renderPanel();
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    const table = row.closest("table") as HTMLElement;
    expect(table.classList.contains("users-table")).toBe(true);
    expect(table.parentElement?.classList.contains("users-table-container")).toBe(true);

    const hideClassOf = (cell: Element) => [...cell.classList].find((name) => name.startsWith("users-col-")) ?? null;
    expect([...table.querySelectorAll("thead th")].map(hideClassOf)).toEqual([
      null, null, "users-col-expiry", "users-col-dept", "users-col-job", null, "users-col-hub", null, "users-col-login", null,
    ]);
    // 본문 칸도 머리글과 같은 열을 숨긴다
    expect([...row.querySelectorAll(":scope > td")].map(hideClassOf)).toEqual([
      null, null, "users-col-expiry", "users-col-dept", "users-col-job", null, "users-col-hub", null, "users-col-login", null,
    ]);

    expect(row.querySelector(".users-expiry-line")?.textContent).toBe("만료 2027-06-30");
    expect(row.querySelector(".users-job-line")?.textContent).toBe("백엔드 개발");
    expect(row.querySelector(".users-dept-line")?.textContent).toBe("개발팀");
    expect(row.querySelector(".users-login-line")?.textContent).toMatch(/^마지막 로그인 /);

    // 사내 계정·직무 없음·로그인 기록 없음이면 만료·직무 줄은 없고 로그인 줄은 '로그인 기록 없음'
    const other = screen.getByText("김철수").closest("tr") as HTMLElement;
    expect(other.querySelector(".users-expiry-line")).toBeNull();
    expect(other.querySelector(".users-job-line")).toBeNull();
    expect(other.querySelector(".users-hub-badge")).toBeNull();
    expect(other.querySelector(".users-login-line")?.textContent).toBe(ADMIN_TEXT.neverLoggedIn);
  });
});

describe("좁은 폭의 관리 메뉴 (SCRUM-97)", () => {
  const departments = () => jsonOk({ items: [], nextCursor: null, hasNext: false });
  const openMenu = async (name: string) => {
    fireEvent.click(await screen.findByRole("button", { name: `${ADMIN_TEXT.userMenu}: ${name}` }));
    return screen.getByRole("menu", { name: `${ADMIN_TEXT.userMenu}: ${name}` });
  };

  it("[수정]과 ⋯ 메뉴만 남긴 묶음이 따로 있고, 메뉴에는 외부 계정·이력·비밀번호 초기화·허브 지정·비활성화가 있다", async () => {
    stubFetch({
      "GET /api/admin/departments": departments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
    });
    renderPanel();
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    const compact = row.querySelector(".users-actions-compact") as HTMLElement;
    expect(within(compact).getAllByRole("button").map((button) => button.textContent?.trim() || button.getAttribute("aria-label"))).toEqual([
      BUTTON_TEXT.edit,
      `${ADMIN_TEXT.userMenu}: 홍길동`,
    ]);
    expect(row.querySelector(".users-actions-full")).not.toBeNull();

    const menu = await openMenu("홍길동");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      ADMIN_TEXT.externalAccountButton,
      BUTTON_TEXT.history,
      BUTTON_TEXT.resetPassword,
      ADMIN_TEXT.hubAdminGrantMenu,
      BUTTON_TEXT.deactivate,
    ]);
  });

  it("메뉴로 지식 허브 관리자를 지정하면 같은 API를 부르고, 이름 옆에 배지가 생긴다", async () => {
    const { calls } = stubFetch({
      "GET /api/admin/departments": departments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto()], nextCursor: null, hasNext: false }),
      "PATCH /api/admin/users/7/additional-roles": () => jsonOk(userDto({ additionalRoles: ["KNOWLEDGE_HUB_ADMIN"] })),
    });
    renderPanel();
    fireEvent.click(within(await openMenu("홍길동")).getByRole("menuitem", { name: ADMIN_TEXT.hubAdminGrantMenu }));

    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.path === "/api/admin/users/7/additional-roles")).toBe(true));
    const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
    await waitFor(() => expect(row.querySelector(".users-hub-badge")?.textContent).toBe(ADMIN_TEXT.hubAdminBadge));
    expect(within(await openMenu("홍길동")).getByRole("menuitem", { name: ADMIN_TEXT.hubAdminRevokeMenu })).toBeTruthy();
  });

  it("본인 줄의 메뉴에서는 비활성화를 고를 수 없다", async () => {
    stubFetch({
      "GET /api/admin/departments": departments,
      "GET /api/admin/users": () => jsonOk({ items: [userDto({ id: 1, loginId: "admin.sys", name: "관리자", systemRole: "SYSTEM_ADMIN" })], nextCursor: null, hasNext: false }),
    });
    renderPanel();
    const item = within(await openMenu("관리자")).getByRole("menuitem", { name: BUTTON_TEXT.deactivate });
    expect(item.hasAttribute("disabled")).toBe(true);
  });
});
