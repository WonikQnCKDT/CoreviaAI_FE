import { useEffect, useRef, useState, type FormEvent } from "react";
import Modal from "@/components/ui/Modal";
import { createAdminTemplate, updateAdminTemplate, type AdminProjectTemplate, type TemplateInput } from "@/features/admin/api/adminTemplateApi";
import { toggleFeature as toggleFeatureSelection } from "@/features/project/utils/featureDependencies";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { ADMIN_TEMPLATE_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import {
  actorsFor,
  featureNeedsPhases,
  hasTemplateErrors,
  interpretTemplateCreateFailure,
  interpretTemplateFailure,
  MAX_DELIVERABLES,
  MAX_PHASE_NAME,
  MAX_TEMPLATE_KEY,
  MAX_TEMPLATE_NAME,
  MAX_TEMPLATE_PHASES,
  TEMPLATE_DEPARTMENT_TYPES,
  TEMPLATE_FEATURES,
  TEMPLATE_METHODOLOGIES,
  templateKeyError,
  validateTemplate,
  type TemplateErrors,
} from "@/features/admin/utils/adminTemplateRules";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import ActionPermissionTable from "@/features/project/components/settings/ActionPermissionTable";
import { ACTION_PERMISSION_TEXT } from "@/features/project/i18n/actionPermission";
import { templatePermissions } from "@/features/project/utils/actionPermissionDefaults";
import { permissionKey } from "@/features/project/utils/actionPermissionRules";
import type { ActionPermission, PermissionScope } from "@/features/project/api/actionPermissionApi";
import type { DepartmentType, ProjectActor, ProjectFeature } from "@/features/project/api/projectApi";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { METHODOLOGY_LABEL, ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import type { MethodKey, RoleKey } from "@/types";

type SubmitState = { phase: "idle" } | { phase: "submitting" } | { phase: "failed"; message: string };

export type TemplateFormMode = { kind: "create" } | { kind: "edit"; template: AdminProjectTemplate };

/** 새 템플릿은 폭포수로 시작한다. "단계 없음"이면 넣은 단계가 프로젝트 생성에 쓰이지 않는다 */
const inputOf = (template: AdminProjectTemplate | null): TemplateInput => ({
  name: template?.name ?? "",
  methodology: template?.methodology ?? "waterfall",
  departmentType: template?.departmentType ?? null,
  phases: template?.phases ?? [],
  actors: template?.actors ?? ["pm"],
  features: template?.features ?? [],
  requiredDeliverables: template?.requiredDeliverables ?? [],
  defaultPermissions: template?.defaultPermissions ?? [],
});

const departmentLabel = (type: DepartmentType | null) => (type === "sw" ? ADMIN_TEMPLATE_TEXT.departmentSw : ADMIN_TEMPLATE_TEXT.departmentNone);
const actorLabel = (actor: ProjectActor) => (Object.hasOwn(ROLE_LABEL, actor) ? ROLE_LABEL[actor as RoleKey] : actor);

interface Props {
  /** null이면 닫힌 상태 */
  mode: TemplateFormMode | null;
  onClose: () => void;
  onSaved: (template: AdminProjectTemplate) => void;
  /** 동시 수정(409)·없는 템플릿(404)처럼 목록이 낡았을 때 */
  onStale: () => void;
}

/**
 * 템플릿 등록·기본값 수정. 키는 등록할 때만 입력한다. 서버와 같은 규칙으로 먼저 확인하고(PM 필수, 고를 수 있는 액터·기능, 단계·산출물 중복 금지),
 * 최종 판정은 서버가 한다. 입력은 글자 그대로 다루며 HTML로 해석하지 않는다.
 */
export default function TemplateFormDialog({ mode, onClose, onSaved, onStale }: Props) {
  const template = mode?.kind === "edit" ? mode.template : null;
  const creating = mode?.kind === "create";
  const [templateKey, setTemplateKey] = useState("");
  const [input, setInput] = useState<TemplateInput>(inputOf(template));
  const [errors, setErrors] = useState<TemplateErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const submitting = submit.phase === "submitting";
  const permissions = templatePermissions({ actors: input.actors, features: input.features, permissions: input.defaultPermissions ?? [] });

  useEffect(() => {
    controllerRef.current?.abort();
    setTemplateKey("");
    setInput(inputOf(mode?.kind === "edit" ? mode.template : null));
    setErrors({});
    setSubmit({ phase: "idle" });
  }, [mode]);

  // 창이 길어 저장을 누른 자리에서는 맨 위 키 칸의 오류가 안 보일 수 있다
  useEffect(() => {
    if (errors.templateKey) keyRef.current?.focus();
  }, [errors.templateKey]);

  // 저장 실패 안내는 긴 창의 맨 아래에 있어 보이는 곳까지 내린다(jsdom에는 scrollIntoView가 없다)
  useEffect(() => {
    if (submit.phase === "failed") failureRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [submit]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const update = (patch: Partial<TemplateInput>) => {
    setInput((prev) => ({ ...prev, ...patch }));
    if (hasTemplateErrors(errors)) setErrors({});
    if (submit.phase === "failed") setSubmit({ phase: "idle" });
  };

  const setDepartment = (departmentType: DepartmentType | null) => {
    // 새 부서 유형에서 고를 수 없는 액터는 뺀다(PM은 항상 남는다)
    const allowed = actorsFor(departmentType);
    update({ departmentType, actors: input.actors.filter((a) => allowed.includes(a)) });
  };
  /** 단계 이름을 바꾸면 그 단계에 걸린 산출물도 새 이름을 따라간다(같은 이름의 다른 단계가 남아 있으면 그대로 둔다) */
  const setPhase = (index: number, value: string) => {
    const before = input.phases[index]?.trim() ?? "";
    const phases = input.phases.map((p, i) => (i === index ? value : p));
    const stillUsed = phases.some((p, i) => i !== index && p.trim() === before);
    const requiredDeliverables =
      before && !stillUsed
        ? input.requiredDeliverables.map((d) => (d.phaseName.trim() === before ? { ...d, phaseName: value.trim() } : d))
        : input.requiredDeliverables;
    update({ phases, requiredDeliverables });
  };
  const removePhase = (index: number) => update({ phases: input.phases.filter((_, i) => i !== index) });
  const movePhase = (index: number, delta: -1 | 1) => {
    const next = [...input.phases];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update({ phases: next });
  };
  const toggleActor = (actor: ProjectActor) =>
    update({ actors: input.actors.includes(actor) ? input.actors.filter((a) => a !== actor) : [...input.actors, actor] });
  const toggleFeature = (feature: ProjectFeature) =>
    update({ features: toggleFeatureSelection(input.features, feature) });
  const setDeliverable = (index: number, patch: Partial<{ phaseName: string; name: string }>) =>
    update({ requiredDeliverables: input.requiredDeliverables.map((d, i) => (i === index ? { ...d, ...patch } : d)) });

  /** 공통 기본값과 같아진 칸은 목록에서 뺀다 */
  const setPermission = (cell: ActionPermission, scope: PermissionScope) => {
    const others = (input.defaultPermissions ?? []).filter((item) => permissionKey(item) !== permissionKey(cell));
    update({ defaultPermissions: scope === cell.scope ? others : [...others, { actor: cell.actor, action: cell.action, scope }] });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || submitting) return;
    const keyError = creating ? templateKeyError(templateKey) : null;
    const found: TemplateErrors = { ...validateTemplate(input, template?.templateKey), ...(keyError ? { templateKey: keyError } : {}) };
    setErrors(found);
    if (hasTemplateErrors(found)) return;
    // 뺀 역할·끈 기능의 칸은 서버가 거부하므로 보이는 칸만 보낸다
    const body: TemplateInput = { ...input, defaultPermissions: permissions.changes };

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSubmit({ phase: "submitting" });
    const result =
      mode.kind === "create"
        ? await createAdminTemplate({ templateKey, input: body, signal: controller.signal })
        : await updateAdminTemplate({ templateKey: mode.template.templateKey, input: body, version: mode.template.version, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) {
      setSubmit({ phase: "idle" });
      onSaved(result.data);
      return;
    }
    if (mode.kind === "create") {
      const { message, keyTaken } = interpretTemplateCreateFailure(result.failure);
      if (keyTaken) setErrors({ templateKey: message });
      setSubmit(keyTaken ? { phase: "idle" } : { phase: "failed", message });
      return;
    }
    const { message, stale } = interpretTemplateFailure(result.failure);
    if (stale) onStale();
    setSubmit({ phase: "failed", message });
  };

  const allowedActors = actorsFor(input.departmentType);
  const hasPhases = input.phases.length > 0;
  const phaseOptions = [...new Set(input.phases.map((p) => p.trim()).filter(Boolean))];
  const alertText = (text: string | undefined, id: string) =>
    text ? (
      <p id={id} role="alert" className="mt-1 text-xs text-rose-600">
        {text}
      </p>
    ) : null;
  const sectionTitle = "mb-1 block text-xs font-medium text-foreground-800";

  return (
    <Modal
      open={Boolean(mode)}
      title={creating ? ADMIN_TEMPLATE_TEXT.create : ADMIN_TEMPLATE_TEXT.edit}
      description={ADMIN_TEMPLATE_TEXT.description}
      width="max-w-2xl"
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose} disabled={submitting}>
            {BUTTON_TEXT.cancel}
          </button>
          <button type="submit" form="admin-template-form" className="btn-primary" disabled={submitting}>
            {submitting ? ADMIN_TEXT.saving : creating ? BUTTON_TEXT.register : BUTTON_TEXT.save}
          </button>
        </>
      }
    >
      <form id="admin-template-form" className="space-y-4" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        {creating && (
          <div>
            <label htmlFor="template-key" className={sectionTitle}>
              {ADMIN_TEMPLATE_TEXT.key}
            </label>
            <input
              ref={keyRef}
              id="template-key"
              className={`field font-mono text-sm ${errors.templateKey ? "border-rose-300" : ""}`}
              value={templateKey}
              maxLength={MAX_TEMPLATE_KEY}
              autoComplete="off"
              spellCheck={false}
              disabled={submitting}
              onChange={(e) => {
                setTemplateKey(e.target.value.toUpperCase());
                update({});
              }}
              aria-invalid={Boolean(errors.templateKey)}
              aria-describedby={errors.templateKey ? "template-key-hint template-key-error" : "template-key-hint"}
            />
            <p id="template-key-hint" className="mt-1 text-[11px] text-foreground-500">
              {ADMIN_TEMPLATE_TEXT.keyHint}
            </p>
            {alertText(errors.templateKey, "template-key-error")}
          </div>
        )}

        <div>
          <label htmlFor="template-name" className={sectionTitle}>
            {ADMIN_TEMPLATE_TEXT.name}
          </label>
          <input
            id="template-name"
            className={`field text-sm ${errors.name ? "border-rose-300" : ""}`}
            value={input.name}
            maxLength={MAX_TEMPLATE_NAME}
            disabled={submitting}
            onChange={(e) => update({ name: e.target.value })}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "template-name-error" : undefined}
          />
          {alertText(errors.name, "template-name-error")}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={sectionTitle}>
            {ADMIN_TEMPLATE_TEXT.methodology}
            <select className="field mt-1 text-sm" value={input.methodology} disabled={submitting} onChange={(e) => update({ methodology: e.target.value as MethodKey })}>
              {TEMPLATE_METHODOLOGIES.map((m) => (
                <option key={m} value={m}>
                  {METHODOLOGY_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
          <label className={sectionTitle}>
            {ADMIN_TEMPLATE_TEXT.departmentType}
            <select
              className="field mt-1 text-sm"
              value={input.departmentType ?? ""}
              disabled={submitting}
              onChange={(e) => setDepartment(e.target.value === "sw" ? "sw" : null)}
            >
              {TEMPLATE_DEPARTMENT_TYPES.map((type) => (
                <option key={type ?? "none"} value={type ?? ""}>
                  {departmentLabel(type)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="space-y-1.5">
          <legend className={sectionTitle}>{ADMIN_TEMPLATE_TEXT.phases}</legend>
          <p className="text-[11px] text-foreground-500">{ADMIN_TEMPLATE_TEXT.phasesHint}</p>
          {input.phases.length === 0 && <p className="text-xs text-foreground-500">{ADMIN_TEMPLATE_TEXT.noPhases}</p>}
          {input.phases.map((phase, index) => {
            const label = formatLabel(ADMIN_TEMPLATE_TEXT.phaseName, { index: index + 1 });
            const error = errors.phaseItems?.[index];
            return (
              <div key={index}>
                <div className="flex items-center gap-1.5">
                  <input
                    className={`field flex-1 text-sm ${error ? "border-rose-300" : ""}`}
                    aria-label={label}
                    value={phase}
                    maxLength={MAX_PHASE_NAME}
                    disabled={submitting}
                    onChange={(e) => setPhase(index, e.target.value)}
                    aria-invalid={Boolean(error)}
                  />
                  <button type="button" className="btn-ghost min-h-8 px-2 text-xs" aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.moveUp, { index: index + 1 })}
                    disabled={submitting || index === 0} onClick={() => movePhase(index, -1)}>
                    <i className="ri-arrow-up-line" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-ghost min-h-8 px-2 text-xs" aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.moveDown, { index: index + 1 })}
                    disabled={submitting || index === input.phases.length - 1} onClick={() => movePhase(index, 1)}>
                    <i className="ri-arrow-down-line" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-ghost min-h-8 px-2 text-xs text-rose-600" aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.removePhase, { index: index + 1 })}
                    disabled={submitting} onClick={() => removePhase(index)}>
                    <i className="ri-delete-bin-line" aria-hidden="true" />
                  </button>
                </div>
                {alertText(error, `template-phase-${index}-error`)}
              </div>
            );
          })}
          {alertText(errors.phases, "template-phases-error")}
          <button type="button" className="btn-ghost py-1 text-xs" disabled={submitting || input.phases.length >= MAX_TEMPLATE_PHASES || template?.templateKey === "empty"}
            onClick={() => update({ phases: [...input.phases, ""] })}>
            + {ADMIN_TEMPLATE_TEXT.addPhase}
          </button>
        </fieldset>

        <fieldset>
          <legend className={sectionTitle}>{ADMIN_TEMPLATE_TEXT.actors}</legend>
          <p className="mb-1 text-[11px] text-foreground-500">{ADMIN_TEMPLATE_TEXT.actorsHint}</p>
          <div className="flex flex-wrap gap-2">
            {allowedActors.map((actor) => (
              <label key={actor} className="flex min-h-[24px] items-center gap-1 rounded-md border border-background-300 px-2 py-1 text-xs">
                <input
                  type="checkbox"
                  checked={input.actors.includes(actor)}
                  disabled={submitting || actor === "pm"}
                  onChange={() => toggleActor(actor)}
                />
                {actorLabel(actor)}
              </label>
            ))}
          </div>
          {alertText(errors.actors, "template-actors-error")}
        </fieldset>

        <fieldset>
          <legend className={sectionTitle}>{ADMIN_TEMPLATE_TEXT.features}</legend>
          <div className="flex flex-wrap gap-2">
            {TEMPLATE_FEATURES.map((feature) => {
              const needsWbs = feature === "kanban" && !input.features.includes("wbs");
              const blocked = (featureNeedsPhases(feature) && !hasPhases) || needsWbs;
              return (
                <label key={feature} className={`flex min-h-[24px] items-center gap-1 rounded-md border border-background-300 px-2 py-1 text-xs ${blocked ? "text-foreground-400" : ""}`}>
                  <input
                    type="checkbox"
                    checked={input.features.includes(feature)}
                    disabled={submitting || (blocked && !input.features.includes(feature))}
                    onChange={() => toggleFeature(feature)}
                    aria-describedby={blocked ? `template-feature-${feature}-hint` : undefined}
                  />
                  {PROJECT_FEATURE_LABEL[feature]}
                  {blocked && (
                    <span id={`template-feature-${feature}-hint`} className="text-[10.5px]">
                      ({needsWbs ? PROJECT_CREATE_TEXT.featureNeedsWbs : ADMIN_TEMPLATE_TEXT.featureNeedsPhases})
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          {alertText(errors.features, "template-features-error")}
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className={sectionTitle}>{ADMIN_TEMPLATE_TEXT.permissions}</legend>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[11px] text-foreground-500">{ADMIN_TEMPLATE_TEXT.permissionsHint}</p>
            <button
              type="button"
              className="btn-ghost shrink-0 py-1 text-xs"
              disabled={submitting || permissions.changes.length === 0}
              onClick={() => update({ defaultPermissions: [] })}
            >
              {ADMIN_TEMPLATE_TEXT.permissionsReset}
            </button>
          </div>
          <p className="text-[11px] text-foreground-500">{ACTION_PERMISSION_TEXT.hint}</p>
          <div className="overflow-hidden rounded-md border border-background-200">
            <ActionPermissionTable table={permissions.table} draft={permissions.draft} editable disabled={submitting} gateApprover={null} onChange={setPermission} />
          </div>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className={sectionTitle}>{ADMIN_TEMPLATE_TEXT.deliverables}</legend>
          {input.requiredDeliverables.length === 0 && <p className="text-xs text-foreground-500">{ADMIN_TEMPLATE_TEXT.noDeliverables}</p>}
          {input.requiredDeliverables.map((item, index) => {
            const error = errors.deliverableItems?.[index];
            return (
              <div key={index}>
                <div className="grid grid-cols-[140px_1fr_auto] items-center gap-1.5">
                  <select
                    className="field text-xs"
                    aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.deliverablePhase, { index: index + 1 })}
                    value={item.phaseName}
                    disabled={submitting}
                    onChange={(e) => setDeliverable(index, { phaseName: e.target.value })}
                  >
                    <option value="">-</option>
                    {/* 지금 단계에 없는 값도 남겨 둬서 무엇이 골라져 있었는지 보이게 한다(저장 전 검증이 막는다) */}
                    {[...new Set([...phaseOptions, ...(item.phaseName ? [item.phaseName] : [])])].map((phase) => (
                      <option key={phase} value={phase}>
                        {phase}
                      </option>
                    ))}
                  </select>
                  <input
                    className={`field text-sm ${error ? "border-rose-300" : ""}`}
                    aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.deliverableName, { index: index + 1 })}
                    value={item.name}
                    maxLength={MAX_PHASE_NAME}
                    disabled={submitting}
                    onChange={(e) => setDeliverable(index, { name: e.target.value })}
                    aria-invalid={Boolean(error)}
                  />
                  <button type="button" className="btn-ghost min-h-8 px-2 text-xs text-rose-600" aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.removeDeliverable, { index: index + 1 })}
                    disabled={submitting} onClick={() => update({ requiredDeliverables: input.requiredDeliverables.filter((_, i) => i !== index) })}>
                    <i className="ri-delete-bin-line" aria-hidden="true" />
                  </button>
                </div>
                {alertText(error, `template-deliverable-${index}-error`)}
              </div>
            );
          })}
          {alertText(errors.deliverables, "template-deliverables-error")}
          <button type="button" className="btn-ghost py-1 text-xs" disabled={submitting || !hasPhases || input.requiredDeliverables.length >= MAX_DELIVERABLES}
            onClick={() => update({ requiredDeliverables: [...input.requiredDeliverables, { phaseName: phaseOptions[0] ?? "", name: "" }] })}>
            + {ADMIN_TEMPLATE_TEXT.addDeliverable}
          </button>
        </fieldset>

        {submit.phase === "failed" && (
          <p ref={failureRef} role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
            {submit.message}
          </p>
        )}
      </form>
    </Modal>
  );
}
