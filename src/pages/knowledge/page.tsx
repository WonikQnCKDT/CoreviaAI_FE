import { useSearchParams } from "react-router-dom";
import KnowledgeDocs from "@/features/knowledge/components/KnowledgeDocs";
import GlossaryTab from "@/features/knowledge/components/GlossaryTab";
import AiQuestionTab from "@/features/knowledge/components/AiQuestionTab";
import InfoTip from "@/components/ui/InfoTip";
import TabBar from "@/components/ui/TabBar";
import { KNOWLEDGE_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { KNOWLEDGE_PAGE_TEXT } from "@/features/knowledge/i18n/literal/page";
import { useAuth } from "@/features/auth/authContext";
import ServerKnowledgeHub from "@/features/knowledge/components/ServerKnowledgeHub";


type TabKey = "docs" | "glossary" | "qa";

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: "docs", icon: "ri-book-read-line", get label() { return KNOWLEDGE_TAB_TEXT.docs; } },
  { key: "glossary", icon: "ri-book-2-line", get label() { return KNOWLEDGE_TAB_TEXT.glossary; } },
  { key: "qa", icon: "ri-question-answer-line", get label() { return KNOWLEDGE_TAB_TEXT.qa; } },
];

const HELP_TEXT =
  () => KNOWLEDGE_PAGE_TEXT.peurojekteueseoMandeuleojinSanchulmulHoe;

export default function KnowledgePage() {
  const { mode } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  if (mode === "api") return <ServerKnowledgeHub />;
  const docId = searchParams.get("doc");
  const tabParam = searchParams.get("tab") as TabKey | null;
  const active: TabKey = docId ? "docs" : tabParam && TABS.some((t) => t.key === tabParam) ? tabParam : "docs";

  const changeTab = (key: TabKey) => {
    setSearchParams(key === "docs" ? {} : { tab: key });
  };

  return (
    <div className="space-y-4">
      <TabBar
        items={TABS.map((tab) => ({ key: tab.key, label: tab.label, icon: tab.icon }))}
        activeKey={active}
        onChange={(key) => changeTab(key as TabKey)}
        ariaLabel={KNOWLEDGE_TAB_TEXT.views}
        meta={
          <span className="flex items-center gap-1.5 text-[11px] text-foreground-500">
            <span className="whitespace-nowrap">{KNOWLEDGE_PAGE_TEXT.demoDeiteoJohoeGwonhaniIssneunMunseomanP}</span>
            <InfoTip text={HELP_TEXT()} label={KNOWLEDGE_PAGE_TEXT.jisikHeobeuAnnae} />
          </span>
        }
      />

      {active === "docs" && <KnowledgeDocs />}
      {active === "glossary" && <GlossaryTab />}
      {active === "qa" && <AiQuestionTab />}
    </div>
  );
}
