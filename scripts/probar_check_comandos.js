// Tests hooks/check_comandos.js: the dispatcher runs the cwd, kill and revert checks in one
// process and denies exactly like each one alone. Also what a missing or broken file does:
// a check that doesn't load or throws is reported in the model's context and the others
// keep blocking; a missing shared file of the dispatcher itself makes the hook fail
// visibly (exit code 1). No row passes silently.
//
// Tests this repo's hooks/ folder, not an installed copy.
// Run: node scripts/probar_check_comandos.js (exit code 1 if any case fails)

const { spawnSync } = require('child_process')
const fs = require('fs'), path = require('path'), os = require('os')
const H = path.join(__dirname, '..', 'hooks')

const root = path.join(os.tmpdir(), 'commands-test-root')
let pass = 0, fail = 0
function chk(name, cond, extra = '') {
  if (cond) { pass++; console.log('  OK    ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? ' :: ' + extra : '')) }
}
function run(hook, payload, dir = H) {
  const env = Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: root })
  const r = spawnSync('node', [path.join(dir, hook)], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf8', env })
  return { out: r.stdout || '', err: r.stderr || '', code: r.status }
}
const reason = r => { try { return JSON.parse(r.out).hookSpecificOutput.permissionDecisionReason } catch (_) { return null } }
const context = r => { try { return JSON.parse(r.out).hookSpecificOutput.additionalContext || '' } catch (_) { return '' } }

console.log('== check_comandos ==')
const DENIES = [
  ['cwd: Bash in a subfolder', 'check_cwd_sesion.js', { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: path.join(root, 'agents') }],
  ['cwd: Agent in a subfolder', 'check_cwd_sesion.js', { tool_name: 'Agent', tool_input: { prompt: 'x' }, cwd: path.join(root, 'agents') }],
  ['kill: taskkill /IM', 'check_kill_por_nombre.js', { tool_name: 'PowerShell', tool_input: { command: 'taskkill /F /IM chrome.exe' }, cwd: root }],
  ['kill: xargs pkill', 'check_kill_por_nombre.js', { tool_name: 'Bash', tool_input: { command: 'ls | xargs pkill' }, cwd: root }],
  ['revert: subagent with git stash', 'check_revertir_subagente.js', { tool_name: 'Bash', tool_input: { command: 'git stash' }, cwd: root, agent_id: 'x' }],
]
for (const [name, alone, payload] of DENIES) {
  const m = reason(run('check_comandos.js', payload))
  chk(name + ': denies with the same reason as the hook alone', m && m === reason(run(alone, payload)), String(m).slice(0, 80))
}
const PASSES = [
  ['a common command at the root', { tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: root }],
  ['Agent at the root', { tool_name: 'Agent', tool_input: { prompt: 'x' }, cwd: root }],
  ['git stash in the main thread', { tool_name: 'Bash', tool_input: { command: 'git stash' }, cwd: root }],
  ['another tool', { tool_name: 'Read', tool_input: { file_path: 'x' }, cwd: path.join(root, 'agents') }],
]
for (const [name, payload] of PASSES) {
  const r = run('check_comandos.js', payload)
  chk('passes: ' + name, r.out.trim() === '' && r.code === 0, r.out.slice(0, 80))
}
// cwd goes first: in a subfolder, the reason is going back to the root even if the command kills.
{
  const r = run('check_comandos.js', { tool_name: 'Bash', tool_input: { command: 'pkill node' }, cwd: path.join(root, 'agents') })
  chk('cwd wins over kill', /subfolder/.test(reason(r) || ''), String(reason(r)).slice(0, 80))
}

// A copy of the hooks folder with one file broken or missing.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'claudio-commands-'))
let n = 0
function copy({ drop = null, replace = {} } = {}) {
  const dir = path.join(TMP, 'h' + (++n))
  fs.mkdirSync(dir)
  for (const f of fs.readdirSync(H)) if (f.endsWith('.js') && f !== drop) fs.copyFileSync(path.join(H, f), path.join(dir, f))
  for (const [f, text] of Object.entries(replace)) fs.writeFileSync(path.join(dir, f), text)
  return dir
}
const KILLS = { tool_name: 'Bash', tool_input: { command: 'pkill node' }, cwd: root }
const PLAIN = { tool_name: 'Bash', tool_input: { command: 'git status' }, cwd: root }
{
  const d = copy({ replace: { 'check_cwd_sesion.js': 'module.exports = () => { throw new Error("broken") }\n' } })
  chk('a check that throws does not take the others down', /pkill/.test(reason(run('check_comandos.js', KILLS, d)) || ''))
  chk('a check that throws is reported in the context', /check_cwd_sesion threw \(broken\)/.test(context(run('check_comandos.js', PLAIN, d))))
}
{
  const d = copy({ replace: { 'check_cwd_sesion.js': 'syntax error (\n' } })
  chk('a check that does not load does not take the others down', /pkill/.test(reason(run('check_comandos.js', KILLS, d)) || ''))
  const r = run('check_comandos.js', PLAIN, d)
  chk('a check that does not load is reported in the context', /check_cwd_sesion did not load/.test(context(r)), r.out.slice(0, 120))
  chk('and on stderr, with the words INSTALL.md looks for', /could not load/.test(r.err), r.err.slice(0, 120))
}
{
  const d = copy({ drop: 'check_kill_por_nombre.js' })
  const r = run('check_comandos.js', PLAIN, d)
  chk('a missing check file is reported in the context', /check_kill_por_nombre did not load/.test(context(r)), r.out.slice(0, 120))
  chk('a missing check file: revert still blocks', reason(run('check_comandos.js', { tool_name: 'Bash', tool_input: { command: 'git stash' }, cwd: root, agent_id: 'x' }, d)) !== null)
}
{
  // A missing shared lib that only the checks use: the three checks are reported, none blocks silently.
  const d = copy({ drop: '_lib_comandos.js' })
  const c = context(run('check_comandos.js', KILLS, d))
  chk('missing _lib_comandos.js: each check is reported in the context',
    ['check_cwd_sesion', 'check_kill_por_nombre', 'check_revertir_subagente'].every(x => c.includes(x + ' did not load')), c.slice(0, 160))
}
// A missing file the dispatcher itself needs: node can't load the hook, exits with code 1,
// and Claude Code shows the hook error. The tool runs unchecked, but not silently.
for (const lib of ['_lib_despachador.js', '_lib_stdin.js', '_lib_hook_salida.js']) {
  const r = run('check_comandos.js', KILLS, copy({ drop: lib }))
  chk('missing ' + lib + ': the hook fails visibly (exit code 1, Cannot find module)', r.code === 1 && /Cannot find module/.test(r.err), 'code=' + r.code + ' ' + r.err.slice(0, 80))
}
fs.rmSync(TMP, { recursive: true, force: true })

for (const raw of ['null', '[]', '', '{bad json']) {
  const r = run('check_comandos.js', raw)
  chk('payload ' + JSON.stringify(raw) + ' does not crash', r.out.trim() === '' && r.code === 0, r.out.slice(0, 80))
}

console.log('\n' + pass + ' OK, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
