import type { DemoState } from "@/types";

/**
 * 데모 API가 데모 저장소(DemoStore)의 데이터를 읽고 바꾸는 연결 고리.
 * 데모 모드의 api 화면(Server*)이 보내는 요청을 데모 API가 받아, 같은 데모 데이터(사용자·프로젝트·업무·일정·알림)로 답하게 한다.
 * 그래서 데모 내 업무에서 진척률을 기록하면 데모 WBS 등 다른 화면에도 그대로 반영된다.
 * DemoStoreProvider가 연결하고, 화면을 떠나면 끊는다. 연결이 없으면(테스트 등) 데모 API는 해당 요청에 503으로 답한다.
 */
export interface DemoStoreBridge {
  /** 지금 데모 상태 */
  read: () => DemoState;
  /** 상태를 바꾸고 바뀐 상태를 돌려준다(바로 다음 요청에서 읽을 수 있게 즉시 반영) */
  update: (change: (state: DemoState) => DemoState) => DemoState;
}

let current: DemoStoreBridge | null = null;

/** 연결하고, 끊는 함수를 돌려준다(다른 연결로 바뀐 뒤에는 끊지 않는다) */
export const connectDemoStore = function (bridge: DemoStoreBridge): () => void {
  current = bridge;
  return () => {
    if (current === bridge) current = null;
  };
};

export const demoStoreBridge = (): DemoStoreBridge | null => current;
