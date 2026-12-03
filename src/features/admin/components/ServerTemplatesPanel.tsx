import { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "@/components/ui/EmptyState";
import { fetchAdminTemplates, type AdminProjectTemplate } from "@/features/admin/api/adminTemplateApi";
import TemplateFormDialog, { type TemplateFormMode } from "@/features/admin/components/TemplateFormDialog";
import { ADMIN_TEMPLATE_TEXT, ADMIN_TEXT } from "@/features/admin/i18n/ko";
import { adminErrorMessage } from "@/features/admin/utils/adminFormat";
import { templateToDto } from "@/features/project/api/projectApi";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { METHODOLOGY_LABEL, ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { formatLabel } from "@/shared/i18n/store";
import type { RoleKey } from "@/types";

type LoadState = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; templates: AdminProjectTemplate[] };

const chip = "rounded border border-background-300 bg-background-100 px-1.5 py-0.5 text-[11px] text-foreground-700";

/**
 * api 모드 프로젝트 템플릿 관리(FR-PRJ-09, SCRUM-173·188). 템플릿을 새로 등록하고 기본값을 고친다(삭제·비활성 API는 없다).
 * 바꾼 값은 이후 생성하는 프로젝트에만 적용된다(서버가 기존 프로젝트를 바꾸지 않는다).
 */
export default function ServerTemplatesPanel() {
  const [state, setState] = useState<LoadState>({ phase: "loading" });
  const [formMode, setFormMode] = useState<TemplateFormMode | null>(null);
  const [notice, setNotice] = useState("");
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => (prev.phase === "ready" ? prev : { phase: "loading" }));
    fetchAdminTemplates({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { phase: "ready", templates: result.data } : { phase: "error", message: adminErrorMessage(result.failure) });
    });
  }, []);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const handleSaved = (template: AdminProjectTemplate) => {
    setFormMode(null);
    setState((prev) =>
      prev.phase === "ready" ? { ...prev, templates: [...prev.templates.filter((t) => t.id !== template.id), template].sort((a, b) => a.id - b.id) } : prev,
    );
    setNotice(formatLabel(ADMIN_TEMPLATE_TEXT.saved, { name: template.name }));
  };

  const renderBody = () => {
    if (state.phase === "loading") {
      return (
        <p role="status" className="card px-4 py-12 text-center text-sm text-foreground-500">
          {ADMIN_TEXT.loading}
        </p>
      );
    }
    if (state.phase === "error") {
      return (
        <div role="alert" className="card px-4 py-12 text-center">
          <p className="text-sm font-medium text-foreground-900">{ADMIN_TEMPLATE_TEXT.loadFailed}</p>
          <p className="mt-1 text-xs text-foreground-600">{state.message}</p>
          <button type="button" className="btn-outline mt-3" onClick={load}>
            {BUTTON_TEXT.retry}
          </button>
        </div>
      );
    }
    if (state.templates.length === 0) return <EmptyState icon="ri-layout-2-line" title={ADMIN_TEMPLATE_TEXT.empty} />;
    return (
      <div className="grid gap-3 lg:grid-cols-2">
        {state.templates.map((template) => (
          <section key={template.id} className="card space-y-2 p-4" aria-label={template.name}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="break-words text-sm font-semibold text-foreground-950">{template.name}</h4>
                <p className="font-mono text-[11px] text-foreground-500">{templateToDto(template.templateKey)}</p>
              </div>
              <button
                type="button"
                className="btn-outline min-h-8 px-2 py-1 text-xs"
                aria-label={formatLabel(ADMIN_TEMPLATE_TEXT.editAria, { name: template.name })}
                onClick={() => setFormMode({ kind: "edit", template })}
              >
                {BUTTON_TEXT.edit}
              </button>
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.methodology}</dt>
                <dd className="text-foreground-800">{METHODOLOGY_LABEL[template.methodology]}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.departmentType}</dt>
                <dd className="text-foreground-800">{template.departmentType === "sw" ? ADMIN_TEMPLATE_TEXT.departmentSw : ADMIN_TEMPLATE_TEXT.departmentNone}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.phases}</dt>
                <dd className="flex flex-wrap gap-1">
                  {template.phases.length === 0 ? (
                    <span className="text-foreground-500">{ADMIN_TEMPLATE_TEXT.noPhases}</span>
                  ) : (
                    template.phases.map((phase) => (
                      <span key={phase} className={chip}>
                        {phase}
                      </span>
                    ))
                  )}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.actors}</dt>
                <dd className="flex flex-wrap gap-1">
                  {template.actors.map((actor) => (
                    <span key={actor} className={chip}>
                      {Object.hasOwn(ROLE_LABEL, actor) ? ROLE_LABEL[actor as RoleKey] : actor}
                    </span>
                  ))}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.features}</dt>
                <dd className="flex flex-wrap gap-1">
                  {template.features.map((feature) => (
                    <span key={feature} className={chip}>
                      {PROJECT_FEATURE_LABEL[feature]}
                    </span>
                  ))}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground-500">{ADMIN_TEMPLATE_TEXT.deliverables}</dt>
                <dd className="text-foreground-800">{formatLabel(ADMIN_TEMPLATE_TEXT.summaryDeliverables, { count: template.requiredDeliverables.length })}</dd>
              </div>
            </dl>
          </section>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground-950">{ADMIN_TEMPLATE_TEXT.title}</h3>
          <p className="mt-0.5 text-xs text-foreground-500">{ADMIN_TEMPLATE_TEXT.description}</p>
        </div>
        {state.phase === "ready" && (
          <button type="button" className="btn-primary" onClick={() => setFormMode({ kind: "create" })}>
            <i className="ri-add-line" aria-hidden="true" /> {ADMIN_TEMPLATE_TEXT.create}
          </button>
        )}
      </div>
      {notice && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-background-300 bg-background-50 px-3.5 py-2.5 text-xs leading-5 text-foreground-700">
          <span>{notice}</span>
          <button type="button" className="underline underline-offset-2" onClick={() => setNotice("")}>
            {BUTTON_TEXT.close}
          </button>
        </div>
      )}
      {renderBody()}
      <TemplateFormDialog mode={formMode} onClose={() => setFormMode(null)} onSaved={handleSaved} onStale={load} />
    </div>
  );
}
