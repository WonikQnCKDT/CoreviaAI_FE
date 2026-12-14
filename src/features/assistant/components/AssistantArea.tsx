import type { ReactNode } from "react";
import { useAssistant } from "@/features/assistant/assistantContext";

/** 넓은 화면(1024px 이상)에서는 AI 패널이 열려 있는 동안 본문 오른쪽을 비워 패널이 화면을 가리지 않게 한다 */
export default function AssistantArea({ children }: { children: ReactNode }) {
  const { open } = useAssistant();
  return <div className={`transition-[padding] duration-200 motion-reduce:transition-none ${open ? "lg:pr-[420px]" : ""}`}>{children}</div>;
}
