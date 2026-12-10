import { useDemoStore } from "@/stores/DemoStore";
import { canCreateProject } from "@/utils/permission";
import NoAccess from "@/components/ui/NoAccess";
import ServerProjectCreateWizard from "@/features/project/components/create/ServerProjectCreateWizard";
import DemoProjectCreateWizard from "@/features/project/components/create/demo/DemoProjectCreateWizard";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_CREATE_TEXT } from "@/features/project/i18n/ko";
import { SYSTEM_ROLE_LABEL } from "@/shared/i18n/catalog/status";

export default function ProjectCreatePage() {
  const { currentUser } = useDemoStore();
  const { mode } = useAuth();
  if (!canCreateProject(currentUser)) {
    return (
      <NoAccess
        title={PROJECT_CREATE_TEXT.noAccessTitle}
        description={PROJECT_CREATE_TEXT.noAccessDescription}
        requiredRole={SYSTEM_ROLE_LABEL.user}
      />
    );
  }
  // api 모드는 서버 생성 선택지와 생성 API를 쓰는 화면, 데모 모드는 샘플 데이터로 시연하는 화면. 둘 다 Figma 5단계 디자인이다
  return mode === "api" ? <ServerProjectCreateWizard /> : <DemoProjectCreateWizard />;
}
