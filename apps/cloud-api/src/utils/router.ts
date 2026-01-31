export type RouteMatch = {
  params: Record<string, string>;
};

export const matchPath = (
  pattern: string,
  path: string,
): RouteMatch | null => {
  const patternSegments = pattern.split("/").filter(Boolean);
  const pathSegments = path.split("/").filter(Boolean);
  if (patternSegments.length !== pathSegments.length) {
    return null;
  }
  const params: Record<string, string> = {};
  for (let i = 0; i < patternSegments.length; i += 1) {
    const token = patternSegments[i];
    const segment = pathSegments[i];
    if (token.startsWith(":")) {
      params[token.slice(1)] = decodeURIComponent(segment);
      continue;
    }
    if (token !== segment) {
      return null;
    }
  }
  return { params };
};
