import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, toSafeHref, type MarkdownInline } from "@/features/mywork/utils/markdownRules";

/** 노드 트리에 실행 가능한 요소(a 외 링크, img, script)가 남지 않는지 확인하려고 모든 노드를 펼친다 */
const flatten = (nodes: MarkdownInline[]): MarkdownInline[] =>
  nodes.flatMap((node) => ("children" in node ? [node, ...flatten(node.children)] : [node]));
const linksOf = (source: string) =>
  parseMarkdown(source).flatMap((block) => {
    if (block.kind === "list") return block.items.flatMap((item) => flatten(item));
    if (block.kind === "table") return [block.header, ...block.rows].flatMap((row) => row.flatMap(flatten));
    return "children" in block ? flatten(block.children) : [];
  }).filter((node) => node.kind === "link");

describe("toSafeHref: 링크 주소 허용 규칙", () => {
  it.each([
    ["https://example.com/a?b=1", "https://example.com/a?b=1"],
    ["http://example.com", "http://example.com/"],
    ["HTTPS://EXAMPLE.com/Path", "https://example.com/Path"],
  ])("http(s) 절대 주소 %s 는 허용한다", (raw, href) => {
    expect(toSafeHref(raw)).toBe(href);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "javascript://%0Aalert(1)",
    "vbscript:msgbox(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "//evil.example.com",
    "/relative/path",
    "example.com",
    "https://",
    "",
    "https://exa mple.com",
    "https://example.com/\u0000x",
    "java\tscript:alert(1)",
    "&#106;avascript:alert(1)",
  ])("%j 는 허용하지 않는다(null)", (raw) => {
    expect(toSafeHref(raw)).toBeNull();
  });
});

describe("parseInline: 인라인 문법과 XSS 입력", () => {
  it("평문과 굵게·기울임·인라인 코드를 나눈다", () => {
    expect(parseInline("a **b** *c* `d`")).toEqual([
      { kind: "text", value: "a " },
      { kind: "strong", children: [{ kind: "text", value: "b" }] },
      { kind: "text", value: " " },
      { kind: "em", children: [{ kind: "text", value: "c" }] },
      { kind: "text", value: " " },
      { kind: "code", value: "d" },
    ]);
  });

  it("<script>과 <img onerror>는 실행 요소가 아니라 글자 그대로의 텍스트다", () => {
    const nodes = parseInline('<script>alert(1)</script><img src=x onerror="alert(1)">');
    expect(nodes).toEqual([{ kind: "text", value: '<script>alert(1)</script><img src=x onerror="alert(1)">' }]);
  });

  it("javascript: 링크는 링크가 되지 않고 문자열로 남는다", () => {
    const nodes = parseInline("[클릭](javascript:alert(1))");
    expect(nodes.some((node) => node.kind === "link")).toBe(false);
    expect(nodes.map((node) => (node.kind === "text" ? node.value : "")).join("")).toBe("[클릭](javascript:alert(1))");
  });

  it("https 링크는 정규화된 href와 텍스트를 가진다", () => {
    expect(parseInline("[문서](https://example.com/doc)")).toEqual([
      { kind: "link", href: "https://example.com/doc", children: [{ kind: "text", value: "문서" }] },
    ]);
  });

  it("링크 안의 링크·강조는 다시 만들지 않는다(중첩 a 태그 방지)", () => {
    const [link] = parseInline("[**a** [b](https://x.example)](https://ok.example)");
    expect(link.kind).toBe("link");
    expect(flatten((link as { children: MarkdownInline[] }).children).some((node) => node.kind === "link" || node.kind === "strong")).toBe(false);
  });

  it("닫히지 않은 구분자와 빈 구분자는 글자 그대로 둔다", () => {
    expect(parseInline("**열림")).toEqual([{ kind: "text", value: "**열림" }]);
    expect(parseInline("`열림")).toEqual([{ kind: "text", value: "`열림" }]);
    expect(parseInline("[라벨 없음](")).toEqual([{ kind: "text", value: "[라벨 없음](" }]);
    expect(parseInline("``")).toEqual([{ kind: "text", value: "``" }]);
    expect(parseInline("****")).toEqual([{ kind: "text", value: "****" }]);
    expect(parseInline("")).toEqual([]);
  });

  it("비교 기호·숫자 엔티티·Markdown 이스케이프를 텍스트에서 한 번만 복원한다", () => {
    expect(parseInline("D11 &gt; 0 / D05 &lt; 0 / D01\\~D11 / &#x3E; / &#60;")).toEqual([
      { kind: "text", value: "D11 > 0 / D05 < 0 / D01~D11 / > / <" },
    ]);
    expect(parseInline("&amp;gt; &lt;script&gt;alert(1)&lt;/script&gt;")).toEqual([
      { kind: "text", value: "&gt; <script>alert(1)</script>" },
    ]);
    expect(parseInline("`&gt; D01\\~D11`")).toEqual([{ kind: "code", value: "&gt; D01\\~D11" }]);
  });

  it("표의 판정 기준과 제목에 저장된 엔티티 및 이스케이프를 복원한다", () => {
    expect(parseMarkdown("## D01\\~D11\n| 기준 |\n| --- |\n| D11 &gt; 0 |")).toEqual([
      { kind: "heading", level: 2, children: [{ kind: "text", value: "D01~D11" }] },
      { kind: "table", header: [[{ kind: "text", value: "기준" }]], alignment: [undefined], rows: [[[{ kind: "text", value: "D11 > 0" }]]] },
    ]);
    expect(linksOf("[위험](&#106;avascript:alert(1))")).toEqual([]);
  });

  it("공백으로 시작하는 * 는 기울임이 되지 않는다", () => {
    expect(parseInline("곱셈 2 * 3 * 4")).toEqual([{ kind: "text", value: "곱셈 2 * 3 * 4" }]);
  });
});

