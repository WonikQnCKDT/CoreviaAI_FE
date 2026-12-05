import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import {
  checkProjectCode,
  createProject,
  fetchCreationOptions,
  isBuiltInTemplate,
  type BuiltInTemplate,
  type CreationOptions,
  type ProjectActor,
  type ProjectFeature,
} from "@/features/project/api/projectApi";
import { toggleFeature } from "@/features/project/utils/featureDependencies";
import { generateProjectCode, issueYear } from "@/features/project/utils/projectCode";
import {
  actorsInUse,
  addMember,
  applyTemplate,
  changeMemberRoles,
  featureChoices,
  initialForm,
  interpretCreateFailure,
  lookupFailureMessage,
  memberRoleOptions,
  needsGateApprover,
  permissionsOf,
  plannedPhases,
  removeMember,
  requiredBlockers,
  selectableActors,
  toCreateInput,
  toggleActor,
  toggleDepartment,
  validateCreateForm,
  type CreateErrors,
  type CreateField,
  type ServerCreateForm,
} from "@/features/project/utils/serverCreate";
import ServerDepartmentSelect from "@/features/project/components/create/ServerDepartmentSelect";
import GateApproverRoleSelect from "@/features/project/components/create/GateApproverRoleSelect";
import ServerMemberInvite from "@/features/project/components/create/ServerMemberInvite";
import ActionPermissionTable from "@/features/project/components/settings/ActionPermissionTable";
import { permissionKey } from "@/features/project/utils/actionPermissionRules";
import InfoTip from "@/components/ui/InfoTip";
import { ACTION_PERMISSION_TEXT } from "@/features/project/i18n/actionPermission";
import {
  PROJECT_ACTOR_DESC,
  PROJECT_CREATE_TEXT,
  PROJECT_FEATURE_DESC,
  PROJECT_FEATURE_LABEL,
  PROJECT_TEMPLATE_DESC,
  PROJECT_TEMPLATE_LABEL,
} from "@/features/project/i18n/ko";
import { ROLE_LABEL, VISIBILITY_LABEL } from "@/shared/i18n/catalog/status";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { formatLabel } from "@/shared/i18n/store";
import { clearUnsavedGuard, setUnsavedGuard } from "@/utils/navGuard";
import { today } from "@/utils/date";
import type { Visibility } from "@/types";

/** 목록 화면이 생성 성공 안내를 띄우려고 받는 내비게이션 state */
export interface ProjectCreatedState {
  projectCreated: { id: number; name: string };
}

type OptionsState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; options: CreationOptions };
type CodeCheck = { phase: "idle" } | { phase: "checking" } | { phase: "done"; code: string; available: boolean } | { phase: "error"; message: string };
type SubmitState = { phase: "idle" } | { phase: "submitting" } | { phase: "failed"; message: string };

const VISIBILITIES: Visibility[] = ["company", "department", "members"];

type WizardStepId = 0 | 1 | 2 | 3 | 4 | 5;

const WIZARD_STEPS: { id: WizardStepId; readonly label: string; errorKeys: (keyof CreateErrors)[] }[] = [
  { id: 0, get label() { return PROJECT_CREATE_TEXT.stepBasic; }, errorKeys: ["name", "code", "period", "departments"] },
  { id: 1, get label() { return PROJECT_CREATE_TEXT.stepTemplate; }, errorKeys: [] },
  { id: 2, get label() { return PROJECT_CREATE_TEXT.stepFeatures; }, errorKeys: [] },
  { id: 3, get label() { return PROJECT_CREATE_TEXT.stepActors; }, errorKeys: ["actors", "approver"] },
  { id: 4, get label() { return PROJECT_CREATE_TEXT.stepPermissions; }, errorKeys: ["permissions"] },
  { id: 5, get label() { return PROJECT_CREATE_TEXT.stepMembers; }, errorKeys: ["members"] },
];

const LAST_STEP: WizardStepId = 5;

const stepForErrorField = (field: keyof CreateErrors): WizardStepId =>
  WIZARD_STEPS.find((s) => s.errorKeys.includes(field))?.id ?? 0;

const firstErrorStep = (found: CreateErrors): WizardStepId | null => {
  for (const s of WIZARD_STEPS) {
    if (s.errorKeys.some((key) => Boolean(found[key]))) return s.id;
  }
  return null;
};

