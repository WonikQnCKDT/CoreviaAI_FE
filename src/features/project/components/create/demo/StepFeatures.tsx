import InfoTip from "@/components/ui/InfoTip";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { FEATURES, type FeatureKey, type MethodOption } from "@/features/project/components/create/demo/wizardModel";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface StepFeaturesProps {
  features: FeatureKey[];
  method: MethodOption;
  onToggle: (key: FeatureKey) => void;
}

export default function StepFeatures({ features, method, onToggle }: StepFeaturesProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-medium text-foreground-700">{T.features}</span>
          <InfoTip label={T.features} text={T.featuresInfo} />
        </div>
        <span className="text-[11.5px] tabular-nums text-foreground-500">{formatLabel(T.featuresSelected, { count: features.length })}</span>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {FEATURES.map((feature) => {
          const needsWbs = feature.key === "kanban" && !features.includes("wbs");
          const disabled = feature.locked || (feature.waterfallOnly && method !== "waterfall") || needsWbs;
          const selected = !disabled && features.includes(feature.key);
          return (
            <div
              key={feature.key}
              role="checkbox"
              aria-checked={disabled ? false : selected}
              aria-disabled={disabled}
              tabIndex={0}
              onClick={() => {
                if (!disabled) onToggle(feature.key);
              }}
              onKeyDown={(event) => {
                if (disabled) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggle(feature.key);
                }
              }}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 transition ${
                disabled
                  ? "cursor-not-allowed border-background-300 bg-background-100"
                  : selected
                    ? "cursor-pointer border-primary-400 bg-primary-50"
                    : "cursor-pointer border-background-300 bg-background-50 hover:border-primary-300"
              }`}
            >
              <span
                className={`mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  selected
                    ? "border-primary-500 bg-primary-500 text-background-50"
                    : "border-background-400 bg-background-50"
                }`}
              >
                {selected && <i className="ri-check-line text-[11px]" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <i
                    className={`${feature.icon} text-[13px] ${
                      disabled ? "text-foreground-400" : selected ? "text-primary-600" : "text-foreground-500"
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[12.5px] font-medium ${
                      disabled ? "text-foreground-500" : "text-foreground-900"
                    }`}
                  >
                    {feature.label}
                  </span>
                  <span onClick={(event) => event.stopPropagation()}>
                    <InfoTip label={formatLabel(T.infoAbout, { name: feature.label })} text={feature.tip} />
                  </span>
                  {disabled && (
                    <span className="ml-auto shrink-0 rounded border border-background-300 bg-background-50 px-1.5 py-[1px] text-[10px] text-foreground-500">
                      {feature.locked ? T.soon : needsWbs ? PROJECT_CREATE_TEXT.featureNeedsWbs : T.waterfallOnly}
                    </span>
                  )}
                </span>
                {disabled && feature.waterfallOnly && (
                  <span className="mt-0.5 block text-[10.5px] text-foreground-500">{T.waterfallOnlyHint}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
