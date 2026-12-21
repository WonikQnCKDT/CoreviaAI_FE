import { describe, expect, it } from "vitest";
import { toNoteReport, toReportPage, toReportSource } from "@/features/report/api/noteReportApi";
import { formatDay, mondayOf, reportFileName, shiftDays } from "@/features/report/utils/reportRules";

/** 보고서 API 응답 변환(명세 11 View·sources) — 서버 확장 전 모양(배열)과 확장 모양({items,total}) 모두 받는다 */
const view = (overrides: Record<string, unknown> = {}) => ({
  id: "6b0f1c2e-0000-4000-8000-000000000001",
  kind: "WEEKLY",
  title: "주간",
  body: null,
  start: "2026-12-14",
  end: "2026-12-20",
  authorId: 17,
  publishedAt: "2026-12-17T09:00:00Z",
  noteId: null,
  revision: 0,
  personalReview: false,
  ranked: true,
  tag: "WEEKLY_REPORT",
  format: "HTML",
  snapshotId: null,
  baseDate: null,
  ...overrides,
});

describe("toNoteReport", () => {
  it("View를 화면 모델로 바꾸고, noteOutdated가 없으면 false다", () => {
    expect(toNoteReport(view())).toMatchObject({ kind: "WEEKLY", authorId: 17, noteId: null, noteOutdated: false, format: "HTML", revision: 0 });
    expect(toNoteReport(view({ noteId: 35, noteOutdated: true }))).toMatchObject({ noteId: 35, noteOutdated: true });
  });

  it("id·kind·revision이 없거나 틀리면 null(화면에 깨진 행을 만들지 않는다)", () => {
    expect(toNoteReport(view({ id: "" }))).toBeNull();
    expect(toNoteReport(view({ kind: "FINAL" }))).toBeNull();
    expect(toNoteReport(view({ revision: "0" }))).toBeNull();
    expect(toNoteReport(null)).toBeNull();
  });

  it("RISK는 format이 빠져도 PDF다. null 값은 0으로 바꾸지 않는다", () => {
    expect(toNoteReport(view({ kind: "RISK", format: undefined, snapshotId: 412, baseDate: "2026-12-16" }))).toMatchObject({ format: "PDF", snapshotId: 412, baseDate: "2026-12-16" });
    expect(toNoteReport(view({ authorId: null }))?.authorId).toBeNull();
  });
});

describe("toReportPage", () => {
  it("명세의 배열 응답은 총건수를 모른다(null)", () => {
    expect(toReportPage([view(), { broken: true }])).toEqual({ items: [expect.objectContaining({ kind: "WEEKLY" })], total: null });
  });

  it("확장 응답 {items,total}·{items,totalCount}을 받는다. 음수 총건수는 버린다", () => {
    expect(toReportPage({ items: [view()], total: 13 }).total).toBe(13);
    expect(toReportPage({ items: [], totalCount: 0 }).total).toBe(0);
    expect(toReportPage({ items: [], total: -1 }).total).toBeNull();
    expect(toReportPage("oops")).toEqual({ items: [], total: null });
  });
});

describe("toReportSource", () => {
  it("양의 정수 id만 받고, 날짜 형식이 아니면 빈 값", () => {
    expect(toReportSource({ id: 35, title: "입고", authorId: 17, date: "2026-12-16", personal: false, selectedByDefault: true })).toMatchObject({ id: 35, date: "2026-12-16", selectedByDefault: true });
    expect(toReportSource({ id: 0 })).toBeNull();
    expect(toReportSource({ id: 1, date: "12/16" })?.date).toBe("");
  });
});

describe("보고서 날짜·파일 도구", () => {
  it("주의 월요일: 월요일·일요일·연말 경계", () => {
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
    expect(shiftDays("2026-12-28", 6)).toBe("2027-01-03");
  });

  it("날짜가 아니면 '-'로 보여 준다", () => {
    expect(formatDay(null)).toBe("-");
    expect(formatDay("2026-13-40")).toBe("-");
    expect(formatDay("2026-12-14")).toMatch(/2026.*12.*14/);
  });

  it("파일 이름은 명세(report-{id}.md, risk-report-{id}.pdf)를 따른다", () => {
    expect(reportFileName("a", "markdown", "WEEKLY")).toBe("report-a.md");
    expect(reportFileName("a", "pdf", "RISK")).toBe("risk-report-a.pdf");
  });
});
