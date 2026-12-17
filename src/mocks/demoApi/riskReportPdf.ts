/**
 * 데모 AI 리스크 리포트 PDF(GET .../risk-report, 10-1). 실제 서버 리포트 대신 데모 분석 결과로 몇 쪽짜리 문서를 만든다.
 * 외부 라이브러리 없이 PDF 1.4를 직접 쓴다. 한글은 글꼴을 넣지 않고 PDF 표준 한글 글꼴(HYSMyeongJo-Medium,
 * Adobe-Korea1, UniKS-UCS2-H)을 지정해 보기 프로그램(브라우저 PDF 보기 등)의 대체 글꼴로 그린다.
 * 글자는 UCS-2 16진 문자열로 적어 파일 전체가 ASCII라 바이트 위치(xref)를 글자 수로 셀 수 있다.
 */

export interface ReportTaskRow {
  name: string;
  judgment: string;
  progress: string;
  expectedEnd: string;
  delay: string;
}
export interface ReportPersonRow {
  name: string;
  required: string;
  available: string;
  load: string;
  judgment: string;
}
export interface ReportImpactRow {
  name: string;
  scope: string;
  successors: string;
  milestones: string;
}
export interface RiskReportContent {
  projectName: string;
  baseDate: string;
  snapshotId: number;
  ruleVersion: string;
  /** 종합 요약 줄(라벨, 값) */
  summary: [string, string][];
  delays: ReportTaskRow[];
  persons: ReportPersonRow[];
  impacts: ReportImpactRow[];
  actions: string[];
}

/** 리포트 문서 안의 문구(데모 문서 양식). 화면 문구가 아니라 데모 PDF 내용이다 */
export const REPORT_TEXT = {
  title: "AI 리스크 리포트",
  meta: "기준일 {date} · 분석 {id} · 규칙 {rule}",
  demoNote: "데모 데이터로 만든 리포트입니다. 실제 서버 리포트와 내용·형식이 다를 수 있습니다.",
  summary: "1. 종합",
  delays: "2. 지연 업무",
  persons: "3. 인력 과부하",
  impacts: "4. 일정 영향",
  actions: "5. 권장 대응",
  none: "해당 없음",
  more: "외 {count}건은 화면에서 확인하세요.",
  colTask: "업무",
  colJudgment: "판정",
  colProgress: "진척(계획/실제)",
  colExpectedEnd: "예상 완료",
  colDelay: "예상 지연",
  colPerson: "담당자",
  colRequired: "필요 공수",
  colAvailable: "가용 공수",
  colLoad: "부하율",
  colScope: "영향 범위",
  colSuccessors: "후행 업무",
  colMilestones: "마일스톤",
  page: "{page} / {total}",
  score: "위험 점수",
  scoreValue: "{score}점 / 100",
  tasks: "분석 업무",
  counts: "지연 발생 {occurred} · 지연 위험 {risk} · 진척 부진 {behind} · 정상 {normal} · 완료 {done}",
  judgments: "판정별 업무",
  end: "종료 일정",
  endValue: "계획 {planned} → 예상 {expected} ({delay})",
  onTime: "일정 내",
  delayDays: "+{days}영업일",
  overloaded: "과부하 인원",
  people: "{count}명",
  countValue: "{count}건",
  md: "{value}MD",
  pct: "{value}%",
  progress: "{planned}% / {actual}%",
  judge: { DELAY_OCCURRED: "지연 발생", DELAY_RISK: "지연 위험", PROGRESS_BEHIND: "진척 부진", NORMAL: "정상", COMPLETED: "완료" } as Record<string, string>,
  scope: { PROJECT_END: "프로젝트 종료", MILESTONE: "마일스톤", SUCCESSOR: "후행 업무", NONE: "없음" } as Record<string, string>,
  overload: { OVERLOAD_RISK: "과부하 위험", NORMAL: "정상" } as Record<string, string>,
};

export const fillReport = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/* ===== 쪽 배치 ===== */

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;
const ROWS_PER_TABLE = 15;

/** UCS-2(빅 엔디언) 16진 문자열. 기본 다국어 평면 밖 글자는 물음표로 바꾼다 */
const hex = (text: string) =>
  `<${[...text].map((ch) => {
    const code = ch.codePointAt(0) ?? 63;
    return (code > 0xffff ? 63 : code).toString(16).padStart(4, "0").toUpperCase();
  }).join("")}>`;

