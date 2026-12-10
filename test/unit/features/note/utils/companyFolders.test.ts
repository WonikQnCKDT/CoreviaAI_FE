import { describe, expect, it } from "vitest";
import { groupByDepartment, splitDepartment } from "@/features/note/utils/companyFolders";

describe("회사 문서 부서 표시", () => {
  it("제목 앞 [부서명]을 부서와 제목으로 나눈다", () => {
    expect(splitDepartment("[DX개발팀] 코드 리뷰 가이드")).toEqual({ department: "DX개발팀", title: "코드 리뷰 가이드" });
    expect(splitDepartment("  [ 인사팀 ]교육 안내 ")).toEqual({ department: "인사팀", title: "교육 안내" });
  });

  it("부서 표시가 없거나 비었거나 제목이 없으면 부서 문서로 보지 않는다", () => {
    expect(splitDepartment("출장·경비 정산 기준")).toBeNull();
    expect(splitDepartment("[] 제목")).toBeNull();
    expect(splitDepartment("[  ] 제목")).toBeNull();
    expect(splitDepartment("[인사팀]")).toBeNull();
    expect(splitDepartment("[인사팀]   ")).toBeNull();
    expect(splitDepartment("제목 [인사팀]")).toBeNull();
    expect(splitDepartment("[[인사팀]] 제목")).toBeNull();
  });

  it("부서명은 30자까지만 부서로 본다", () => {
    expect(splitDepartment(`[${"가".repeat(30)}] 제목`)?.department).toHaveLength(30);
    expect(splitDepartment(`[${"가".repeat(31)}] 제목`)).toBeNull();
  });

  it("부서 문서는 부서 이름 순(한국어 정렬: 한글 먼저) 폴더로 묶고, 폴더 안과 공통 문서는 받은 순서를 지킨다", () => {
    const notes = [
      { id: 5, title: "[인사팀] 평가 안내" },
      { id: 4, title: "사내 규정집" },
      { id: 3, title: "[DX개발팀] 배포 절차" },
      { id: 2, title: "[인사팀] 교육 안내" },
      { id: 1, title: "근태·휴가 안내" },
    ];
    const grouped = groupByDepartment(notes);
    expect(grouped.common.map((note) => note.id)).toEqual([4, 1]);
    expect(grouped.folders.map((folder) => folder.department)).toEqual(["인사팀", "DX개발팀"]);
    expect(grouped.folders[0].notes.map(({ note, title }) => [note.id, title])).toEqual([
      [5, "평가 안내"],
      [2, "교육 안내"],
    ]);
  });

  it("빈 목록이면 공통·폴더 모두 비어 있다", () => {
    expect(groupByDepartment([])).toEqual({ common: [], folders: [] });
  });
});
