/**
 * 업무 노트 Markdown 미리보기 파서(FR-PSN-03).
 * 입력 문자열을 노드 트리로만 바꾸고 HTML 문자열은 만들지 않는다. 화면은 React가 이 노드를 텍스트로 그린다.
 * 지원 문법: 제목(#~###), 문단, 목록(-, *, 1.), 코드 블록(```), 표, 인라인 코드, **굵게**, *기울임*, [텍스트](http(s) 링크).
 * HTML 태그, 이미지, 인용 등은 글자 그대로 보여 준다. 그래서 onerror·script 같은 입력도 실행되지 않는다.
 * 링크는 URL 파서로 정규화한 뒤 http:·https:만 허용하고, 그 밖의 scheme(javascript:, data: 등)은 링크가 되지 않는다.
 * 모든 scan은 입력을 한 번씩 훑는 선형 구조다. 입력 길이 상한은 호출 측(WORKLOG_MAX)이 정한다.
 */

export type MarkdownInline =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "strong"; children: MarkdownInline[] }
  | { kind: "em"; children: MarkdownInline[] }
  | { kind: "link"; href: string; children: MarkdownInline[] };

export type MarkdownBlock =
  | { kind: "heading"; level: 1 | 2 | 3; children: MarkdownInline[] }
  | { kind: "paragraph"; children: MarkdownInline[] }
  | { kind: "code"; value: string }
  | { kind: "list"; ordered: boolean; items: MarkdownInline[][] }
  | { kind: "table"; header: MarkdownInline[][]; rows: MarkdownInline[][][]; alignment: TableAlignment[] };

type TableAlignment = "left" | "center" | "right" | undefined;

