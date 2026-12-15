/**
 * 데모 모드에서 올린 파일의 내용 저장소. localStorage(약 5MB)에는 파일을 넣기 어려워 IndexedDB에 둔다(2026-12-03 결정).
 * 파일 이름 같은 목록 정보는 데모 파일 API가 localStorage에 두고, 여기에는 파일 키 → 내용만 둔다.
 * 키는 프로젝트 파일이 ID 숫자, 개인 파일이 "personal-ID"라 서로 겹치지 않는다.
 */
export type DemoFileKey = number | string;

export interface DemoFileStorage {
  put: (fileId: DemoFileKey, content: Blob) => Promise<void>;
  /** 없으면 null */
  get: (fileId: DemoFileKey) => Promise<Blob | null>;
  remove: (fileId: DemoFileKey) => Promise<void>;
}

const DB_NAME = "coreviaai-demo-files";
const STORE = "contents";

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** 요청 하나를 트랜잭션으로 실행한다. 용량 초과는 커밋 때 나기도 해서 커밋까지 끝나야 성공으로 본다 */
const run = async function <T>(mode: "readonly" | "readwrite", action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

export const browserDemoFileStorage: DemoFileStorage = {
  put: async (fileId, content) => {
    await run("readwrite", (store) => store.put(content, fileId));
  },
  get: async (fileId) => {
    const content = await run<unknown>("readonly", (store) => store.get(fileId));
    return content instanceof Blob ? content : null;
  },
  remove: async (fileId) => {
    await run("readwrite", (store) => store.delete(fileId));
  },
};

/** 데모 초기화 때 올린 파일을 모두 지운다. 지우지 못해도 목록이 초기화되므로 화면에는 보이지 않는다 */
export const clearDemoFiles = function (): void {
  if (typeof indexedDB === "undefined") return;
  run("readwrite", (store) => store.clear()).catch(() => undefined);
};

/** 메모리 저장소(IndexedDB가 없는 테스트 환경) */
export const memoryDemoFileStorage = function (): DemoFileStorage {
  const contents = new Map<DemoFileKey, Blob>();
  return {
    put: async (fileId, content) => {
      contents.set(fileId, content);
    },
    get: async (fileId) => contents.get(fileId) ?? null,
    remove: async (fileId) => {
      contents.delete(fileId);
    },
  };
};
