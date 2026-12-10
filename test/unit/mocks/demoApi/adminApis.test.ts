import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  changeAdminDepartmentStatus,
  changeAdminUserRole,
  changeAdminUserStatus,
  createAdminDepartment,
  createAdminUser,
  fetchAdminUsers,
  fetchAllAdminDepartments,
  fetchUserHistories,
  updateAdminDepartment,
  updateAdminUserProfile,
} from "@/features/admin/api/adminApi";
import { changeCodeSortOrder, fetchCodeGroups, fetchCodeHistories, fetchGroupCodes } from "@/features/admin/api/adminCodeApi";
import { fetchErrorLog, fetchErrorLogs } from "@/features/admin/api/adminErrorLogApi";
import { fetchAdminLabels } from "@/features/admin/api/adminLabelApi";
import { fetchAdminMenus, updateAdminMenuText } from "@/features/admin/api/adminMenuApi";
import { reassignProjectPm } from "@/features/admin/api/adminProjectApi";
import { createAdminTemplate, fetchAdminTemplates, updateAdminTemplate } from "@/features/admin/api/adminTemplateApi";
import {
  approveAccountRequest,
  fetchAccountRequestStatus,
  fetchAdminAccountRequests,
  fetchApplyDepartments,
  rejectAccountRequest,
  submitAccountRequest,
} from "@/features/account/api/accountRequestApi";
import { resetUserPasswordRequest } from "@/features/auth/api/authApi";
import { fetchCommonCodes } from "@/shared/codes/codeApi";
import { installDemoTransport, type DemoTransport } from "@/shared/api/client";
import { createDemoApi } from "@/mocks/demoApi";
import { demoErrorLogs } from "@/mocks/demoApi/errorLogs";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 API를 설치하고, 화면이 쓰는 API 함수 그대로 호출한다(응답 모양이 화면 변환과 맞는지도 함께 확인).
 * 기대값은 Confluence 02 관리(02-1~02-5)·03 프로젝트 API 명세와 ERD 02·03 시드 기준이다.
 * 오류 본문은 공통 규약 6절대로 message·status뿐이라(code 없음) status와 message로 확인한다.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

/** 작업자는 데모 시스템 관리자(백준호, id 13). 다른 작업자가 필요한 테스트는 직접 만든다 */
const install = (actorUserId: number | null = 13, actorName = "백준호") => {
  const transport = createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-30T03:00:00Z"), actor: () => ({ userId: actorUserId, name: actorName }) });
  installDemoTransport(transport);
  return transport;
};

let transport: DemoTransport;
beforeEach(() => {
  transport = install();
});
afterEach(() => installDemoTransport(null));

const statusOf = (result: { ok: boolean; failure?: unknown }) => {
  if (result.ok) return null;
  const failure = result.failure as { kind: string; status?: number };
  return failure.kind === "http" ? failure.status : failure.kind;
};
const failureOf = (result: { ok: boolean; failure?: unknown }) => {
  if (result.ok) return null;
  const { status, code, message } = result.failure as { status?: number; code?: string | null; message?: string | null };
  return { status, code, message };
};
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error("요청이 실패했습니다");
  return result.data;
};

describe("데모 API 공통 — 오류 본문(공통 규약 6절)", () => {
  it("오류에는 code 없이 status와 message만 온다", async () => {
    expect(failureOf(await changeAdminUserRole({ userId: 999, systemRole: "user" }))).toEqual({ status: 404, code: null, message: DEMO_TEXT.userNotFound });
  });
});