const HEADING = /^(#{1,3}) (.+)$/;
const UNORDERED_ITEM = /^[-*] (.*)$/;
const ORDERED_ITEM = /^\d{1,3}\. (.*)$/;
const FENCE = "```";
const TABLE_SEPARATOR = /^:?-+:?$/;
const SAFE_PROTOCOLS = new Set(["http:", "https:"]);
const hasWhitespaceOrControl = (raw: string) => {
  for (const ch of raw) {
    if (ch.charCodeAt(0) <= 0x1f || ch.charCodeAt(0) === 0x7f || /\s/.test(ch)) return true;
  }
  return false;
};

/**
 * 링크 주소가 안전한 http(s) 절대 주소면 정규화된 href를, 아니면 null을 돌려준다.
 * 공백·제어 문자가 섞인 주소는 URL 파서가 조용히 고쳐 버리므로 아예 받지 않는다.
 */
export function toSafeHref(raw: string): string | null {
  if (hasWhitespaceOrControl(raw)) return null;
  try {
    const url = new URL(raw);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * 한 줄 안의 인라인 문법을 나눈다.
 * nested=true(굵게·기울임·링크 안쪽)에서는 링크와 강조를 다시 만들지 않는다. 중첩 깊이를 1로 고정해 링크 안의 링크(잘못된 중첩 a 태그)와 깊은 재귀를 막는다.
 */
export function parseInline(text: string, nested = false): MarkdownInline[] {
  const nodes: MarkdownInline[] = [];
  let buffer = "";
  const flushText = () => {
    if (buffer) nodes.push({ kind: "text", value: buffer });
    buffer = "";
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        flushText();
        nodes.push({ kind: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Markdown escapes are text, not a second pass of Markdown or HTML parsing.
    if (ch === "\\" && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if ((next >= 33 && next <= 47) || (next >= 58 && next <= 64) || (next >= 91 && next <= 96) || (next >= 123 && next <= 126)) {
        buffer += text[i + 1];
        i += 2;
        continue;
      }
    }

    // Decode one entity at a time only in text. React still renders it as text;
    // code spans, code blocks and link URLs are intentionally not decoded.
    if (ch === "&") {
      const entity = /^&(lt|gt|amp|quot|apos|#(?:[0-9]{1,7}|[xX][0-9a-fA-F]{1,6}));/.exec(text.slice(i, i + 12));
      if (entity) {
        const key = entity[1];
        const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
        const point = key[0] === "#" ? (key[1].toLowerCase() === "x" ? Number.parseInt(key.slice(2), 16) : Number.parseInt(key.slice(1), 10)) : NaN;
        const valid = Number.isInteger(point) && point >= 32 && point <= 0x10ffff && !(point >= 0x7f && point <= 0x9f) && !(point >= 0xd800 && point <= 0xdfff);
        const decoded = named[key] ?? (valid ? String.fromCodePoint(point) : undefined);
        if (decoded !== undefined) {
          buffer += decoded;
          i += entity[0].length;
          continue;
        }
      }
    }

    if (!nested && ch === "[") {
      const link = readLink(text, i);
      if (link) {
        flushText();
        nodes.push(link.node);
        i = link.next;
        continue;
      }
    }

    if (!nested && text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) {
        flushText();
        nodes.push({ kind: "strong", children: parseInline(text.slice(i + 2, end), true) });
        i = end + 2;
        continue;
      }
    }

    if (!nested && ch === "*" && text[i + 1] !== " ") {
      const end = text.indexOf("*", i + 1);
      if (end > i + 1) {
        flushText();
        nodes.push({ kind: "em", children: parseInline(text.slice(i + 1, end), true) });
        i = end + 1;
        continue;
      }
    }

    buffer += ch;
    i += 1;
  }
  flushText();
  return nodes;
}

function readLink(text: string, start: number): { node: MarkdownInline; next: number } | null {
  const labelEnd = text.indexOf("]", start + 1);
  if (labelEnd === -1 || text[labelEnd + 1] !== "(") return null;
  const urlEnd = text.indexOf(")", labelEnd + 2);
  if (urlEnd === -1) return null;

  const label = text.slice(start + 1, labelEnd);
  const href = toSafeHref(text.slice(labelEnd + 2, urlEnd));
  if (!label.trim() || href === null) return null;

  return { node: { kind: "link", href, children: parseInline(label, true) }, next: urlEnd + 1 };
}

/** 각 행의 바깥쪽 파이프는 선택이고, 역슬래시로 이스케이프한 파이프는 셀 안에 남긴다. */
function tableCells(line: string | undefined): string[] | null {
  if (!line?.includes("|")) return null;
  const row = line.trim();
  const cells: string[] = [];
  let start = 0;
  let cell = "";
  let escaped = false;
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === "|") {
      if (escaped) {
        cell += row.slice(start, i - 1) + "|";
      } else {
        cells.push((cell + row.slice(start, i)).trim());
        cell = "";
      }
      start = i + 1;
    }
    escaped = ch === "\\" && !escaped;
  }
  if (cells.length === 0) return null;
  const last = (cell + row.slice(start)).trim();
  if (!row.endsWith("|") || last) cells.push(last);
  if (row.startsWith("|")) cells.shift();
  return cells.length ? cells : null;
}

function tableAlignment(cell: string): TableAlignment {
  if (cell.endsWith(":")) return cell.startsWith(":") ? "center" : "right";
  return cell.startsWith(":") ? "left" : undefined;
}

function tableBodyCells(line: string | undefined): string[] | null {
  if (!line || line.startsWith(FENCE) || HEADING.test(line) || UNORDERED_ITEM.test(line) || ORDERED_ITEM.test(line)) return null;
  return tableCells(line);
}

/** 문서 전체를 블록 노드 목록으로 나눈다. 닫히지 않은 코드 블록은 문서 끝까지를 코드로 본다. */
export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ kind: "paragraph", children: parseInline(paragraph.join("\n")) });
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    blocks.push({ kind: "list", ordered: list.ordered, items: list.items.map((item) => parseInline(item)) });
    list = null;
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
  };
  const addListItem = (ordered: boolean, item: string) => {
    flushParagraph();
    if (list && list.ordered !== ordered) flushList();
    if (!list) list = { ordered, items: [] };
    list.items.push(item);
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (line.startsWith(FENCE)) {
      flushAll();
      const code: string[] = [];
      for (i += 1; i < lines.length && !lines[i].startsWith(FENCE); i += 1) code.push(lines[i]);
      blocks.push({ kind: "code", value: code.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushAll();
      blocks.push({ kind: "heading", level: heading[1].length as 1 | 2 | 3, children: parseInline(heading[2]) });
      continue;
    }

    const unordered = UNORDERED_ITEM.exec(line);
    if (unordered) {
      addListItem(false, unordered[1]);
      continue;
    }

    const ordered = ORDERED_ITEM.exec(line);
    if (ordered) {
      addListItem(true, ordered[1]);
      continue;
    }

    if (line.trim() === "") {
      flushAll();
      continue;
    }

    const header = tableCells(line);
    const separator = header && tableCells(lines[i + 1]);
    if (header && separator?.length === header.length && separator.every((cell) => TABLE_SEPARATOR.test(cell))) {
      const rows: MarkdownInline[][][] = [];
      i += 1;
      for (let cells = tableBodyCells(lines[i + 1]); cells; cells = tableBodyCells(lines[i + 1])) {
        rows.push(cells.slice(0, header.length).map((cell) => parseInline(cell)));
        i += 1;
      }
      flushAll();
      blocks.push({ kind: "table", header: header.map((cell) => parseInline(cell)), alignment: separator.map(tableAlignment), rows });
      continue;
    }

    flushList();
    paragraph.push(line);
  }
  flushAll();
  return blocks;
}
