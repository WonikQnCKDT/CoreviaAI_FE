import type { FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { TOGGLEABLE_FEATURES } from "@/features/project/utils/projectFeatures";

interface ProjectFeaturesCardProps {
  selected: FeatureKey[];
}

/**
 * 생성 때 고른 기능 구성(FR-PRJ-06·14). 생성 후에는 바꾸지 못하므로 칸은 모두 비활성이다.
 * 선택하지 않은 기능은 프로젝트 메뉴에서 빠지고, 서버가 그 API를 막는다.
 */
export default function ProjectFeaturesCard({ selected }: ProjectFeaturesCardProps) {
  return (
    <section className="card px-4 py-4" aria-labelledby="project-features-title">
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
          return (
            <label
              key={feature.key}
              className={`flex cursor-default items-start gap-2.5 rounded-lg border px-3 py-2.5 ${
                on ? "border-primary-400 bg-primary-50/60" : "border-background-300 bg-background-50"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary-600"
                checked={on}
                disabled
                aria-describedby={`project-feature-${feature.key}-desc`}
                readOnly
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <i className={`${feature.icon} text-[13px] ${on ? "text-primary-600" : "text-foreground-500"}`} aria-hidden="true" />
                  <span className="text-[12.5px] font-medium text-foreground-900">{feature.label}</span>
                </span>
                <span id={`project-feature-${feature.key}-desc`} className="mt-0.5 block text-[10.5px] leading-4 text-foreground-500">
                  {feature.tip}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-2.5 text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.keepData}</p>
    </section>
  );
}
