import { useEffect, useRef, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import type { LabelTexts } from "@/features/admin/api/adminLabelApi";
import { updateAdminMenuText, type AdminMenu } from "@/features/admin/api/adminMenuApi";
import { ADMIN_LABEL_TEXT, ADMIN_MENU_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { interpretLabelFailure, MAX_LABEL_TEXT_LENGTH, validateLabel, type LabelErrors, type LabelField } from "@/features/admin/utils/adminLabelRules";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";

type SubmitState = { phase: "idle" } | { phase: "submitting" } | { phase: "failed"; message: string };
type TextField = Exclude<LabelField, "labelKey">;

const TEXT_FIELDS: { field: TextField; label: () => string; lang: string }[] = [
  { field: "textKo", label: () => ADMIN_LABEL_TEXT.textKo, lang: "ko" },
  { field: "textEn", label: () => ADMIN_LABEL_TEXT.textEn, lang: "en" },
  { field: "textZhTw", label: () => ADMIN_LABEL_TEXT.textZhTw, lang: "zh-TW" },
];

const textsOf = (menu: AdminMenu | null): LabelTexts => ({ textKo: menu?.textKo ?? "", textEn: menu?.textEn ?? "", textZhTw: menu?.textZhTw ?? "" });

interface Props {
  menu: AdminMenu | null;
  onClose: () => void;
  onSaved: (menu: AdminMenu) => void;
  /** 동시 수정(409)·없는 메뉴/라벨(404)처럼 목록이 낡았을 때 */
  onStale: () => void;
}

/**
 * 메뉴 문구 수정. 검증·실패 해석은 다국어 라벨과 같은 규칙을 쓴다(문구가 라벨에 저장되므로).
 * 메뉴 키·경로는 보여 주기만 하고 보내지 않는다. 문구는 글자 그대로 다루며 HTML로 해석하지 않는다.
 */
export default function MenuTextDialog({ menu, onClose, onSaved, onStale }: Props) {
  const [texts, setTexts] = useState<LabelTexts>(textsOf(menu));
  const [errors, setErrors] = useState<LabelErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const submitting = submit.phase === "submitting";

  useEffect(() => {
    controllerRef.current?.abort();
    setTexts(textsOf(menu));
    setErrors({});
    setSubmit({ phase: "idle" });
  }, [menu]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!menu || submitting) return;
    const found = validateLabel({ labelKey: menu.labelKey, texts, creating: false });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSubmit({ phase: "submitting" });
    const result = await updateAdminMenuText({ menuId: menu.id, texts, version: menu.version, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) {
      setSubmit({ phase: "idle" });
      onSaved(result.data);
      return;
    }
    const { message, stale } = interpretLabelFailure(result.failure, { creating: false });
    if (stale) onStale();
    setSubmit({ phase: "failed", message });
  };

  const errorText = (field: TextField) =>
    errors[field] ? (
      <p id={`menu-${field}-error`} role="alert" className="mt-1 text-xs text-rose-600">
        {errors[field]}
      </p>
    ) : null;

  return (
    <Modal
      open={Boolean(menu)}
      title={ADMIN_MENU_TEXT.edit}
      description={ADMIN_LABEL_TEXT.emptyMeansMissing}
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="submit" form="admin-menu-form" className="btn-primary" disabled={submitting}>
            {submitting ? ADMIN_TEXT.saving : BUTTON_TEXT.save}
          </button>
        </>
      }
    >
      <form id="admin-menu-form" className="space-y-3" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        {menu && (
          <p className="break-all font-mono text-xs text-foreground-600">
            {formatLabel(ADMIN_MENU_TEXT.fixedFields, { menuKey: menu.menuKey, labelKey: menu.labelKey, path: menu.urlPath || "-" })}
          </p>
        )}
        {TEXT_FIELDS.map(({ field, label, lang }) => (
          <div key={field}>
            <label htmlFor={`menu-${field}`} className="mb-1 block text-xs font-medium text-foreground-800">
              {label()}
            </label>
            <input
              id={`menu-${field}`}
              lang={lang}
              className={`field text-sm ${errors[field] ? "border-rose-300" : ""}`}
              value={texts[field]}
              maxLength={MAX_LABEL_TEXT_LENGTH}
              disabled={submitting}
              onChange={(event) => {
                const value = event.target.value;
                setTexts((prev) => ({ ...prev, [field]: value }));
                if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
                if (submit.phase === "failed") setSubmit({ phase: "idle" });
              }}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? `menu-${field}-error` : undefined}
            />
            {errorText(field)}
          </div>
        ))}
        {submit.phase === "failed" && (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
            {submit.message}
          </p>
        )}
      </form>
    </Modal>
  );
}
