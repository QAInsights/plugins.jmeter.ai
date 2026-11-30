export function getReadingTime(content: string) {
  const wordsPerMinute = 200;
  const numberOfWords = content.split(/\s/g).length;
  const minutes = numberOfWords / wordsPerMinute;
  const readTime = Math.ceil(minutes);
  return `${readTime} min read`;
}

export function sortPosts(posts: any[]) {
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function filterDrafts(posts: any[]) {
  return posts.filter((post) => {
    if (import.meta.env.PROD) {
      return !post.data.draft;
    }
    return true;
  });
}

/**
 * Build a URL path for `/blog/tags/[...tag]/` that encodes each path segment
 * individually while preserving `/` separators used by Astro spread routes
 * (e.g., `CI/CD` -> `/blog/tags/CI/CD/`, `Load Testing` -> `/blog/tags/Load%20Testing/`).
 */
export function tagHref(tag: string): string {
  const encoded = tag
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `/blog/tags/${encoded}/`;
}

/** Count how many posts belong to each tag. */
export function getTagCounts(posts: Array<{ data: { tags?: string[] } }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.data.tags || []) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Return top tags sorted by frequency descending (tie-broken alphabetically),
 * excluding thin tags with fewer than `minPosts` posts.
 */
export function getPopularTags(
  posts: Array<{ data: { tags?: string[] } }>,
  limit = 10,
  minPosts = 2,
): string[] {
  return [...getTagCounts(posts).entries()]
    .filter(([, count]) => count >= minPosts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag);
}
