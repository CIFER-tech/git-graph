import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortCommits, layout } from '../graph.js';
import { History } from '../history.js';

const c = (sha, date, ...parents) => ({ sha, date, parents });

test('日時がずれていても子が親より上になる', () => {
  const result = sortCommits([c('parent', 5), c('child', 1, 'parent')]);
  assert.deepEqual(result.map(x => x.sha), ['child', 'parent']);
});

test('分岐と合流の線', () => {
  const rows = layout([c('m', 4, 'a', 'b'), c('a', 3, 'base'), c('b', 2, 'base'), c('base', 1)]);
  assert.deepEqual(rows.map(r => r.col), [0, 0, 1, 0]);
  assert.deepEqual(rows[0].bottom, [[0, 0], [0, 1]]);
  assert.deepEqual(rows[3].top, [[0, 0], [1, 0]]);
});

test('各行の下端と次の行の上端がつながる', () => {
  const rows = layout([c('x', 5, 'b'), c('m', 4, 'a', 'b'), c('a', 3, 'b'), c('b', 2)]);
  for (let i = 1; i < rows.length; i++) {
    const ends = new Set(rows[i - 1].bottom.map(s => s[1]));
    const starts = new Set(rows[i].top.map(s => s[0]));
    assert.deepEqual([...starts].sort(), [...ends].sort());
  }
});

test('続きを読むまで割り込む可能性のある行は出さない', async () => {
  const all = { h1: [c('h1', 10, 'p1')], h2: [c('h2', 3)], p1: [c('p1', 9)] };
  const history = new History(['h1', 'h2'], async sha => all[sha]);
  await history.start();
  assert.deepEqual(history.visible().map(x => x.sha), ['h1']);
  await history.more();
  assert.deepEqual(history.visible().map(x => x.sha), ['h1', 'p1', 'h2']);
});
