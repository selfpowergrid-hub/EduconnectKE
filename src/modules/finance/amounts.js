// Less than a cent is nothing: amounts that are divided over votes leave such rests.
export const isMore = (amount, than = 0) => amount - than > 0.005;

export const sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0);
