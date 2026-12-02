import { describe, it, expect } from 'vitest';
import { formatSeoTitle, formatSeoDescription } from '../../src/utils/seoMeta';

describe('formatSeoTitle', () => {
  it('returns titles within 60 chars unchanged', () => {
    const title = 'JMeter Plugins Directory | PerfAtlas';
    expect(formatSeoTitle(title)).toBe(title);
  });

  it('drops brand suffix when prefix alone fits within 60 chars', () => {
    const title = 'How to Load Test MQTT Protocol with JMeter for IoT | PerfAtlas';
    const formatted = formatSeoTitle(title);
    expect(formatted.length).toBeLessThanOrEqual(60);
    expect(formatted).toBe('How to Load Test MQTT Protocol with JMeter for IoT');
  });

  it('truncates long titles at word boundary without dangling punctuation', () => {
    const title =
      'Complete Practical Guide to Kafka Load Testing with Avro & Protobuf Schemas in JMeter | PerfAtlas';
    const formatted = formatSeoTitle(title);
    expect(formatted.length).toBeLessThanOrEqual(60);
    expect(formatted.endsWith('…')).toBe(true);
    expect(formatted).not.toMatch(/[\s\-|:]…$/);
  });
});

describe('formatSeoDescription', () => {
  it('returns descriptions within 155 chars unchanged', () => {
    const desc = 'Discover, search, and track modern JMeter plugins.';
    expect(formatSeoDescription(desc)).toBe(desc);
  });

  it('prefers ending at a complete sentence boundary when available', () => {
    const desc =
      'Discover Dummy Sampler by jmeter-plugins.org. Generate synthetic JMeter responses for debugging test plans without hitting live servers. Health score: 92/100 (Healthy).';
    const formatted = formatSeoDescription(desc);
    expect(formatted.length).toBeLessThanOrEqual(155);
    expect(formatted.endsWith('.')).toBe(true);
  });

  it('truncates cleanly at a word boundary with ellipsis when no sentence fits', () => {
    const desc =
      'Side-by-side JMeter comparison of two extraordinarily popular community plugins covering download velocity, GitHub repository health, JMeter compatibility, and CLI installation';
    const formatted = formatSeoDescription(desc);
    expect(formatted.length).toBeLessThanOrEqual(155);
    expect(formatted.endsWith('…')).toBe(true);
  });
});
