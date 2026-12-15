import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ASSISTANT_SIDE_BY_SIDE_MIN, ASSISTANT_WIDTH_DEFAULT, AssistantContext, clampAssistantWidth, type AssistantNoteContext } from "@/features/assistant/assistantContext";

const WIDTH_STORAGE_KEY = "corevia-assistant-width";

const viewport = () => (typeof window === "undefined" ? Number.POSITIVE_INFINITY : window.innerWidth);

/** 사용자가 조절한 폭을 기억한다(메뉴 폭과 같은 방식). 저장값이 없거나 망가졌으면 기본 폭 */
const loadWidth = () => {
  try {
    const saved = localStorage.getItem(WIDTH_STORAGE_KEY);
    return clampAssistantWidth(saved === null ? ASSISTANT_WIDTH_DEFAULT : Number(saved), viewport());
  } catch {
    return clampAssistantWidth(ASSISTANT_WIDTH_DEFAULT, viewport());
  }
};

/** AI 도우미의 열림 상태, 패널 폭, 화면 맥락(열린 노트)을 앱 화면 전체에 나눈다 */
export default function AssistantProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [width, setRawWidth] = useState(loadWidth);
  const [note, setNote] = useState<AssistantNoteContext | null>(null);
  const setWidth = useCallback((next: number) => setRawWidth(clampAssistantWidth(next, viewport())), []);

  useEffect(() => {
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(width));
    } catch {
      // 저장하지 못해도 이번 화면에서는 조절한 폭을 쓴다
    }
  }, [width]);

  // 창을 줄이면 본문이 남도록 폭을 다시 맞추고, 패널이 화면을 덮을 만큼 좁아지는 순간 닫아 보던 화면만 남긴다.
  // 이미 좁은 화면(휴대폰)에서는 키보드가 올라올 때도 resize가 오므로, 경계를 넘을 때만 닫는다
  useEffect(() => {
    let last = viewport();
    const onResize = () => {
      const now = viewport();
      setRawWidth((prev) => clampAssistantWidth(prev, now));
      if (last >= ASSISTANT_SIDE_BY_SIDE_MIN && now < ASSISTANT_SIDE_BY_SIDE_MIN) setOpen(false);
      last = now;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const value = useMemo(() => ({ open, setOpen, width, setWidth, note, setNote }), [open, width, setWidth, note]);
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}
