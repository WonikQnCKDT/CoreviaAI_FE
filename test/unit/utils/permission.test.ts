import { describe, expect, it } from "vitest";
import type { Project, User } from "@/types";
import { canContributeToProject, canCreateProject, canEditProject, canViewPortfolio, canViewProject, hasProjectRole, isPortfolioProject } from "@/utils/permission";

const user = (overrides: Partial<User> = {}): User => ({
  id: "u1",
  name: "김서연",
  dept: "DX기획팀",
  job: "서비스 기획",
  role: "pm",
  roleLabel: "PM",
  email: "seoyeon.kim@corevia.co.kr",
  systemRole: "user",
  active: true,
  ...overrides,
});

describe("canCreateProject (FR-PRJ-01, 권한 매트릭스 3.3 PRJ-01)", () => {
  it("활성 일반 사용자는 별도 권한 없이 만들 수 있다", () => {
    expect(canCreateProject(user())).toBe(true);
  });

  it("예전 데모 저장소에 canCreateProject=false가 남아 있어도 막지 않는다", () => {
    const legacy = { ...user(), canCreateProject: false } as User;
    expect(canCreateProject(legacy)).toBe(true);
  });

  it("경영진은 조회만 하므로 만들 수 없다", () => {
    expect(canCreateProject(user({ systemRole: "exec" }))).toBe(false);
  });

  it("시스템 관리자는 프로젝트 데이터에 접근하지 않으므로 만들 수 없다", () => {
    expect(canCreateProject(user({ systemRole: "admin", isSystemAdmin: true }))).toBe(false);
  });

  it("비활성 일반 사용자는 만들 수 없다", () => {
    expect(canCreateProject(user({ active: false }))).toBe(false);
  });

  it("로그인 정보가 없으면 만들 수 없다", () => {
    expect(canCreateProject(null)).toBe(false);
    expect(canCreateProject(undefined)).toBe(false);
  });
});

const project = (overrides: Partial<Project> = {}): Project =>
  ({
    id: "p9",
    name: "테스트 프로젝트",
    code: "T-1",
    dept: "DX기획팀",
    pmId: "u1",
    method: "waterfall",
    stage: "dev",
    startDate: "2026-08-01",
    endDate: "2026-12-31",
    status: "normal",
    visibility: "company",
    actors: ["pm", "dev"],
    members: [{ userId: "u1", role: "pm" }, { userId: "u2", role: "dev" }],
    milestones: [],
    notice: "",
    riskScore: 30,
    kanbanWip: { todo: 0, progress: 0, review: 0, done: 0 },
    colorKey: "blue",
    description: "",
    ...overrides,
  }) as Project;

/** 경영진: DX본부 본부장(하위 부서 DX기획팀·DX개발팀·DX품질팀) */
const exec = user({ id: "u11", name: "장민석", dept: "DX본부", systemRole: "exec", scopeDepts: ["DX기획팀", "DX개발팀", "DX품질팀"] });
const admin = user({ id: "u13", name: "백준호", dept: "시스템운영팀", systemRole: "admin", isSystemAdmin: true });

describe("canViewProject (03 공개 범위, 요구사항 3.1·3.2)", () => {
  it("시스템 관리자는 공개 범위와 상관없이 프로젝트를 볼 수 없다(서버 프로젝트 포함)", () => {
    expect(canViewProject(project(), admin)).toBe(false);
    expect(canViewProject(project({ serverId: 7 }), admin)).toBe(false);
  });

  it("경영진은 본인 부서·하위 부서 프로젝트를 멤버 전용까지 보고, 그 밖은 전사 공개만 본다", () => {
    expect(canViewProject(project({ visibility: "members" }), exec)).toBe(true);
    expect(canViewProject(project({ visibility: "members", dept: "DX본부" }), exec)).toBe(true);
    expect(canViewProject(project({ visibility: "members", dept: "인사팀" }), exec)).toBe(false);
    expect(canViewProject(project({ visibility: "department", dept: "인사팀" }), exec)).toBe(false);
    expect(canViewProject(project({ visibility: "company", dept: "인사팀" }), exec)).toBe(true);
  });

  it("경영진은 볼 수 있어도 읽기 전용이다", () => {
    expect(canEditProject(project({ visibility: "members" }), exec)).toBe(false);
  });

  it("일반 사용자: 전사 공개는 전원, 부서 공개는 주관 부서 소속자(하위 부서 아님), 멤버 전용은 멤버만", () => {
    const other = user({ id: "u9", dept: "DX기획팀", role: "pm" });
    expect(canViewProject(project({ pmId: "u2", members: [{ userId: "u2", role: "pm" }] }), other)).toBe(true);
    expect(canViewProject(project({ visibility: "department", pmId: "u2", members: [] }), other)).toBe(true);
    expect(canViewProject(project({ visibility: "department", dept: "DX본부", pmId: "u2", members: [] }), other)).toBe(false);
    expect(canViewProject(project({ visibility: "members", pmId: "u2", members: [] }), other)).toBe(false);
    expect(canViewProject(project({ visibility: "members" }), user({ id: "u2", dept: "인사팀" }))).toBe(true);
  });

  it("주관 부서가 여러 개면 부서 공개는 그중 어느 부서 소속자든 보고, 목록에 없는 부서는 못 본다", () => {
    const shared = project({ visibility: "department", dept: "DX기획팀", depts: ["DX기획팀", "경영지원팀"], pmId: "u2", members: [] });
    expect(canViewProject(shared, user({ id: "u9", dept: "DX기획팀" }))).toBe(true);
    expect(canViewProject(shared, user({ id: "u12", dept: "경영지원팀" }))).toBe(true);
    expect(canViewProject(shared, user({ id: "u3", dept: "DX개발팀" }))).toBe(false);
    // 빈 목록은 예전 데이터처럼 대표 주관 부서 하나로 본다
    expect(canViewProject({ ...shared, depts: [] }, user({ id: "u12", dept: "경영지원팀" }))).toBe(false);
  });

  it("경영진은 주관 부서 중 하나라도 소속 범위에 있으면 멤버 전용까지 본다", () => {
    expect(canViewProject(project({ visibility: "members", dept: "인사팀", depts: ["인사팀", "DX개발팀"], pmId: "u2", members: [] }), exec)).toBe(true);
    expect(canViewProject(project({ visibility: "members", dept: "인사팀", depts: ["인사팀", "재무팀"], pmId: "u2", members: [] }), exec)).toBe(false);
  });

  it("서버 프로젝트는 서버가 볼 수 있는 것만 내려 주므로 그대로 본다(시스템 관리자 제외)", () => {
    expect(canViewProject(project({ visibility: "members", pmId: "u2", members: [], serverId: 7 }), user({ id: "u9" }))).toBe(true);
  });
});

