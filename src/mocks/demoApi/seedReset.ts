import { TODAY } from "@/utils/date";
import { DEMO_AUTH_STORAGE_KEY } from "@/mocks/demoApi/auth";

/** 저장된 데모 데이터가 어느 시드에서 시작했는지 적어 두는 키 */
export const DEMO_SEED_DATE_STORAGE_KEY = "coreviaai-demo-seed-date";
/**
 * 시드 판(版). 기준일은 그대로인데 시드 날짜를 고쳤을 때 올린다(브라우저 저장본을 다시 지우게 한다).
 * 2: 끝나 가던 p1·p2의 남은 테스트·이행 단계와 종료일을 4주 미룸(2026-12-17)
 * 3: 보고서 참조용 노트 태그(진행보고서·주간보고서)를 시드 노트에 붙임(2026-12-20)
 * 4: 노트 태그를 한 종류만 두도록 시드 노트의 두 번째 태그를 뺌(2026-12-20)
 */
const DEMO_SEED_REVISION = 4;
/** 저장소에 적는 시드 표시: 기준일과 판 */
export const DEMO_SEED_ID = `${TODAY}#${DEMO_SEED_REVISION}`;
const DEMO_PREFIX = "coreviaai-demo-";
/** 기준일이 바뀌어도 남기는 값: 로그인 상태는 날짜와 관계없어 다시 로그인하지 않게 둔다 */
const KEEP = new Set([DEMO_SEED_DATE_STORAGE_KEY, DEMO_AUTH_STORAGE_KEY]);

interface KeyedStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * 데모 시드(기준일·판)가 바뀌면 브라우저에 저장된 예전 데모 데이터를 지운다.
 * 지우지 않으면 예전 기준일의 일정·마감이 새 시드와 섞여 보인다(2026-12-17 기준일 변경).
 * 화면이 저장소를 읽기 전에 한 번 부른다. 저장소 접근이 막혀도 데모 화면은 멈추지 않게 오류를 넘긴다.
 * 반환값은 지운 키 수(지우지 않았으면 0).
 */
export const resetDemoStorageIfSeedChanged = function (storage: KeyedStorage, seedDate: string = DEMO_SEED_ID): number {
  try {
    if (storage.getItem(DEMO_SEED_DATE_STORAGE_KEY) === seedDate) return 0;
    const stale: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null && key.startsWith(DEMO_PREFIX) && !KEEP.has(key)) stale.push(key);
    }
    stale.forEach((key) => storage.removeItem(key));
    storage.setItem(DEMO_SEED_DATE_STORAGE_KEY, seedDate);
    return stale.length;
  } catch {
    // 사생활 보호 모드 등으로 저장소를 쓸 수 없으면 시드를 그대로 쓰므로 지울 것도 없다
    return 0;
  }
};
