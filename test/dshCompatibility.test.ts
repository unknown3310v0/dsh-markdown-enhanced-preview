import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import semver from 'semver'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
  engines?: { dsh?: string }
}

test('engines.dsh covers the supported 0.2.x, 0.3.x and 0.4.x releases', () => {
  const range = pkg.engines?.dsh
  assert.equal(typeof range, 'string')
  const supported = [
    '0.2.0-rc.1',
    '0.2.0-rc.2',
    '0.2.1-alpha.1',
    '0.2.1-rc.5',
    '0.2.2-alpha.2',
    '0.2.2-rc.5',
    '0.2.3-alpha.1',
    '0.2.3-alpha.4',
    '0.2.3',
    '0.3.0-rc.1',
    '0.3.0-rc.2',
    '0.3.0-rc.3',
    '0.3.0-rc.4',
    '0.3.0',
    '0.4.0-alpha.1',
    '0.4.0-alpha.2',
    '0.4.0-alpha.3',
    '0.4.0-rc.1',
    '0.4.0',
  ]
  // DSH evaluates engines.dsh with includePrerelease: true (dsh-app-boot).
  for (const version of supported) {
    assert.equal(semver.satisfies(version, range!, { includePrerelease: true }), true, `${version} should be accepted`)
  }
})

test('engines.dsh excludes unverified 0.1.x and 0.5+ releases', () => {
  const range = pkg.engines?.dsh
  const unsupported = ['0.1.7-rc.2', '0.5.0-alpha.1', '0.5.0', '1.0.0']
  for (const version of unsupported) {
    assert.equal(semver.satisfies(version, range!, { includePrerelease: true }), false, `${version} should stay outside the range`)
  }
})
