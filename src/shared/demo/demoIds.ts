import { clearDemoFiles } from "@/shared/demo/demoFileStorage";

/**
 * 데모 저장소의 문자열 ID("p1", "t101", "u3")와 API 명세의 숫자 ID를 서로 바꾼다.
 * 데모 모드도 api 화면(숫자 ID)을 쓰므로, 데모 API 응답과 화면 링크(/projects/1 → 데모 프로젝트 p1)가 같은 규칙을 쓴다.
 * - 접두어 + 숫자(최대 7자리)인 시드 ID는 그 숫자 그대로(p1 → 1, u13 → 13). 사용자 번호는 시스템 관리 데모 API와 같다.
 * - 그 밖의 ID(데모에서 새로 만든 uid 형식)는 이 브라우저에 저장한 대응표로 10,000,000번부터 차례로 붙인다.
 * 데모 전용 값이라 api 모드에서는 쓰지 않는다.
 */

export type DemoIdKind =
  | "project"
  | "task"
  | "user"
  | "schedule"
  | "notification"
  | "meeting"
  | "milestone"
  | "actionItem"
  | "knowledgeDoc"
  | "riskResponse"
  | "note"
  | "noteFolder"
  | "noteLink"
  | "comment"
  | "deliverable"
  | "issue"
  | "boardPost";

const PREFIX: Record<DemoIdKind, string> = {
  project: "p",
  task: "t",
  user: "u",
  schedule: "s",
  notification: "n",
  meeting: "mt",
  milestone: "m",
  actionItem: "ma",
  knowledgeDoc: "kd",
  riskResponse: "rs",
  // 노트 시드 ID(nt-project-1 등)는 숫자 형식이 아니어서 대응표 번호를 쓴다
  note: "nt",
  noteFolder: "nf",
  noteLink: "nl",
  comment: "c",
  deliverable: "d",
  issue: "i",
  boardPost: "b",
};

/** 시드 ID(접두어 + 숫자)로 쓰는 범위의 끝. 그 위는 대응표 번호 */
const SIMPLE_MAX = 9_999_999;
const REGISTRY_START = SIMPLE_MAX + 1;
const STORAGE_KEY = "coreviaai-demo-ids-v1";

type Registry = Partial<Record<DemoIdKind, { next: number; byId: Record<string, number> }>>;

let memory: Registry | null = null;

const readRegistry = (): Registry => {
  if (memory) return memory;
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    memory = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Registry) : {};
  } catch {
    memory = {};
  }
  return memory;
};

const writeRegistry = (registry: Registry) => {
  memory = registry;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(registry));
  } catch {
    // 저장하지 못해도 이 화면에서는 메모리의 대응표로 계속 동작한다
  }
};

const simpleNumber = (kind: DemoIdKind, id: string): number | null => {
  const match = new RegExp(`^${PREFIX[kind]}(\\d{1,7})$`).exec(id);
  if (!match) return null;
  const value = Number(match[1]);
  return value >= 1 && value <= SIMPLE_MAX ? value : null;
};

/** 데모 문자열 ID → 숫자 ID(처음 보는 ID면 대응표에 새 번호를 붙인다) */
export const toDemoNumber = function (kind: DemoIdKind, id: string): number {
  const simple = simpleNumber(kind, id);
  if (simple !== null) return simple;
  const registry = readRegistry();
  const table = registry[kind] ?? { next: REGISTRY_START, byId: {} };
  const known = table.byId[id];
  if (typeof known === "number") return known;
  const assigned = table.next;
  writeRegistry({ ...registry, [kind]: { next: assigned + 1, byId: { ...table.byId, [id]: assigned } } });
  return assigned;
};

/** 숫자 ID → 데모 문자열 ID. 대응표에 없는 큰 번호면 null(실제 존재 여부는 호출하는 쪽이 확인한다) */
export const fromDemoNumber = function (kind: DemoIdKind, value: number): string | null {
  if (!Number.isInteger(value) || value < 1) return null;
  if (value <= SIMPLE_MAX) return `${PREFIX[kind]}${value}`;
  const table = readRegistry()[kind];
  if (!table) return null;
  const found = Object.entries(table.byId).find(([, n]) => n === value);
  return found ? found[0] : null;
};

/**
 * 데모 초기화: 대응표와 데모 API 저장값(coreviaai-demo-api-*), 올린 파일 내용(IndexedDB)을 지운다.
 * 데모 저장소를 처음 상태로 되돌릴 때 데모 API 데이터(업무일지·관리 데이터 등)도 함께 처음으로 돌아가게 한다.
 */
export const resetDemoIds = () => {
  memory = null;
  clearDemoFiles();
  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
      (key): key is string => key !== null && (key === STORAGE_KEY || key.startsWith("coreviaai-demo-api-")),
    );
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // 지우지 못해도 데모 저장소 초기화는 계속한다
  }
};
