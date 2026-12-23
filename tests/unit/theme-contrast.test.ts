import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP_CSS } from '../../src/app/routes/static.ts';

/** The first block of variables is the light theme and the second the dark one. */
function theme(index: number): (name: string) => string {
  const block = [...APP_CSS.matchAll(/:root \{([^}]*)\}/g)][index]?.[1] ?? '';
  return (name) => {
    const value = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block)?.[1];
    assert.ok(value !== undefined, `--${name} is a six-digit colour`);
    return value;
  };
}

function luminance(colour: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(left: string, right: string): number {
  const [dark = 0, light = 0] = [luminance(left), luminance(right)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

for (const [index, name] of ['light', 'dark'].entries()) {
  test(`the ${name} theme keeps text and field borders readable`, () => {
    const colour = theme(index);
    for (const surface of ['bg', 'surface', 'surface-alt']) {
      for (const text of ['text', 'muted', 'accent']) {
        const ratio = contrast(colour(text), colour(surface));
        assert.ok(ratio >= 4.5, `${text} on ${surface} is ${ratio.toFixed(2)}`);
      }
    }
    for (const tone of ['danger', 'warn', 'good']) {
      const ratio = contrast(colour(tone), colour(`${tone}-soft`));
      assert.ok(ratio >= 4.5, `${tone} on its own background is ${ratio.toFixed(2)}`);
    }
    assert.ok(contrast(colour('accent-contrast'), colour('accent')) >= 4.5, 'button text');
    for (const surface of ['bg', 'surface']) {
      for (const edge of ['border-strong', 'focus']) {
        const ratio = contrast(colour(edge), colour(surface));
        assert.ok(ratio >= 3, `${edge} on ${surface} is ${ratio.toFixed(2)}`);
      }
    }
  });
}
