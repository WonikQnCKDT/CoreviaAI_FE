import { describe, expect, it } from "vitest";
import { toProjectCalendarItem, type ProjectCalendarItem } from "@/features/project/api/projectCalendarApi";
import { PROJECT_CALENDAR_TEXT } from "@/features/project/i18n/ko";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { calendarGrid, interpretProjectCalendarFailure, itemsByDate, taskColorIndexes } from "@/features/project/utils/projectCalendarRules";

const task = (id: number, startAt: string, endAt: string): ProjectCalendarItem => ({ source: "task", id, title: `업무${id}`, startAt, endAt, allDay: true });
const http = (status: number, code: string | null = null, message: string | null = null) => ({ kind: "http" as const, status, code, message });

describe("calendarGrid", () => {
  it("월요일부터 6주(42칸)를 그리고, 조회 범위는 한국 날짜 00:00 기준 [첫 칸, 마지막 칸 다음 날)", () => {
    const grid = calendarGrid(2026, 11);
    expect(grid.cells).toHaveLength(42);
    expect(grid.cells[0]).toBe("2026-11-30");
    expect(grid.cells[41]).toBe("2027-01-10");
    expect(grid).toMatchObject({ firstDate: "2026-11-30", nextDate: "2027-01-11", from: "2026-11-29T15:00:00.000Z", to: "2027-01-10T15:00:00.000Z" });
  });

  it("1일이 월요일인 달은 그날부터 시작한다(2027년 3월)", () => {
    expect(calendarGrid(2027, 2).cells[0]).toBe("2027-03-01");
  });
});

describe("itemsByDate", () => {
  it("여러 날 항목은 걸친 날마다 넣고, 종료 시각(배타적)의 날짜는 넣지 않는다", () => {
    const map = itemsByDate([task(1, "2026-11-30T15:00:00.000Z", "2026-12-02T15:00:00.000Z")], "2026-11-30", "2027-01-11");
    expect([...map.keys()]).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("범위 밖으로 걸친 부분은 잘라 낸다(첫 칸 앞·마지막 칸 뒤)", () => {
    const map = itemsByDate([task(1, "2026-11-20T15:00:00.000Z", "2027-02-01T15:00:00.000Z")], "2026-11-30", "2027-01-11");
    const dates = [...map.keys()];
    expect(dates[0]).toBe("2026-11-30");
    expect(dates.at(-1)).toBe("2027-01-10");
    expect(dates).toHaveLength(42);
  });

  it("같은 날 항목은 받은 순서대로 쌓이고, 빈 목록이면 빈 맵", () => {
    const map = itemsByDate([task(1, "2026-12-09T15:00:00.000Z", "2026-12-10T15:00:00.000Z"), task(2, "2026-12-09T15:00:00.000Z", "2026-12-10T15:00:00.000Z")], "2026-11-30", "2027-01-11");
    expect(map.get("2026-12-10")?.map((i) => i.id)).toEqual([1, 2]);
    expect(itemsByDate([], "2026-11-30", "2027-01-11").size).toBe(0);
  });
});

describe("taskColorIndexes", () => {
  const D = (day: number) => `2026-12-${String(day).padStart(2, "0")}T15:00:00.000Z`;

  it("기간이 겹치는 업무끼리는 번호와 상관없이 다른 색(번호가 색 수만큼 차이 나도)", () => {
    const colors = taskColorIndexes([task(5, D(1), D(10)), task(13, D(3), D(8)), task(21, D(4), D(6))], 8);
    expect(new Set([colors.get(5), colors.get(13), colors.get(21)]).size).toBe(3);
  });

  it("겹치지 않는 업무는 색을 다시 쓸 수 있고, 일정(EVENT)은 색을 받지 않는다", () => {
    const event: ProjectCalendarItem = { source: "event", id: 9, title: "보고", startAt: D(1), endAt: D(2), allDay: true };
    const colors = taskColorIndexes([task(1, D(1), D(3)), task(2, D(5), D(7)), event], 8);
    expect(colors.get(1)).toBe(0);
    expect(colors.get(2)).toBe(0);
    expect(colors.has(9)).toBe(false);
  });

  it("색보다 많이 겹치면 겹치는 업무 중 가장 적게 쓴 색을 고르고, 순서가 바뀌어도 결과가 같다", () => {
    const items = [1, 2, 3].map((id) => task(id, D(1), D(10)));
    const colors = taskColorIndexes(items, 2);
    expect([colors.get(1), colors.get(2)].sort()).toEqual([0, 1]);
    expect([0, 1]).toContain(colors.get(3));
    expect(taskColorIndexes([...items].reverse(), 2)).toEqual(colors);
    expect(taskColorIndexes([], 8).size).toBe(0);
  });
});

describe("toProjectCalendarItem", () => {
  const dto = { source: "EVENT", id: 1, title: "중간보고", startAt: "2026-12-09T15:00:00Z", endAt: "2026-12-10T15:00:00Z", allDay: true };
  it("EVENT·TASK만 받고, 모르는 출처·0 이하 id·잘못된 시각은 버린다", () => {
    expect(toProjectCalendarItem(dto)).toMatchObject({ source: "event", id: 1, allDay: true });
    expect(toProjectCalendarItem({ ...dto, source: "TASK" })?.source).toBe("task");
    expect(toProjectCalendarItem({ ...dto, source: "MEETING" })).toBeNull();
    expect(toProjectCalendarItem({ ...dto, id: 0 })).toBeNull();
    expect(toProjectCalendarItem({ ...dto, startAt: "nope" })).toBeNull();
    expect(toProjectCalendarItem(null)).toBeNull();
    expect(toProjectCalendarItem({ ...dto, title: null })?.title).toBe("");
  });
});

describe("interpretProjectCalendarFailure", () => {
  it("취소는 null, 네트워크·시간 초과·5xx는 공통 문구", () => {
    expect(interpretProjectCalendarFailure({ kind: "aborted" })).toBeNull();
    expect(interpretProjectCalendarFailure({ kind: "network" })?.message).toBe(SCHEDULE_TEXT.network);
    expect(interpretProjectCalendarFailure({ kind: "timeout" })?.message).toBe(SCHEDULE_TEXT.timeout);
    expect(interpretProjectCalendarFailure(http(503))).toEqual({ message: SCHEDULE_TEXT.serverError, blocked: false });
  });

  it("404는 화면 전체를 막는다: 기능 꺼짐과 프로젝트 없음을 구분한다", () => {
    expect(interpretProjectCalendarFailure(http(404, "FEATURE_DISABLED"))).toEqual({ message: PROJECT_CALENDAR_TEXT.disabled, blocked: true });
    expect(interpretProjectCalendarFailure(http(404))).toEqual({ message: PROJECT_CALENDAR_TEXT.notFound, blocked: true });
  });

  it("409 보관·400 조회 기간·400 입력은 막지 않고 안내한다(코드가 없으면 서버 문구)", () => {
    expect(interpretProjectCalendarFailure(http(409, "PROJECT_ARCHIVED_READ_ONLY"))?.message).toBe(PROJECT_CALENDAR_TEXT.archived);
    expect(interpretProjectCalendarFailure(http(400, "INVALID_QUERY_RANGE"))?.message).toBe(PROJECT_CALENDAR_TEXT.rangeInvalid);
    expect(interpretProjectCalendarFailure(http(400, null, "제목을 확인해 주세요"))).toEqual({ message: "제목을 확인해 주세요", blocked: false });
    expect(interpretProjectCalendarFailure(http(400))?.message).toBe(SCHEDULE_TEXT.invalid);
  });
});
