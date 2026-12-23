import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listAuditEvents } from '../../src/persistence/audit.ts';
import { withProjectServer } from '../helpers/project-server.ts';

const ROBOTS = 'User-agent: *\nDisallow: /drafts/\n\nUser-agent: GPTBot\nDisallow: /\n';

test('a crawler-policy check is pasted, recorded, read back and exported', async () => {
  await withProjectServer(
    async ({ server, projectId, base, open, submit }) => {
      assert.match(await open(`${base}/crawler-policy`), /No crawler-policy checks yet/);
      assert.match(await open(`${base}/crawler-policy/new`), /value="https:\/\/example\.com\/"/);
      const created = await submit(`${base}/crawler-policy/new`, `${base}/crawler-policy`, {
        label: 'After redesign',
        siteUrl: 'https://example.com/',
        robotsText: ROBOTS,
        sitemapText: '',
        paths: '/drafts/one\r\n\r\nhttps://example.com/work',
      });
      assert.equal(created.status, 303, created.text.slice(0, 500));
      const path = created.location.split('?')[0] ?? '';
      const page = await open(created.location);
      assert.match(page, /Crawler-policy check recorded/);
      assert.match(page, /Line 5:\s*<span class="mono">Disallow: \/<\/span>/);
      assert.match(page, /Search crawlers are asked not to fetch \/drafts\/one/);
      assert.match(page, /does not mean a page is\s+crawled, indexed or cited/);
      assert.match(await open(`${base}/crawler-policy`), /After redesign/);

      const exported = JSON.parse(await open(`${path}/export.json`)) as { robotsText: string };
      // A browser submits textarea line breaks as CRLF; this client sent LF, and it must arrive unchanged.
      assert.equal(exported.robotsText, ROBOTS);
      assert.equal(listAuditEvents(server.db, projectId)[0]?.action, 'site_policy_audit.exported');
    },
    { primaryDomain: 'https://example.com/' },
  );
});

test('a sitemap alone is accepted, and robots rules are shown as not checked', async () => {
  await withProjectServer(async ({ base, open, submit }) => {
    const created = await submit(`${base}/crawler-policy/new`, `${base}/crawler-policy`, {
      label: 'Sitemap only',
      siteUrl: 'https://example.com/',
      robotsText: '   ',
      sitemapText: '<urlset><url><loc>https://example.com/</loc></url></urlset>',
      paths: '',
    });
    const page = await open(created.location);
    assert.match(page, /crawler rules were not checked/);
    assert.doesNotMatch(page, />Allowed</);
  });
});

test('invalid input is refused with the text preserved, and nothing is stored', async () => {
  await withProjectServer(async ({ server, base, submit }) => {
    const attempt = (fields: Record<string, string>) =>
      submit(`${base}/crawler-policy/new`, `${base}/crawler-policy`, {
        label: 'Check',
        siteUrl: 'https://example.com/',
        robotsText: ROBOTS,
        sitemapText: '',
        paths: '',
        ...fields,
      });
    for (const [fields, message] of [
      [{ robotsText: '' }, /Paste the robots\.txt text, a sitemap, or both/],
      [{ siteUrl: 'ftp://example.com' }, /Only HTTP and HTTPS/],
      [{ paths: 'https://other.example/a' }, /Not on this site: https:\/\/other\.example\/a/],
      [
        { paths: Array.from({ length: 21 }, (_unused, n) => `/${String(n)}`).join('\n') },
        /20 pages or fewer/,
      ],
      [{ label: '' }, /This field is required/],
    ] as const) {
      const result = await attempt(fields);
      assert.equal(result.status, 422);
      assert.match(result.text, message);
    }
    const kept = await attempt({ label: '' });
    assert.match(kept.text, /Disallow: \/drafts\//, 'the pasted text survives a refusal');
    assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM site_policy_audits').get()?.['n'], 0);
  });
});

test('pasted markup is shown as text', async () => {
  await withProjectServer(async ({ base, open, submit }) => {
    const created = await submit(`${base}/crawler-policy/new`, `${base}/crawler-policy`, {
      label: '<b>x</b>',
      siteUrl: 'https://example.com/',
      robotsText: 'User-agent: *\nDisallow: /"><script>alert(1)</script>',
      sitemapText: '',
      paths: '',
    });
    const page = await open(created.location);
    assert.doesNotMatch(page, /<script>|<b>x/);
  });
});

test('a check in another project is not reachable', async () => {
  await withProjectServer(async ({ base, open }) => {
    await open(`${base}/crawler-policy/spa_missing`, 404);
    await open(`${base}/crawler-policy/spa_missing/export.json`, 404);
  });
});
