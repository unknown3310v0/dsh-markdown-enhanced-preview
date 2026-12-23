/**
 * Repository preflight checks for dsh-markdown-enhanced-preview.
 *
 * `npm run check` builds, runs the unit tests, then runs this file. It verifies
 * the manifest, bundle patch row, exported files, locale metadata and detail
 * documents, README file links, asset limits, build outputs, and the exact
 * file list npm would pack. No network access is needed.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
let passed = 0

function check(condition, message) {
  if (condition) passed += 1
  else failures.push(message)
}

function filePath(relative) {
  return join(ROOT, relative)
}

function exists(relative) {
  return existsSync(filePath(relative))
}

function read(relative) {
  return readFileSync(filePath(relative), 'utf8')
}

function normalizeExport(value) {
  return typeof value === 'string' ? value.replace(/^\.\//u, '') : ''
}

function safeRelative(baseFile, target) {
  if (target === '' || target.startsWith('/') || target.startsWith('\\')) return undefined
  if (/^[a-z][a-z\d+.-]*:/iu.test(target)) return undefined
  const resolved = join(dirname(baseFile), target)
  if (resolved.startsWith('..')) return undefined
  return resolved
}

const pkg = JSON.parse(read('package.json'))

check(/^[a-z][a-z0-9._-]*$/u.test(pkg.name), 'package.json has a valid package name')
check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(pkg.version ?? ''), 'package.json has a semver version')
check(typeof pkg.description === 'string' && pkg.description.trim() !== '', 'package.json has a description')
check(pkg.license === 'MIT' && exists('LICENSE'), 'MIT license field and LICENSE file are present')

const nodeEngine = pkg.engines?.node
const dshEngine = pkg.engines?.dsh
check(typeof nodeEngine === 'string' && nodeEngine.trim() !== '', 'package.json declares engines.node')
check(typeof dshEngine === 'string' && dshEngine.trim() !== '', 'package.json declares engines.dsh')

const repositoryUrl = typeof pkg.repository?.url === 'string'
  ? pkg.repository.url.replace(/^git\+/u, '').replace(/\.git$/u, '')
  : ''
const repository = /^https:\/\/github\.com\/([^/]+)\/([^/]+)$/u.exec(repositoryUrl)
check(pkg.repository?.type === 'git' && repository !== null, 'package.json repository points to GitHub')
if (repository !== null) {
  const slug = `${repository[1]}/${repository[2]}`
  check(pkg.homepage === `https://github.com/${slug}#readme`, 'package.json homepage matches the GitHub repository')
  check(pkg.bugs?.url === `https://github.com/${slug}/issues`, 'package.json bugs URL matches the GitHub repository')
}

for (const entry of ['lib', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'README.md', 'docs']) {
  check(Array.isArray(pkg.files) && pkg.files.includes(entry), `package.json files includes ${entry}`)
}

check(pkg.dsh?.bundle?.patch === './cordis.patch.yml', 'dsh.bundle.patch is declared')
check(pkg.dsh?.client?.platform === 'web', 'dsh.client.platform is web')
const inject = Array.isArray(pkg.dsh?.client?.inject) ? pkg.dsh.client.inject : []
check(inject.includes('@deepseek-ai/dsh-client-ui-sidebar-documentpreview'), 'client injects the document preview package')
check(inject.includes('@deepseek-ai/dsh-client-ui-primitives'), 'client injects the UI primitives package')

const exportedFiles = [normalizeExport(pkg.main), normalizeExport(pkg.icon)]
for (const value of Object.values(pkg.exports ?? {})) {
  if (typeof value === 'string' && !value.includes('*')) exportedFiles.push(normalizeExport(value))
}
for (const target of exportedFiles.filter(Boolean)) {
  check(exists(target), `exported file exists: ${target}`)
}

const lock = JSON.parse(read('package-lock.json'))
check(lock.name === pkg.name && lock.version === pkg.version, 'package-lock.json name/version match package.json')
check(lock.packages?.['']?.name === pkg.name && lock.packages?.['']?.version === pkg.version,
  'package-lock.json root package name/version match package.json')

let patchRows = []
try {
  const patch = parseYaml(read('cordis.patch.yml'))
  patchRows = Array.isArray(patch)
    ? patch.flatMap(layer => Array.isArray(layer?.insert) ? layer.insert : [])
    : []
} catch (error) {
  failures.push(`cordis.patch.yml is valid YAML: ${error.message}`)
}
const row = patchRows.find(candidate => candidate?.name === pkg.name)
check(row !== undefined, 'cordis.patch.yml inserts a row for this package')
check(typeof row?.id === 'string' && row.id.trim() !== '', 'cordis.patch.yml row has an id')

const iconPath = normalizeExport(pkg.icon)
if (exists(iconPath)) {
  check(statSync(filePath(iconPath)).size <= 256 * 1024, 'icon is at most 256 KiB')
  if (iconPath.endsWith('.svg')) {
    const svg = read(iconPath)
    check(/<svg[\s>]/iu.test(svg), 'icon is an SVG document')
    check(!/<script\b|foreignObject\b|<image\b|<style\b|<animate\b|on[a-z]+\s*=/iu.test(svg),
      'icon SVG has no scripts, embedded images, styles, or animation')
  }
}

for (const language of ['en', 'zh']) {
  const meta = JSON.parse(read(`locale/${language}.json`)).meta ?? {}
  check(typeof meta.title === 'string' && meta.title.trim() !== '', `${language} locale has meta.title`)
  check(typeof meta.description === 'string' && meta.description.trim() !== '', `${language} locale has meta.description`)
  check(typeof meta.detail === 'string' && meta.detail.trim() !== '', `${language} locale declares meta.detail`)
  if (typeof meta.detail !== 'string') continue
  check(/^docs\/[A-Za-z0-9._-]+\.(?:md|markdown)$/u.test(meta.detail), `${language} meta.detail is a portable docs Markdown path`)
  if (!exists(meta.detail)) {
    failures.push(`${language} meta.detail file exists: ${meta.detail}`)
    continue
  }
  const lines = read(meta.detail).replace(/^\uFEFF/u, '').split(/\r?\n/u)
    .map(line => line.trim()).filter(Boolean)
  check(lines.length === 1, `${language} detail document is exactly one image line`)
  const image = /^!\[([^\]]+)\]\(([^)\s]+)\)$/u.exec(lines[0] ?? '')
  check(image !== null, `${language} detail document uses one Markdown image`)
  if (image !== null) {
    check(image[1].trim() !== '', `${language} detail image has alternative text`)
    const imagePath = safeRelative(meta.detail, image[2])
    check(imagePath !== undefined && exists(imagePath), `${language} detail image exists: ${image[2]}`)
    if (imagePath !== undefined && exists(imagePath)) {
      check(statSync(filePath(imagePath)).size <= 5 * 1024 * 1024, `${language} detail image is at most 5 MiB`)
      if (imagePath.endsWith('.svg')) {
        const svg = read(imagePath)
        check(!/<script\b|foreignObject\b|on[a-z]+\s*=/iu.test(svg), `${language} detail image SVG is self-contained`)
      }
    }
  }
}

const readme = read('README.md')
check(readme.includes(`add ${pkg.name}`), 'README shows the npm install command')
for (const match of readme.matchAll(/!?\[[^\]]*\]\(([^)\n]+)\)/gu)) {
  let target = match[1].trim()
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1)
  target = target.replace(/\s+(?:"[^"]*"|'[^']*')\s*$/u, '').trim()
  if (/^(?:https?:|mailto:|#|\/)/iu.test(target)) continue
  let decoded
  try {
    decoded = decodeURIComponent(target.split('#')[0].split('?')[0])
  } catch {
    failures.push(`README link has valid URI encoding: ${target}`)
    continue
  }
  if (decoded !== '') check(exists(decoded), `README link target exists: ${target}`)
}

const changelogPath = 'CHANGELOG.md'
if (!exists(changelogPath)) {
  failures.push('CHANGELOG.md exists')
} else {
  check(read(changelogPath).includes(`## [${pkg.version}]`), `CHANGELOG.md has an entry for ${pkg.version}`)
}

const publicDocs = ['README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'docs/DETAIL.md', 'docs/DETAIL.en.md']
  .filter(exists)
for (const doc of publicDocs) {
  check(!/\.zte\.com\.cn|公司镜像|本机默认/u.test(read(doc)),
    `public document has no internal environment details: ${doc}`)
}

if (exists('lib/index.js')) {
  const host = read('lib/index.js')
  check(host.includes(pkg.name), 'built host half declares the package identity')
} else {
  failures.push('lib/index.js exists (run npm run build first)')
}
if (exists('lib/client.js')) {
  const client = read('lib/client.js')
  check(client.startsWith('window.__ModuleLoader__.load('), 'built client half uses the module-loader wrapper')
  check(client.includes(`id: ${JSON.stringify(pkg.name)}`), 'built client half registers under the package name')
  check(client.includes(`${pkg.name}/enhanced`), 'built client half registers the enhanced renderer id')
  check(client.includes('sidebar.right.tab.document'), 'built client half registers the document slot')
  check(client.includes('dsh-client-ui-primitives'), 'built client half references the host Markdown primitives')
} else {
  failures.push('lib/client.js exists (run npm run build first)')
}

try {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const stdout = execFileSync(npm, ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: {
      ...process.env,
      npm_config_cache: join(ROOT, '.npm-cache'),
      npm_config_logs_dir: join(ROOT, '.npm-cache', '_logs'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const lines = stdout.split(/\r?\n/u)
  const start = lines.findIndex(line => line.trimStart().startsWith('['))
  if (start === -1) throw new Error('npm pack returned no JSON')
  const packed = JSON.parse(lines.slice(start).join('\n'))[0]
  const names = packed.files.map(entry => entry.path)
  for (const required of [
    'package.json', 'lib/index.js', 'lib/client.js', 'cordis.patch.yml',
    'locale/en.json', 'locale/zh.json', 'icon.svg', 'README.md', 'LICENSE',
    'docs/DETAIL.md', 'docs/DETAIL.en.md', 'docs/preview.svg',
  ]) {
    check(names.includes(required), `npm pack includes ${required}`)
  }
  for (const forbidden of ['node_modules/', 'src/', 'test/', 'scripts/', '.github/', '.git/']) {
    check(!names.some(name => name.startsWith(forbidden)), `npm pack excludes ${forbidden}`)
  }
  check(!names.includes('.npm-cache'), 'npm pack excludes .npm-cache')
} catch (error) {
  failures.push(`npm pack preview succeeded: ${error.message}`)
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`✗ ${failure}`)
  console.error(`\n${failures.length} preflight check(s) failed.`)
  process.exit(1)
}
console.log(`✓ preflight: ${passed} checks passed (${pkg.name}@${pkg.version})`)
