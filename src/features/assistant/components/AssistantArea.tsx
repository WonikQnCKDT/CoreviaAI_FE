import type { CSSProperties, ReactNode } from "react";
import { useAssistant } from "@/features/assistant/assistantContext";

/** 640px 이상 화면에서는 AI 패널이 열려 있는 동안 본문 오른쪽을 패널 폭만큼 비워 패널이 화면을 가리지 않게 한다 */
export default function AssistantArea({ children }: { children: ReactNode }) {
  const { open, width } = useAssistant();
  return (
    <div className={open ? "sm:pr-[var(--assistant-w)]" : ""} style={{ "--assistant-w": `${width}px` } as CSSProperties}>
      {children}
    </div>
  );
}
