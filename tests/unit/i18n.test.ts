import { describe, expect, it } from 'vitest';
import { formatMessage, pickLocale, swapLocale, useTranslations } from '../../src/i18n/utils';
import { ui } from '../../src/i18n/ui';

describe('pickLocale', () => {
  it('prefers a stored choice', () => {
    expect(pickLocale(['en-US'], 'ja')).toBe('ja');
  });
  it('picks Japanese for any ja variant', () => {
    expect(pickLocale(['ja-JP', 'en'])).toBe('ja');
    expect(pickLocale(['fr', 'JA'])).toBe('ja');
  });
  it('defaults to English', () => {
    expect(pickLocale(['zh-TW', 'fr'])).toBe('en');
    expect(pickLocale([], 'xx')).toBe('en');
  });
});

describe('swapLocale', () => {
  it('replaces the locale segment', () => {
    expect(swapLocale('/en/pdf/save-pages/', 'ja')).toBe('/ja/pdf/save-pages/');
  });
  it('respects a base path', () => {
    expect(swapLocale('/tools/ja/', 'en', '/tools/')).toBe('/tools/en/');
  });
  it('adds a locale when none is present', () => {
    expect(swapLocale('/', 'ja')).toBe('/ja/');
  });
});

describe('translations', () => {
  it('has the same keys in every language', () => {
    expect(Object.keys(ui.ja).sort()).toEqual(Object.keys(ui.en).sort());
  });
  it('fills placeholders', () => {
    expect(useTranslations('en')('save.selected', { n: 2, total: 5 })).toBe('2 of 5 selected');
    expect(useTranslations('ja')('save.selected', { n: 2, total: 5 })).toBe('5ページ中2ページを選択');
  });
});

describe('formatMessage plurals', () => {
  it('picks singular or plural by the value', () => {
    expect(formatMessage('{n} {n|file|files}', { n: 1 })).toBe('1 file');
    expect(formatMessage('{n} {n|file|files}', { n: 3 })).toBe('3 files');
  });
  it('keeps the template when filled with a placeholder', () => {
    expect(formatMessage('{n} {n|page|pages}', { n: '{n}' })).toBe('{n} {n|page|pages}');
  });
});
