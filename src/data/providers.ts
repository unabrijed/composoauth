import type { Provider } from "../lib/context";

export const knownProviders: (Provider & { guideId: string })[] = [
  { id: "github", name: "GitHub", website: "https://github.com", identityUrl: "https://github.com", description: "Code hosting, repositories, issues, and developer collaboration.", icon: null, guideId: "github" },
  { id: "slack", name: "Slack", website: "https://slack.com", identityUrl: "https://slack.com", description: "Workplace messaging, channels, and app integrations.", icon: null, guideId: "slack" },
  { id: "gmail", name: "Gmail", website: "https://mail.google.com", identityUrl: "https://developers.google.com/workspace/gmail/api/guides", description: "Google's email service and Gmail API.", icon: null, guideId: "gmail" },
];
export function knownMatches(query: string) {
  const text = query.trim().toLowerCase();
  if (text.length < 2) return [];
  return knownProviders.filter((provider) => provider.name.toLowerCase().includes(text) || provider.website.toLowerCase().includes(text));
}
export function normalizeQuery(query: string) {
  let value = query.trim();
  // A message beginning with a domain can still contain a task. Only normalize whole URLs.
  if (/\s/.test(value)) return value;
  if (/^[\w-]+(?:\.[\w-]+)+(?:[/:?#]|$)/.test(value)) value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value); url.hash = "";
    return url.toString().replace(/\/$/, "");
  }
  return value;
}
