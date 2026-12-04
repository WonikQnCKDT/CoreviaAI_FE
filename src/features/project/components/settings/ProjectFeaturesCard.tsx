import type { FeatureKey } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_FEATURES_TEXT } from "@/features/project/i18n/demoCreate";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { TOGGLEABLE_FEATURES, type BlockedFeatures } from "@/features/project/utils/projectFeatures";

export type FeaturesNotice = { tone: "ok" | "error"; text: string } | null;

const BLOCK_TEXT = {
  get unavailable() { return DEMO_FEATURES_TEXT.unavailable; },
  get needsPhases() { return PROJECT_SETTINGS_EDIT_TEXT.featureNeedsPhases; },
};

interface ProjectFeaturesCardProps {
  selected: FeatureKey[];
  editable: boolean;
  /** 저장 중. 칸을 disabled로 바꾸면 키보드 초점이 사라져, 누른 것만 무시한다 */
  busy: boolean;
  /** 켤 수 없는 기능과 이유. 이미 켜져 있으면 끌 수는 있다 */
  blocked: BlockedFeatures;
  notice: FeaturesNotice;
  onToggle: (feature: FeatureKey) => void;
}

/** 프로젝트 사용 기능 켜기·끄기(FR-PRJ-06·14). 끈 기능은 프로젝트 메뉴에서 빠지고 데이터는 남는다. */
export default function ProjectFeaturesCard({ selected, editable, busy, blocked, notice, onToggle }: ProjectFeaturesCardProps) {
  return (
    <section className="card px-4 py-4" aria-labelledby="project-features-title" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="project-features-title" className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
          <i className="ri-apps-2-line text-primary-500" aria-hidden="true" />
          {DEMO_FEATURES_TEXT.title}
        </h4>
        {editable && <p className="text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.hint}</p>}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {TOGGLEABLE_FEATURES.map((feature) => {
          const on = selected.includes(feature.key);
          const reason = blocked[feature.key];
          const needsWbs = feature.key === "kanban" && !on && !selected.includes("wbs");
          const wbsRequired = feature.key === "wbs" && on && selected.includes("kanban");
          const locked = !editable || (reason !== undefined && !on) || needsWbs || wbsRequired;
          return (
            <label
              key={feature.key}
              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                on ? "border-primary-400 bg-primary-50/60" : "border-background-300 bg-background-50"
              } ${locked ? "cursor-default" : busy ? "cursor-wait" : "cursor-pointer hover:border-primary-300"}`}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-primary-600"
                checked={on}
                disabled={locked}
                aria-describedby={`project-feature-${feature.key}-desc`}
                onChange={() => onToggle(feature.key)}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <i className={`${feature.icon} text-[13px] ${on ? "text-primary-600" : "text-foreground-500"}`} aria-hidden="true" />
                  <span className="text-[12.5px] font-medium text-foreground-900">{feature.label}</span>
                </span>
                <span id={`project-feature-${feature.key}-desc`} className="mt-0.5 block text-[10.5px] leading-4 text-foreground-500">
                  {feature.tip}
                  {reason && <span className="mt-0.5 block text-amber-700">{BLOCK_TEXT[reason]}</span>}
                  {needsWbs && <span className="mt-0.5 block text-amber-700">{PROJECT_CREATE_TEXT.featureNeedsWbs}</span>}
                  {wbsRequired && <span className="mt-0.5 block text-amber-700">칸반을 먼저 꺼 주세요.</span>}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {editable && <p className="mt-2.5 text-[11px] text-foreground-500">{DEMO_FEATURES_TEXT.keepData}</p>}
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`mt-2 text-[11.5px] ${notice.tone === "error" ? "text-rose-600" : "text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
    </section>
  );
}
