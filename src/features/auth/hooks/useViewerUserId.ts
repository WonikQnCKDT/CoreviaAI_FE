import { useAuth } from "@/features/auth/authContext";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";

/**
 * API 응답의 사용자 번호와 비교할 내 번호. api 모드는 서버 계정, 데모 모드는 데모 계정(데모 API가 쓰는 번호: u1 → 1).
 * 데모 모드도 api 화면을 쓰므로(2026-11-30 결정) 담당자·PM 판정이 같은 규칙으로 동작한다.
 */
export const useViewerUserId = function (): number | null {
  const { mode, account } = useAuth();
  const { currentUser } = useDemoStore();
  if (mode === "api") return account?.userId ?? null;
  return toDemoNumber("user", currentUser.id);
};
