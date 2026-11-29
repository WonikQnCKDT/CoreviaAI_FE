import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { isSafeLinkUrl } from "@/features/note/utils/noteRules";

/**
 * 노트 편집기 구성. 본문은 Markdown으로 읽고 쓴다(@tiptap/markdown).
 * Markdown으로 저장할 수 없는 서식(글꼴·크기·글자색·형광펜·정렬)과 외부 이미지는 넣지 않는다.
 */

/**
 * 링크는 http·https·mailto만 허용한다. 화면(isAllowedUri)뿐 아니라 Markdown을 읽을 때도
 * 안전하지 않은 주소의 링크는 글자만 남겨, 저장·내보내기 Markdown에 그 주소가 남지 않게 한다.
 */
const SafeLink = Link.extend({
  parseMarkdown: (token, helpers) => {
    const content = helpers.parseInline(token.tokens || []);
    if (typeof token.href !== "string" || !isSafeLinkUrl(token.href)) return content;
    return helpers.applyMark("link", content, { href: token.href, title: token.title || null });
  },
}).configure({
  openOnClick: false,
  autolink: true,
  defaultProtocol: "https",
  isAllowedUri: (url) => isSafeLinkUrl(url),
  HTMLAttributes: { target: "_blank", rel: "noopener noreferrer nofollow" },
});

export const noteExtensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false }),
  SafeLink,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: false } }),
  Markdown,
];