describe("데모 사용자 API (02-1)", () => {
  it("id 내림차순 커서 목록이고 첫·마지막 쪽 경계가 맞으며, 부서명이 함께 온다", async () => {
    const first = must(await fetchAdminUsers({ size: 5 }));
    expect(first.items.map((user) => user.id)).toEqual([15, 14, 13, 12, 11]);
    expect(first).toMatchObject({ hasNext: true, nextCursor: "11" });
    const last = must(await fetchAdminUsers({ size: 5, cursor: "6" }));
    expect(last.items.map((user) => user.id)).toEqual([5, 4, 3, 2, 1]);
    expect(last.hasNext).toBe(false);
    expect(must(await fetchAdminUsers({ keyword: "SEOYEON" })).items).toMatchObject([{ loginId: "seoyeon.kim", departmentName: "DX기획팀" }]);
    expect(must(await fetchAdminUsers({ status: "inactive" })).items.map((user) => user.name)).toEqual(["노은지"]);
    for (const path of ["/admin/users?size=0", "/admin/users?size=101", "/admin/users?status=DELETED", "/admin/users?systemRole=PM", "/admin/users?departmentId=0", `/admin/users?keyword=${"a".repeat(51)}`]) {
      expect(statusOf(await transport({ path })), path).toBe(400);
    }
  });

  it("등록은 계정만 만들고(임시 비밀번호 없음), 같은 로그인 ID(대소문자 무시)는 409", async () => {
    const created = must(await createAdminUser({ input: { loginId: "new.user", name: "신규", systemRole: "user", departmentId: 4, jobTitle: "" } }));
    expect(created.user).toMatchObject({ id: 16, departmentName: "DX개발팀", jobTitle: null, status: "active" });
    expect(created.temporaryPassword).toBeNull();
    expect(failureOf(await createAdminUser({ input: { loginId: "NEW.USER", name: "중복", systemRole: "user", departmentId: 4, jobTitle: "" } }))).toMatchObject({
      status: 409,
      message: DEMO_TEXT.duplicateLoginId,
    });
    expect(must(await fetchUserHistories({ userId: 16 })).items[0].action).toBe("USER_CREATED");
  });

  it("시스템 관리자가 아니면 부서가 필요하고(400), 없는 부서는 404, 비활성 부서는 400. 시스템 관리자는 부서 없이 된다", async () => {
    const input = { loginId: "dept.check", name: "부서 확인", jobTitle: "" };
    expect(failureOf(await createAdminUser({ input: { ...input, systemRole: "user", departmentId: null } }))).toMatchObject({ status: 400, message: DEMO_TEXT.departmentRequired });
    expect(failureOf(await createAdminUser({ input: { ...input, systemRole: "user", departmentId: 99 } }))).toMatchObject({ status: 404, message: DEMO_TEXT.departmentNotFound });
    expect(failureOf(await createAdminUser({ input: { ...input, systemRole: "user", departmentId: 11 } }))).toMatchObject({ status: 400, message: DEMO_TEXT.departmentInactive });
    expect(must(await createAdminUser({ input: { ...input, systemRole: "admin", departmentId: null } })).user).toMatchObject({ systemRole: "admin", departmentName: null });
  });

  it("로그인 ID 형식·50자 경계를 지킨다", async () => {
    const body = (loginId: string) => ({ method: "POST" as const, path: "/admin/users", body: { loginId, name: "경계", systemRole: "USER", departmentId: 4, jobTitle: null } });
    expect(statusOf(await transport(body("a".repeat(50))))).toBeNull();
    expect(statusOf(await transport(body("b".repeat(51))))).toBe(400);
    expect(statusOf(await transport(body("한글아이디")))).toBe(400);
    expect(statusOf(await transport(body("   ")))).toBe(400);
  });

  it("프로필을 바꾸면 바뀐 칸만 전·후 값으로 이력을 남기고, 같은 값이면 이력이 없다", async () => {
    await updateAdminUserProfile({ userId: 1, input: { name: "김서연", departmentId: 3, jobTitle: "서비스 기획" } });
    expect(must(await fetchUserHistories({ userId: 1 })).items).toEqual([]);
    await updateAdminUserProfile({ userId: 1, input: { name: "김서연", departmentId: 4, jobTitle: "서비스 기획" } });
    expect(must(await fetchUserHistories({ userId: 1 })).items).toMatchObject([
      { action: "USER_PROFILE_CHANGED", actorName: "백준호", changes: [{ field: "departmentId", before: 3, after: 4 }] },
    ]);
    expect(statusOf(await updateAdminUserProfile({ userId: 1, input: { name: "김서연", departmentId: 11, jobTitle: "" } }))).toBe(400);
  });

  it("본인 계정의 역할·상태는 바꿀 수 없다(400)", async () => {
    expect(failureOf(await changeAdminUserRole({ userId: 13, systemRole: "user" }))).toMatchObject({ status: 400, message: DEMO_TEXT.cannotChangeOwnAccount });
    expect(failureOf(await changeAdminUserStatus({ userId: 13, status: "inactive" }))).toMatchObject({ status: 400, message: DEMO_TEXT.cannotChangeOwnAccount });
  });

  it("마지막 활성 시스템 관리자는 강등·비활성화할 수 없고(409), 다른 관리자가 생기면 된다", async () => {
    install(null, "다른 관리자");
    expect(failureOf(await changeAdminUserRole({ userId: 13, systemRole: "user" }))).toMatchObject({ status: 409, message: DEMO_TEXT.lastSystemAdmin });
    expect(statusOf(await changeAdminUserStatus({ userId: 13, status: "inactive" }))).toBe(409);
    must(await changeAdminUserRole({ userId: 1, systemRole: "admin" }));
    expect(must(await changeAdminUserRole({ userId: 13, systemRole: "user" })).systemRole).toBe("user");
  });

  it("활성화할 때 소속 부서를 확인한다(비활성 부서면 400)", async () => {
    // 노은지(15, 비활성)의 부서 인사팀(7)을 비활성화한다. 인사팀의 활성 사용자 정민재(4)를 먼저 비활성화해야 한다(409 DEPARTMENT_IN_USE)
    must(await changeAdminUserStatus({ userId: 4, status: "inactive" }));
    must(await changeAdminDepartmentStatus({ departmentId: 7, status: "inactive" }));
    expect(failureOf(await changeAdminUserStatus({ userId: 15, status: "active" }))).toMatchObject({ status: 400, message: DEMO_TEXT.departmentInactive });
  });

  it("비밀번호를 초기화하면 새 임시 비밀번호를 주고 이력을 남긴다(비밀번호는 이력에 없다)", async () => {
    const first = must(await resetUserPasswordRequest({ userId: 2 })).temporaryPassword;
    expect(first).toMatch(/^.{12}!$/);
    const history = must(await fetchUserHistories({ userId: 2 })).items[0];
    expect(history.action).toBe("PASSWORD_RESET");
    expect(JSON.stringify(history)).not.toContain(first);
  });
});

