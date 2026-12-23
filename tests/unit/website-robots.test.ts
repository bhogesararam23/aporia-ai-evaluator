import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  evaluateRobots,
  normaliseRobotsPath,
  parseRobots,
  robotsPatternMatches,
  ROBOTS_PARSE_LIMIT_BYTES,
} from '../../src/website/robots.ts';

function allowed(text: string, agent: string, path: string): boolean {
  return evaluateRobots(parseRobots(text), agent, path).allowed;
}

test('the longest matching rule wins, and Allow wins a tie', () => {
  const text = [
    'User-agent: foobot',
    'Allow: /example/page/',
    'Disallow: /example/page/disallowed.gif',
    'Disallow: /tie',
    'Allow: /tie',
  ].join('\n');
  assert.equal(allowed(text, 'foobot', '/example/page/a.html'), true);
  assert.equal(allowed(text, 'foobot', '/example/page/disallowed.gif'), false);
  assert.equal(allowed(text, 'foobot', '/tie'), true);
  const decision = evaluateRobots(parseRobots(text), 'foobot', '/example/page/disallowed.gif');
  assert.equal(decision.rule?.line, 3);
});

test('a named group replaces the wildcard group instead of adding to it', () => {
  const text = 'User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /private/\n';
  assert.equal(allowed(text, 'gptbot', '/public'), true);
  assert.equal(allowed(text, 'GPTBot', '/private/x'), false);
  assert.equal(allowed(text, 'OtherBot', '/public'), false);
  assert.equal(evaluateRobots(parseRobots(text), 'GPTBot', '/public').groupMatch, 'NAMED');
});

test('groups naming the same crawler are combined, and consecutive names share one group', () => {
  const text = [
    'User-agent: a',
    'User-agent: b',
    'Disallow: /one',
    'User-agent: a',
    'Disallow: /two',
  ].join('\r\n');
  assert.equal(allowed(text, 'a', '/one'), false);
  assert.equal(allowed(text, 'a', '/two'), false);
  assert.equal(allowed(text, 'b', '/one'), false);
  assert.equal(allowed(text, 'b', '/two'), true);
});

test('no matching group means no restriction, and an empty Disallow restricts nothing', () => {
  assert.equal(
    evaluateRobots(parseRobots('User-agent: x\nDisallow: /'), 'y', '/').groupMatch,
    'NONE',
  );
  assert.equal(allowed('User-agent: x\nDisallow: /', 'y', '/'), true);
  assert.equal(allowed('User-agent: *\nDisallow:', 'y', '/anything'), true);
  assert.equal(allowed('', 'y', '/anything'), true);
});

test('robots.txt itself is always allowed', () => {
  assert.equal(allowed('User-agent: *\nDisallow: /', 'y', '/robots.txt'), true);
});

test('wildcards and the end anchor match as RFC 9309 describes', () => {
  assert.equal(robotsPatternMatches('/*.gif$', '/images/a.gif'), true);
  assert.equal(robotsPatternMatches('/*.gif$', '/images/a.gif?x=1'), false);
  assert.equal(robotsPatternMatches('/this/*/exactly', '/this/is/really/exactly/so'), true);
  assert.equal(robotsPatternMatches('/fish$', '/fish'), true);
  assert.equal(robotsPatternMatches('/fish$', '/fishing'), false);
  assert.equal(robotsPatternMatches('/a*a$', '/a'), false, 'the parts may not overlap');
  assert.equal(robotsPatternMatches('*', '/anything'), true);
});

test('a pattern full of wildcards cannot make matching slow', () => {
  const started = performance.now();
  assert.equal(robotsPatternMatches(`/${'a*'.repeat(2000)}b$`, `/${'a'.repeat(20_000)}`), false);
  assert.ok(performance.now() - started < 1000);
});

test('equivalent spellings of a path compare equal, and an encoded slash stays encoded', () => {
  assert.equal(normaliseRobotsPath('/foo/bar/ツ'), '/foo/bar/%E3%83%84');
  assert.equal(normaliseRobotsPath('/%7ejoe'), '/~joe');
  assert.equal(normaliseRobotsPath('/a%2fb'), '/a%2Fb');
  assert.equal(allowed('User-agent: *\nDisallow: /caf%C3%A9', 'x', '/café'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /a/b', 'x', '/a%2Fb'), true);
});

test('comments, a byte-order mark and version suffixes are tolerated', () => {
  const text = '\uFEFFuser-agent : ExampleBot/2.1 # main bot\nDISALLOW: /x # no\n';
  assert.equal(allowed(text, 'examplebot', '/x'), false);
});

test('a sitemap line does not split a group', () => {
  const file = parseRobots(
    'User-agent: a\nSitemap: https://example.com/s.xml\nUser-agent: b\nDisallow: /x',
  );
  assert.equal(file.groups.length, 1);
  assert.deepEqual(file.sitemaps, [{ url: 'https://example.com/s.xml', line: 2 }]);
});

test('lines that have no effect are reported with their line number', () => {
  const file = parseRobots(
    'Disallow: /early\nUser-agent: *\nDisalow: /typo\nCrawl-delay: 5\nno colon\nDisallow: private\nUser-agent:',
  );
  assert.deepEqual(
    file.notes.map((entry) => [entry.code, entry.line]),
    [
      ['RULE_OUTSIDE_GROUP', 1],
      ['UNKNOWN_DIRECTIVE', 3],
      ['NON_STANDARD_DIRECTIVE', 4],
      ['MISSING_COLON', 5],
      ['UNANCHORED_PATTERN', 6],
      ['EMPTY_USER_AGENT', 7],
    ],
  );
});

test('text past the parse limit is ignored at a line boundary and disclosed', () => {
  const padding = `# ${'x'.repeat(1000)}\n`.repeat(Math.ceil(ROBOTS_PARSE_LIMIT_BYTES / 1003) + 1);
  const file = parseRobots(`User-agent: *\nDisallow: /a\n${padding}Disallow: /b\n`);
  assert.equal(file.exceedsParseLimit, true);
  assert.deepEqual(
    file.groups[0]?.rules.map((rule) => rule.pattern),
    ['/a'],
  );
});
