import { createPortal } from "react-dom";
import { toggleFeature as toggleFeatureSelection } from "@/features/project/utils/featureDependencies";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { addDays, TODAY } from "@/utils/date";
import { clearUnsavedGuard, setUnsavedGuard } from "@/utils/navGuard";
import StepProgress from "@/features/project/components/create/demo/StepProgress";
import StepBasicInfo, { type CodeCheckState } from "@/features/project/components/create/demo/StepBasicInfo";
import StepTemplate from "@/features/project/components/create/demo/StepTemplate";
import StepActors from "@/features/project/components/create/demo/StepActors";
import StepFeatures from "@/features/project/components/create/demo/StepFeatures";
import StepMembers from "@/features/project/components/create/demo/StepMembers";
import {
  FEATURES,
  FIRST_TEMPLATE,
  TOTAL_STEPS,
  findTemplate,
  templateCards,
  templatePermissionsOf,
  stepTitle,
  type FeatureKey,
  type ProjectFormState,
  type TemplateKey,
  type TemplateMeta,
} from "@/features/project/components/create/demo/wizardModel";
import { fetchCreationOptions, toActionPermissionDtos, type CreationOptions } from "@/features/project/api/projectApi";
import { creationPermissions, permissionDraftOf } from "@/features/project/utils/actionPermissionDefaults";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { lookupFailureMessage } from "@/features/project/utils/serverCreate";
import { sortActors } from "@/features/project/utils/memberRules";
import type { RoleKey } from "@/types";
import "@/features/project/components/create/demo/create.css";

/** 참여 역할 단계. 게이트 승인 역할도 여기서 고른다 */
const ACTORS_STEP = 4;

const UNSAVED_MESSAGE = () => T.unsaved;

/**
 * 데모 모드 프로젝트 생성 창(5단계: 기본 정보 → 템플릿 → 사용 기능 → 참여 역할 → 멤버 초대).
 * 샘플 저장소에만 만들고 서버를 부르지 않는다. 운영 방식은 템플릿의 것을 쓴다.
 * 역할별 권한은 고른 템플릿의 기본 권한(시스템 관리자가 정함)을 쓰고 이 창에서는 바꾸지 않는다(SCRUM-188).
 */
