export function comparisonPanelExcluded(url: string): boolean {
  return /^\/(?:favourites|account|login|register|verify|forgot|reset|moderation)(?:[/?#]|$)/.test(url);
}