/** 대략의 글자 폭(1/1000 em): 한글 등 전각 1000, ASCII 500 */
const widthOf = (text: string, size: number) => [...text].reduce((sum, ch) => sum + ((ch.codePointAt(0) ?? 0) < 128 ? 500 : 1000), 0) * (size / 1000);
const clip = (text: string, size: number, max: number) => {
  if (widthOf(text, size) <= max) return text;
  let out = "";
  for (const ch of text) {
    if (widthOf(`${out}${ch}…`, size) > max) break;
    out += ch;
  }
  return `${out}…`;
};

class Pages {
  pages: string[][] = [[]];
  y = PAGE_H - MARGIN;

  private get ops() {
    return this.pages[this.pages.length - 1];
  }

  ensure(height: number) {
    if (this.y - height < MARGIN + 20) {
      this.pages.push([]);
      this.y = PAGE_H - MARGIN;
    }
  }

  text(x: number, y: number, size: number, text: string, gray = 0) {
    this.ops.push(`${gray} g BT /F1 ${size} Tf ${x} ${y} Td ${hex(text)} Tj ET`);
  }

  line(x1: number, y1: number, x2: number, y2: number, gray = 0.75) {
    this.ops.push(`${gray} G 0.5 w ${x1} ${y1} m ${x2} ${y2} l S`);
  }

  rect(x: number, y: number, w: number, h: number, gray: number) {
    this.ops.push(`${gray} g ${x} ${y} ${w} ${h} re f`);
  }

  paragraph(text: string, size = 10, gray = 0) {
    const max = PAGE_W - MARGIN * 2;
    let lineText = "";
    const lines: string[] = [];
    for (const ch of text) {
      if (widthOf(lineText + ch, size) > max) {
        lines.push(lineText);
        lineText = "";
      }
      lineText += ch;
    }
    if (lineText) lines.push(lineText);
    for (const l of lines) {
      this.ensure(size + 6);
      this.text(MARGIN, this.y - size, size, l, gray);
      this.y -= size + 6;
    }
  }

  heading(text: string) {
    this.ensure(48);
    this.y -= 14;
    this.text(MARGIN, this.y - 13, 13, text);
    this.y -= 20;
    this.line(MARGIN, this.y, PAGE_W - MARGIN, this.y, 0.4);
    this.y -= 8;
  }

  /** widths는 비율. 머리줄은 회색 띠 */
  table(headers: string[], widths: number[], rows: string[][]) {
    const total = widths.reduce((a, b) => a + b, 0);
    const cols = widths.map((w) => (w / total) * (PAGE_W - MARGIN * 2));
    const xs = cols.map((_, i) => MARGIN + cols.slice(0, i).reduce((a, b) => a + b, 0));
    const rowH = 18;
    const header = () => {
      this.ensure(rowH * 2);
      this.rect(MARGIN, this.y - rowH, PAGE_W - MARGIN * 2, rowH, 0.93);
      headers.forEach((h, i) => this.text(xs[i] + 4, this.y - 12.5, 8.5, clip(h, 8.5, cols[i] - 8), 0.25));
      this.y -= rowH;
    };
    header();
    rows.forEach((row) => {
      if (this.y - rowH < MARGIN + 20) {
        this.ensure(PAGE_H);
        header();
      }
      row.forEach((cell, i) => this.text(xs[i] + 4, this.y - 12.5, 9, clip(cell, 9, cols[i] - 8)));
      this.y -= rowH;
      this.line(MARGIN, this.y, PAGE_W - MARGIN, this.y);
    });
  }
}

const font = [
  "<</Type/Font/Subtype/Type0/BaseFont/HYSMyeongJo-Medium/Encoding/UniKS-UCS2-H/DescendantFonts[6 0 R]>>",
  "<</Type/Font/Subtype/CIDFontType0/BaseFont/HYSMyeongJo-Medium/CIDSystemInfo<</Registry(Adobe)/Ordering(Korea1)/Supplement 1>>/FontDescriptor 7 0 R/DW 1000/W[1 95 500]>>",
  "<</Type/FontDescriptor/FontName/HYSMyeongJo-Medium/Flags 6/FontBBox[0 -148 1001 880]/ItalicAngle 0/Ascent 880/Descent -120/CapHeight 880/StemV 93>>",
];

