// "Term 2", and "Term 2 2025" when it is not of this year.
export const nameOfTerm = ({ term, year }, thisYear) => (year === thisYear ? term : `${term} ${year}`);

export const rounded = (score) => `${Math.round(score)}%`;
