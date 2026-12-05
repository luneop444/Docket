/** Routes that don't slide in as a pushed page: the tabs, the launch redirect, and Welcome, the
 * first page. Onboarding steps push like every other page (Edward, 5 Dec: their own content
 * slide, with the page before cut away under it, read as broken next to the real push). */
export const NO_PUSH = new Set(['(tabs)', 'index', 'welcome']);
