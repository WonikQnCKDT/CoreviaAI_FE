import { describe, expect, it } from "vitest";
import type { Journal, Task } from "@/types";
import { buildJournalSummary, classifyJournal, condense, MAX_ITEMS_PER_SECTION } from "@/features/mywork/utils/journalSummary";

const TODAY = "2026-11-08";

const journal = (overrides: Partial<Journal> = {}): Journal => ({
  id: "j1",
  date: "2026-11-06",
  userId: "u1",
  content: "화면 설계를 검토했습니다.",
  taskId: null,
  progress: 0,
  hours: 1,
  createdAt: "2026-11-06T00:00:00.000Z",
  ...overrides,
});

const task = (overrides: Partial<Task> = {}): Task => ({ id: "t1", status: "progress", endDate: "2026-11-20" , ...overrides }) as Task;

describe("condense", () => {
  it("빈 값·공백만 있으면 빈 문자열", () => {
    expect(condense("")).toBe("");
    expect(condense("   \n ")).toBe("");
  });

  it("짧은 문장은 끝의 마침표만 지우고 그대로 둔다", () => {
    expect(condense("API 리뷰를 했습니다.")).toBe("API 리뷰를 했습니다");
  });

  it("줄바꿈·여러 공백은 하나로 줄인다", () => {
    expect(condense("첫 줄\n\n둘째   줄")).toBe("첫 줄 둘째 줄");
  });

  it("마침표 없는 긴 글은 110자에서 자르고 말줄임을 붙인다", () => {
    const result = condense("가".repeat(200));
    expect(result).toBe(`${"가".repeat(110)}…`);
  });

  it("110자 정확히는 자르지 않는다", () => {
    expect(condense("가".repeat(110))).toBe("가".repeat(110));
  });
});

describe("classifyJournal", () => {
  it("지연·리스크 같은 표현이 있으면 완료 표현보다 먼저 이슈로 본다", () => {
    expect(classifyJournal(journal({ content: "배포는 완료했지만 일정 지연이 생겼습니다" }), undefined, TODAY)).toBe("issue");
  });

  it("완료 표현이 있으면 완료", () => {
    expect(classifyJournal(journal({ content: "설계서 작성을 마무리했습니다" }), undefined, TODAY)).toBe("done");
  });

  it("연결 업무가 완료이거나 진척률 100이면 완료", () => {
    expect(classifyJournal(journal(), task({ status: "done" }), TODAY)).toBe("done");
    expect(classifyJournal(journal({ progress: 100 }), task(), TODAY)).toBe("done");
  });

  it("마감이 지났는데 진척률 80 이상이면 이슈, 79는 진행", () => {
    expect(classifyJournal(journal({ progress: 80 }), task({ endDate: "2026-11-07" }), TODAY)).toBe("issue");
    expect(classifyJournal(journal({ progress: 79 }), task({ endDate: "2026-11-07" }), TODAY)).toBe("progress");
  });

  it("마감 당일은 지난 것이 아니다", () => {
    expect(classifyJournal(journal({ progress: 90 }), task({ endDate: TODAY }), TODAY)).toBe("progress");
  });

  it("아무 신호가 없으면 진행", () => {
    expect(classifyJournal(journal(), undefined, TODAY)).toBe("progress");
  });
});

describe("buildJournalSummary", () => {
  it("업무일지가 없으면 세 영역이 모두 비고 건수·시간은 0", () => {
    expect(buildJournalSummary([], [], TODAY)).toEqual({
      journalCount: 0,
      hours: 0,
      sections: [
        { key: "done", items: [], moreCount: 0 },
        { key: "progress", items: [], moreCount: 0 },
        { key: "issue", items: [], moreCount: 0 },
      ],
    });
  });

  it("최신 날짜부터 넣고, 연결 업무 상태로 나눈다", () => {
    const result = buildJournalSummary(
      [
        journal({ id: "old", date: "2026-11-01", content: "요구사항 정리" }),
        journal({ id: "new", date: "2026-11-05", content: "화면 검토", taskId: "t1" }),
      ],
      [task({ id: "t1", status: "done" })],
      TODAY,
    );
    expect(result.sections[0].items.map((i) => i.id)).toEqual(["new"]);
    expect(result.sections[1].items.map((i) => i.id)).toEqual(["old"]);
  });

  it("같은 날 같은 문장은 한 번만, 날짜가 다르면 따로 넣는다", () => {
    const result = buildJournalSummary(
      [
        journal({ id: "a", date: "2026-11-05", content: "화면 검토" }),
        journal({ id: "b", date: "2026-11-05", content: "화면 검토" }),
        journal({ id: "c", date: "2026-11-04", content: "화면 검토" }),
      ],
      [],
      TODAY,
    );
    expect(result.sections[1].items.map((i) => i.id)).toEqual(["a", "c"]);
    // 건수는 원래 일지 수다
    expect(result.journalCount).toBe(3);
  });

  it("영역마다 6건까지만 보이고 나머지는 moreCount로 센다(6건은 0, 7건은 1)", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => journal({ id: `j${i}`, date: `2026-10-${String(10 + i).padStart(2, "0")}`, content: `작업 ${i}` }));
    const six = buildJournalSummary(many(MAX_ITEMS_PER_SECTION), [], TODAY).sections[1];
    expect(six).toMatchObject({ moreCount: 0 });
    expect(six.items).toHaveLength(6);
    const seven = buildJournalSummary(many(MAX_ITEMS_PER_SECTION + 1), [], TODAY).sections[1];
    expect(seven.items).toHaveLength(6);
    expect(seven.moreCount).toBe(1);
  });

  it("본문이 빈 일지는 항목에서 빼지만 시간은 더하고, 시간은 소수 첫째 자리로 맞춘다", () => {
    const result = buildJournalSummary([journal({ content: "  ", hours: 0.25 }), journal({ id: "j2", hours: 1.3 })], [], TODAY);
    expect(result.sections[1].items).toHaveLength(1);
    expect(result.hours).toBe(1.6);
  });
});
