import { describe, expect, it } from "vitest";
import { matchesAssignee } from "@/features/task/utils/assigneeSearch";

const member = { id: "11", name: "Kim 개발", dept: "개발팀", roleLabel: "개발자, QA" };

describe("matchesAssignee: 담당자 검색", () => {
  it("빈 검색어·공백만 있으면 모두 보인다", () => {
    expect(matchesAssignee(member, "")).toBe(true);
    expect(matchesAssignee(member, "   ")).toBe(true);
  });

  it("이름·부서·역할 어디든 들어 있으면 찾는다(앞뒤 공백 무시)", () => {
    expect(matchesAssignee(member, " 개발 ")).toBe(true);
    expect(matchesAssignee(member, "개발팀")).toBe(true);
    expect(matchesAssignee(member, "QA")).toBe(true);
  });

  it("영문은 대소문자를 가리지 않는다", () => {
    expect(matchesAssignee(member, "kim")).toBe(true);
    expect(matchesAssignee(member, "qa")).toBe(true);
  });

  it("어디에도 없으면 뺀다. 부서·역할이 없어도 오류 없이 이름만 본다", () => {
    expect(matchesAssignee(member, "박")).toBe(false);
    expect(matchesAssignee({ id: "1", name: "홍길동" }, "개발")).toBe(false);
    expect(matchesAssignee({ id: "1", name: "홍길동" }, "길동")).toBe(true);
  });
});
