import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { ADMIN_DEMOSETTINGSPAGE_TEXT } from "@/features/admin/i18n/literal/demoSettingsPage";

const MATRIX: { area: string; pm: string; dev: string; qa: string; biz: string }[] = [
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.eopmuBaejeongSujeongSakje; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.jeonche; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninEopmu; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninEopmu; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.wbsPyeonjipIljeongByeongyeong; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ganeung; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninEopmu; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninEopmu; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.hawijakeopChuga; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ganeung; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninDamdang; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninDamdang; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.bulga; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.kanbanSangtaeByeongyeong; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.jeonche; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninDamdang; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.boninDamdang; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.gyeolhamGeomjeungJonggyeol; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ilbanIsyuJonggyeol; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.jochi; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.geomjeungJonggyeol; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.sanchulmulSeunginBanryeo; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.geiteuSeunginjaJijeong; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.jechul; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.jechul; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.seunginBanryeo; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.dangyeJeonhwanGeiteu; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ganeung; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.bulga; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.bulga; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.geomsu; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.aiRiseukeuJeanSeungin; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ganeung; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
  { get area() { return ADMIN_DEMOSETTINGSPAGE_TEXT.membeoSeoljeong; }, get pm() { return ADMIN_DEMOSETTINGSPAGE_TEXT.ganeung; }, get dev() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; }, get qa() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; }, get biz() { return ADMIN_DEMOSETTINGSPAGE_TEXT.johoe; } },
];

export default function DemoSettingsPage() {
  const { resetDemo } = useDemoStore();
  const { signOut } = useAuth();
  /** 데모 데이터를 처음 상태로 돌리면 데모 로그인 세션도 지워지므로 로그아웃해 다시 로그인하게 한다 */
  const reset = async () => {
    resetDemo();
    await signOut();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-4 py-3">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-900">
          <i className="ri-flask-line" /> {ADMIN_DEMOSETTINGSPAGE_TEXT.demoJeonyongSeoljeong}</p>
        <p className="mt-1 text-[11.5px] leading-5 text-amber-800">
          {ADMIN_DEMOSETTINGSPAGE_TEXT.gwonhanHwakineulWihanGyejeongJeonhwanDog}</p>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-background-200 px-4 py-3">
          <h3 className="text-[13.5px] font-semibold text-foreground-950">{ADMIN_DEMOSETTINGSPAGE_TEXT.peurojekteuYeokhalbyeolGwonhanYoyak}</h3>
          <p className="mt-0.5 text-[11px] text-foreground-500">
            {ADMIN_DEMOSETTINGSPAGE_TEXT.hanSaramiPeurojekteumadaDareunYeokhaleul}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr>
                <th className="th">{ADMIN_DEMOSETTINGSPAGE_TEXT.eopmuYeongyeok}</th>
                <th className="th w-[150px]">PM</th>
                <th className="th w-[150px]">{ADMIN_DEMOSETTINGSPAGE_TEXT.gaebalja}</th>
                <th className="th w-[130px]">QA</th>
                <th className="th w-[150px]">{ADMIN_DEMOSETTINGSPAGE_TEXT.hyeoneopDamdangja}</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.area} className="border-b border-background-200 last:border-0">
                  <td className="td font-medium text-foreground-900">{row.area}</td>
                  <td className="td text-[12px] text-foreground-700">{row.pm}</td>
                  <td className="td text-[12px] text-foreground-700">{row.dev}</td>
                  <td className="td text-[12px] text-foreground-700">{row.qa}</td>
                  <td className="td text-[12px] text-foreground-700">{row.biz}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-background-200 bg-background-100 px-4 py-2.5 text-[10.5px] leading-4 text-foreground-500">
          {ADMIN_DEMOSETTINGSPAGE_TEXT.gyeongyeongjineunSosokBeomwiPeurojekteum}</div>
      </section>

      <section className="card">
        <div className="border-b border-background-200 px-4 py-3">
          <h3 className="text-[13.5px] font-semibold text-foreground-950">{ADMIN_DEMOSETTINGSPAGE_TEXT.demoDeiteo}</h3>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p className="max-w-xl text-[11.5px] leading-5 text-foreground-600">
            {ADMIN_DEMOSETTINGSPAGE_TEXT.peurojekteuEopmuIljiIsyuHoeuirokDeungDem}</p>
          <button type="button" className="btn-outline" onClick={() => void reset()}>
            <i className="ri-restart-line" /> {BUTTON_TEXT.resetDemoData}
          </button>
        </div>
      </section>

      <section className="card px-4 py-3.5">
        <h3 className="text-[13px] font-semibold text-foreground-950">{ADMIN_DEMOSETTINGSPAGE_TEXT.miyeongyeolHangmok}</h3>
        <ul className="mt-2 grid grid-cols-1 gap-1.5 text-[11.5px] leading-5 text-foreground-600 sm:grid-cols-2">
          <li className="flex gap-1.5"><i className="ri-close-line mt-0.5 text-rose-500" /> {ADMIN_DEMOSETTINGSPAGE_TEXT.siljeSeobeoInjeungSesyeonGwanri}</li>
          <li className="flex gap-1.5"><i className="ri-close-line mt-0.5 text-rose-500" /> {ADMIN_DEMOSETTINGSPAGE_TEXT.yeyakSilhaengSilsiganAlrimBalsong}</li>
          <li className="flex gap-1.5"><i className="ri-close-line mt-0.5 text-rose-500" /> {ADMIN_DEMOSETTINGSPAGE_TEXT.aiBunseokEnjinLlmApi}</li>
          <li className="flex gap-1.5"><i className="ri-close-line mt-0.5 text-rose-500" /> {ADMIN_DEMOSETTINGSPAGE_TEXT.pailSeobeoEoprodeuDaunrodeu}</li>
        </ul>
      </section>
    </div>
  );
}