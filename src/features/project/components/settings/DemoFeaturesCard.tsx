import { FEATURES, type FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import type { Project } from "@/types";

/** 끄고 켤 수 있는 기능(준비 중인 Git 연동은 뺀다) */
const TOGGLEABLE = FEATURES.filter((feature) => !feature.locked);

/** 기능 구성이 없는 예전 데모 프로젝트는 준비 중을 뺀 모든 기능을 켠 것으로 본다(메뉴도 모두 보인다) */
const effectiveFeatures = (project: Pick<Project, "features">): FeatureKey[] => project.features ?? TOGGLEABLE.map((feature) => feature.key);

interface DemoFeaturesCardProps {
  project: Project;
  /** PM만 바꾼다. 그 밖에는 읽기 전용 */
  editable: boolean;
  onChange: (features: FeatureKey[]) => void;
}

/**
 * 데모 프로젝트의 사용 기능 켜기·끄기(FR-PRJ-06·14, Figma '멤버 설정화면' 맨 위 카드).
 * 바꾸면 프로젝트 상단 메뉴에 바로 반영되고, 끈 기능의 데이터는 지우지 않는다.
 */
export default function DemoFeaturesCard({ project, editable, onChange }: DemoFeaturesCardProps) {
  const selected = effectiveFeatures(project);

  const toggle = (key: FeatureKey) => {
    if (!editable) return;
    onChange(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  };

  return (
    <section className="card px-4 py-4" aria-labelledby="demo-features-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="demo-features-title" className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
          <i className="ri-apps-2-line text-primary-500" aria-hidden="true" />
          {DEMO_FEATURES_TEXT.title}
        </h4>
        <p className="text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.hint}</p>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {TOGGLEABLE.map((feature) => {
          const on = selected.includes(feature.key);
          return (
            <label
              key={feature.key}
              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                on ? "border-primary-400 bg-primary-50/60" : "border-background-300 bg-background-50"
              } ${editable ? "cursor-pointer hover:border-primary-300" : "cursor-default"}`}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary-600"
                checked={on}
                disabled={!editable}
                aria-describedby={`demo-feature-${feature.key}-desc`}
                onChange={() => toggle(feature.key)}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <i className={`${feature.icon} text-[13px] ${on ? "text-primary-600" : "text-foreground-500"}`} aria-hidden="true" />
                  <span className="text-[12.5px] font-medium text-foreground-900">{feature.label}</span>
                </span>
                <span id={`demo-feature-${feature.key}-desc`} className="mt-0.5 block text-[10.5px] leading-4 text-foreground-500">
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
