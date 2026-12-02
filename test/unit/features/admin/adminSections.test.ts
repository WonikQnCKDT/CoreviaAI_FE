import { describe, expect, it } from "vitest";
import { ADMIN_PATHS, ADMIN_SECTIONS, resolveAdminRoute } from "@/features/admin/adminSections";

const keyOf = (pathname: string) => {
  const route = resolveAdminRoute(pathname);
  return route ? `${route.section.key}/${route.tab.key}` : null;
};

describe("관리 메뉴 묶음과 탭 경로 (SCRUM-192)", () => {
  it("시스템 관리는 BE V36 하위 7개 + 보안·접속 로그, 프로젝트 관리는 템플릿·PM 재지정 + AI·리스크 설정이다", () => {
    expect(ADMIN_SECTIONS.map((section) => [section.key, section.path])).toEqual([
      ["system", "/admin"],
      ["project", "/admin/projects"],
    ]);
    expect(ADMIN_SECTIONS[0].tabs.map((tab) => tab.path)).toEqual([
      "/admin/users",
      "/admin/departments",
      "/admin/codes",
      "/admin/labels",
      "/admin/menus",
      "/admin/account-requests",
      "/admin/error-logs",
      "/admin/audit",
    ]);
    expect(ADMIN_SECTIONS[1].tabs.map((tab) => tab.path)).toEqual(["/admin/project-templates", "/admin/projects/pm", "/admin/projects/risk"]);
  });

  it("묶음 첫 화면은 첫 탭, 탭 경로는 그 탭을 고른다(끝의 / 는 무시)", () => {
    expect(keyOf("/admin")).toBe("system/users");
    expect(keyOf("/admin/")).toBe("system/users");
    expect(keyOf("/admin/audit")).toBe("system/audit");
    expect(keyOf("/admin/projects")).toBe("project/templates");
    expect(keyOf("/admin/projects/")).toBe("project/templates");
    expect(keyOf("/admin/project-templates")).toBe("project/templates");
    expect(keyOf("/admin/projects/pm")).toBe("project/pmReassign");
    expect(keyOf("/admin/projects/risk//")).toBe("project/risk");
  });

  it("관리 경로가 아니거나 모르는 탭이면 null이다", () => {
    for (const path of ["", "/", "/administrator", "/admin/unknown", "/admin/projects/pm/1", "/Admin", "/projects/admin"]) {
      expect(resolveAdminRoute(path), path).toBeNull();
    }
  });

  it("라우터에 등록할 경로는 묶음 첫 화면과 모든 탭이며 겹치지 않는다", () => {
    expect(ADMIN_PATHS).toHaveLength(2 + 8 + 3);
    expect(new Set(ADMIN_PATHS).size).toBe(ADMIN_PATHS.length);
    ADMIN_PATHS.forEach((path) => expect(resolveAdminRoute(path), path).not.toBeNull());
  });
});
