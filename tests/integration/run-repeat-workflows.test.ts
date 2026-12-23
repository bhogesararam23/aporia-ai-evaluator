import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'parse5';
import { attrs, elements } from '../helpers/dom-a11y.ts';
import { seedQuerySet, seedRun } from '../helpers/evaluation-fixture.ts';
import { withProjectServer } from '../helpers/project-server.ts';

/** What a browser would send for the form on a page posting to `action`. */
function formValues(page: string, action: string): Record<string, string> {
  const form = elements(parse(page)).find(
    (element) => element.tagName === 'form' && attrs(element).get('action') === action,
  );
  assert.ok(form !== undefined, 'the form is on the page');
  const values: Record<string, string> = {};
  for (const control of elements(form)) {
    const name = attrs(control).get('name');
    if (name === undefined || name === '_csrf') continue;
    if (control.tagName === 'input') values[name] = attrs(control).get('value') ?? '';
    if (control.tagName === 'textarea') {
      const text = control.childNodes[0];
      values[name] = text !== undefined && 'value' in text ? text.value : '';
    }
    if (control.tagName === 'select') {
      const chosen = elements(control).find((option) => attrs(option).has('selected'));
      values[name] = (chosen && attrs(chosen).get('value')) ?? '';
    }
  }
  return values;
}

test('repeating a run fills in what must match, and the result is comparable', async () => {
  await withProjectServer(async ({ server, projectId, base, open, submit }) => {
    const set = seedQuerySet(server.db, projectId);
    const first = seedRun(server.db, projectId, set, [{ presence: 'MENTIONED' }], {
      name: 'First',
      finalize: true,
    });
    assert.match(await open(`${base}/runs/${first.runId}`), /Repeat this run/);
    const formPage = `${base}/runs/new?from=${first.runId}`;
    const page = await open(formPage);
    assert.match(page, /Filled in from “First”/);
    const values = formValues(page, `${base}/runs`);
    assert.equal(values['name'], '', 'the name belongs to the new run');

    const again = await submit(formPage, `${base}/runs`, { ...values, name: 'Second' });
    assert.equal(again.status, 303, again.text);
    assert.match(await open(again.location), /Same recorded conditions as\s+<a[^>]*>First</);

    const changed = await submit(formPage, `${base}/runs`, {
      ...values,
      name: 'Third',
      conditions: 'Signed in.',
    });
    const third = await open(changed.location);
    assert.match(third, /Not comparable with\s+<a[^>]*>First</);
    assert.match(third, /The recorded conditions differ/);
    assert.match(third, new RegExp(`runs/new\\?from=${first.runId}`));
    const missing = await fetch(`${server.url}${base}/runs/new?from=run_none`);
    assert.equal(missing.status, 404);
  });
});

test('the capture file lists open questions, and cannot be imported until it is filled in', async () => {
  await withProjectServer(async ({ server, projectId, base, open, submit }) => {
    const set = seedQuerySet(server.db, projectId, ['What is it?', 'Who made it?', 'Where?']);
    const { runId } = seedRun(server.db, projectId, set, [{}]);
    const path = `${base}/runs/${runId}`;
    const rows = JSON.parse(await open(`${path}/capture-template.json`)) as Record<
      string,
      unknown
    >[];
    assert.deepEqual(
      rows.map((row) => [row['query_ordinal'], row['question']]),
      [
        [2, 'Who made it?'],
        [3, 'Where?'],
      ],
    );
    const send = (value: unknown) =>
      submit(path, `${path}/import`, { json: JSON.stringify(value) });
    assert.equal((await send(rows)).status, 422);

    const filled = rows.map((row) => ({
      ...row,
      status: 'COMPLETED',
      captured_at: '2026-12-01T10:00:00Z',
      answer_text: 'An answer.',
      citation_capture: 'NOT_SHOWN',
    }));
    const done = await send(filled);
    assert.equal(done.status, 303, done.text);
    assert.deepEqual(JSON.parse(await open(`${path}/capture-template.json`)), []);
  });
});
