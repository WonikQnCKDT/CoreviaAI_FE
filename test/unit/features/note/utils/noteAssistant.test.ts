import { describe, expect, it } from "vitest";
import { answerQuestion, questionTerms, summarizeNote } from "@/features/note/utils/noteAssistant";

const docs = [
  { id: "a", title: "출장·경비 정산 기준", content: "# 출장·경비 정산 기준\n\n- 출장 신청은 출발 3일 전까지\n- 영수증은 귀임 후 5영업일 안에 올린다" },
  { id: "b", title: "근태·휴가 안내", content: "- 연차는 사용 2일 전까지 신청\n- 병가는 진단서를 첨부한다" },
  { id: "c", title: "사내 규정집", content: "1. 인사 규정\n2. 경비 규정" },
];

describe("questionTerms", () => {
  it("2자 이상 낱말만 남기고 끝 조사·묻는 말을 뗀다", () => {
    expect(questionTerms("출장 경비는 어떻게 정산해?")).toEqual(["출장", "경비", "정산해"]);
    expect(questionTerms("휴가를 알려줘")).toEqual(["휴가"]);
  });

  it("빈 값·기호만 있으면 빈 목록", () => {
    expect(questionTerms("")).toEqual([]);
    expect(questionTerms("?! 가 ")).toEqual([]);
  });
});

describe("answerQuestion", () => {
  it("제목에 맞는 문서를 앞에 두고 낱말이 든 줄을 근거로 준다", () => {
    const answer = answerQuestion("출장 경비 정산", docs);
    expect(answer.sources.map((doc) => doc.id)).toEqual(["a", "c"]);
    expect(answer.lines[0]).toBe("출장·경비 정산 기준");
    expect(answer.lines).toContain("출장 신청은 출발 3일 전까지");
  });

  it("맞는 문서가 없거나 문서가 없으면 근거 없음", () => {
    expect(answerQuestion("주차 등록", docs)).toEqual({ lines: [], sources: [] });
    expect(answerQuestion("출장", [])).toEqual({ lines: [], sources: [] });
    expect(answerQuestion("   ", docs)).toEqual({ lines: [], sources: [] });
  });

  it("근거 문서는 3개, 근거 줄은 4줄까지", () => {
    const many = Array.from({ length: 5 }, (_, index) => ({ id: `d${index}`, title: `경비 ${index}`, content: `경비 ${index}-1\n경비 ${index}-2\n경비 ${index}-3` }));
    const answer = answerQuestion("경비", many);
    expect(answer.sources).toHaveLength(3);
    expect(answer.lines).toHaveLength(4);
  });
});

describe("summarizeNote", () => {
  it("목록 항목과 문단 첫 문장을 핵심으로 뽑고 5개까지만 준다", () => {
    const summary = summarizeNote("# 회의\n\n결정했다. 다음은 생략.\n\n- 하나\n- 둘\n- 셋\n- 넷\n- 다섯\n- 여섯");
    expect(summary.points).toEqual(["하나", "둘", "셋", "넷", "다섯"]);
    expect(summary.characters).toBeGreaterThan(0);
  });

  it("코드 블록과 표는 빼고, 내용이 없으면 빈 목록", () => {
    expect(summarizeNote("```\n- 코드\n```\n| a | b |\n|---|---|").points).toEqual([]);
    expect(summarizeNote("")).toEqual({ points: [], characters: 0 });
  });

  it("소제목만 있으면 첫 제목(노트 제목) 다음 소제목을 쓰고, 긴 줄은 줄인다", () => {
    expect(summarizeNote("# 제목\n## 첫째\n## 둘째").points).toEqual(["첫째", "둘째"]);
    const long = summarizeNote(`- ${"가".repeat(130)}`).points[0];
    expect(long).toHaveLength(120);
    expect(long.endsWith("…")).toBe(true);
  });
});
