/** Default destination only: callers still enforce permissions and tenant visibility. */
export function workspaceHomeTab(businessType?: string): 'cashbook_home' | 'cashbook' | 'analytics' {
  return businessType === 'cashbook' ? 'cashbook_home' : 'analytics';
}

/** Ordered candidates; the shell filters these through all access and visibility gates. */
export function mobilePrimaryTabIds(
  businessType: string | undefined,
  role: string | undefined,
  servicePhoneUx: boolean,
): string[] {
  if (businessType === 'cashbook') return ['cashbook_home', 'cashbook'];
  if (servicePhoneUx)
    return role === 'Vendor'
      ? ['analytics', 'distribution', 'finance', 'inventory']
      : ['analytics', 'masters', 'invoices', 'quotations'];
  return role === 'Vendor'
    ? ['analytics', 'distribution', 'finance', 'inventory', 'settings']
    : ['analytics', 'masters', 'inventory', 'finance', 'quotations'];
}
