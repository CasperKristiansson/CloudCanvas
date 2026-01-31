export const normalizeTitle = (input: string): string =>
  input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

export const normalizeTag = (input: string): string =>
  input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