describe("데모 부서 API (02-2)", () => {
  it("전체 부서와 직접 소속 활성 인원을 준다", async () => {
    const departments = must(await fetchAllAdminDepartments());
    expect(departments).toHaveLength(11);
    expect(departments.find((dept) => dept.name === "DX개발팀")?.activeMemberCount).toBe(3);
    expect(departments.find((dept) => dept.name === "DX본부")?.activeMemberCount).toBe(1);
  });

  it("이름은 같은 상위 안에서만 중복 금지(409)이고, 비활성·없는 상위나 자기 자신·하위를 상위로 두면 400", async () => {
    expect(failureOf(await createAdminDepartment({ input: { name: "인사팀", parentId: 1 } }))).toMatchObject({ status: 409, message: DEMO_TEXT.duplicateDepartmentName });
    expect(must(await createAdminDepartment({ input: { name: "인사팀", parentId: 2 } }))).toMatchObject({ name: "인사팀", parentId: 2 });
    expect(failureOf(await createAdminDepartment({ input: { name: "새 팀", parentId: 11 } }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidDepartmentParent });
    expect(statusOf(await createAdminDepartment({ input: { name: "새 팀", parentId: 99 } }))).toBe(400);
    expect(statusOf(await updateAdminDepartment({ departmentId: 2, input: { name: "DX본부", parentId: 3 } }))).toBe(400);
    expect(statusOf(await updateAdminDepartment({ departmentId: 2, input: { name: "DX본부", parentId: 2 } }))).toBe(400);
    expect(failureOf(await updateAdminDepartment({ departmentId: 99, input: { name: "없음", parentId: null } }))).toMatchObject({ status: 404, message: DEMO_TEXT.departmentNotFound });
  });

  it("부서 이름은 50자까지다", async () => {
    expect((await createAdminDepartment({ input: { name: "가".repeat(50), parentId: 1 } })).ok).toBe(true);
    expect(statusOf(await createAdminDepartment({ input: { name: "나".repeat(51), parentId: 1 } }))).toBe(400);
  });

  it("활성 소속·하위가 있으면 비활성화 409, 상위가 비활성이면 활성화 400", async () => {
    expect(failureOf(await changeAdminDepartmentStatus({ departmentId: 4, status: "inactive" }))).toMatchObject({ status: 409, message: DEMO_TEXT.departmentInUse });
    const parent = must(await createAdminDepartment({ input: { name: "임시 상위", parentId: 1 } }));
    const child = must(await createAdminDepartment({ input: { name: "임시 하위", parentId: parent.id } }));
    expect(statusOf(await changeAdminDepartmentStatus({ departmentId: parent.id, status: "inactive" }))).toBe(409);
    must(await changeAdminDepartmentStatus({ departmentId: child.id, status: "inactive" }));
    must(await changeAdminDepartmentStatus({ departmentId: parent.id, status: "inactive" }));
    expect(statusOf(await changeAdminDepartmentStatus({ departmentId: child.id, status: "active" }))).toBe(400);
  });
});

describe("데모 계정 신청 API (02 FR-ADM-10)", () => {
  it("관리자 목록은 id 오름차순이고, 승인하면 사용자가 생기며 다시 승인하면 이미 처리됨(409)", async () => {
    expect(must(await fetchAdminAccountRequests({ status: "PENDING" })).items.map((item) => item.id)).toEqual([3, 4]);
    const approved = must(await approveAccountRequest({ requestId: 3, version: 0, systemRole: "USER", departmentId: 4, jobTitle: "개발" }));
    expect(approved).toMatchObject({ status: "APPROVED", reviewerName: "백준호", version: 1 });
    expect(must(await fetchAdminUsers({ keyword: "hyunwoo.lee" })).items).toMatchObject([{ departmentName: "DX개발팀", jobTitle: "개발" }]);
    expect(failureOf(await approveAccountRequest({ requestId: 3, version: 1, systemRole: "USER", departmentId: 4, jobTitle: "" }))).toMatchObject({
      status: 409,
      message: DEMO_TEXT.accountRequestReviewed,
    });
  });

  it("승인 본문에 부서가 없으면 신청 때 고른 부서를 쓴다", async () => {
    expect(must(await approveAccountRequest({ requestId: 4, version: 0, systemRole: "USER", departmentId: null, jobTitle: "" }))).toMatchObject({
      status: "APPROVED",
      departmentName: "품질경영팀",
    });
  });

  it("version이 다르면 409, 부서 없는 신청을 일반 사용자로 승인하면 400, 반려 사유가 비면 400", async () => {
    expect(failureOf(await approveAccountRequest({ requestId: 4, version: 9, systemRole: "USER", departmentId: 8, jobTitle: "" }))).toMatchObject({
      status: 409,
      message: DEMO_TEXT.concurrentModification,
    });
    const submitted = must(await submitAccountRequest({ loginId: "no.dept", name: "부서없음", departmentId: null, purpose: "업무" }));
    expect(failureOf(await approveAccountRequest({ requestId: submitted.id, version: 0, systemRole: "USER", departmentId: null, jobTitle: "" }))).toMatchObject({
      status: 400,
      message: DEMO_TEXT.departmentRequired,
    });
    expect(failureOf(await rejectAccountRequest({ requestId: 4, version: 0, rejectReason: "   " }))).toMatchObject({ status: 400, message: DEMO_TEXT.rejectReasonRequired });
    expect(must(await rejectAccountRequest({ requestId: 4, version: 0, rejectReason: "소속 확인 필요" }))).toMatchObject({ status: "REJECTED", rejectReason: "소속 확인 필요" });
    expect(statusOf(await rejectAccountRequest({ requestId: 99, version: 0, rejectReason: "없음" }))).toBe(404);
  });

  it("로그인 전 신청: 활성 부서만 이름순으로 고르고, 없는 부서 404·비활성 부서 400, 같은 로그인 ID 대기 신청은 409", async () => {
    const departments = must(await fetchApplyDepartments());
    expect(departments.some((dept) => dept.id === 11)).toBe(false);
    const names = departments.map((dept) => dept.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "ko")));
    expect(failureOf(await submitAccountRequest({ loginId: "new.person", name: "새사람", departmentId: 99, purpose: "업무" }))).toMatchObject({
      status: 404,
      message: DEMO_TEXT.departmentNotFound,
    });
    expect(failureOf(await submitAccountRequest({ loginId: "new.person", name: "새사람", departmentId: 11, purpose: "업무" }))).toMatchObject({
      status: 400,
      message: DEMO_TEXT.departmentInactive,
    });
    expect(must(await submitAccountRequest({ loginId: "new.person", name: "새사람", departmentId: 4, purpose: "업무" }))).toMatchObject({ status: "PENDING" });
    expect(failureOf(await submitAccountRequest({ loginId: "NEW.PERSON", name: "새사람", departmentId: 4, purpose: "업무" }))).toMatchObject({
      status: 409,
      message: DEMO_TEXT.duplicateAccountRequest,
    });
    expect(must(await fetchAccountRequestStatus({ loginId: "new.person", name: "새사람" }))).toMatchObject({ status: "PENDING", reviewedAt: null });
    expect(failureOf(await fetchAccountRequestStatus({ loginId: "new.person", name: "다른사람" }))).toMatchObject({ status: 404, message: DEMO_TEXT.accountRequestNotFound });
  });
});

