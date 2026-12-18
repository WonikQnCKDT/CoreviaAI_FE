import { describe, expect, it } from "vitest";
import { buildRiskReportPdf, REPORT_TEXT, type RiskReportContent } from "@/mocks/demoApi/riskReportPdf";

/** 데모 AI 리스크 리포트 PDF: 구조(xref 바이트 위치)·쪽 나눔·한글 인코딩 */

const content = (overrides: Partial<RiskReportContent> = {}): RiskReportContent => ({
  projectName: "사내 업무포털 고도화",
  baseDate: "2026-11-06",
  snapshotId: 104,
  ruleVersion: "DEMO-1",
  summary: [["위험 점수", "72점 / 100"]],
  delays: [],
  persons: [],
  impacts: [],
  actions: [],
  ...overrides,
});
const ucs2 = (text: string) => [...text].map((ch) => (ch.codePointAt(0) ?? 0).toString(16).padStart(4, "0").toUpperCase()).join("");
const pageCount = (pdf: string) => Number(/\/Count (\d+)/.exec(pdf)?.[1]);
const row = (i: number) => ({ name: `업무 ${i}`, judgment: "지연 위험", progress: "60% / 35%", expectedEnd: "2026-11-20", delay: "+1영업일" });

describe("buildRiskReportPdf", () => {
  it("ASCII만으로 된 PDF 1.4이고, xref의 위치가 각 객체 시작과 맞으며 startxref가 xref를 가리킨다", () => {
    const pdf = buildRiskReportPdf(content());
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect([...pdf].every((ch) => ch === "\n" || (ch >= " " && ch <= "~"))).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    expect(pdf.slice(xref, xref + 4)).toBe("xref");
    const offsets = pdf.slice(xref).split("\n").slice(3).filter((l) => / n $/.test(l)).map((l) => Number(l.slice(0, 10)));
    offsets.forEach((offset, i) => expect(pdf.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    // 내용 스트림 Length가 실제 길이와 같다
    for (const m of pdf.matchAll(/<<\/Length (\d+)>>\nstream\n([\s\S]*?)\nendstream/g)) expect(m[2].length).toBe(Number(m[1]));
  });

  it("한글은 표준 한글 글꼴과 UCS-2 16진 문자열로 적는다", () => {
    const pdf = buildRiskReportPdf(content());
    expect(pdf).toContain("/Encoding/UniKS-UCS2-H");
    expect(pdf).toContain(`<${ucs2("사내 업무포털 고도화")}>`);
    expect(pdf).toContain(`<${ucs2(REPORT_TEXT.title)}>`);
  });

  it("빈 표는 '해당 없음', 한 표에 15행까지 싣고 나머지는 건수로 알린다", () => {
    expect(buildRiskReportPdf(content())).toContain(`<${ucs2(REPORT_TEXT.none)}>`);
    const exact = buildRiskReportPdf(content({ delays: Array.from({ length: 15 }, (_, i) => row(i + 1)) }));
    expect(exact).toContain(`<${ucs2("업무 15")}>`);
    expect(exact).not.toContain(ucs2("외 "));
    const over = buildRiskReportPdf(content({ delays: Array.from({ length: 16 }, (_, i) => row(i + 1)) }));
    expect(over).not.toContain(`<${ucs2("업무 16")}>`);
    expect(over).toContain(`<${ucs2("외 1건은 화면에서 확인하세요.")}>`);
  });

  it("내용이 넘치면 쪽을 나누고 쪽 번호를 '쪽 / 전체'로 단다", () => {
    expect(pageCount(buildRiskReportPdf(content()))).toBe(1);
    const many = buildRiskReportPdf(content({
      delays: Array.from({ length: 15 }, (_, i) => row(i)),
      persons: Array.from({ length: 15 }, (_, i) => ({ name: `사람 ${i}`, required: "1MD", available: "5MD", load: "20%", judgment: "정상" })),
      impacts: Array.from({ length: 15 }, (_, i) => ({ name: `영향 ${i}`, scope: "후행 업무", successors: "1", milestones: "0" })),
    }));
    const total = pageCount(many);
    expect(total).toBeGreaterThan(1);
    expect(many).toContain(`<${ucs2(`${total} / ${total}`)}>`);
  });

  it("칸보다 긴 업무 이름은 말줄임으로 자른다", () => {
    const pdf = buildRiskReportPdf(content({ delays: [{ ...row(1), name: "아주 긴 업무 이름".repeat(10) }] }));
    expect(pdf).not.toContain(ucs2("아주 긴 업무 이름".repeat(10)));
    expect(pdf).toContain(ucs2("…"));
  });
});
