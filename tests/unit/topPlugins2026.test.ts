import { describe, expect, it } from 'vitest';
import pluginsData from '../../src/data/plugins_data.json';
import rankingsData from '../../src/data/top-plugins-2026.json';

describe('Top JMeter Plugins of 2026 snapshot', () => {
  it('keeps ten ranked plugins in rank order with descending scores', () => {
    expect(rankingsData.rankings).toHaveLength(10);
    expect(rankingsData.rankings.map((plugin) => plugin.rank)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(
      rankingsData.rankings.every(
        (plugin, index, rankings) => index === 0 || rankings[index - 1]!.score > plugin.score,
      ),
    ).toBe(true);
  });

  it('references catalog plugins and secure repository URLs', () => {
    const pluginIds = new Set(pluginsData.map((plugin) => plugin.id));
    const featured = [...rankingsData.rankings, rankingsData.honorary];

    for (const plugin of featured) {
      expect(pluginIds.has(plugin.id)).toBe(true);
      expect(plugin.repoUrl).toMatch(/^https:\/\//);
    }
  });

  it('keeps Feather Wand honorary and outside the ranked list', () => {
    expect(rankingsData.honorary.id).toBe('feather-wand-jmeter-ai-agent');
    expect(rankingsData.rankings.some((plugin) => plugin.id === rankingsData.honorary.id)).toBe(
      false,
    );
  });
});
