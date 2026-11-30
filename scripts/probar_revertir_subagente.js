// Tests hooks/check_revertir_subagente.js: a subagent (payload with agent_id) doesn't
// revert files with git; the main thread and a subagent in its own worktree may.
//
// Each case runs the hook alone in its own process; scripts/probar_check_comandos.js runs
// it through the dispatcher. Set CLAUDIO_HOOKS_DIR to run the suite against another hooks
// folder (an older release, to show a new case fails there).
//
// Tests this repo's hooks/ folder, not an installed copy.
// Run: node scripts/probar_revertir_subagente.js (exit code 1 if any case fails)

const { execFileSync } = require('child_process')
const path = require('path'), os = require('os')
const HOOKS = process.env.CLAUDIO_HOOKS_DIR || path.join(__dirname, '..', 'hooks')
const HOOK = path.join(HOOKS, 'check_revertir_subagente.js')

let pass = 0, fail = 0
function run(payload) {
  try { return execFileSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8' }) }
  catch (e) { return 'CRASHED ' + (e.stderr || '') }
}
const blocks = out => { try { return JSON.parse(out).hookSpecificOutput.permissionDecision === 'deny' } catch (_) { return false } }
function chk(name, cond, extra = '') {
  if (cond) { pass++; console.log('  OK    ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? ' :: ' + extra : '')) }
}
const cwd = path.join(os.tmpdir(), 'test-repo')
const sub = (command, extra = {}) => Object.assign({ tool_name: 'Bash', tool_input: { command }, agent_id: 'test-subagent', cwd }, extra)

console.log('== check_revertir_subagente ==')
const BLOCK = [
  'git checkout -- src/app.js',
  'git checkout HEAD~1 -- a.md b.md',
  'git -C /c/x checkout -- a.md',
  'git checkout .',
  'git restore src/app.js',
  'git restore --worktree .',
  'git stash',
  'git stash push -m tmp',
  'git stash -u',
  'git reset --hard HEAD',
  'git clean -fd',
  'npm test && git checkout -- a.js',
  'git checkout HEAD src/app.js',
  'git checkout abc123 a.md',
  'git checkout a.js',
  'git checkout -f',
  'git checkout -b new-branch',
  'git switch -f main',
  'git switch --discard-changes main',
  'git restore --staged --worktree a.js',
  'git stash -a',
  'git stash --all',
  'git clean --force',
  'git -C "C:/a b" checkout -- a.md',
  'git -C x -c y=1 checkout -- a.md',
  'git --work-tree=. checkout -- a.md',
  'git.exe checkout -- a.md',
  '"git" checkout -- a.md',
  'git reset --merge',
  'git apply -R patch.diff',
  // The shared reader: wrappers, shells, xargs, find -exec, substitutions, text piped to a
  // shell. 2.30.0 let all of these through (it only looked at commands starting with git).
  'GIT_TRACE=1 git stash',
  'bash -c "git checkout -- a.md"',
  'powershell -Command "git stash"',
  'ls | xargs git checkout --',
  'find . -name "*.md" -exec git checkout {} \\;',
  'command git stash',
  'time git stash',
  'timeout 5 git stash',
  'sudo git stash',
  'env git stash',
  'echo "$(git stash)"',
  "cat > note.txt <<EOF\nit's\nEOF\ngit stash",
  'echo "git stash" | bash',
  'eval "git restore a.md"',
  "cat <<'EOF' | bash\ngit stash\nEOF",
  'cmd //c "git checkout -- a.md"',
  'kill -0 1 && git stash',
  "cat <<'EOF' | bash 2>&1\ngit stash\nEOF",
  "cat <<'EOF' | bash -s x\ngit checkout -- a.md\nEOF",
  "cat <<'EOF' | bash; echo ok\ngit stash\nEOF",
  'cmd //c "\\"git\\" stash"',
  'cmd /c "git" "stash"',
  // $(...), ${...} and the backtick without quotes don't cut the outer command, and an
  // interpreter's inline code is read.
  'git -C $(git rev-parse --show-toplevel) checkout -- x',
  'git -C ${R} checkout -- x',
  'git -C `pwd` checkout -- x',
  `node -e "require('child_process').execSync('git stash')"`,
  `python -c "import subprocess; subprocess.run(['git','checkout','--','x'])"`,
  `node -e "require('child_process').execSync('git clean -fd')"`,
  `node -e "require('child_process').execSync('git apply -R p.diff')"`,
  `node -e "require('child_process').execSync('git restore --staged --worktree a')"`,
  `python -c "import subprocess; d='.'; subprocess.run(['git','-C',d,'stash'])"`,
  `python -c "# it's\nimport os; os.system('git stash')"`,
  `node -e "require('child_process').execSync('cd x && git stash')"`,
  'powershell git stash',
  // Each interpreter's options with a value, before the code.
  `ruby -C dir -e "system('git stash')"`,
  `ruby -r json -e "system('git stash')"`,
  `ruby -E UTF-8 -e "system('git stash')"`,
  `perl -I lib -e 'system("git stash")'`,
  `python -X importtime -c "import os; os.system('git stash')"`,
  // An escaped backtick inside a quoted backtick doesn't close it.
  'echo "`printf \\`; git stash`"',
  // A comment with quotes that would open a long literal and swallow the command.
  `python -c '# """\nimport os; os.system("git stash")\nx = """y"""'`,
  // f-string braces, the program apart from its list, perl's `$#`, a // comment with a
  // backtick, triple quotes and the backtick literal.
  `python -c "import os; os.system(f'git -C {repo} checkout -- {f}')"`,
  `node -e "require('child_process').execFileSync('git', ['checkout','--','x'])"`,
  `node -e "require('child_process').spawnSync('git',['stash'])"`,
  `perl -e 'my $n = $#ARGV; system("git stash")'`,
  `node -e '// uses \`x\nrequire("child_process").execSync("git stash")\nconst y = \`z\`'`,
  `python -c 'x = """\ngit stash\n"""\nimport os; os.system(x)'`,
  `node -e 'require("child_process").execSync(\`git stash\`)'`,
  // An apostrophe outside a literal (a regex) that reaches the newline opens nothing.
  `node -e "const r = /'/\nrequire('child_process').execSync('git stash')"`,
  // A \\n written inside the literal separates two commands.
  `python -c 'import os; os.system("git add x\\ngit stash")'`,
  `node -e "/* it's */ require('child_process').execSync('git stash')"`,
]
for (const c of BLOCK) chk('subagent, blocks: ' + c, blocks(run(sub(c))))
chk('subagent in PowerShell too', blocks(run(sub('git checkout -- a.js', { tool_name: 'PowerShell' }))))
for (const c of ['${r} = git restore x', 'Start-Process git -ArgumentList "stash"', "Start-Process git -ArgumentList @('stash')", 'Start-Process -FilePath git -ArgumentList "checkout -- x"'])
  chk('PowerShell, blocks: ' + c, blocks(run(sub(c, { tool_name: 'PowerShell' }))))
chk('PowerShell: git check`out is read as checkout', blocks(run(sub('git check`out -- a.js', { tool_name: 'PowerShell' }))))

const ALLOW = [
  'git status',
  'git diff HEAD~1',
  'git show abc123:src/app.js',
  'git log --oneline -5',
  'git restore --staged a.js',
  'grep -rn "git restore" agents/',
  'grep -n "git reset --hard" CLAUDE.md',
  'echo "do not use git checkout -- x"',
  'git commit -m "avoid git restore and git stash"',
  'git log -S "git clean -f"',
  'git stash list',
  'git stash show -p',
  'git reset HEAD a.js',
  'grep -rn "xargs git checkout" agents/',
  "git commit -m \"$(cat <<'EOF'\ndo not use git stash or git checkout --\nEOF\n)\"",
  "cat > note.md <<'EOF'\ngit stash\nEOF",
  "echo '$(git stash)'",
  "cat <<'EOF' | bash scripts/read.sh\ngit stash\nEOF",
  `node -e "console.log('git status')"`,
  `python -c "print(1)" git stash`,
  `python -c "import os; os.system('git stash list')"`,
  `node -e "x('git restore --staged a')"`,
  'grep -e "git stash" notes.txt',
  // A text in inline code that only names the form is not denied.
  `node -e "console.log('use git stash')"`,
]
for (const c of ALLOW) chk('subagent, allows: ' + c, run(sub(c)).trim() === '')

let o = run({ tool_name: 'Bash', tool_input: { command: 'git checkout -- a.js' }, cwd })
chk('main thread (no agent_id) passes', o.trim() === '', o.slice(0, 80))
const wt = path.join(cwd, '.claude', 'worktrees', 'agent-1')
o = run(sub('git checkout -- a.js', { cwd: wt }))
chk('subagent in its own worktree passes', o.trim() === '', o.slice(0, 80))
o = run(sub(`node -e "require('child_process').execSync('git stash')"`, { cwd: wt }))
chk('subagent in its own worktree passes with inline code too', o.trim() === '', o.slice(0, 80))
o = run(sub('git -C "' + cwd + '" checkout -- a.js', { cwd: wt }))
chk('from its worktree, -C to the main folder is blocked', blocks(o), o.slice(0, 80))
o = run(sub('cd "' + cwd + '" && git checkout -- a.js', { cwd: wt }))
chk('from its worktree, cd to the main folder and checkout is blocked', blocks(o), o.slice(0, 80))
o = run(sub('cd "' + wt + '" 2>/dev/null && git checkout -- a.js', { cwd }))
chk('cd to its worktree with a redirection, then checkout, passes', o.trim() === '', o.slice(0, 80))
for (const raw of ['null', '[]', '', '{bad json']) {
  let out
  try { out = execFileSync('node', [HOOK], { input: raw, encoding: 'utf8' }); chk('payload ' + JSON.stringify(raw) + ' does not crash', out.trim() === '') }
  catch (e) { chk('payload ' + JSON.stringify(raw) + ' does not crash', false, String(e.stderr).slice(0, 80)) }
}
o = run({ tool_name: 'Read', tool_input: { file_path: 'x' }, agent_id: 'test-subagent' })
chk('other tools are left alone', o.trim() === '', o.slice(0, 80))
o = run({ tool_name: 'Bash', tool_input: {}, agent_id: 'test-subagent' })
chk('a payload without command does not crash', o.trim() === '', o.slice(0, 80))

console.log('\n' + pass + ' OK, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
