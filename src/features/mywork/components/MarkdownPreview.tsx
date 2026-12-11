import type { ReactNode } from "react";
import { parseMarkdown, type MarkdownBlock, type MarkdownInline } from "@/features/mywork/utils/markdownRules";

/**
 * 업무 노트 Markdown 미리보기. HTML 문자열이나 dangerouslySetInnerHTML을 쓰지 않고,
 * 파서가 만든 노드를 React 요소로 바꾼다. 문자열은 모두 React 텍스트 노드가 되어 이스케이프된다.
 */
const HEADING_TAG = { 1: "h4", 2: "h5", 3: "h6" } as const;

export default function MarkdownPreview({ source }: { source: string }) {
  return <div className="space-y-2 break-words text-[13px] text-foreground-900">{parseMarkdown(source).map(renderBlock)}</div>;
}

function renderBlock(block: MarkdownBlock, index: number): ReactNode {
  switch (block.kind) {
    case "heading": {
      const Tag = HEADING_TAG[block.level];
      return <Tag key={index} className="pt-1 font-semibold text-foreground-950">{renderInline(block.children)}</Tag>;
    }
    case "paragraph":
      return <p key={index} className="whitespace-pre-wrap leading-relaxed">{renderInline(block.children)}</p>;
    case "code":
      return (
        <pre key={index} className="overflow-x-auto rounded-md bg-background-100 p-2 font-mono text-[12px]">
          <code>{block.value}</code>
        </pre>
      );
    case "list": {
      const items = block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>);
      return block.ordered ? (
        <ol key={index} className="list-decimal space-y-0.5 pl-5">{items}</ol>
      ) : (
        <ul key={index} className="list-disc space-y-0.5 pl-5">{items}</ul>
      );
    }
    case "table":
      return (
        <div key={index} className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left">
            <thead className="bg-surface-subtle">
              <tr>
                {block.header.map((cell, column) => (
                  <th key={column} scope="col" className="border border-line px-3 py-2 font-semibold" style={{ textAlign: block.alignment[column] }}>
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, column) => (
                    <td key={column} className="border border-line px-3 py-2 align-top" style={{ textAlign: block.alignment[column] }}>
                      {renderInline(cell)}
                    </td>
                  ))}
                  {row.length < block.header.length && <td colSpan={block.header.length - row.length} className="border border-line" />}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function renderInline(nodes: MarkdownInline[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.kind) {
      case "text":
        return node.value;
      case "code":
        return <code key={index} className="rounded bg-background-100 px-1 font-mono text-[12px]">{node.value}</code>;
      case "strong":
        return <strong key={index}>{renderInline(node.children)}</strong>;
      case "em":
        return <em key={index}>{renderInline(node.children)}</em>;
      case "link":
        return (
          <a key={index} href={node.href} target="_blank" rel="noopener noreferrer" className="break-all text-primary-700 underline">
            {renderInline(node.children)}
          </a>
        );
    }
  });
}
