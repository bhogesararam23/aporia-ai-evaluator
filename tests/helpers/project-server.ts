/**
 * A running application with one project, for workflow tests that drive real forms.
 *
 * Every page these helpers open is checked for structural accessibility, so a new page cannot be covered by a
 * workflow test and still ship an unlabelled control.
 */
import assert from 'node:assert/strict';
import { createProject } from '../../src/persistence/repositories/projects.ts';
import { accessibilityViolations } from './dom-a11y.ts';
import {
  csrfFrom,
  getPage,
  locationOf,
  postForm,
  startTestServer,
  type TestServer,
} from './http.ts';

export interface ProjectServer {
  readonly server: TestServer;
  readonly projectId: string;
  /** Path prefix of the project, e.g. `/projects/prj_…`. */
  readonly base: string;
  readonly open: (path: string, status?: number) => Promise<string>;
  /** Load the page holding the form, then post `fields` to `action` with its real CSRF token. */
  readonly submit: (
    page: string,
    action: string,
    fields: Record<string, string>,
  ) => Promise<{ status: number; text: string; location: string }>;
}

export const CONTEXT = { actor: 'Ram', at: '2026-12-01T12:00:00.000Z' };

export async function withProjectServer(
  work: (app: ProjectServer) => Promise<void>,
  options: { readonly primaryDomain?: string } = {},
): Promise<void> {
  const server = await startTestServer();
  try {
    const project = createProject(
      server.db,
      {
        name: 'Workflow project',
        description: undefined,
        primaryDomain: options.primaryDomain,
        targetEntity: null,
      },
      CONTEXT,
    );
    const base = `/projects/${project.project.id}`;
    let cookie: string | undefined;
    const load = async (path: string) => {
      const page = await getPage(server, path, cookie);
      cookie = page.cookie;
      return page;
    };
    const checkPage = (path: string, text: string): void => {
      if (text.startsWith('<!doctype html>')) {
        assert.deepEqual(accessibilityViolations(text), [], `accessibility of ${path}`);
      }
    };
    await work({
      server,
      projectId: project.project.id,
      base,
      open: async (path, status = 200) => {
        const page = await load(path);
        assert.equal(page.response.status, status, `${path}: ${page.text.slice(0, 300)}`);
        // A downloaded file is not a page of the application; an exported record embeds JSON-LD in a script element.
        if (page.response.headers.get('content-disposition') === null) {
          checkPage(path, page.text);
        }
        return page.text;
      },
      submit: async (path, action, fields) => {
        const page = await load(path);
        assert.equal(page.response.status, 200, `${path} holds the form`);
        assert.ok(
          page.text.includes(`action="${action}"`),
          `${path} has a form posting to ${action}`,
        );
        const response = await postForm(server, action, page.cookie, csrfFrom(page.text), fields);
        const text = await response.text();
        checkPage(action, text);
        return {
          status: response.status,
          text,
          location: response.status === 303 ? locationOf(response) : '',
        };
      },
    });
  } finally {
    await server.close();
  }
}
