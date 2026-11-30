import type { FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { TOGGLEABLE_FEATURES } from "@/features/project/utils/projectFeatures";

export type FeaturesNotice = { tone: "ok" | "error"; text: string } | null;

interface ProjectFeaturesCardProps {
  selected: FeatureKey[];
  /** PM만 바꾼다. 그 밖에는 읽기 전용 */
  editable: boolean;
  /** 저장 중이면 모든 칸을 잠근다 */
  busy?: boolean;
  /** 켤 수 없는 기능과 그 이유. 이미 켠 기능은 끌 수 있다 */
  blocked?: Partial<Record<FeatureKey, string>>;
  notice?: FeaturesNotice;
  onChange: (features: FeatureKey[]) => void;
}

/**
 * 프로젝트 사용 기능 켜기·끄기(FR-PRJ-06·14, Figma '멤버 설정화면' 맨 위 '사용 기능' 카드).
 * 화면만 그린다. 데모 모드는 데모 저장소에, api 모드는 설정 API(ServerFeaturesCard)에 저장하고
 * 바뀐 기능은 프로젝트 상단 메뉴에 바로 반영된다. 끈 기능의 데이터는 지우지 않는다.
 */
export default function ProjectFeaturesCard({ selected, editable, busy = false, blocked = {}, notice = null, onChange }: ProjectFeaturesCardProps) {
  const toggle = (key: FeatureKey) => {
    if (!editable || busy) return;
    onChange(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  };

  return (
    <section className="card px-4 py-4" aria-labelledby="project-features-title" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="project-features-title" className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
          <i className="ri-apps-2-line text-primary-500" aria-hidden="true" />
          {DEMO_FEATURES_TEXT.title}
        </h4>
        <p className="text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.hint}</p>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {TOGGLEABLE_FEATURES.map((feature) => {
          const on = selected.includes(feature.key);
          const reason = blocked[feature.key];
          const locked = !editable || busy || (Boolean(reason) && !on);
          return (
            <label
              key={feature.key}
              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                on ? "border-primary-400 bg-primary-50/60" : "border-background-300 bg-background-50"
              } ${locked ? "cursor-default" : "cursor-pointer hover:border-primary-300"}`}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary-600"
                checked={on}
                disabled={locked}
                aria-describedby={`project-feature-${feature.key}-desc`}
                onChange={() => toggle(feature.key)}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <i className={`${feature.icon} text-[13px] ${on ? "text-primary-600" : "text-foreground-500"}`} aria-hidden="true" />
                  <span className="text-[12.5px] font-medium text-foreground-900">{feature.label}</span>
                </span>
                <span id={`project-feature-${feature.key}-desc`} className="mt-0.5 block text-[10.5px] leading-4 text-foreground-500">
                  {feature.tip}
                  {reason && !on && <span className="mt-0.5 block text-amber-700">{reason}</span>}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-2.5 text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.keepData}</p>
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`mt-2 text-[11.5px] ${notice.tone === "error" ? "text-rose-600" : "text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
    </section>
  );
}
