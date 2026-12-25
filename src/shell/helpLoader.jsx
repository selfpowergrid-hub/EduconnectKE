// The help window and its texts, fetched when help is first opened. Every department
// brings its own texts; those that belong to none are in helpTexts.js.
export const helpFor = (departments) => async () => {
  const [{ default: Help }, general, ...own] = await Promise.all([
    import('./Help'), import('./helpTexts'), ...departments.map((d) => d.help()),
  ]);
  const sections = [
    ...departments.map(({ label }, i) => ({ label, pages: own[i].pages, articles: own[i].articles })),
    { label: 'Signing in, printing and search', pages: general.pages, articles: general.articles },
  ];
  const HelpWithTexts = (props) => <Help sections={sections} {...props} />;
  return { default: HelpWithTexts };
};
