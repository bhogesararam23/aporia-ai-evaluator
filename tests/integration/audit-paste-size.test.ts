import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProject } from '../../src/persistence/repositories/projects.ts';
import {
  getWebsiteAudit,
  listWebsiteAudits,
} from '../../src/persistence/repositories/websiteAudits.ts';
import { csrfFrom, getPage, startTestServer, type TestServer } from '../helpers/http.ts';

/**
 * Pasted HTML arrives in a multipart *field*, and the multipart parser caps a field's length. When the cap was
 * 10,000 bytes and nobody looked at the truncation flag, a longer page was cut and then analysed as if the
 * operator had supplied only its beginning: checks "failed" for content that was in the paste.
 */
async function paste(server: TestServer, markup: string, label = 'Long page') {
  const project = createProject(
    server.db,
    {
      name: `Paste ${String(markup.length)}`,
      description: undefined,
      primaryDomain: undefined,
      targetEntity: null,
    },
    { actor: 'Ram', at: '2026-12-23T12:00:00.000Z' },
  );
  const id = project.project.id;
  const page = await getPage(server, `/projects/${id}/audits/new`);
  const body = new FormData();
  body.set('_csrf', csrfFrom(page.text));
  body.set('label', label);
  body.set('html', markup);
  const response = await fetch(`${server.url}/projects/${id}/audits`, {
    method: 'POST',
    headers: { cookie: page.cookie, origin: server.url },
    body,
    redirect: 'manual',
  });
  return { id, response };
}

test('a pasted page longer than 10,000 bytes is stored and analysed whole', async () => {
  const server = await startTestServer();
  try {
    const markup = `<!doctype html><html lang="en"><head><title>T</title></head><body><main><h1>Top</h1><p>${'word '.repeat(6000)}</p><p id="end">The end.</p></main></body></html>`;
    const { id, response } = await paste(server, markup);
    assert.equal(response.status, 303);
    const summary = listWebsiteAudits(server.db, id)[0];
    assert.ok(summary);
    const audit = getWebsiteAudit(server.db, id, summary.id);
    assert.equal(audit?.byteLength, Buffer.byteLength(markup));
    assert.equal(audit?.htmlSnapshot, markup);
  } finally {
    await server.close();
  }
});

test('a paste over the configured limit is refused, never cut', async () => {
  const server = await startTestServer();
  try {
    const { id, response } = await paste(server, 'x'.repeat(server.config.maxHtmlBytes + 1));
    assert.equal(response.status, 413);
    assert.equal(listWebsiteAudits(server.db, id).length, 0);
  } finally {
    await server.close();
  }
});

test('an over-long label is refused by its own rule rather than shortened', async () => {
  const server = await startTestServer();
  try {
    const { id, response } = await paste(server, '<html></html>', 'x'.repeat(12_000));
    assert.equal(response.status, 422);
    assert.equal(listWebsiteAudits(server.db, id).length, 0);
  } finally {
    await server.close();
  }
});
