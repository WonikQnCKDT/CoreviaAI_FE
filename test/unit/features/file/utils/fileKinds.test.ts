import { describe, expect, it } from "vitest";
import { DEFAULT_FILE_QUERY, fileListSearch, isDefaultFileQuery } from "@/features/file/api/fileSpace";
import { FILE_KINDS, fileKindOf, isFileKind } from "@/features/file/utils/fileKinds";

/** 파일 종류 판정과 목록 쿼리 — 08 명세 목록 조회 type·q·sort·favorite (SCRUM-207) */
describe("fileKindOf", () => {
  it.each([
    ["설계서.pdf", "pdf"],
    ["예산.XLSX", "excel"],
    ["명단.csv", "excel"],
    ["회의록.doc", "word"],
    ["발표.pptx", "ppt"],
    ["공문.hwp", "hwp"],
    ["사진.JpEg", "image"],
    ["아이콘.svg", "image"],
    ["백업.tar.gz", "archive"],
    ["보고서.final.PDF", "pdf"],
    [".pdf", "pdf"],
  ])("%s → %s", (name, kind) => {
    expect(fileKindOf(name)).toBe(kind);
  });

  it.each(["README", "끝이점.", "", "실행.exe", "pdf", "문서.pdf.bak"])("확장자가 없거나 모르는 확장자는 기타: %j", (name) => {
    expect(fileKindOf(name)).toBe("other");
  });

  it("isFileKind는 정한 종류만 받는다", () => {
    for (const kind of FILE_KINDS) expect(isFileKind(kind)).toBe(true);
    for (const value of ["", "PDF", "exe", null, undefined, 1]) expect(isFileKind(value)).toBe(false);
  });
});

describe("fileListSearch", () => {
  it("기본 조건이면 쿼리를 붙이지 않는다", () => {
    expect(fileListSearch(DEFAULT_FILE_QUERY, null)).toBe("");
    expect(isDefaultFileQuery(DEFAULT_FILE_QUERY)).toBe(true);
    expect(isDefaultFileQuery({ ...DEFAULT_FILE_QUERY, q: "   " })).toBe(true);
  });

  it("검색어는 앞뒤 공백을 걷어 인코딩하고, 기본값이 아닌 조건과 커서만 넣는다", () => {
    const search = fileListSearch({ q: "  a&b=c 100% ", sort: "oldest", type: "pdf", favorite: true }, "7.abc");
    expect(Object.fromEntries(new URLSearchParams(search.slice(1)))).toEqual({ q: "a&b=c 100%", sort: "oldest", type: "pdf", favorite: "true", cursor: "7.abc" });
    expect(fileListSearch({ ...DEFAULT_FILE_QUERY, q: "   " }, "3")).toBe("?cursor=3");
    // 검색 추천은 개수를 줄여 받는다(SCRUM-210). 주지 않으면 서버 기본값
    expect(fileListSearch({ ...DEFAULT_FILE_QUERY, q: "메모" }, null, 5)).toBe("?q=%EB%A9%94%EB%AA%A8&size=5");
  });
});
