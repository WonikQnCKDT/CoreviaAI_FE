import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/issue/utils/issue.ts 화면 문구 (FR-ADM-06) */
export const ISSUE_TEXT_TEXT = defineLabels("screen.issue.text", {
  imiJonggyeoldoenIsyuipnida: "이미 종결된 이슈입니다.",
  noWorkflow: "이 이슈의 상태를 바꿀 권한이 없습니다.",
  gyeolhamGeomjeungeunQamanSuhaenghalSuIss: "결함 검증은 QA만 수행할 수 있습니다.",
  gyeolhamJonggyeoleunQamanSuhaenghalSuIss: "결함 종결은 QA만 수행할 수 있습니다.",
  ilbanIsyuYocheongJonggyeoleunPmmanSuhaen: "일반 이슈·요청 종결은 PM만 수행할 수 있습니다.",
});