const actorLabel = (actor: ProjectActor) => (actor in ROLE_LABEL ? ROLE_LABEL[actor as keyof typeof ROLE_LABEL] : actor);
/** 템플릿·기능 카드 아이콘 */
const TEMPLATE_ICON: Record<BuiltInTemplate, string> = { empty: "ri-magic-line", itProject: "ri-flow-chart" };
/** 카드 표시. 관리자가 등록한 템플릿은 서버 이름만 있고 설명이 없다 */
const templateCard = ({ value, name }: CreationOptions["templates"][number]) =>
  isBuiltInTemplate(value)
    ? { icon: TEMPLATE_ICON[value], label: PROJECT_TEMPLATE_LABEL[value], desc: PROJECT_TEMPLATE_DESC[value] }
    : { icon: "ri-file-copy-2-line", label: name, desc: null };
const FEATURE_ICON: Record<ProjectFeature, string> = {
  wbs: "ri-node-tree",
  kanban: "ri-layout-column-line",
  board: "ri-megaphone-line",
  meeting: "ri-group-line",
  deliverable: "ri-file-check-line",
  issue: "ri-bug-line",
  file: "ri-folder-3-line",
  note: "ri-sticky-note-line",
  calendar: "ri-calendar-line",
  git: "ri-git-branch-line",
};
/** 프로젝트 단계 상한(BE ProjectTemplateService·관리 템플릿과 같은 20개) */
const MAX_PROJECT_PHASES = 20;
const actorDescription = (actor: ProjectActor) => (Object.hasOwn(PROJECT_ACTOR_DESC, actor) ? PROJECT_ACTOR_DESC[actor as keyof typeof PROJECT_ACTOR_DESC] : "");

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2">
    <h3 className="text-[12.5px] font-semibold text-foreground-900">{title}</h3>
    {children}
  </section>
);

/**
 * api 모드 프로젝트 생성(FR-PRJ-01). 선택값은 서버 생성 선택지(GET /api/projects/creation-options)에서만 고르고,
 * 마지막에 POST /api/projects를 한 번 부른다. 서버가 성공을 돌려준 뒤에만 목록으로 가서 성공 안내를 띄운다.
 * 데모 모드는 같은 6단계의 DemoProjectCreateWizard를 쓴다.
 */

