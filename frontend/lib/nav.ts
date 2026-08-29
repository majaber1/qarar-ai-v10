// Shared primary-navigation link list, used by both the top header (AppHeader) and the
// persistent sidebar (AppSidebar) so the two never drift out of sync.
export type NavLink = [href: string, label: string];

export function buildNavLinks(t: (ar: string, en: string) => string, isPlatformAdmin: boolean): NavLink[] {
  const links: NavLink[] = [
    ['/project', t('لوحة القيادة', 'Dashboard')],
    ['/executive', t('مكتب التنفيذي', 'Executive office')],
    ['/knowledge', t('أدلة القرار', 'Decision evidence')],
    ['/developer', t('إدارة النظام', 'System administration')],
    ['/subscriptions', t('الاشتراكات', 'Subscriptions')],
  ];
  if (isPlatformAdmin) {
    links.push(['/admin', t('إدارة المنصة', 'Platform admin')]);
  }
  return links;
}
