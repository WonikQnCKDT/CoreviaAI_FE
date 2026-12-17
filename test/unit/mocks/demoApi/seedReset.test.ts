import { describe, expect, it } from "vitest";
import { DEMO_AUTH_STORAGE_KEY } from "@/mocks/demoApi/auth";
import { DEMO_SEED_DATE_STORAGE_KEY, resetDemoStorageIfSeedChanged } from "@/mocks/demoApi/seedReset";

/** Storage처럼 length·key()를 주는 작은 저장소 */
const memory = (entries: Record<string, string> = {}) => {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
};

describe("데모 기준일이 바뀌면 예전 데모 저장 데이터를 지운다", () => {
  it("기준일 기록이 없으면(예전 버전) 데모 데이터만 지우고 로그인·다른 앱 값은 남긴 뒤 기준일을 적는다", () => {
    const storage = memory({
      "coreviaai-demo-state-v3": "{}",
      "coreviaai-demo-api-work-v2": "{}",
      "coreviaai-demo-ids-v1": "{}",
      [DEMO_AUTH_STORAGE_KEY]: "{\"session\":1}",
      "coreviaai-login-notice-shown-v1": "1",
      other: "x",
    });
    expect(resetDemoStorageIfSeedChanged(storage, "2026-12-17")).toBe(3);
    expect([...storage.map.keys()].sort()).toEqual([DEMO_AUTH_STORAGE_KEY, DEMO_SEED_DATE_STORAGE_KEY, "coreviaai-login-notice-shown-v1", "other"].sort());
    expect(storage.getItem(DEMO_SEED_DATE_STORAGE_KEY)).toBe("2026-12-17");
  });

  it("기준일이 같으면 아무것도 지우지 않는다(사용자가 바꾼 데모 데이터 유지)", () => {
    const storage = memory({ [DEMO_SEED_DATE_STORAGE_KEY]: "2026-12-17", "coreviaai-demo-state-v3": "{\"edited\":true}" });
    expect(resetDemoStorageIfSeedChanged(storage, "2026-12-17")).toBe(0);
    expect(storage.getItem("coreviaai-demo-state-v3")).toBe("{\"edited\":true}");
  });

  it("기준일이 다르면 다시 지우고, 저장된 데모 데이터가 없어도 기준일만 적는다", () => {
    const changed = memory({ [DEMO_SEED_DATE_STORAGE_KEY]: "2026-11-08", "coreviaai-demo-notes-v3": "[]" });
    expect(resetDemoStorageIfSeedChanged(changed, "2026-12-17")).toBe(1);
    expect(changed.getItem("coreviaai-demo-notes-v3")).toBeNull();
    const empty = memory();
    expect(resetDemoStorageIfSeedChanged(empty, "2026-12-17")).toBe(0);
    expect(empty.getItem(DEMO_SEED_DATE_STORAGE_KEY)).toBe("2026-12-17");
  });

  it("저장소를 쓸 수 없으면 오류를 내지 않고 0을 준다", () => {
    const broken = { ...memory(), getItem: () => { throw new Error("blocked"); } };
    expect(resetDemoStorageIfSeedChanged(broken, "2026-12-17")).toBe(0);
  });
});

describe("시드 표시", () => {
  it("기준일과 판을 함께 적어, 기준일이 같아도 시드를 고치면 다시 지운다", async () => {
    const { DEMO_SEED_ID } = await import("@/mocks/demoApi/seedReset");
    const { TODAY } = await import("@/utils/date");
    expect(DEMO_SEED_ID.startsWith(`${TODAY}#`)).toBe(true);
    const storage = memory({ [DEMO_SEED_DATE_STORAGE_KEY]: TODAY, "coreviaai-demo-state-v3": "{}" });
    expect(resetDemoStorageIfSeedChanged(storage)).toBe(1);
    expect(storage.getItem(DEMO_SEED_DATE_STORAGE_KEY)).toBe(DEMO_SEED_ID);
  });
});
