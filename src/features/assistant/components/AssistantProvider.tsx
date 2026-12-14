import { useMemo, useState, type ReactNode } from "react";
import { AssistantContext, type AssistantNoteContext } from "@/features/assistant/assistantContext";

/** AI 도우미의 열림 상태와 화면 맥락(열린 노트)을 앱 화면 전체에 나눈다 */
export default function AssistantProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<AssistantNoteContext | null>(null);
  const value = useMemo(() => ({ open, setOpen, note, setNote }), [open, note]);
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}
