import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerUsersPanel from "@/features/admin/components/ServerUsersPanel";
import { AuthContext } from "@/features/auth/authContext";
import { ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { fakeAuth, jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

/**
 * 시스템 관리 > 사용자 관리의 계정 유형 설정(FR-ADM-11, SCRUM-183).
 * 외부 협력사를 고르면 선택이 유지되고 허용 프로젝트 목록이 떠서 고르고 저장할 수 있어야 한다.
 * 목록을 못 받으면 로딩에 멈추지 않고 '불러오지 못함 + 다시 시도'를 보인다.
 */
const adminAccount = { userId: 1, loginId: "admin.sys", name: "관리자", systemRole: "admin" as const, mustChangePassword: false };

const userDto = (overrides: Record<string, unknown> = {}) => ({
  id: 7,
  loginId: "hong.gd",
  name: "홍길동",
  systemRole: "USER",
  status: "ACTIVE",
  departmentId: 3,
  departmentName: "개발팀",
  jobTitle: "백엔드 개발",
  accountType: "INTERNAL",
  externalExpiresOn: null,
  externalProjectIds: [],
  lastLoginAt: null,
  createdAt: "2026-11-12T03:00:00Z",
  updatedAt: "2026-11-12T03:00:00Z",
  ...overrides,
});

const optionsPage = (items: unknown[] = [{ id: 5, code: "P-5", name: "사내 포털" }, { id: 6, code: "P-6", name: "MES 개선" }]) =>
  jsonOk({ items, nextCursor: null, hasNext: false });

const base = (user = userDto()) => ({
  "GET /api/admin/departments": () => jsonOk({ items: [{ id: 3, parentId: null, name: "개발팀", status: "ACTIVE", activeMemberCount: 1 }], nextCursor: null, hasNext: false }),
  "GET /api/admin/users": () => jsonOk({ items: [user], nextCursor: null, hasNext: false }),
});

const renderPanel = () =>
  render(
    <AuthContext.Provider value={fakeAuth("api", { account: adminAccount })}>
      <ServerUsersPanel />
    </AuthContext.Provider>,
  );

const openSettings = async () => {
  const row = (await screen.findByText("홍길동")).closest("tr") as HTMLElement;
  fireEvent.click(within(row).getByRole("button", { name: ADMIN_TEXT.externalAccountButton }));
  return screen.findByRole("dialog");
};
const typeSelect = (dialog: HTMLElement) => within(dialog).getByLabelText(ADMIN_TEXT.fieldAccountType) as HTMLSelectElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("외부 계정 설정 (SCRUM-183)", () => {
  it("사내 사용자에게 외부 협력사를 고르면 선택이 유지되고, 프로젝트를 골라 저장한다", async () => {
    const { calls } = stubFetch({
      ...base(),
      "GET /api/admin/projects/options": () => optionsPage(),
      "PATCH /api/admin/users/7/external-account": () =>
        jsonOk(userDto({ accountType: "EXTERNAL", externalExpiresOn: "2027-06-30", externalProjectIds: [6] })),
    });
    renderPanel();
    const dialog = await openSettings();
    expect(typeSelect(dialog).value).toBe("INTERNAL");
    // 창을 열 때 사내 계정이면 프로젝트 목록을 부르지 않는다
    expect(calls.some((c) => c.path.startsWith("/api/admin/projects/options"))).toBe(false);

    fireEvent.change(typeSelect(dialog), { target: { value: "EXTERNAL" } });
    const project = await within(dialog).findByLabelText(/MES 개선/);
    expect(typeSelect(dialog).value).toBe("EXTERNAL");
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEXT.fieldExternalExpiresOn), { target: { value: "2027-06-30" } });
    fireEvent.click(project);
    expect(typeSelect(dialog).value).toBe("EXTERNAL");
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_TEXT.save }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ accountType: "EXTERNAL", externalExpiresOn: "2027-06-30", externalProjectIds: [6] });
  });

  it("외부 협력사 사용자는 저장된 만료일·프로젝트가 채워지고, 사내로 바꾸면 그대로 사내로 저장한다", async () => {
    const external = userDto({ accountType: "EXTERNAL", externalExpiresOn: "2027-01-31", externalProjectIds: [5] });
    const { calls } = stubFetch({
      ...base(external),
      "GET /api/admin/projects/options": () => optionsPage(),
      "PATCH /api/admin/users/7/external-account": () => jsonOk(userDto()),
    });
    renderPanel();
    const dialog = await openSettings();
    expect(((await within(dialog).findByLabelText(/사내 포털/)) as HTMLInputElement).checked).toBe(true);
    expect((within(dialog).getByLabelText(ADMIN_TEXT.fieldExternalExpiresOn) as HTMLInputElement).value).toBe("2027-01-31");

    fireEvent.change(typeSelect(dialog), { target: { value: "INTERNAL" } });
    expect(typeSelect(dialog).value).toBe("INTERNAL");
    expect(within(dialog).queryByLabelText(/사내 포털/)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_TEXT.save }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ accountType: "INTERNAL", externalExpiresOn: null, externalProjectIds: [] });
  });

  it("목록을 못 받으면 로딩에 멈추지 않고 다시 시도를 보이며, 다시 시도해도 입력한 만료일은 남는다", async () => {
    let fail = true;
    stubFetch({
      ...base(),
      "GET /api/admin/projects/options": () => (fail ? jsonFail(500, "서버 오류") : optionsPage()),
    });
    renderPanel();
    const dialog = await openSettings();
    fireEvent.change(typeSelect(dialog), { target: { value: "EXTERNAL" } });
    fireEvent.change(within(dialog).getByLabelText(ADMIN_TEXT.fieldExternalExpiresOn), { target: { value: "2027-03-31" } });
    expect(await within(dialog).findByText(ADMIN_TEXT.externalProjectsLoadFailed)).toBeTruthy();
    expect(within(dialog).queryByText(ADMIN_TEXT.externalProjectsLoading)).toBeNull();
    expect((within(dialog).getByRole("button", { name: ADMIN_TEXT.save }) as HTMLButtonElement).disabled).toBe(true);

    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_TEXT.retry }));
    expect(await within(dialog).findByLabelText(/사내 포털/)).toBeTruthy();
    expect(typeSelect(dialog).value).toBe("EXTERNAL");
    expect((within(dialog).getByLabelText(ADMIN_TEXT.fieldExternalExpiresOn) as HTMLInputElement).value).toBe("2027-03-31");
  });

  it("응답 본문이 비었거나 줄에 id가 없어도 멈추지 않는다(빈 목록·잘못된 줄은 뺌)", async () => {
    let body: unknown = null;
    stubFetch({ ...base(), "GET /api/admin/projects/options": () => jsonOk(body) });
    renderPanel();
    let dialog = await openSettings();
    fireEvent.change(typeSelect(dialog), { target: { value: "EXTERNAL" } });
    expect(await within(dialog).findByText(ADMIN_TEXT.externalProjectsEmpty)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: ADMIN_TEXT.cancel }));
    body = { items: [null, { id: null, code: "X", name: "id 없음" }, { id: 9, code: null, name: "코드 없음" }], nextCursor: null, hasNext: false };
    dialog = await openSettings();
    fireEvent.change(typeSelect(dialog), { target: { value: "EXTERNAL" } });
    expect(await within(dialog).findByLabelText(/코드 없음/)).toBeTruthy();
    expect(within(dialog).queryByText(/id 없음/)).toBeNull();
  });
});

describe("사용자 추가 창의 외부 협력사 (SCRUM-183)", () => {
  it("목록을 못 받으면 로딩에 멈추지 않고 다시 시도를 보인다", async () => {
    stubFetch({ ...base(), "GET /api/admin/projects/options": () => jsonFail(500, "서버 오류") });
    renderPanel();
    await screen.findByText("홍길동");
    fireEvent.click(screen.getAllByRole("button", { name: ADMIN_TEXT.addUser })[0]);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(typeSelect(dialog), { target: { value: "EXTERNAL" } });
    expect(typeSelect(dialog).value).toBe("EXTERNAL");
    expect(await within(dialog).findByText(ADMIN_TEXT.externalProjectsLoadFailed)).toBeTruthy();
    expect(within(dialog).queryByText(ADMIN_TEXT.externalProjectsLoading)).toBeNull();
  });
});