describe("데모 PM 재지정 API (02 PUT /admin/projects/pm)", () => {
  it("활성 PM이 없는 프로젝트만 재지정한다(코드는 대문자로). 활성 PM이 있거나 없는 코드는 같은 409", async () => {
    expect(failureOf(await reassignProjectPm({ projectCode: "PRT-2026-001", newPmUserId: 2 }))).toMatchObject({ status: 409, message: DEMO_TEXT.pmReassignNotAllowed });
    expect(statusOf(await reassignProjectPm({ projectCode: "PRT-9999-999", newPmUserId: 2 }))).toBe(409);
    expect(must(await reassignProjectPm({ projectCode: " prt-2026-004 ", newPmUserId: 2 }))).toEqual({ projectId: 104, projectCode: "PRT-2026-004", pms: [{ id: 2, name: "박지훈" }] });
    expect(statusOf(await reassignProjectPm({ projectCode: "PRT-2026-004", newPmUserId: 3 }))).toBe(409);
    expect(must(await reassignProjectPm({ projectCode: "PRT-2026-007", newPmUserId: 5 })).pms).toEqual([{ id: 5, name: "최유진" }]);
  });

  it("새 PM이 활성 일반 사용자가 아니면 400, 코드 형식이 틀리면 400", async () => {
    expect(failureOf(await reassignProjectPm({ projectCode: "PRT-2026-004", newPmUserId: 11 }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidProjectMember });
    expect(statusOf(await reassignProjectPm({ projectCode: "PRT-2026-004", newPmUserId: 15 }))).toBe(400);
    for (const projectCode of ["P", "-PRT", "PRT_2026", "A".repeat(21)]) {
      expect(statusOf(await transport({ method: "PUT", path: "/admin/projects/pm", body: { projectCode, newPmUserId: 2 } })), projectCode).toBe(400);
    }
  });
});

describe("데모 공통 코드 API (02-3)", () => {
  it("V8 시드 4개 그룹이고, 정렬 순서만 바꾸며(0~9999 정수) 같은 값이면 이력이 없고 화면용 조회에도 반영된다", async () => {
    expect(must(await fetchCodeGroups()).map((group) => group.groupCode)).toEqual(["RISK_LEVEL", "TASK_STATUS", "REQUEST_RESULT", "PROJECT_STATUS"]);
    must(await changeCodeSortOrder({ groupCode: "RISK_LEVEL", code: "CAUTION", sortOrder: 2 }));
    expect(must(await fetchCodeHistories({ groupCode: "RISK_LEVEL", code: "CAUTION" })).items).toEqual([]);
    must(await changeCodeSortOrder({ groupCode: "RISK_LEVEL", code: "CAUTION", sortOrder: 9999 }));
    expect(must(await fetchGroupCodes({ groupCode: "RISK_LEVEL" })).map((code) => code.code)).toEqual(["NORMAL", "DANGER", "CAUTION"]);
    expect(must(await fetchCodeHistories({ groupCode: "RISK_LEVEL", code: "CAUTION" })).items[0].sortOrder).toEqual({ before: 2, after: 9999 });
    expect(must(await fetchCommonCodes({ groupCode: "RISK_LEVEL" })).codes.map((code) => code.code)).toEqual(["NORMAL", "DANGER", "CAUTION"]);
    expect((await changeCodeSortOrder({ groupCode: "RISK_LEVEL", code: "NORMAL", sortOrder: 0 })).ok).toBe(true);
  });

  it("범위 밖·소수 정렬 순서는 400", async () => {
    for (const sortOrder of [-1, 10000, 1.5]) {
      expect(statusOf(await changeCodeSortOrder({ groupCode: "RISK_LEVEL", code: "NORMAL", sortOrder })), String(sortOrder)).toBe(400);
    }
  });

  it("없는 그룹은 404 CODE_GROUP_NOT_FOUND, 있는 그룹의 없는 코드는 404 CODE_NOT_FOUND", async () => {
    expect(failureOf(await fetchGroupCodes({ groupCode: "NOPE" }))).toMatchObject({ status: 404, message: DEMO_TEXT.codeGroupNotFound });
    expect(failureOf(await fetchCommonCodes({ groupCode: "NOPE" }))).toMatchObject({ status: 404, message: DEMO_TEXT.codeGroupNotFound });
    expect(failureOf(await changeCodeSortOrder({ groupCode: "NOPE", code: "NORMAL", sortOrder: 1 }))).toMatchObject({ status: 404, message: DEMO_TEXT.codeGroupNotFound });
    expect(failureOf(await changeCodeSortOrder({ groupCode: "RISK_LEVEL", code: "NOPE", sortOrder: 1 }))).toMatchObject({ status: 404, message: DEMO_TEXT.codeNotFound });
    expect(failureOf(await fetchCodeHistories({ groupCode: "RISK_LEVEL", code: "NOPE" }))).toMatchObject({ status: 404, message: DEMO_TEXT.codeNotFound });
  });

  it("그룹 코드(대문자 시작 50자)·코드(대문자 시작 40자) 형식이 틀리면 400", async () => {
    for (const path of ["/admin/code-groups/risk_level/codes", `/admin/code-groups/${"A".repeat(51)}/codes`, "/admin/code-groups/RISK_LEVEL/codes/normal/histories", `/admin/code-groups/RISK_LEVEL/codes/${"N".repeat(41)}/histories`, "/codes/1RISK"]) {
      expect(statusOf(await transport({ path })), path).toBe(400);
    }
    expect(statusOf(await transport({ path: `/admin/code-groups/${"A".repeat(50)}/codes` }))).toBe(404);
  });
});

describe("데모 메뉴 API (02 FR-ADM-08)", () => {
  it("메뉴 키는 대문자이고, 문구를 바꾸면 연결된 라벨이 바뀌며 version이 다르면 409(같은 문구는 version과 무관하게 성공)", async () => {
    const menus = must(await fetchAdminMenus());
    expect(menus.slice(0, 5).map((menu) => menu.menuKey)).toEqual(["MY_WORK", "PROJECTS", "KNOWLEDGE", "PORTFOLIO", "ADMIN"]);
    const projects = menus[1];
    const saved = must(await updateAdminMenuText({ menuId: projects.id, version: projects.version, texts: { textKo: "프로젝트", textEn: "Project list", textZhTw: "專案" } }));
    expect(saved).toMatchObject({ textEn: "Project list", version: projects.version + 1 });
    expect(must(await fetchAdminLabels({ keyword: "menu.nav.projects" })).items[0]).toMatchObject({ textEn: "Project list" });
    expect(statusOf(await updateAdminMenuText({ menuId: projects.id, version: projects.version, texts: { textKo: "프로젝트", textEn: "Other", textZhTw: "" } }))).toBe(409);
    expect((await updateAdminMenuText({ menuId: projects.id, version: 0, texts: { textKo: "프로젝트", textEn: "Project list", textZhTw: "專案" } })).ok).toBe(true);
    expect(failureOf(await updateAdminMenuText({ menuId: 99, version: 0, texts: { textKo: "x", textEn: "", textZhTw: "" } }))).toMatchObject({ status: 404, message: DEMO_TEXT.menuNotFound });
  });
});

describe("데모 메뉴 API › 시스템 관리·프로젝트 관리 분리 (V36, SCRUM-192)", () => {
  it("V36처럼 프로젝트 관리 상위 메뉴와 하위 9개를 sortOrder 순으로 주고, 하위는 상위 id·키를 가진다", async () => {
    const menus = must(await fetchAdminMenus());
    expect(menus).toHaveLength(15);
    expect(menus.map((menu) => menu.sortOrder)).toEqual([...menus.map((menu) => menu.sortOrder)].sort((a, b) => a - b));
    const admin = menus.find((menu) => menu.menuKey === "ADMIN");
    const projectAdmin = menus.find((menu) => menu.menuKey === "PROJECT_ADMIN");
    expect(projectAdmin).toMatchObject({ labelKey: "menu.nav.projectAdmin", urlPath: "/admin/projects", parentId: null, parentMenuKey: null, requiredRole: "SYSTEM_ADMIN", textEn: "Project administration" });
    const childrenOf = (parentId: number | undefined) => menus.filter((menu) => menu.parentId === parentId).map((menu) => menu.urlPath);
    expect(childrenOf(admin?.id)).toEqual(["/admin/users", "/admin/departments", "/admin/codes", "/admin/labels", "/admin/menus", "/admin/account-requests", "/admin/error-logs"]);
    expect(childrenOf(projectAdmin?.id)).toEqual(["/admin/project-templates", "/admin/projects/pm"]);
    menus.filter((menu) => menu.parentId !== null).forEach((menu) => {
      expect(menu.requiredRole, menu.menuKey).toBe("SYSTEM_ADMIN");
      expect(menu.parentMenuKey, menu.menuKey).toBe(menu.parentId === admin?.id ? "ADMIN" : "PROJECT_ADMIN");
    });
  });

  it("하위 메뉴 문구를 고쳐도 상위 키는 그대로 돌려준다", async () => {
    const pm = must(await fetchAdminMenus()).find((menu) => menu.menuKey === "PROJECT_PM");
    if (!pm) throw new Error("PROJECT_PM 시드가 없다");
    const saved = must(await updateAdminMenuText({ menuId: pm.id, version: pm.version, texts: { textKo: "PM 다시 지정", textEn: "", textZhTw: "" } }));
    expect(saved).toMatchObject({ textKo: "PM 다시 지정", parentId: pm.parentId, parentMenuKey: "PROJECT_ADMIN" });
  });
});

describe("데모 프로젝트 템플릿 API (02 FR-PRJ-09)", () => {
  it("시드는 API 명세 예시대로다(EMPTY 빈 템플릿, IT_PROJECT 폭포수·SW·5단계)", async () => {
    const [empty, it] = must(await fetchAdminTemplates());
    expect(empty).toMatchObject({ templateKey: "empty", name: "빈 템플릿", methodology: "none", departmentType: null, phases: [], features: ["kanban", "board", "meeting", "issue", "file", "note"] });
    expect(it).toMatchObject({
      templateKey: "itProject",
      name: "IT 프로젝트 템플릿",
      methodology: "waterfall",
      departmentType: "sw",
      phases: ["분석", "설계", "개발", "테스트", "이행"],
      actors: ["pm", "biz", "dev", "qa"],
      features: ["wbs", "kanban", "board", "meeting", "deliverable", "issue", "file", "note"],
      requiredDeliverables: [],
    });
  });

  it("통째로 바꾸면 version이 오르고, version이 다르면 409, 규칙 위반은 400 INVALID_TEMPLATE_CONFIG, 없는 템플릿은 404", async () => {
    const [empty, it] = must(await fetchAdminTemplates());
    const input = { name: "IT 프로젝트(개정)", methodology: it.methodology, departmentType: it.departmentType, phases: it.phases, actors: it.actors, features: it.features, requiredDeliverables: [{ phaseName: "분석", name: "요구사항 정의서" }] };
    expect(must(await updateAdminTemplate({ templateKey: "itProject", input, version: 0 }))).toMatchObject({ name: "IT 프로젝트(개정)", version: 1, requiredDeliverables: [{ phaseName: "분석", name: "요구사항 정의서" }] });
    expect(failureOf(await updateAdminTemplate({ templateKey: "itProject", input, version: 0 }))).toMatchObject({ status: 409, message: DEMO_TEXT.concurrentModification });
    const emptyInput = { name: empty.name, methodology: empty.methodology, departmentType: empty.departmentType, phases: ["착수"], actors: empty.actors, features: empty.features, requiredDeliverables: [] };
    expect(failureOf(await updateAdminTemplate({ templateKey: "empty", input: emptyInput, version: 0 }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidTemplateConfig });
    // 이름 규칙(필수·100자)은 입력 검증 400이다
    expect(failureOf(await updateAdminTemplate({ templateKey: "itProject", input: { ...input, name: "   " }, version: 1 }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidRequest });
    expect(failureOf(await updateAdminTemplate({ templateKey: "itProject", input: { ...input, name: "가".repeat(101) }, version: 1 }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidRequest });
    expect((await updateAdminTemplate({ templateKey: "itProject", input: { ...input, name: "가".repeat(100) }, version: 1 })).ok).toBe(true);
    expect(failureOf(await transport({ method: "PUT", path: "/admin/project-templates/NOPE", body: { version: 0 } }))).toMatchObject({ status: 404, message: DEMO_TEXT.templateNotFound });
  });

  it("등록한 템플릿은 목록에 나오고 수정할 수 있으며, 키가 겹치면 409, 키 형식·구성 위반은 400이다", async () => {
    const input = { name: "교육 과정", methodology: "waterfall" as const, departmentType: "sw" as const, phases: ["기획", "운영"], actors: ["pm" as const, "dev" as const], features: ["wbs" as const, "deliverable" as const], requiredDeliverables: [] };
    expect(must(await createAdminTemplate({ templateKey: "EDU", input }))).toMatchObject({ id: 3, templateKey: "EDU", version: 0, status: "ACTIVE" });
    expect(must(await fetchAdminTemplates()).map(({ templateKey }) => templateKey)).toEqual(["empty", "itProject", "EDU"]);

    expect(failureOf(await createAdminTemplate({ templateKey: "EDU", input }))).toMatchObject({ status: 409, message: DEMO_TEXT.templateKeyDuplicated });
    expect(failureOf(await createAdminTemplate({ templateKey: "EMPTY", input }))).toMatchObject({ status: 409 });
    expect(failureOf(await createAdminTemplate({ templateKey: "edu", input }))).toMatchObject({ status: 400, message: DEMO_TEXT.templateKeyInvalid });
    expect(failureOf(await createAdminTemplate({ templateKey: "EDU2", input: { ...input, phases: [] } }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidTemplateConfig });
    expect(failureOf(await transport({ method: "POST", path: "/admin/project-templates" }))).toMatchObject({ status: 400 });
    expect(must(await fetchAdminTemplates())).toHaveLength(3);
    expect(must(await updateAdminTemplate({ templateKey: "EDU", input: { ...input, name: "교육" }, version: 0 }))).toMatchObject({ name: "교육", version: 1 });
  });

  it("역할별 기본 권한을 저장·반환하고, 서버와 같은 규칙으로 거부하며, 수정에서 빼면 저장된 값을 유지한다(SCRUM-188)", async () => {
    const input = { name: "개발", methodology: "none" as const, departmentType: "sw" as const, phases: [], actors: ["pm" as const, "dev" as const], features: ["wbs" as const], requiredDeliverables: [] };
    const devWbs = { actor: "dev" as const, action: "wbsEdit" as const, scope: "all" as const };
    // 시드 템플릿은 명시 권한이 없다
    expect(must(await fetchAdminTemplates()).every(({ defaultPermissions }) => defaultPermissions.length === 0)).toBe(true);
    expect(must(await createAdminTemplate({ templateKey: "DEV", input: { ...input, defaultPermissions: [devWbs] } })).defaultPermissions).toEqual([devWbs]);

    const reject = async (defaultPermissions: { actor: "pm" | "dev" | "qa"; action: "wbsEdit" | "kanbanMove" | "memberManage" | "deliverableReview"; scope: "all" | "own" | "none" }[]) =>
      failureOf(await updateAdminTemplate({ templateKey: "DEV", input: { ...input, defaultPermissions }, version: 0 }));
    expect(await reject([{ actor: "qa", action: "wbsEdit", scope: "all" }])).toMatchObject({ status: 400, code: "ACTOR_NOT_AVAILABLE" });
    expect(await reject([{ actor: "dev", action: "kanbanMove", scope: "all" }])).toMatchObject({ status: 400, code: "ACTION_FEATURE_DISABLED" });
    expect(await reject([{ actor: "dev", action: "memberManage", scope: "all" }])).toMatchObject({ status: 400, code: "PM_ONLY_PERMISSION" });
    expect(await reject([{ actor: "pm", action: "wbsEdit", scope: "own" }])).toMatchObject({ status: 400, code: "PM_REQUIRED_PERMISSION_LOCKED" });
    expect(await reject([devWbs, { ...devWbs, scope: "own" }])).toMatchObject({ status: 400, code: "DUPLICATE_ACTION_PERMISSION" });
    expect(failureOf(await transport({ method: "PUT", path: "/admin/project-templates/DEV", body: { version: 0, defaultPermissions: new Array(91).fill({ actor: "DEVELOPER", action: "WBS_EDIT", scope: "ALL" }) } }))).toMatchObject({ status: 400 });

    // 생략하면 유지, 빈 배열이면 모두 공통 기본값
    const kept = must(await updateAdminTemplate({ templateKey: "DEV", input: { ...input, name: "개발 2" }, version: 0 }));
    expect(kept.defaultPermissions).toEqual([devWbs]);
    // 저장된 권한이 바뀐 구성(개발자 제외)과 맞지 않으면 함께 보내야 한다
    expect(failureOf(await updateAdminTemplate({ templateKey: "DEV", input: { ...input, actors: ["pm"] }, version: 1 }))).toMatchObject({ status: 400, code: "ACTOR_NOT_AVAILABLE" });
    expect(must(await updateAdminTemplate({ templateKey: "DEV", input: { ...input, defaultPermissions: [] }, version: 1 })).defaultPermissions).toEqual([]);
  });
});

describe("데모 에러 로그 API (02-5)", () => {
  it("최신순 커서 목록(마지막 쪽 경계), errorType 정확히 일치, apiPath 앞부분 일치, from 포함·to 제외", async () => {
    const first = must(await fetchErrorLogs({}));
    expect(first.items[0].id).toBe(30);
    expect(first.items).toHaveLength(20);
    const second = must(await fetchErrorLogs({ cursor: first.nextCursor }));
    expect(second.items.map((log) => log.id)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(second.hasNext).toBe(false);

    expect(must(await fetchErrorLogs({ errorType: "NullPointerException" })).items).toEqual([]);
    expect(must(await fetchErrorLogs({ errorType: "java.lang.NullPointerException", size: 100 })).items.every((log) => log.errorType === "java.lang.NullPointerException")).toBe(true);
    expect(must(await fetchErrorLogs({ apiPath: "/api/projects", size: 100 })).items.every((log) => log.apiPath?.startsWith("/api/projects"))).toBe(true);
    expect(must(await fetchErrorLogs({ apiPath: "/API/projects" })).items).toEqual([]);

    const newest = demoErrorLogs[29].occurredAt;
    expect(must(await fetchErrorLogs({ from: newest })).items.map((log) => log.id)).toEqual([30]);
    expect(must(await fetchErrorLogs({ to: newest, size: 1 })).items.map((log) => log.id)).toEqual([29]);
  });

  it("시각 형식이 틀리면 400, from ≥ to면 400 INVALID_PERIOD, errorType 200자·apiPath 300자를 넘으면 400", async () => {
    const newest = demoErrorLogs[29].occurredAt;
    expect(statusOf(await transport({ path: "/admin/error-logs?from=not-a-date" }))).toBe(400);
    expect(failureOf(await transport({ path: `/admin/error-logs?from=${newest}&to=${newest}` }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidPeriod });
    expect(failureOf(await transport({ path: `/admin/error-logs?from=2026-11-30T00:00:00Z&to=2026-11-29T00:00:00Z` }))).toMatchObject({ status: 400, message: DEMO_TEXT.invalidPeriod });
    expect(statusOf(await transport({ path: `/admin/error-logs?errorType=${"e".repeat(200)}` }))).toBeNull();
    expect(statusOf(await transport({ path: `/admin/error-logs?errorType=${"e".repeat(201)}` }))).toBe(400);
    expect(statusOf(await transport({ path: `/admin/error-logs?apiPath=/${"p".repeat(299)}` }))).toBeNull();
    expect(statusOf(await transport({ path: `/admin/error-logs?apiPath=/${"p".repeat(300)}` }))).toBe(400);
  });

  it("상세에는 스택 트레이스가 있고, 없는 로그는 404, id가 양의 정수가 아니면 400", async () => {
    expect(must(await fetchErrorLog({ errorLogId: 30 })).stackTrace).toContain("\tat ");
    expect(failureOf(await fetchErrorLog({ errorLogId: 31 }))).toMatchObject({ status: 404, message: DEMO_TEXT.errorLogNotFound });
    for (const path of ["/admin/error-logs/0", "/admin/error-logs/-1", "/admin/error-logs/abc"]) {
      expect(statusOf(await transport({ path })), path).toBe(400);
    }
  });
});

describe("데모 API 라우터", () => {
  it("맡지 않은 경로는 서버로 보내지 않고 404, 취소된 요청은 aborted", async () => {
    expect(failureOf(await transport({ path: "/projects" }))).toMatchObject({ status: 404, message: DEMO_TEXT.unsupported });
    const controller = new AbortController();
    controller.abort();
    expect(statusOf(await fetchAdminUsers({ signal: controller.signal }))).toBe("aborted");
  });
});
