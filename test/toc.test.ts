import assert from 'node:assert/strict'
import test from 'node:test'
import { pickActiveHeadingIndex, TOC_ACTIVE_THRESHOLD } from '../src/client/toc'

test('pickActiveHeadingIndex follows the reference 100px threshold', () => {
  assert.equal(TOC_ACTIVE_THRESHOLD, 100)
  assert.equal(pickActiveHeadingIndex([]), -1)
  assert.equal(pickActiveHeadingIndex([-200, 50, 120]), 1)
  assert.equal(pickActiveHeadingIndex([-60, 40, 80]), 2)
  assert.equal(pickActiveHeadingIndex([120, 200]), 0)
  assert.equal(pickActiveHeadingIndex([-10, 100, 101], { threshold: 100 }), 1)
  assert.equal(pickActiveHeadingIndex([-10, 100], { threshold: 50 }), 0)
})

test('pickActiveHeadingIndex handles the scroll bottom and missing headings', () => {
  assert.equal(pickActiveHeadingIndex([-200, 50, 300], { atBottom: true }), 2)
  assert.equal(pickActiveHeadingIndex([-200, Number.NaN, 50]), 2)
  assert.equal(pickActiveHeadingIndex([Number.NaN], { atBottom: true }), -1)
})