export default function DemoProjectCreateWizard() {
  const navigate = useNavigate();
  const { projects, users, currentUser, createProject } = useDemoStore();

  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [codeCheck, setCodeCheck] = useState<CodeCheckState>("idle");

  const [form, setForm] = useState<ProjectFormState>(() => {
    const preset = findTemplate(FIRST_TEMPLATE, templateCards(null));
    return {
      name: "",
      code: "",
      visibility: "company",
      startDate: "",
      endDate: "",
      departments: [],
      template: preset.key,
      method: preset.method,
      stages: [...preset.stages],
      features: [...preset.features],
      actors: [...preset.actors],
      gateApprover: null,
      members: [],
    };
  });

  // 카드는 api 모드처럼 기본 템플릿 2장(빈 템플릿·IT 프로젝트 템플릿) 뒤에 관리자가 등록한 템플릿을 붙인다. 받지 못해도 기본 카드로 만들 수 있다
  const [creationOptions, setCreationOptions] = useState<CreationOptions | null>(null);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const templates = useMemo(() => templateCards(creationOptions), [creationOptions]);
  /** 사용자가 카드를 직접 고르기 전이면, 목록을 받은 뒤 첫 카드를 관리자가 정한 기본값으로 다시 채운다 */
  const templatePickedRef = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchCreationOptions({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === true) setCreationOptions(result.data);
      else setTemplatesError(lookupFailureMessage(result.failure));
    });
    return () => controller.abort();
  }, []);

  const dirty = Boolean(form.name.trim() || form.code.trim() || form.departments.length > 0 || form.members.length > 0 || step > 1);

  useEffect(() => {
    if (dirty) setUnsavedGuard(UNSAVED_MESSAGE());
    else clearUnsavedGuard(UNSAVED_MESSAGE());
    return () => clearUnsavedGuard(UNSAVED_MESSAGE());
  }, [dirty]);

  // 창이 떠 있는 동안 뒤 화면은 스크롤되지 않게 한다
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const duplicate = useMemo(() => {
    const code = form.code.trim().toUpperCase();
    if (!code) return false;
    return projects.some((project) => project.code.trim().toUpperCase() === code);
  }, [projects, form.code]);

  const errors = useMemo(() => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = T.nameRequired;
    if (!form.code.trim()) next.code = T.codeRequired;
    else if (duplicate) next.code = T.codeTaken;
    if (!form.visibility) next.visibility = T.visibilityRequired;
    if (form.startDate && form.endDate && form.endDate < form.startDate) next.endDate = T.endBeforeStart;
    return next;
  }, [form, duplicate]);

  const basicValid = Object.keys(errors).length === 0;
  // 산출물은 단계가 있는 템플릿에서만 켤 수 있고, 켜면 승인 역할이 꼭 있어야 한다
  const needsApprover = form.method === "waterfall" && form.features.includes("deliverable");
  const approverRole = needsApprover ? form.gateApprover : null;
  const approverMissing = needsApprover && approverRole === null;
  // 데모 저장소는 공통 기본값과 달라진 칸만 저장하므로, 템플릿 기본 권한도 공통 기본값 위의 변경으로 넘긴다
  const permissions = creationPermissions({
    actors: ["pm", ...form.actors],
    features: form.features,
    draft: permissionDraftOf(templatePermissionsOf(findTemplate(form.template, templates))),
    gateApprover: approverRole,
  });
  const isLast = step === TOTAL_STEPS;

  const patchForm = (patch: Partial<ProjectFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    if (patch.code !== undefined) setCodeCheck("idle");
  };

  const checkCode = () => {
    if (!form.code.trim()) {
      setCodeCheck("idle");
      return;
    }
    setCodeCheck(duplicate ? "duplicate" : "available");
  };

  const applyTemplate = (preset: TemplateMeta) => {
    setForm((prev) => {
      // 이미 초대한 멤버가 맡은 역할은 템플릿에 없어도 남긴다
      const inUse = prev.members.flatMap(({ roles }) => roles);
      const actors = sortActors([...new Set([...preset.actors, ...inUse])]);
      return {
        ...prev,
        template: preset.key,
        stages: [...preset.stages],
        features: [...preset.features],
        method: preset.method,
        actors,
        gateApprover: prev.gateApprover && actors.includes(prev.gateApprover) ? prev.gateApprover : null,
      };
    });
  };
  const selectTemplate = (key: TemplateKey) => {
    templatePickedRef.current = true;
    applyTemplate(findTemplate(key, templates));
  };

  useEffect(() => {
    if (!creationOptions || templatePickedRef.current) return;
    applyTemplate(findTemplate(FIRST_TEMPLATE, templates));
    // 목록을 처음 받았을 때 한 번만 채운다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creationOptions]);

  // 단계를 모두 지우면 단계가 있어야 쓰는 기능(산출물)도 뺀다
  const changeStages = (stages: string[]) =>
    setForm((prev) => ({
      ...prev,
      stages,
      method: stages.length > 0 ? "waterfall" : "none",
      features: stages.length > 0 ? prev.features : prev.features.filter((key) => !FEATURES.some((item) => item.key === key && item.waterfallOnly)),
    }));

  const toggleFeature = (key: FeatureKey) => {
    setForm((prev) => ({
      ...prev,
      features: toggleFeatureSelection(prev.features, key),
    }));
  };

  // 역할을 빼면 멤버에게서도 빼고, 맡은 역할이 없어진 멤버는 초대에서 뺀다. PM은 항상 포함한다
  const toggleActor = (role: RoleKey) => {
    if (role === "pm") return;
    setForm((prev) => {
      const removing = prev.actors.includes(role);
      return {
        ...prev,
        actors: removing ? prev.actors.filter((item) => item !== role) : [...prev.actors, role],
        gateApprover: removing && prev.gateApprover === role ? null : prev.gateApprover,
        members: removing
          ? prev.members.map((m) => ({ ...m, roles: m.roles.filter((item) => item !== role) })).filter((m) => m.roles.length > 0)
          : prev.members,
      };
    });
  };

  const toggleMember = (userId: string) => {
    if (userId === currentUser.id) return;
    setForm((prev) => {
      if (prev.members.some((member) => member.userId === userId)) {
        return { ...prev, members: prev.members.filter((member) => member.userId !== userId) };
      }
      const roleOptions: RoleKey[] = prev.actors.filter((actor) => actor !== "pm");
      if (roleOptions.length === 0) return prev;
      const user = users.find((item) => item.id === userId);
      const role = user && roleOptions.includes(user.role) ? user.role : roleOptions[0];
      return { ...prev, members: [...prev.members, { userId, roles: [role] }] };
    });
  };

  const changeMemberRoles = (userId: string, roles: RoleKey[]) => {
    setForm((prev) => ({ ...prev, members: prev.members.map((member) => (member.userId === userId ? { ...member, roles } : member)) }));
  };

  const goTo = (target: number) => {
    setSubmitted(false);
    setStep(Math.min(Math.max(target, 1), TOTAL_STEPS));
  };

  const goNext = () => {
    if (step === 1) {
      if (!basicValid) {
        setSubmitted(true);
        return;
      }
      setCodeCheck("available");
    }
    if (step === ACTORS_STEP && approverMissing) {
      setSubmitted(true);
      return;
    }
    setSubmitted(false);
    setStep((prev) => Math.min(prev + 1, TOTAL_STEPS));
  };

  const goPrev = () => {
    setSubmitted(false);
    setStep((prev) => Math.max(prev - 1, 1));
  };

  /** 생성 창을 닫고 목록으로 돌아간다 */
  const leave = () => {
    clearUnsavedGuard(UNSAVED_MESSAGE());
    navigate("/projects", { replace: true });
  };

  const handleCreate = () => {
    if (!basicValid) {
      setStep(1);
      setSubmitted(true);
      return;
    }
    if (approverMissing) {
      setStep(ACTORS_STEP);
      setSubmitted(true);
      return;
    }
    // 역할을 모두 끈 멤버가 있으면 만들지 않는다(안내는 멤버 줄에 이미 보인다)
    if (form.members.some(({ roles }) => roles.length === 0)) return;
    // 기간은 선택 입력이다. 비우면 오늘부터 90일로 데모 일정을 만든다
    const startDate = form.startDate || TODAY;
    let endDate = form.endDate || addDays(startDate, 90);
    if (endDate < startDate) endDate = addDays(startDate, 90);
    const id = createProject({
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      dept: form.departments[0]?.name ?? "",
      depts: form.departments.map(({ name }) => name),
      startDate,
      endDate,
      pmId: currentUser.id,
      visibility: form.visibility,
      actors: ["pm", ...form.actors],
      members: form.members.map(({ userId, roles }) => ({ userId, role: sortActors(roles)[0], roles: sortActors(roles) })),
      stages: [...form.stages],
      features: [...form.features],
      gateApproverRole: approverRole,
      actionScopes: Object.fromEntries(toActionPermissionDtos(permissions.changes).map(({ actor, action, scope }) => [`${actor}:${action}`, scope])),
    });
    clearUnsavedGuard(UNSAVED_MESSAGE());
    navigate(`/projects/${id}`);
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 md:p-6">
      <div className="pointer-events-none absolute inset-0 bg-foreground-950/35" aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={T.dialog}
        className="create-window-card relative z-10 flex max-h-[calc(100vh-48px)] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-background-200 bg-background-50 shadow-2xl"
      >
        <div className="shrink-0 px-5 pt-5 md:px-7">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[19px] font-semibold leading-7 text-foreground-950">{stepTitle(step)}</h2>
            <button
              type="button"
              onClick={leave}
              aria-label={T.close}
              className="-mr-1 -mt-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-foreground-400 transition hover:bg-background-100 hover:text-foreground-800"
            >
              <i className="ri-close-line text-[18px]" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3">
            <StepProgress current={step} onSelect={goTo} />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-5 md:px-7">
          {step === 1 && (
            <StepBasicInfo
              form={form}
              errors={errors}
              submitted={submitted}
              codeCheck={codeCheck}
              pmLabel={`${currentUser.name} · ${currentUser.dept}`}
              onCheckCode={checkCode}
              onChange={patchForm}
            />
          )}
          {step === 2 && <StepTemplate form={form} templates={templates} templatesError={templatesError} onSelectTemplate={selectTemplate} onStagesChange={changeStages} />}
          {step === 3 && <StepFeatures features={form.features} method={form.method} onToggle={toggleFeature} />}
          {step === ACTORS_STEP && (
            <StepActors
              actors={form.actors}
              pmName={currentUser.name}
              onToggle={toggleActor}
              needsApprover={needsApprover}
              approver={form.gateApprover}
              approverError={submitted && approverMissing ? (form.actors.length === 0 ? PROJECT_CREATE_TEXT.approverNeedsActor : PROJECT_CREATE_TEXT.approverRequired) : undefined}
              onApproverChange={(gateApprover) => patchForm({ gateApprover })}
            />
          )}
          {step === ACTORS_STEP && <p className="mt-3 text-[11px] text-foreground-600">{PROJECT_CREATE_TEXT.permissionsFromTemplate}</p>}
          {step === 5 && (
            <StepMembers
              users={users}
              currentUserId={currentUser.id}
              members={form.members}
              actors={form.actors}
              onToggle={toggleMember}
              onChangeRoles={changeMemberRoles}
            />
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-background-200 bg-background-50 px-5 py-3 md:px-7">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={leave} className="btn-ghost whitespace-nowrap">
              <i className="ri-close-line" aria-hidden="true" />
              {T.cancel}
            </button>
            {step > 1 && (
              <button type="button" onClick={goPrev} className="btn-outline whitespace-nowrap">
                <i className="ri-arrow-left-line" aria-hidden="true" />
                {T.previous}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {step === 1 && submitted && !basicValid && (
              <span role="alert" className="text-[11.5px] text-rose-600">
                {T.checkRequired}
              </span>
            )}
            {isLast && form.members.some(({ roles }) => roles.length === 0) && (
              <span className="text-[11.5px] text-rose-600">{PROJECT_CREATE_TEXT.memberRoleRequired}</span>
            )}
            <button type="button" className="btn-primary whitespace-nowrap" onClick={isLast ? handleCreate : goNext}>
              {isLast ? T.create : T.next}
              <i className="ri-arrow-right-line" aria-hidden="true" />
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
