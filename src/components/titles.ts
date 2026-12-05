/** Each screen's browser title, so a tab, a bookmark or a screen reader names it (WCAG 2.4.2). */
export const TITLES: Record<string, string> = {
  '/welcome': 'Welcome',
  '/sign-in': 'Sign in',
  '/verify': 'Enter the code',
  '/account': 'Your name',
  '/company': 'Who do you drive for?',
  '/edit-rules': 'Detention rules',
  '/rules': 'Detention rules',
  '/location': 'Notice your stops',
  '/today': 'Today',
  '/paycheck': 'Claims',
  '/companies': 'Companies',
  '/company-policy': 'Company',
  '/add-load': 'Add today’s load',
  '/bol': 'Bill of lading',
  '/summary': 'Stop summary',
  '/settlement': 'Check a settlement',
  '/claim': 'Claim',
  '/claim-sheet': 'Claim',
  '/check-stops': 'Check your stops',
  '/history': 'Your stops',
};

/** A route name in the root stack ("claim", "(tabs)") as the screen's name, for a back button. */
export function titleOfRoute(route: { name: string; state?: { index?: number; routes: { name: string }[] } }): string | null {
  if (route.name === '(tabs)') {
    // The tab that was showing under the pushed screen (the first tab if none was ever chosen).
    const tab = route.state?.routes[route.state.index ?? 0]?.name ?? 'today';
    return TITLES[`/${tab}`] ?? null;
  }
  return TITLES[`/${route.name}`] ?? null;
}
