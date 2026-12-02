import { test } from 'node:test';
import assert from 'node:assert/strict';
import { query, value } from '../src/search/jsonpath.js';
import {
  humanTime, msToTimestamp, normalizeThumbnail, parseDuration, parseNumbers,
  parsePlaylistLastUpdateTime, parseSubCountLabel
} from '../src/search/util.js';

const doc = {
  a: { title: { text: 't1' }, list: [{ id: 1 }, { id: 2 }], nested: { title: { text: 't2' } } },
  contents: [{ x: 1 }, { x: 2 }],
  b: [{ k: { v: 'first' } }, { k: { v: 'second' } }]
};

test('jsonpath: recursive descent, child, wildcard, index', () => {
  assert.deepEqual(query(doc, '$..title..text'), ['t1', 't2']);
  assert.equal(value(doc, '$..title..text'), 't1');
  assert.deepEqual(query(doc, '$..contents.*'), [{ x: 1 }, { x: 2 }]);
  assert.deepEqual(query(doc, '$..list[1]'), [{ id: 2 }]);
  assert.deepEqual(query(doc, '$..b[0]..v'), ['first']);
  assert.deepEqual(query(doc, '$..a.list[0].id'), [1]);
  assert.deepEqual(query(doc, '$..missing'), []);
  assert.equal(value(doc, '$..missing..deeper'), undefined);
  assert.throws(() => query(doc, '$..a[?(@.x)]'), SyntaxError);
});

test('duration', () => {
  assert.equal(parseDuration('4:13').seconds, 253);
  assert.equal(parseDuration('1:02:03').seconds, 3723);
  assert.equal(parseDuration('Kesto: 1.07.54').timestamp, '1:07:54');
  assert.equal(parseDuration('').seconds, 0);
  assert.equal(msToTimestamp(253_000), '4:13');
  assert.equal(msToTimestamp(3_723_000), '1:02:03');
});

test('numbers', () => {
  assert.deepEqual(parseNumbers('312 videos -10k dollars'), [312, -10_000]);
  assert.equal(parseSubCountLabel('102M subscribers'), 102_000_000);
  assert.equal(parseSubCountLabel('5.33m subscribers'), 5_330_000);
  assert.equal(parseSubCountLabel('12K subscribers'), 12_000);
});

test('thumbnail', () => {
  assert.equal(normalizeThumbnail('//i.ytimg.com/vi/x/default.jpg?sqp=1'), 'https://i.ytimg.com/vi/x/hqdefault.jpg');
  assert.equal(normalizeThumbnail(['http://a/b.jpg']), 'https://a/b.jpg');
  assert.equal(normalizeThumbnail(undefined), undefined);
});

test('playlist last update', () => {
  const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  assert.equal(parsePlaylistLastUpdateTime('Updated 2 days ago'), ymd(new Date(Date.now() - 2 * 86_400_000)));
  assert.equal(parsePlaylistLastUpdateTime('Updated yesterday'), ymd(new Date(Date.now() - 86_400_000)));
  assert.equal(parsePlaylistLastUpdateTime('Last updated on Jun 25, 2018'), '2018-6-25');
  assert.equal(parsePlaylistLastUpdateTime('???'), '');
});

test('humanTime', () => {
  assert.equal(humanTime(new Date(Date.now() - 3 * 86_400_000)), '3 days ago');
  assert.equal(humanTime(new Date(Date.now() - 86_400_000 * 800)), '2 years ago');
});
