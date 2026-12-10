import { useEffect, useState, type RefObject } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { TableMap } from "@tiptap/pm/tables";
import { NOTE_TEXT } from "@/features/note/i18n/ko";

interface NoteTableControlsProps {
  editor: Editor | null;
  /** 위치 기준 요소(편집기 영역). 표 위치를 이 요소 기준 좌표로 계산한다 */
  containerRef: RefObject<HTMLDivElement | null>;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const BTN = "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[14px] text-fg hover:bg-surface-strong disabled:cursor-not-allowed disabled:opacity-40";
const EDGE_BTN = "absolute flex cursor-pointer items-center justify-center rounded-md border border-line bg-surface-subtle text-[13px] text-fg-subtle hover:border-line-focus hover:bg-action-soft hover:text-fg-selected";
/** 마우스로 누를 때 편집기의 커서(지금 칸)를 그대로 둔다 */
const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault();

/** 커서가 있는 표의 시작 위치와 지금 칸의 행·열. 표 밖이면 null */
const currentCell = function (editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name !== "table") continue;
    const tableStart = $from.start(depth);
    const map = TableMap.get(node);
    const cellPos = $from.before(depth + 2) - tableStart;
    const rect = map.findCell(cellPos);
    return { tableStart, map, row: rect.top, column: rect.left };
  }
  return null;
};

/** 표의 마지막 행(또는 열)에 있는 칸으로 커서를 옮긴 뒤 그 뒤에 행(열)을 넣는다 */
const addAtEnd = function (editor: Editor, kind: "row" | "column") {
  const cell = currentCell(editor);
  if (!cell) return;
  const { map, tableStart, row, column } = cell;
  const index = kind === "row" ? (map.height - 1) * map.width + column : row * map.width + map.width - 1;
  // 칸 시작 위치 + 1은 칸 안 첫 문단의 시작이다
  const inside = tableStart + map.map[index] + 2;
  const chain = editor.chain().focus().setTextSelection(inside);
  if (kind === "row") chain.addRowAfter().run();
  else chain.addColumnAfter().run();
};

/**
 * 지금 행을 지운다. 머리 행(첫 행)을 지우면 다음 행을 머리 행으로 바꾼다
 * (Markdown 표는 머리 행이 있어야 해서, 그대로 두면 다시 열 때 빈 머리 행이 생긴다).
 */
const deleteRowKeepHeader = function (editor: Editor) {
  const wasHeader = currentCell(editor)?.row === 0 && editor.isActive("tableHeader");
  editor.chain().focus().deleteRow().run();
  if (wasHeader && currentCell(editor)?.row === 0 && !editor.isActive("tableHeader")) editor.chain().focus().toggleHeaderRow().run();
};

/**
 * 표 편집(Notion처럼). 커서가 표 안에 있으면 표 위에 행·열 추가·삭제 도구를,
 * 표 오른쪽·아래 가장자리에 맨 끝에 열·행을 더하는 + 버튼을 보인다.
 * 마지막 남은 행·열은 지우지 않는다(표 자체를 지우려면 표 삭제). 그 밖의 가능 여부는 편집기 판정(can)을 따른다.
 */
export default function NoteTableControls({ editor, containerRef }: NoteTableControlsProps) {
  const [box, setBox] = useState<Box | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) => {
      if (!instance || !instance.isActive("table")) return null;
      const cell = currentCell(instance);
      const can = instance.can();
      return {
        addRowBefore: can.addRowBefore(),
        addRowAfter: can.addRowAfter(),
        addColumnBefore: can.addColumnBefore(),
        addColumnAfter: can.addColumnAfter(),
        deleteRow: (cell?.map.height ?? 0) > 1 && can.deleteRow(),
        deleteColumn: (cell?.map.width ?? 0) > 1 && can.deleteColumn(),
        deleteTable: can.deleteTable(),
      };
    },
  });
  const inTable = state !== null && state !== undefined;

  useEffect(() => {
    if (!editor || !inTable) {
      setBox(null);
      return undefined;
    }
    const measure = () => {
      if (editor.isDestroyed || !editor.isActive("table")) return;
      const found = editor.view.domAtPos(editor.state.selection.from).node;
      const element = found instanceof Element ? found : found.parentElement;
      const table = element?.closest("table");
      const container = containerRef.current?.getBoundingClientRect();
      if (!table || !container) return;
      const rect = table.getBoundingClientRect();
      // 넓은 표는 가로 스크롤 영역(tableWrapper) 안에 있어 보이는 폭까지만 쓴다
      const visible = table.closest(".tableWrapper")?.getBoundingClientRect() ?? rect;
      setBox({ top: rect.top - container.top, left: rect.left - container.left, width: Math.min(rect.width, visible.width), height: rect.height });
    };
    measure();
    editor.on("transaction", measure);
    window.addEventListener("resize", measure);
    return () => {
      editor.off("transaction", measure);
      window.removeEventListener("resize", measure);
    };
  }, [editor, inTable, containerRef]);

  if (!editor || !state || !box) return null;
  const run = (command: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => command(editor.chain().focus()).run();
  const button = (label: string, icon: string, enabled: boolean, onClick: () => void, danger = false) => (
    <button type="button" onMouseDown={keepSelection} onClick={onClick} disabled={!enabled} aria-label={label} title={label} className={`${BTN} ${danger ? "hover:text-danger" : ""}`}>
      <i className={icon} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <div
        role="toolbar"
        aria-label={NOTE_TEXT.tableMenu}
        style={{ top: Math.max(0, box.top - 38), left: box.left }}
        className="absolute z-20 flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-panel"
      >
        {button(NOTE_TEXT.addRowAbove, "ri-insert-row-top", state.addRowBefore, () => run((chain) => chain.addRowBefore()))}
        {button(NOTE_TEXT.addRowBelow, "ri-insert-row-bottom", state.addRowAfter, () => run((chain) => chain.addRowAfter()))}
        {button(NOTE_TEXT.addColumnLeft, "ri-insert-column-left", state.addColumnBefore, () => run((chain) => chain.addColumnBefore()))}
        {button(NOTE_TEXT.addColumnRight, "ri-insert-column-right", state.addColumnAfter, () => run((chain) => chain.addColumnAfter()))}
        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />
        {button(NOTE_TEXT.deleteRow, "ri-delete-row", state.deleteRow, () => deleteRowKeepHeader(editor), true)}
        {button(NOTE_TEXT.deleteColumn, "ri-delete-column", state.deleteColumn, () => run((chain) => chain.deleteColumn()), true)}
        {button(NOTE_TEXT.deleteTable, "ri-delete-bin-line", state.deleteTable, () => run((chain) => chain.deleteTable()), true)}
      </div>
      <button
        type="button"
        onMouseDown={keepSelection}
        onClick={() => addAtEnd(editor, "column")}
        aria-label={NOTE_TEXT.addColumnEnd}
        title={NOTE_TEXT.addColumnEnd}
        style={{ top: box.top, left: box.left + box.width + 4, height: Math.max(24, box.height) }}
        className={`${EDGE_BTN} w-6`}
      >
        <i className="ri-add-line" aria-hidden="true" />
      </button>
      <button
        type="button"
        onMouseDown={keepSelection}
        onClick={() => addAtEnd(editor, "row")}
        aria-label={NOTE_TEXT.addRowEnd}
        title={NOTE_TEXT.addRowEnd}
        style={{ top: box.top + box.height + 4, left: box.left, width: Math.max(24, box.width) }}
        className={`${EDGE_BTN} h-6`}
      >
        <i className="ri-add-line" aria-hidden="true" />
      </button>
    </>
  );
}
