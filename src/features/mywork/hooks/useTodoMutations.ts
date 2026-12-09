import { useRef, useState } from "react";
import { createTodo, deleteTodo, updateTodo, type TodoInput, type TodoItem } from "@/features/mywork/api/todoApi";
import { TODO_TEXT } from "@/features/mywork/i18n/ko";
import { interpretTodoFailure, requestIdFor, type PendingCreate, type TodoAction } from "@/features/mywork/utils/todoRules";
import type { ApiResult } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

export type TodoNotice = { tone: "success" | "error"; text: string } | null;
/** 등록 창은 마감일을 미리 채울 수 있다(캘린더에서 고른 날짜) */
export type TodoDialogTarget = { kind: "create"; dueDate?: string } | { kind: "edit"; item: TodoItem } | null;

/**
 * 개인 할 일 등록·수정·완료·삭제(내 업무·캘린더가 함께 쓴다). 성공하면 reload로 목록을 다시 받는다.
 * 한 번에 요청 하나만 보낸다. 등록은 같은 내용이면 같은 등록 키로 다시 보내 중복 생성을 막는다.
 */
export const useTodoMutations = function (reload: () => void) {
  const [dialog, setDialog] = useState<TodoDialogTarget>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<TodoNotice>(null);
  const busyRef = useRef(false);
  const pendingRef = useRef<PendingCreate | null>(null);

  const run = async function <T>(action: TodoAction, request: () => Promise<ApiResult<T>>, success: string, inDialog: boolean): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setDialogError("");
    const result = await request();
    busyRef.current = false;
    setBusy(false);
    if (result.ok === true) {
      setNotice({ tone: "success", text: success });
      reload();
      return true;
    }
    const view = interpretTodoFailure(action, result.failure);
    if (action === "create" && view.resetRequest) pendingRef.current = null;
    if (view.reload) reload();
    if (inDialog && !view.reload) setDialogError(view.message);
    else {
      setNotice({ tone: "error", text: view.message });
      if (inDialog) setDialog(null);
    }
    return false;
  };

  const submitDialog = async (input: TodoInput) => {
    if (!dialog) return;
    if (dialog.kind === "create") {
      const requestId = requestIdFor(pendingRef.current, input);
      pendingRef.current = { requestId, input };
      const ok = await run("create", () => createTodo({ requestId, input }), formatLabel(TODO_TEXT.created, { name: input.title }), true);
      if (ok) {
        pendingRef.current = null;
        setDialog(null);
      }
      return;
    }
    const { item } = dialog;
    const ok = await run("update", () => updateTodo({ todoId: item.id, input, done: item.done }), formatLabel(TODO_TEXT.updated, { name: input.title }), true);
    if (ok) setDialog(null);
  };

  const toggleDone = (item: TodoItem) => {
    const done = !item.done;
    void run(
      "update",
      () => updateTodo({ todoId: item.id, input: { title: item.title, dueDate: item.dueDate }, done }),
      formatLabel(done ? TODO_TEXT.completed : TODO_TEXT.reopened, { name: item.title }),
      false,
    );
  };

  const remove = (item: TodoItem) => {
    if (!window.confirm(formatLabel(TODO_TEXT.confirmDelete, { name: item.title }))) return;
    void run("delete", () => deleteTodo({ todoId: item.id }), formatLabel(TODO_TEXT.deleted, { name: item.title }), false);
  };

  /**
   * 폼을 닫으면 등록 키를 버린다. 같은 내용을 나중에 새로 추가할 때 이전 요청으로 묶이지 않게 하기 위해서다.
   * 결과를 모르는 등록(네트워크·시간 초과)이 있었으면 목록을 다시 받아 실제로 만들어졌는지 보이게 한다.
   */
  const closeDialog = () => {
    if (pendingRef.current) reload();
    pendingRef.current = null;
    setDialog(null);
  };

  const openCreate = (dueDate?: string) => {
    setDialogError("");
    setDialog({ kind: "create", dueDate });
  };

  const openEdit = (item: TodoItem) => {
    setDialogError("");
    setDialog({ kind: "edit", item });
  };

  return { dialog, dialogError, busy, notice, setNotice, submitDialog, toggleDone, remove, closeDialog, openCreate, openEdit };
};