describe("parseMarkdown: 블록 문법", () => {
  it("정렬·빈 셀·이스케이프된 파이프가 있는 표를 읽고 다음 블록을 보존한다", () => {
    const input = [
      "| 요청 URL | 메서드 | 설명 |",
      "| :--- | :---: | ---: |",
      "| `/검색` | **GET** | A \\| B |",
      "| /책 | |",
      "## 다음 | 제목",
    ].join("\n");
    expect(parseMarkdown(input)).toEqual([
      {
        kind: "table",
        header: [[{ kind: "text", value: "요청 URL" }], [{ kind: "text", value: "메서드" }], [{ kind: "text", value: "설명" }]],
        alignment: ["left", "center", "right"],
        rows: [
          [[{ kind: "code", value: "/검색" }], [{ kind: "strong", children: [{ kind: "text", value: "GET" }] }], [{ kind: "text", value: "A | B" }]],
          [[{ kind: "text", value: "/책" }], []],
        ],
      },
      { kind: "heading", level: 2, children: [{ kind: "text", value: "다음 | 제목" }] },
    ]);
  });

  it("열 수가 다른 구분선은 일반 문단으로 남고, 표 셀의 링크도 기존 허용 규칙을 따른다", () => {
    expect(parseMarkdown("머리 | 설명\n| --- |")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", value: "머리 | 설명\n| --- |" }] },
    ]);
    const source = "문서 | 안전한 링크\n--- | ---\n[차단](javascript:alert(1)) | [안내](https://example.com)";
    expect(linksOf(source)).toEqual([{ kind: "link", href: "https://example.com/", children: [{ kind: "text", value: "안내" }] }]);
  });

  it("제목은 '# ' 뒤 공백이 있을 때만 1~3단계로 본다", () => {
    expect(parseMarkdown("# 하나\n## 둘\n### 셋\n#### 넷")).toEqual([
      { kind: "heading", level: 1, children: [{ kind: "text", value: "하나" }] },
      { kind: "heading", level: 2, children: [{ kind: "text", value: "둘" }] },
      { kind: "heading", level: 3, children: [{ kind: "text", value: "셋" }] },
      { kind: "paragraph", children: [{ kind: "text", value: "#### 넷" }] },
    ]);
    expect(parseMarkdown("#제목")).toEqual([{ kind: "paragraph", children: [{ kind: "text", value: "#제목" }] }]);
    expect(parseMarkdown("# ")).toEqual([{ kind: "paragraph", children: [{ kind: "text", value: "# " }] }]);
  });

  it("비순서·순서 목록을 나누고, 종류가 바뀌면 새 목록이 된다", () => {
    expect(parseMarkdown("- 가\n* 나\n1. 다\n2. 라")).toEqual([
      { kind: "list", ordered: false, items: [[{ kind: "text", value: "가" }], [{ kind: "text", value: "나" }]] },
      { kind: "list", ordered: true, items: [[{ kind: "text", value: "다" }], [{ kind: "text", value: "라" }]] },
    ]);
  });

  it("코드 블록 안의 Markdown과 HTML은 해석하지 않는다", () => {
    expect(parseMarkdown("```\n**x** <img src=x onerror=alert(1)>\n```")).toEqual([
      { kind: "code", value: "**x** <img src=x onerror=alert(1)>" },
    ]);
  });

  it("닫히지 않은 코드 블록은 문서 끝까지 코드로 본다", () => {
    expect(parseMarkdown("앞\n```\n뒤")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", value: "앞" }] },
      { kind: "code", value: "뒤" },
    ]);
  });

  it("빈 줄은 문단을 나누고, CRLF도 같은 문단 경계로 본다", () => {
    expect(parseMarkdown("가\n나\n\n다\r\n\r\n라")).toEqual([
      { kind: "paragraph", children: [{ kind: "text", value: "가\n나" }] },
      { kind: "paragraph", children: [{ kind: "text", value: "다" }] },
      { kind: "paragraph", children: [{ kind: "text", value: "라" }] },
    ]);
  });

  it("빈 입력과 공백만 있는 입력은 블록이 없다", () => {
    expect(parseMarkdown("")).toEqual([]);
    expect(parseMarkdown("  \n\t\n")).toEqual([]);
  });

  it("블록 안의 XSS 입력도 링크를 만들지 않는다", () => {
    const source = [
      "# <script>alert(1)</script>",
      "- [x](javascript:alert(1))",
      "- [y](data:text/html,<img src=x onerror=alert(1)>)",
      "[z](javascript:alert(2))",
    ].join("\n");
    expect(linksOf(source)).toEqual([]);
  });

  it("이미지 문법은 실제 img를 만들지 않고, 뒤따르는 https 링크로만 남는다", () => {
    const source = "![그림](https://example.com/a.png)\n[문서](https://example.com/doc)";
    expect(parseMarkdown(source)).toEqual([
      {
        kind: "paragraph",
        children: [
          { kind: "text", value: "!" },
          { kind: "link", href: "https://example.com/a.png", children: [{ kind: "text", value: "그림" }] },
          { kind: "text", value: "\n" },
          { kind: "link", href: "https://example.com/doc", children: [{ kind: "text", value: "문서" }] },
        ],
      },
    ]);
  });

  it("입력 길이의 상한(10,000자) 근처 긴 입력도 같은 방식으로 끝난다", () => {
    const line = "**굵게** `코드` [링크](https://example.com) ";
    const source = line.repeat(Math.ceil(10000 / line.length));
    const blocks = parseMarkdown(source.slice(0, 10000));
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe("paragraph");
  });
});
