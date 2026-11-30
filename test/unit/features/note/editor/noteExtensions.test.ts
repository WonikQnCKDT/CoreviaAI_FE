// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { noteExtensions } from "@/features/note/editor/noteExtensions";

const editors: Editor[] = [];
const open = (markdown: string) => {
  const editor = new Editor({ extensions: noteExtensions, content: markdown, contentType: "markdown" });
  editors.push(editor);
  return editor;
};

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy());
});

describe("노트 편집기 Markdown", () => {
  it("제목·서식·목록·체크리스트·표·인용·코드는 저장했다 다시 읽어도 같다", () => {
    const source = [
      "## 제목",
      "",
      "**굵게** *기울임* <u>밑줄</u> ~~취소~~ `code`",
      "",
      "- 하나",
      "- 둘",
      "",
      "1. 첫째",
      "",
      "- [ ] 할 일",
      "- [x] 완료",
      "",
      "> 인용",
      "",
      "| a | b |",
      "| --- | --- |",
      "| 1 | 2 |",
      "",
      "[링크](https://example.com)",
      "",
      "```",
      "const a = 1;",
      "```",
    ].join("\n");
    const first = open(source);
    const html = first.getHTML();
    ["<h2>", "<strong>", "<em>", "<u>", "<s>", "<code>", 'data-type="taskList"', "<table", "<blockquote>", 'href="https://example.com"'].forEach((part) => expect(html).toContain(part));
    const saved = first.getMarkdown();
    expect(open(saved).getMarkdown()).toBe(saved);
  });

  it("javascript: 같은 주소의 링크는 글자만 남기고 저장 Markdown에서도 빠진다", () => {
    const editor = open("[나쁜](javascript:alert(1)) [데이터](data:text/html,x) [좋은](https://a.com)");
    expect(editor.getHTML()).not.toMatch(/javascript:|data:text/);
    const saved = editor.getMarkdown();
    expect(saved).not.toMatch(/javascript:|data:text/);
    expect(saved).toContain("나쁜");
    expect(saved).toContain("[좋은](https://a.com)");
  });

  it("Markdown 안의 HTML 스크립트·이벤트 속성·이미지는 남지 않는다", () => {
    const editor = open('본문\n\n<img src=x onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">x</a>\n\n![사진](https://tracker.example/p.png)');
    const html = editor.getHTML();
    expect(html).not.toMatch(/<script|onerror|<img|javascript:/i);
    expect(editor.getMarkdown()).not.toMatch(/<script|onerror|javascript:/i);
  });

  it("빈 본문은 빈 문서다", () => {
    expect(open("").isEmpty).toBe(true);
  });
});
