// Whether this is the app on a school's own computer, which works without internet (school-computer/).
// Said when it is built: tools/school-computer/pack.mjs.
export const AT_SCHOOL = import.meta.env.VITE_SCHOOL_COMPUTER === 'yes';