const ServerProjectCreateWizard = function () {
  const navigate = useNavigate();
  const { account } = useAuth();
  const { projects, syncServerProjectDetail } = useDemoStore();
  const [optionsState, setOptionsState] = useState<OptionsState>({ phase: "loading" });
  const [form, setForm] = useState<ServerCreateForm | null>(null);
  const [step, setStep] = useState<WizardStepId>(0);
  const [errors, setErrors] = useState<CreateErrors>({});
  const [codeCheck, setCodeCheck] = useState<CodeCheck>({ phase: "idle" });
  const [submit, setSubmit] = useState<SubmitState>({ phase: "idle" });
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const optionsController = useRef<AbortController | null>(null);
  const actionController = useRef<AbortController | null>(null);

  // 제안 코드는 화면을 연 시점에 한 번 정한다. 서버에서 받은 프로젝트 코드만 본다(데모 샘플 코드는 섞지 않는다).
  const [suggestedCode] = useState(() =>
    generateProjectCode(projects.filter((p) => p.serverId !== undefined).map((p) => p.code), issueYear(today())),
  );

  const loadOptions = useCallback(() => {
    optionsController.current?.abort();
    const controller = new AbortController();
    optionsController.current = controller;
    setOptionsState({ phase: "loading" });
    fetchCreationOptions({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        setOptionsState({ phase: "error", message: lookupFailureMessage(result.failure) });
        return;
      }
      setOptionsState({ phase: "ready", options: result.data });
      setForm((prev) => prev ?? initialForm(result.data, suggestedCode));
    });
  }, [suggestedCode]);

  useEffect(() => {
    loadOptions();
    return () => {
      optionsController.current?.abort();
      actionController.current?.abort();
    };
  }, [loadOptions]);

  const dirty = Boolean(
    form && (step > 0 || form.name.trim() || form.startDate || form.endDate || form.departmentIds.length > 0 || form.members.length > 0),
  );
  const unsavedMessage = PROJECT_CREATE_TEXT.unsavedMessage;
  useEffect(() => {
    if (dirty) setUnsavedGuard(unsavedMessage);
    else clearUnsavedGuard(unsavedMessage);
    return () => clearUnsavedGuard(unsavedMessage);
  }, [dirty, unsavedMessage]);

  const options = optionsState.phase === "ready" ? optionsState.options : null;
  const blockers = options ? requiredBlockers(options) : [];
  const submitting = submit.phase === "submitting";

  /** 입력을 바꾸면 그 칸의 오류를 지운다(기간은 시작일·종료일이 한 오류를 같이 쓴다). */
  const update = (patch: Partial<ServerCreateForm>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    setErrors((prev) => {
      const next = { ...prev };
      if ("name" in patch) delete next.name;
      if ("code" in patch) delete next.code;
      if ("startDate" in patch || "endDate" in patch) delete next.period;
      if ("actors" in patch) delete next.actors;
      return next;
    });
    if (submit.phase === "failed") setSubmit({ phase: "idle" });
  };

  /** 폼 규칙 함수(serverCreate)로 바꾸고, 관련 칸의 오류를 지운다. */
  const change = (next: (prev: ServerCreateForm) => ServerCreateForm, fields: CreateField[]) => {
    setForm((prev) => (prev ? next(prev) : prev));
    setErrors((prev) => {
      const remaining = { ...prev };
      fields.forEach((field) => delete remaining[field]);
      return remaining;
    });
    if (submit.phase === "failed") setSubmit({ phase: "idle" });
  };

  const close = useCallback(() => {
    clearUnsavedGuard(unsavedMessage);
    navigate("/projects");
  }, [navigate, unsavedMessage]);

  // 데모 생성 화면과 같이 Esc로 닫는다. 만드는 중에는 닫지 않는다.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && submit.phase !== "submitting") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, submit.phase]);

  const checkCode = async () => {
    if (!form || !options || codeCheck.phase === "checking") return;
    const found = validateCreateForm(form, options);
    if (found.code) {
      setErrors((prev) => ({ ...prev, code: found.code }));
      return;
    }
    actionController.current?.abort();
    const controller = new AbortController();
    actionController.current = controller;
    setCodeCheck({ phase: "checking" });
    const result = await checkProjectCode({ code: form.code, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === true) setCodeCheck({ phase: "done", ...result.data });
    else setCodeCheck({ phase: "error", message: lookupFailureMessage(result.failure) });
  };

  const goToStep = (next: WizardStepId) => {
    setStep(next);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  const handleNext = () => {
    if (!form || !options || step >= LAST_STEP) return;
    const currentDef = WIZARD_STEPS[step];
    if (currentDef.errorKeys.length > 0) {
      const found = validateCreateForm(form, options);
      const stepErrors: CreateErrors = {};
      for (const key of currentDef.errorKeys) {
        if (found[key]) stepErrors[key] = found[key];
      }
      if (Object.keys(stepErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...stepErrors }));
        return;
      }
    }
    goToStep((step + 1) as WizardStepId);
  };

  const handlePrev = () => {
    if (step > 0) goToStep((step - 1) as WizardStepId);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || !options || submitting || blockers.length > 0) return;
    const found = validateCreateForm(form, options);
    setErrors(found);
    const input = toCreateInput(form, options);
    if (Object.keys(found).length > 0 || !input) {
      const errorStep = firstErrorStep(found);
      if (errorStep !== null) goToStep(errorStep);
      return;
    }

    actionController.current?.abort();
    const controller = new AbortController();
    actionController.current = controller;
    setSubmit({ phase: "submitting" });
    const result = await createProject({ input, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok === false) {
      const { message, field } = interpretCreateFailure(result.failure);
      if (field) {
        setErrors((prev) => ({ ...prev, [field]: message }));
        goToStep(stepForErrorField(field));
      }
      setSubmit(field ? { phase: "idle" } : { phase: "failed", message });
      return;
    }
    // 서버가 만든 프로젝트를 바로 화면 목록에 넣고, 목록 화면에서 서버 목록을 다시 받는다.
    syncServerProjectDetail({ detail: result.data, phases: null, members: null });
    clearUnsavedGuard(unsavedMessage);
    const state: ProjectCreatedState = { projectCreated: { id: result.data.id, name: result.data.name } };
    navigate("/projects", { state });
  };

  const renderBody = () => {
    if (optionsState.phase === "loading") {
      return (
        <p role="status" className="py-10 text-center text-[12.5px] text-foreground-500">
          {PROJECT_CREATE_TEXT.loadingOptions}
        </p>
      );
    }
    if (optionsState.phase === "error" || !options || !form) {
      return (
        <div role="alert" className="py-10 text-center">
          <p className="text-[12.5px] font-medium text-foreground-900">{PROJECT_CREATE_TEXT.optionsFailed}</p>
          {optionsState.phase === "error" && optionsState.message && (
            <p className="mt-1 text-[11.5px] text-foreground-600">{optionsState.message}</p>
          )}
          <button type="button" className="btn-outline mt-3" onClick={loadOptions}>
            {BUTTON_TEXT.retry}
          </button>
        </div>
      );
    }
    const actors = selectableActors(options);
    const features = featureChoices(options, plannedPhases(form, options).length > 0, form.features);
    const permissions = permissionsOf(form, options);
    const inUse = actorsInUse(form);
    const roleOptions = memberRoleOptions(form, options);
    const fieldError = (key: keyof CreateErrors) =>
      errors[key] ? (
        <p id={`server-create-${key}-error`} role="alert" className="mt-1 text-[11px] text-rose-600">
          {errors[key]}
        </p>
      ) : null;

    return (
      <div className="space-y-5">
        {blockers.length > 0 && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11.5px] leading-5 text-rose-700">
            <p className="font-semibold">{PROJECT_CREATE_TEXT.blockedTitle}</p>
            <ul className="mt-1 list-disc pl-4">
              {blockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
          </div>
        )}

        {step === 0 && (
          <>
            <div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label htmlFor="server-create-name" className="mb-1 block text-[11.5px] font-medium text-foreground-800 after:ml-0.5 after:text-rose-500 after:content-['*']">
                    {PROJECT_CREATE_TEXT.name}
                  </label>
                  <input
                    id="server-create-name"
                    aria-required="true"
                    className={`field text-[12.5px] ${errors.name ? "border-rose-300" : ""}`}
                    value={form.name}
                    maxLength={100}
                    placeholder={PROJECT_CREATE_TEXT.namePlaceholder}
                    disabled={submitting}
                    onChange={(event) => update({ name: event.target.value })}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "server-create-name-error" : undefined}
                  />
                  {fieldError("name")}
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="server-create-code" className="mb-1 block text-[11.5px] font-medium text-foreground-800 after:ml-0.5 after:text-rose-500 after:content-['*']">
                    {PROJECT_CREATE_TEXT.code}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="server-create-code"
                    aria-required="true"
                      className={`field font-mono text-[12.5px] ${errors.code ? "border-rose-300" : ""}`}
                      value={form.code}
                      maxLength={20}
                      spellCheck={false}
                      autoComplete="off"
                      disabled={submitting}
                      onChange={(event) => {
                        update({ code: event.target.value });
                        setCodeCheck({ phase: "idle" });
                      }}
                      aria-invalid={Boolean(errors.code)}
                      aria-describedby={errors.code ? "server-create-code-error" : "server-create-code-hint"}
                    />
                    <button type="button" className="btn-outline shrink-0" onClick={checkCode} disabled={submitting || codeCheck.phase === "checking"}>
                      {codeCheck.phase === "checking" ? PROJECT_CREATE_TEXT.checkingCode : PROJECT_CREATE_TEXT.checkCode}
                    </button>
                  </div>
                  {fieldError("code")}
                  {!errors.code && (
                    <p id="server-create-code-hint" className="mt-1 text-[11px] text-foreground-500">
                      {PROJECT_CREATE_TEXT.codeHint}
                    </p>
                  )}
                  {codeCheck.phase === "done" && (
                    <p role="status" className={`mt-1 text-[11px] ${codeCheck.available ? "text-emerald-700" : "text-rose-600"}`}>
                      {formatLabel(codeCheck.available ? PROJECT_CREATE_TEXT.codeAvailable : PROJECT_CREATE_TEXT.codeTaken, { code: codeCheck.code })}
                    </p>
                  )}
                  {codeCheck.phase === "error" && (
                    <p role="alert" className="mt-1 text-[11px] text-rose-600">
                      {codeCheck.message}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="server-create-start" className="mb-1 block text-[11.5px] font-medium text-foreground-800">
                    {PROJECT_CREATE_TEXT.startDate}
                  </label>
                  <input
                    id="server-create-start"
                    type="date"
                    className="field text-[12.5px]"
                    value={form.startDate}
                    disabled={submitting}
                    onChange={(event) => update({ startDate: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="server-create-end" className="mb-1 block text-[11.5px] font-medium text-foreground-800">
                    {PROJECT_CREATE_TEXT.endDate}
                  </label>
                  <input
                    id="server-create-end"
                    type="date"
                    className={`field text-[12.5px] ${errors.period ? "border-rose-300" : ""}`}
                    value={form.endDate}
                    disabled={submitting}
                    onChange={(event) => update({ endDate: event.target.value })}
                    aria-invalid={Boolean(errors.period)}
                    aria-describedby={errors.period ? "server-create-period-error" : undefined}
                  />
                </div>
                <div className="md:col-span-2">
                  {fieldError("period")}
                  {!errors.period && <p className="text-[11px] text-foreground-500">{PROJECT_CREATE_TEXT.periodHint}</p>}
                </div>
                <div className="md:col-span-2">
                  <p id="server-create-visibility-label" className="mb-1 block text-[11.5px] font-medium text-foreground-800 after:ml-0.5 after:text-rose-500 after:content-['*']">
                    {PROJECT_CREATE_TEXT.visibility}
                  </p>
                  <div role="radiogroup" aria-required="true" aria-labelledby="server-create-visibility-label" className="flex flex-wrap gap-2">
                    {VISIBILITIES.map((visibility) => {
                      const selected = form.visibility === visibility;
                      return (
                        <button
                          key={visibility}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={submitting}
                          onClick={() => update({ visibility })}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition ${
                            selected
                              ? "border-primary-500 bg-primary-50 text-primary-700"
                              : "border-background-300 bg-background-50 text-foreground-700 hover:border-background-400"
                          }`}
                        >
                          {VISIBILITY_LABEL[visibility]}
                          {selected && <i className="ri-check-line" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <p className="mb-1 block text-[11.5px] font-medium text-foreground-800">{PROJECT_CREATE_TEXT.pmSection}</p>
                  <p className="flex items-center gap-1.5 rounded-lg border border-background-200 bg-background-100 px-3 py-2 text-[12.5px] text-foreground-700">
                    <i className="ri-user-star-line text-primary-500" aria-hidden="true" />
                    {formatLabel(PROJECT_CREATE_TEXT.pmSelf, { name: account?.name ?? "-" })}
                  </p>
                </div>
              </div>
            </div>

            <Section title={PROJECT_CREATE_TEXT.departmentsSection}>
              <p className="text-[11px] text-foreground-500">{PROJECT_CREATE_TEXT.departmentsHint}</p>
              <ServerDepartmentSelect
                selectedIds={form.departmentIds}
                disabled={submitting}
                onToggle={(departmentId) => change((prev) => toggleDepartment(prev, departmentId), ["departments"])}
              />
              {fieldError("departments")}
            </Section>
          </>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-[12px] font-medium text-foreground-800">{PROJECT_CREATE_TEXT.template}</legend>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {options.templates.map((template) => {
                  const { value } = template;
                  const { icon, label, desc } = templateCard(template);
                  const selected = form.template === value;
                  return (
                    <label
                      key={value}
                      className={`relative flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3.5 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                        selected ? "border-primary-500 bg-primary-50/60" : "border-background-300 bg-background-50 hover:border-primary-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="server-create-template"
                        className="sr-only"
                        checked={selected}
                        disabled={submitting}
                        aria-labelledby={`server-create-template-${value}`}
                        aria-describedby={desc ? `server-create-template-${value}-desc` : undefined}
                        onChange={() => change((prev) => applyTemplate(prev, value, options), ["members", "approver", "permissions"])}
                      />
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-primary-100 text-primary-700" : "bg-background-100 text-foreground-500"}`}
                        aria-hidden="true"
                      >
                        <i className={`${icon} text-[16px]`} />
                      </span>
                      <span id={`server-create-template-${value}`} className={`min-w-0 break-words text-[13px] font-medium ${selected ? "text-primary-700" : "text-foreground-900"}`}>
                        {label}
                      </span>
                      {desc && (
                        <>
                          <span id={`server-create-template-${value}-desc`} className="sr-only">
                            {desc}
                          </span>
                          <InfoTip text={desc} label={label} />
                        </>
                      )}
                      {selected && <i className="ri-checkbox-circle-fill ml-auto text-[20px] text-primary-600" aria-hidden="true" />}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="rounded-xl border border-background-200 bg-background-100/70 px-4 py-3.5">
              <p className="text-[12px] font-medium text-foreground-800">
                {PROJECT_CREATE_TEXT.phasesTitle}
                <span className="ml-1.5 text-[11px] font-normal tabular-nums text-foreground-500">
                  {formatLabel(PROJECT_CREATE_TEXT.phasesCount, { count: plannedPhases(form, options).length, max: MAX_PROJECT_PHASES })}
                </span>
              </p>
              <p className="mt-2 text-[12px] text-foreground-600">
                {plannedPhases(form, options).length > 0 ? plannedPhases(form, options).join(" · ") : PROJECT_CREATE_TEXT.phasesNone}
              </p>
            </div>
          </div>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="flex w-full items-center justify-between text-[12px] font-medium text-foreground-800">
              {PROJECT_CREATE_TEXT.featuresSection}
              <span className="text-[11px] font-normal text-foreground-500">
                {formatLabel(PROJECT_CREATE_TEXT.featuresSelected, { count: features.filter(({ value, block }) => block === null && form.features.includes(value)).length })}
              </span>
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {features.map(({ value: feature, block }) => {
                const checked = block === null && form.features.includes(feature);
                const badge = block === "disabled" ? PROJECT_CREATE_TEXT.featureUnavailable : block === "needsPhases" ? PROJECT_CREATE_TEXT.featureNeedsPhases : block === "needsWbs" ? PROJECT_CREATE_TEXT.featureNeedsWbs : null;
                return (
                  <label
                    key={feature}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                      block
                        ? "cursor-not-allowed border-background-200 bg-background-100"
                        : checked
                          ? "cursor-pointer border-primary-400 bg-primary-50/60"
                          : "cursor-pointer border-background-300 bg-background-50 hover:border-primary-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-primary-600"
                      checked={checked}
                      disabled={submitting || block !== null}
                      aria-labelledby={`server-create-feature-${feature}`}
                      aria-describedby={`server-create-feature-${feature}-desc${badge ? ` server-create-feature-${feature}-hint` : ""}`}
                      onChange={() =>
                        change(
                          (prev) => ({ ...prev, features: toggleFeature(prev.features, feature) }),
                          ["approver", "permissions"],
                        )
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <i className={`${FEATURE_ICON[feature]} text-[13px] ${block ? "text-foreground-400" : "text-foreground-600"}`} aria-hidden="true" />
                        <span id={`server-create-feature-${feature}`} className={`text-[13px] font-medium ${block ? "text-foreground-500" : "text-foreground-900"}`}>
                          {PROJECT_FEATURE_LABEL[feature]}
                        </span>
                        <span id={`server-create-feature-${feature}-desc`} className="sr-only">
                          {PROJECT_FEATURE_DESC[feature]}
                        </span>
                        <InfoTip text={PROJECT_FEATURE_DESC[feature]} label={PROJECT_FEATURE_LABEL[feature]} />
                        {badge && (
                          <span id={`server-create-feature-${feature}-hint`} className="ml-auto rounded border border-background-300 bg-background-50 px-1.5 py-px text-[10px] text-foreground-500">{badge}</span>
                        )}
                      </span>
                      {block === "needsPhases" && <span className="mt-1 block text-[11px] text-foreground-500">{PROJECT_CREATE_TEXT.featureNeedsPhasesHint}</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {step === 3 && (
          <fieldset aria-describedby={errors.actors ? "server-create-actors-error" : undefined}>
            <legend className="mb-2 flex items-center gap-1 text-[12px] font-medium text-foreground-800">
              {PROJECT_CREATE_TEXT.actorsSection}
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {actors.map(({ value, required }) => {
                const checked = form.actors.includes(value);
                // PM(필수)과 멤버 역할로 쓰는 액터는 해제할 수 없다
                const locked = checked && (required || inUse.has(value));
                return (
                  <label
                    key={value}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 transition focus-within:ring-2 focus-within:ring-primary-200 ${
                      checked ? "border-primary-400 bg-primary-50/60" : "border-background-300 bg-background-50 hover:border-primary-300"
                    } ${locked ? "cursor-default" : "cursor-pointer"}`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary-600"
                      checked={checked}
                      disabled={locked || submitting}
                      aria-labelledby={`server-create-actor-${value}`}
                      aria-describedby={`server-create-actor-${value}-desc`}
                      onChange={() => change((prev) => toggleActor(prev, value), ["actors", "approver", "members"])}
                    />
                    <span id={`server-create-actor-${value}`} className="text-[13px] font-medium text-foreground-900">
                      {actorLabel(value)}
                    </span>
                    <span id={`server-create-actor-${value}-desc`} className="sr-only">
                      {actorDescription(value)}
                    </span>
                    <InfoTip text={actorDescription(value)} label={actorLabel(value)} />
                    {required && (
                      <span className="ml-auto inline-flex items-center gap-1 rounded border border-background-300 bg-background-50 px-1.5 py-px text-[10.5px] text-foreground-600">
                        <i className="ri-lock-line" aria-hidden="true" />
                        {PROJECT_CREATE_TEXT.actorAuto}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-foreground-600">
              <i className="ri-user-star-line text-primary-500" aria-hidden="true" />
              {formatLabel(PROJECT_CREATE_TEXT.pmAutoNote, { name: account?.name ?? "-" })}
            </p>
            {fieldError("actors")}
            {!errors.actors && inUse.size > 0 && <p className="mt-1 text-[11px] text-foreground-500">{PROJECT_CREATE_TEXT.actorInUse}</p>}
            {needsGateApprover(form, options) && (
              <GateApproverRoleSelect
                options={roleOptions}
                value={form.gateApproverActor}
                error={errors.approver}
                disabled={submitting}
                onChange={(actor) => change((prev) => ({ ...prev, gateApproverActor: actor }), ["approver", "permissions"])}
              />
            )}
          </fieldset>
        )}

        {step === 4 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-foreground-500">{ACTION_PERMISSION_TEXT.hint}</p>
              <button
                type="button"
                className="text-[11px] font-medium text-primary-700 hover:underline disabled:opacity-50"
                disabled={submitting}
                onClick={() => change((prev) => ({ ...prev, permissionDraft: {} }), ["permissions"])}
              >
                기본 권한으로 되돌리기
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-background-200">
              <ActionPermissionTable
                table={permissions.table}
                draft={permissions.draft}
                editable
                disabled={submitting}
                gateApprover={needsGateApprover(form, options) ? form.gateApproverActor : null}
                onChange={(cell, scope) =>
                  change((prev) => ({ ...prev, permissionDraft: { ...prev.permissionDraft, [permissionKey(cell)]: scope } }), ["permissions"])
                }
              />
            </div>
            {fieldError("permissions")}
          </div>
        )}

        {step === 5 && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12.5px] font-semibold text-foreground-900">{PROJECT_CREATE_TEXT.membersSection}</h3>
                <span className="text-[11px] text-foreground-500">{formatLabel(PROJECT_CREATE_TEXT.membersInvited, { count: form.members.length })}</span>
              </div>
              {/* 만든 사람은 첫 PM으로 자동 등록된다(초대 대상 아님) */}
              <div className="flex items-center gap-2.5 rounded-lg border border-background-200 bg-background-100/70 px-3 py-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[12px] font-semibold text-amber-700" aria-hidden="true">
                  {(account?.name ?? "-").slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground-900">{account?.name ?? "-"}</span>
                <span className="shrink-0 rounded border border-primary-300 bg-background-50 px-1.5 py-px text-[10.5px] font-medium text-primary-700">
                  {PROJECT_CREATE_TEXT.creatorPm}
                </span>
              </div>
              <p className="text-[11px] text-foreground-500">{PROJECT_CREATE_TEXT.membersHint}</p>
              <ServerMemberInvite
                members={form.members}
                roleOptions={roleOptions}
                disabled={submitting}
                onAdd={(user) =>
                  change(
                    (prev) => addMember(prev, { userId: user.id, name: user.name, departmentName: user.departmentName, jobTitle: user.jobTitle }, options),
                    ["members"],
                  )
                }
                onRemove={(userId) => change((prev) => removeMember(prev, userId), ["members"])}
                onChangeRoles={(userId, next) => change((prev) => changeMemberRoles(prev, userId, next, options), ["members"])}
              />
              {fieldError("members")}
            </section>
          </>
        )}

        {submit.phase === "failed" && (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] leading-5 text-rose-700">
            {submit.message}
          </p>
        )}
      </div>
    );
  };

  const currentStep = WIZARD_STEPS[step];

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-foreground-950/70 backdrop-blur-[2px] sm:items-center sm:p-4 md:p-6">
      <form
        role="dialog"
        aria-modal="true"
        aria-label={PROJECT_CREATE_TEXT.title}
        noValidate
        onSubmit={handleSubmit}
        aria-busy={submitting}
        className="dialog-enter flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-background-200 bg-background-50 shadow-panel sm:max-h-[calc(100vh-48px)] sm:max-w-[720px] sm:rounded-2xl"
      >
        <div className="shrink-0 px-5 pt-5 md:px-7">
          <div className="flex items-start justify-between gap-3">
            <h2 id="server-create-title" className="text-[19px] font-semibold leading-7 text-foreground-950">
              {currentStep.label}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label={BUTTON_TEXT.close}
              className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground-400 transition hover:bg-background-100 hover:text-foreground-800"
            >
              <i className="ri-close-line text-[18px]" aria-hidden="true" />
            </button>
          </div>
          {options && form && (
            <nav aria-label={PROJECT_CREATE_TEXT.stepsNavAria} className="mt-3">
              <p className="whitespace-nowrap text-[11.5px] leading-4 text-foreground-500">
                {formatLabel(PROJECT_CREATE_TEXT.stepProgress, { current: step + 1, total: WIZARD_STEPS.length })}
              </p>
              {/* 진행 막대를 단계 수만큼 나눈 칸. 칸을 누르면 그 단계로 가고, 오류가 있는 단계는 붉게 표시한다 */}
              <ol className="mt-1.5 flex gap-0.5">
                {WIZARD_STEPS.map((item) => {
                  const active = step === item.id;
                  const hasError = item.errorKeys.some((key) => Boolean(errors[key]));
                  return (
                    <li key={item.id} className="flex-1">
                      <button
                        type="button"
                        onClick={() => goToStep(item.id)}
                        disabled={submitting}
                        aria-current={active ? "step" : undefined}
                        aria-label={`${item.id + 1}. ${item.label}`}
                        title={item.label}
                        className="group block w-full cursor-pointer py-1.5 disabled:cursor-not-allowed"
                      >
                        <span
                          className={`block h-1 w-full rounded-full transition-colors ${
                            hasError ? "bg-rose-400" : item.id <= step ? "bg-primary-500" : "bg-background-200 group-hover:bg-background-300"
                          }`}
                        />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4 md:px-7">
          {renderBody()}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-background-200 bg-background-50 px-5 py-3 md:px-7">
          <div className="flex items-center gap-1.5">
            <button type="button" className="btn-ghost whitespace-nowrap" onClick={close} disabled={submitting}>
              <i className="ri-close-line" aria-hidden="true" />
              {PROJECT_CREATE_TEXT.cancel}
            </button>
            {step > 0 && (
              <button type="button" className="btn-outline whitespace-nowrap" onClick={handlePrev} disabled={!options || submitting}>
                <i className="ri-arrow-left-line" aria-hidden="true" />
                {PROJECT_CREATE_TEXT.prevStep}
              </button>
            )}
          </div>
          {step < LAST_STEP ? (
            <button
              type="button"
              className="btn-primary whitespace-nowrap"
              onClick={handleNext}
              disabled={!options || blockers.length > 0 || submitting}
            >
              {PROJECT_CREATE_TEXT.nextStep}
              <i className="ri-arrow-right-line" aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" className="btn-primary whitespace-nowrap" disabled={!options || blockers.length > 0 || submitting}>
              {submitting ? PROJECT_CREATE_TEXT.submitting : PROJECT_CREATE_TEXT.submit}
              <i className="ri-arrow-right-line" aria-hidden="true" />
            </button>
          )}
        </footer>
      </form>
    </div>
  );
};

export default ServerProjectCreateWizard;
