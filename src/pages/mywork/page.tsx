import ServerMyWorkPage from "@/features/mywork/components/ServerMyWorkPage";

/**
 * 내 업무(FR-PSN-01~04). 데모·api 모드가 같은 화면(ServerMyWorkPage)을 쓴다(2026-11-30 결정).
 * 데모 모드는 앱 시작 때 설치한 데모 API(src/mocks/demoApi/mywork.ts)가 명세 형식으로 답하고, 데이터는 데모 저장소와 이어진다.
 */
export default function MyWorkPage() {
  return <ServerMyWorkPage />;
}
