import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import FamilyIcon from '../../src/components/shell/FamilyIcon.astro';
import ToolHeader from '../../src/components/ToolHeader.astro';
import ComingSoon from '../../src/components/tools/ComingSoon.astro';
import LangSwitch from '../../src/components/shell/LangSwitch.astro';

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe('ToolHeader', () => {
  it('puts the family name in front of the tool name', async () => {
    const html = await container.renderToString(ToolHeader, {
      props: { lang: 'en', family: 'PDF', tool: 'OCR', description: 'Extract text.' },
    });
    expect(html).toMatch(/<h1[^>]*><span[^>]*class="family[^"]*"[^>]*>PDF<\/span> OCR<\/h1>/);
    expect(html).toContain('Nothing is uploaded');
  });
  it('is localized', async () => {
    const html = await container.renderToString(ToolHeader, {
      props: { lang: 'ja', family: 'PDF', tool: '分割', description: '' },
    });
    expect(html).toContain('アップロードはされません');
  });
});

describe('FamilyIcon', () => {
  it.each(['pdf', 'video', 'audio', 'text'] as const)('renders the %s icon as decorative SVG', async (icon) => {
    const html = await container.renderToString(FamilyIcon, { props: { icon } });
    expect(html).toContain(`data-icon="${icon}"`);
    expect(html).toContain('aria-hidden="true"');
  });
});

describe('ComingSoon', () => {
  it('renders in Japanese', async () => {
    const html = await container.renderToString(ComingSoon, { props: { lang: 'ja' } });
    expect(html).toContain('準備中');
  });
});

describe('LangSwitch', () => {
  it('links to the same page in the other language', async () => {
    const html = await container.renderToString(LangSwitch, {
      props: { lang: 'en' },
      request: new Request('http://localhost/en/pdf/merge/'),
    });
    expect(html).toContain('href="/ja/pdf/merge/"');
    expect(html).toContain('日本語');
  });
});
