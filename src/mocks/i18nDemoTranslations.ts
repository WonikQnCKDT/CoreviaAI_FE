/**
 * 데모 전용 번역(영어·번체). ERD 시드가 아니다: BE V29~V32의 FE 라벨은 text_en·text_zh_tw가 NULL이고,
 * 실제 번역은 관리자가 '다국어 라벨'에서 입력해 서버 라벨 묶음으로 내려온다.
 * 데모에서 언어 전환을 보여 주려고 메뉴·탭·상태·자주 쓰는 버튼만 채웠다. 나머지(긴 안내·힌트)는 비워 두어 한국어로 보인다.
 * ERD 시드(mocks/i18nLabels)에 있는 키는 여기에 두지 않는다.
 */

/** [영어, 번체]. 번체를 비우려면 생략한다 */
type Pair = readonly [en: string, zhTw?: string];

const group = (prefix: string, entries: Record<string, Pair>) =>
  Object.entries(entries).map(([name, [en, zhTw]]) => ({ labelKey: `${prefix}.${name}`, textEn: en, textZhTw: zhTw ?? "" }));

export interface DemoTranslation {
  labelKey: string;
  textEn: string;
  /** 빈 문자열이면 번체 미번역 */
  textZhTw: string;
}

export const demoTranslations: DemoTranslation[] = [
  ...group("menu", {
    projectCreate: ["Create project", "建立專案"],
    demoSettings: ["Demo settings", "示範設定"],
    home: ["CoreviaAI home", "CoreviaAI 首頁"],
    mainNav: ["Main menu", "主選單"],
    demoEnvironment: ["Demo environment", "示範環境"],
  }),
  ...group("menu.project", {
    nav: ["Project menu", "專案選單"],
    overview: ["Overview", "概覽"],
    missing: ["Possibly missed work", "疑似遺漏工作"],
    workPlan: ["Work plan", "工作計畫"],
    wbs: ["WBS", "WBS"],
    gantt: ["Gantt", "甘特圖"],
    kanban: ["Kanban", "看板"],
    wbsDraft: ["AI WBS draft", "AI WBS 草案"],
    issues: ["Issues & defects", "議題與缺陷"],
    collab: ["Collaboration docs", "協作文件"],
    meeting: ["Meeting notes", "會議紀錄"],
    board: ["Board", "公告欄"],
    deliverables: ["Deliverables & review", "產出物與驗收"],
    risk: ["AI risk", "AI 風險"],
    report: ["Weekly report", "週報"],
    settings: ["Members & settings", "成員與設定"],
  }),
  ...group("menu.mywork", {
    todo: ["TODO", "待辦"],
    approval: ["Approval requests", "核准請求"],
    calendar: ["Calendar", "行事曆"],
    journal: ["Work journal", "工作日誌"],
  }),
  ...group("menu.knowledge", {
    docs: ["Knowledge docs", "知識文件"],
    glossary: ["Glossary", "詞彙表"],
    qa: ["Ask AI", "詢問 AI"],
  }),
  ...group("menu.missing", {
    all: ["All", "全部"],
    meeting: ["Unregistered meeting actions"],
    unassigned: ["No assignee or due date"],
    overdue: ["Overdue", "已逾期"],
    stale: ["No progress recorded"],
  }),
  ...group("menu.view", {
    day: ["Day", "日"],
    week: ["Week", "週"],
    month: ["Month", "月"],
  }),
  ...group("menu.admin", {
    nav: ["Administration", "系統管理"],
    usersAndOrg: ["Users & organization", "使用者與組織"],
    users: ["Users", "使用者"],
    departments: ["Departments", "部門"],
    codes: ["Common codes", "共用代碼"],
    labels: ["Translations", "多語系標籤"],
    menus: ["Menus", "選單"],
    templates: ["Project templates", "專案範本"],
    errorLogs: ["Error logs", "錯誤日誌"],
    pmReassign: ["Reassign PM", "重新指派 PM"],
    accountRequests: ["Account requests", "帳號申請"],
    risk: ["AI & risk settings", "AI 與風險設定"],
    audit: ["Security & access logs", "安全與存取日誌"],
    adminOnly: ["System administrator", "系統管理員"],
  }),
  ...group("status.priority", {
    high: ["High", "高"],
    normal: ["Normal", "中"],
    low: ["Low", "低"],
  }),
  ...group("status.projectRole", {
    pm: ["PM", "PM"],
    biz: ["Business owner", "業務負責人"],
    dev: ["Developer", "開發人員"],
    qa: ["QA", "QA"],
  }),
  ...group("status.systemRole", {
    user: ["User", "一般使用者"],
    exec: ["Executive", "主管"],
    admin: ["System administrator", "系統管理員"],
  }),
  ...group("status.visibility", {
    company: ["Company-wide", "全公司公開"],
    department: ["Department", "部門公開"],
    members: ["Members only", "僅限成員"],
  }),
  ...group("status.stage", {
    analysis: ["Analysis", "分析"],
    design: ["Design", "設計"],
    dev: ["Development", "開發"],
    test: ["Test", "測試"],
    deploy: ["Deployment", "上線"],
  }),
  ...group("status.issueKind", {
    defect: ["Defect", "缺陷"],
    issue: ["Issue", "一般議題"],
    request: ["Request", "需求"],
  }),
  ...group("status.issueSeverity", {
    critical: ["Critical", "嚴重"],
    high: ["High", "高"],
    medium: ["Medium", "中"],
    low: ["Low", "低"],
  }),
  ...group("status.issue", {
    registered: ["Registered", "已登錄"],
    confirmed: ["Confirmed", "已確認"],
    fixing: ["Fixing", "處理中"],
    verifying: ["Verifying", "驗證中"],
    closed: ["Closed", "已結案"],
  }),
  ...group("status.deliverable", {
    pending: ["Not submitted", "未提交"],
    submitted: ["Awaiting review", "待驗收"],
    approved: ["Approved", "已核准"],
    rejected: ["Returned", "已退回"],
  }),
  ...group("status.taskFilter", {
    open: ["In progress", "進行中"],
    today: ["Today", "今天"],
    soon: ["Due soon", "即將到期"],
    late: ["Late", "延遲"],
    done: ["Done", "完成"],
    all: ["All", "全部"],
  }),
  ...group("status.projectFocus", {
    all: ["All projects", "全部專案"],
    ongoing: ["In progress", "進行中"],
    late: ["Late", "延遲"],
    done: ["Done", "完成"],
  }),
  ...group("notification.type", {
    assign: ["Assigned", "指派"],
    mention: ["Mention", "提及"],
    status: ["Status", "狀態"],
    due: ["Due", "到期"],
    deliverable: ["Review", "驗收"],
    missing: ["Missing", "遺漏"],
    risk: ["Risk", "風險"],
  }),
  ...group("notification", {
    title: ["Notifications", "通知"],
    unreadCount: ["{count} unread", "{count} 則未讀"],
    empty: ["No notifications.", "沒有通知。"],
  }),
  ...group("button", {
    add: ["Add", "新增"],
    approve: ["Approve", "核准"],
    cancel: ["Cancel", "取消"],
    close: ["Close", "關閉"],
    collapse: ["Collapse", "收合"],
    copy: ["Copy", "複製"],
    createIssue: ["New issue", "登錄議題"],
    createProject: ["Create project", "建立專案"],
    delete: ["Delete", "刪除"],
    edit: ["Edit", "編輯"],
    expand: ["Expand", "展開"],
    filterAll: ["All", "全部"],
    help: ["Help", "說明"],
    history: ["History", "歷程"],
    invite: ["Invite", "邀請"],
    logout: ["Log out", "登出"],
    markAllRead: ["Mark all read", "全部標為已讀"],
    nextStep: ["Next", "下一步"],
    no: ["No", "否"],
    notifications: ["Notifications", "通知"],
    previous: ["Back", "上一步"],
    register: ["Register", "登錄"],
    reject: ["Reject", "拒絕"],
    reset: ["Reset", "重設"],
    resetFilters: ["Reset filters", "重設篩選"],
    retry: ["Try again", "重試"],
    save: ["Save", "儲存"],
    saveChanges: ["Save changes", "儲存變更"],
    signIn: ["Sign in", "登入"],
    submit: ["Submit", "提交"],
    today: ["Today", "今天"],
    yes: ["Yes", "是"],
    writeJournal: ["Write journal"],
    writePost: ["Write post"],
  }),
  ...group("common.ui", {
    unassigned: ["Unassigned", "未指派"],
    comingSoonBadge: ["Coming soon", "準備中"],
    goToMyWork: ["Go to My work", "前往我的工作"],
    goToProjects: ["Projects", "專案列表"],
    notFoundTitle: ["Page not found", "找不到頁面"],
  }),
  ...group("layout.topbar", {
    progress: ["Progress", "進度"],
    currentStage: ["Current stage {stage}", "目前階段 {stage}"],
  }),
];