describe("canContributeToProject (비멤버 읽기 전용, 3.2)", () => {
  const target = project({ visibility: "company", members: [{ userId: "u1", role: "pm" }, { userId: "u2", role: "biz" }, { userId: exec.id, role: "biz" }] });

  it("역할과 관계없이 활성 멤버만 쓸 수 있고, 전사 공개라도 비멤버는 못 쓴다", () => {
    expect(canContributeToProject(target, user({ id: "u1" }))).toBe(true);
    expect(canContributeToProject(target, user({ id: "u2" }))).toBe(true);
    expect(canContributeToProject(target, user({ id: "u9" }))).toBe(false);
    expect(canContributeToProject(target, user({ id: "u2", active: false }))).toBe(false);
  });

  it("경영진은 멤버로 들어 있어도 읽기 전용이고, 시스템 관리자·값이 없을 때도 못 쓴다", () => {
    expect(canContributeToProject(target, exec)).toBe(false);
    expect(canContributeToProject(target, admin)).toBe(false);
    expect(canContributeToProject(undefined, user({ id: "u1" }))).toBe(false);
    expect(canContributeToProject(target, null)).toBe(false);
  });
});

describe("포트폴리오 (DSH-02)", () => {
  const pmUser = user({ id: "u1" });
  const projects = [
    project({ id: "a" }),
    project({ id: "b", pmId: "u2", members: [{ userId: "u2", role: "pm" }, { userId: "u1", role: "dev" }] }),
    project({ id: "c", dept: "인사팀", visibility: "company", pmId: "u4", members: [{ userId: "u4", role: "pm" }] }),
    project({ id: "d", visibility: "members", pmId: "u2", members: [{ userId: "u2", role: "pm" }] }),
  ];

  it("경영진과 PM만 들어갈 수 있고, 일반 사용자·시스템 관리자는 막힌다", () => {
    expect(canViewPortfolio(projects, exec)).toBe(true);
    expect(canViewPortfolio(projects, pmUser)).toBe(true);
    expect(canViewPortfolio(projects, user({ id: "u3", dept: "DX품질팀" }))).toBe(false);
    expect(canViewPortfolio([project({ pmId: "u13", members: [{ userId: "u13", role: "pm" }] })], admin)).toBe(false);
  });

  it("경영진은 소속 범위 전체(멤버 전용 포함, 범위 밖 전사 공개는 제외), PM은 본인이 PM인 프로젝트만", () => {
    expect(projects.filter((p) => isPortfolioProject(p, exec)).map((p) => p.id)).toEqual(["a", "b", "d"]);
    expect(projects.filter((p) => isPortfolioProject(p, pmUser)).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("hasProjectRole (FR-PRJ-04 허용 권한 합집합)", () => {
  it("맡은 역할 중 하나라도 해당하면 참, roles가 없으면 role 하나만 본다", () => {
    const target = project({ members: [{ userId: "u2", role: "biz", roles: ["biz", "dev"] }, { userId: "u3", role: "biz" }] });
    expect(hasProjectRole(target, "u2", ["dev", "qa"])).toBe(true);
    expect(hasProjectRole(target, "u2", ["qa"])).toBe(false);
    expect(hasProjectRole(target, "u3", ["dev", "qa"])).toBe(false);
    expect(hasProjectRole(target, "u9", ["biz"])).toBe(false);
  });
});