/** 문서 객체를 이어 붙이고 xref를 바이트 위치로 채운다(파일 전체가 ASCII) */
const assemble = (pageStreams: string[]) => {
  // 고정 번호: 1 Catalog, 2 Pages, 3 Info, 4 빈 사전(번호를 비우지 않으려고 둔다), 5 Type0, 6 CIDFont, 7 Descriptor, 8부터 쪽·내용
  const objects = new Map<number, string>();
  const kids = pageStreams.map((_, i) => 8 + i * 2);
  objects.set(1, "<</Type/Catalog/Pages 2 0 R>>");
  objects.set(2, `<</Type/Pages/Kids[${kids.map((k) => `${k} 0 R`).join(" ")}]/Count ${kids.length}>>`);
  objects.set(3, "<</Producer(CoreviaAI demo)>>");
  objects.set(4, "<<>>");
  objects.set(5, font[0]);
  objects.set(6, font[1]);
  objects.set(7, font[2]);
  pageStreams.forEach((stream, i) => {
    const pageId = 8 + i * 2;
    objects.set(pageId, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE_W} ${PAGE_H}]/Contents ${pageId + 1} 0 R/Resources<</Font<</F1 5 0 R>>>>>>`);
    objects.set(pageId + 1, `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`);
  });
  const count = 8 + pageStreams.length * 2;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < count; id += 1) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id += 1) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
};

export const buildRiskReportPdf = function (c: RiskReportContent): string {
  const p = new Pages();
  p.text(MARGIN, p.y - 22, 22, REPORT_TEXT.title);
  p.y -= 34;
  p.text(MARGIN, p.y - 13, 13, c.projectName, 0.2);
  p.y -= 22;
  p.text(MARGIN, p.y - 9, 9, fillReport(REPORT_TEXT.meta, { date: c.baseDate, id: c.snapshotId, rule: c.ruleVersion }), 0.4);
  p.y -= 18;
  p.paragraph(REPORT_TEXT.demoNote, 8.5, 0.45);

  p.heading(REPORT_TEXT.summary);
  c.summary.forEach(([label, value]) => {
    p.ensure(18);
    p.text(MARGIN, p.y - 10, 10, label, 0.35);
    p.text(MARGIN + 150, p.y - 10, 10, value);
    p.y -= 18;
  });

  const section = <T,>(title: string, rows: T[], headers: string[], widths: number[], cells: (row: T) => string[]) => {
    p.heading(title);
    if (rows.length === 0) return p.paragraph(REPORT_TEXT.none, 10, 0.45);
    p.table(headers, widths, rows.slice(0, ROWS_PER_TABLE).map(cells));
    if (rows.length > ROWS_PER_TABLE) p.y -= 4;
    if (rows.length > ROWS_PER_TABLE) p.paragraph(fillReport(REPORT_TEXT.more, { count: rows.length - ROWS_PER_TABLE }), 8.5, 0.45);
  };
  section(REPORT_TEXT.delays, c.delays, [REPORT_TEXT.colTask, REPORT_TEXT.colJudgment, REPORT_TEXT.colProgress, REPORT_TEXT.colExpectedEnd, REPORT_TEXT.colDelay], [5, 2, 2.4, 2, 1.6], (r) => [r.name, r.judgment, r.progress, r.expectedEnd, r.delay]);
  section(REPORT_TEXT.persons, c.persons, [REPORT_TEXT.colPerson, REPORT_TEXT.colRequired, REPORT_TEXT.colAvailable, REPORT_TEXT.colLoad, REPORT_TEXT.colJudgment], [3, 2, 2, 1.6, 2], (r) => [r.name, r.required, r.available, r.load, r.judgment]);
  section(REPORT_TEXT.impacts, c.impacts, [REPORT_TEXT.colTask, REPORT_TEXT.colScope, REPORT_TEXT.colSuccessors, REPORT_TEXT.colMilestones], [5, 2.4, 1.6, 1.6], (r) => [r.name, r.scope, r.successors, r.milestones]);

  p.heading(REPORT_TEXT.actions);
  if (c.actions.length === 0) p.paragraph(REPORT_TEXT.none, 10, 0.45);
  c.actions.forEach((a, i) => {
    p.paragraph(`${i + 1}. ${a}`, 10);
    p.y -= 4;
  });

  const total = p.pages.length;
  const streams = p.pages.map((ops, i) => [...ops, `0.5 g BT /F1 8 Tf ${PAGE_W / 2 - 12} ${MARGIN / 2} Td ${hex(fillReport(REPORT_TEXT.page, { page: i + 1, total }))} Tj ET`].join("\n"));
  return assemble(streams);
};
