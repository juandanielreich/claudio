// Tests hooks/_lib_comandos.js: the shared walk of what a command runs, which the command
// checks and detect_significant_event.js use. The hook suites test each check end to end;
// this one tests the reader directly, so a regression shows up here with its exact form.
//
// Tests this repo's hooks/ folder, not an installed copy.
// Run: node scripts/probar_lib_comandos.js (exit code 1 if any case fails)

const path = require('path')
const { recorrer, claveRuta, nombreDelScript, palabras } = require(path.join(__dirname, '..', 'hooks', '_lib_comandos.js'))
const WIN = process.platform === 'win32'

let pass = 0, fail = 0
function chk(name, cond, extra = '') {
  if (cond) { pass++; console.log('  OK    ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? ' :: ' + extra : '')) }
}

// What the walk visits, as "words joined by a space".
function visited(cmd, options = {}, cwd = 'C:/x') {
  const out = []
  recorrer(cmd, cwd, (p, dir) => { out.push({ text: p.join(' '), dir }) }, options)
  return out
}
const texts = (cmd, options) => visited(cmd, options).map(v => v.text)
const visits = (cmd, wanted, options) => texts(cmd, options).includes(wanted)
const BASH = {}
const PS = { powershell: true }

console.log('== _lib_comandos: basic walk ==')
if (WIN) {
  // The inner shell inherits the cwd an earlier cd left (Git Bash paths are Windows only).
  const v = visited('cd /c/b && bash -c "git push"')
  chk('bash -c inherits the cwd of the earlier cd', v.length === 1 && v[0].dir === path.resolve('C:\\b'), JSON.stringify(v))
  const w = visited('bash -c "cd /c/b && git status" && git push')
  chk('a cd inside bash -c does not leave it', w[1] && w[1].dir === 'C:/x', JSON.stringify(w))
}
{
  const seen = []
  const cut = recorrer('git a; git b; git c', 'C:/x', p => { seen.push(p[1]); return p[1] === 'b' })
  chk('a visitor that returns true stops the walk', cut === true && seen.join() === 'a,b', seen.join())
  const seen2 = []
  recorrer('bash -c "git a; git b"; git c', 'C:/x', p => { seen2.push(p[1]); return p[1] === 'a' })
  chk('the stop also leaves an inner shell', seen2.join() === 'a', seen2.join())
}
chk('GIT_TRACE=1 git stash is seen as git stash', visits('GIT_TRACE=1 git stash', 'git stash'))
chk('timeout 5 git stash is seen as git stash', visits('timeout 5 git stash', 'git stash'))
chk('sudo git stash and env git stash are seen as git stash', visits('sudo git stash', 'git stash') && visits('env git stash', 'git stash'))
chk('bash -c "pkill x" is opened', visits('bash -c "pkill x"', 'pkill x'))
chk('a heredoc with an apostrophe does not swallow what follows', visits("cat > f <<EOF\nit's\nEOF\ngit stash", 'git stash'))

console.log('== _lib_comandos: what it opens ==')
chk('"$(git stash)" in double quotes is opened', visits('echo "$(git stash)"', 'git stash', BASH))
chk('git commit -m "$(git stash)" is opened', visits('git commit -m "$(git stash)"', 'git stash', BASH))
chk('a backtick in double quotes is opened in bash', visits('echo "`git stash`"', 'git stash', BASH))
chk('nested $(...) is opened', visits('echo "$(echo $(git stash))"', 'git stash', BASH))
chk("'$(git stash)' in single quotes is not opened", !visits("echo '$(git stash)'", 'git stash', BASH))
chk('a backslash in single quotes does not hide what follows', visits("echo '\\' \"$(git stash)\"", 'git stash', BASH))
chk('PowerShell: "$(Stop-Process -Name x)" is opened', visits('Write-Host "$(Stop-Process -Name x)"', 'Stop-Process -Name x', PS))
chk('xargs git checkout -- is opened', visits('ls | xargs git checkout --', 'git checkout --', BASH))
chk('xargs -I {} git checkout {} is opened', visits('ls | xargs -I {} git checkout {}', 'git checkout {}', BASH))
chk('xargs -0 -n 1 kill is opened', visits('pgrep x | xargs -0 -n 1 kill', 'kill', BASH))
chk('find -exec git checkout {} \\; is opened', visits('find . -name "*.js" -exec git checkout {} \\;', 'git checkout {}', BASH))
chk('find -exec ... + is opened', visits('find . -exec git restore {} +', 'git restore {}', BASH))
chk('iex "git stash" is opened as PowerShell', visits('iex "git stash"', 'git stash', PS))
chk('Invoke-Expression -Command "git stash" is opened', visits('Invoke-Expression -Command "git stash"', 'git stash', PS))
// Escaped quotes used to desynchronize the split and hide the real statement.
chk('bash: \\" inside quotes does not hide the next statement', visits('echo "a \\" b"; git stash', 'git stash', BASH))
chk('PowerShell: `" inside quotes does not hide the next statement', visits('echo "a `" b"; git stash', 'git stash', PS))
chk('PowerShell: git check`out is read as git checkout', visits('git check`out x', 'git checkout x', PS))
if (WIN) {
  const v = visited('cmd /c "cd C:\\dev\\x && git push"', BASH)
  const push = v.find(x => x.text === 'git push')
  chk('cmd /c does not treat the backslash of a path as an escape', push && push.dir === path.resolve('C:\\dev\\x'), JSON.stringify(v))
}
chk('bash: a backslash at the end of the line joins the two lines', visits('git \\\ncheckout x', 'git checkout x', BASH))
chk('bash: a backslash inside double quotes stays in a path', visits('cat "D:\\dev\\x"', 'cat D:\\dev\\x', BASH))
chk('bash: \\" inside quotes is read as a quote', visits('git commit -m "a \\"b\\""', 'git commit -m a "b"', BASH))
chk('quotes in the middle of a word are removed', visits('git commit -m"a b"', 'git commit -ma b', BASH))
chk('PowerShell: the backslash of a path is not an escape', visits('cat D:\\dev\\x', 'cat D:\\dev\\x', PS))
if (WIN) {
  // State carried through recursion: the cwd.
  const dir = cmd => (visited(cmd, BASH).find(v => v.text === 'git stash') || {}).dir
  const b = path.resolve('C:\\b')
  chk('"$(...)" gets the cwd of the earlier cd', dir('cd /c/b && echo "$(git stash)"') === b)
  chk('iex gets the cwd of the earlier cd', (visited('cd /c/b; iex "git stash"', PS).find(v => v.text === 'git stash') || {}).dir === b)
  chk('eval gets the cwd of the earlier cd', dir('cd /c/b && eval "git stash"') === b)
  chk('xargs gets the cwd of the earlier cd', (visited('cd /c/b && ls | xargs git checkout --', BASH).find(v => v.text === 'git checkout --') || {}).dir === b)
  chk('echo | bash gets the cwd of the earlier cd', dir('cd /c/b && echo "git stash" | bash') === b)
}
chk('bash -c opens xargs inside', visits('bash -c "ls | xargs git checkout --"', 'git checkout --', BASH))
chk('an escaped "\\$(git stash)" is not opened', !visits('echo "\\$(git stash)"', 'git stash', BASH))
chk('PowerShell: an escaped "`$(git stash)" is not opened', !visits('echo "`$(git stash)"', 'git stash', PS))
chk('a ) in quotes inside $(...) does not close it', visits('echo "$(echo \')\'; git stash)"', 'git stash', BASH))
// Text that enters a shell.
chk('echo "git stash" | bash is opened', visits('echo "git stash" | bash', 'git stash', BASH))
chk('echo "git stash" | bash -x 2>&1 is opened', visits('echo "git stash" | bash -x 2>&1', 'git stash', BASH))
chk('echo | bash -x > log 2>&1 is opened (redirections at the end)', visits('echo "git stash" | bash -x > log 2>&1', 'git stash', BASH))
chk('echo | bash -o pipefail is opened (option with a value)', visits('echo "git stash" | bash -o pipefail', 'git stash', BASH))
chk('echo | bash -eo pipefail is opened (option with a value grouped with others)', visits('echo "git stash" | bash -eo pipefail', 'git stash', BASH))
chk('echo | bash +O extglob is opened (option with +)', visits('echo "git stash" | bash +O extglob', 'git stash', BASH))
chk('echo | bash --rcfile x is opened', visits('echo "git stash" | bash --rcfile x', 'git stash', BASH))
chk('echo | bash -o pipefail 2>&1 is opened (value and redirection)', visits('echo "git stash" | bash -o pipefail 2>&1', 'git stash', BASH))
chk("cat <<'EOF' | bash -o pipefail opens its body", visits("cat <<'EOF' | bash -o pipefail\ngit stash\nEOF", 'git stash', BASH))
chk('echo | pwsh -ExecutionPolicy Bypass is opened', visits('echo "git stash" | pwsh -ExecutionPolicy Bypass', 'git stash', BASH))
chk('echo | pwsh -ep Bypass -NoProfile is opened (alias)', visits('echo "git stash" | pwsh -ep Bypass -NoProfile', 'git stash', BASH))
chk('echo | powershell -Exec Bypass is opened (prefix)', visits('echo "git stash" | powershell -Exec Bypass', 'git stash', BASH))
chk('echo | pwsh -File - is opened (reads standard input)', visits('echo "git stash" | pwsh -File -', 'git stash', BASH))
chk('echo | bash -o pipefail s.sh is not opened (reads a file)', !visits('echo "git stash" | bash -o pipefail s.sh', 'git stash', BASH))
chk('echo | bash /c/x/s.sh is not opened (in bash, / is a script, not an option)', !visits('echo "git stash" | bash /c/x/s.sh', 'git stash', BASH))
chk('echo | cmd /d is opened (in cmd, / is an option)', visits('echo "taskkill /IM x" | cmd /d', 'taskkill /IM x', BASH))
chk('echo | powershell -sta s.ps1 is not opened (-s only counts in bash)', !visits('echo "git stash" | powershell -sta s.ps1', 'git stash', BASH))
chk('echo | pwsh -ExecutionPolicy Bypass -File s.ps1 is not opened', !visits('echo "git stash" | pwsh -ExecutionPolicy Bypass -File s.ps1', 'git stash', BASH))
chk('PowerShell: $r = git stash is seen as git stash', visits('$r = git stash', 'git stash', PS))
chk('PowerShell: $p=Get-Process x is seen as Get-Process x', visits('$p=Get-Process x', 'Get-Process x', PS))
chk('echo "taskkill /IM x" | cmd is opened', visits('echo "taskkill /IM x" | cmd', 'taskkill /IM x', BASH))
chk('echo "x" | bash script.sh is not opened (reads a file)', !visits('echo "git stash" | bash s.sh', 'git stash', BASH))
chk('bash <<< "git stash" is opened', visits('bash <<< "git stash"', 'git stash', BASH))
chk("bash <<'EOF' opens its body", visits("bash <<'EOF'\ngit stash\nEOF", 'git stash', BASH))
chk("cat <<'EOF' does not open its body", !visits("cat > f <<'EOF'\ngit stash\nEOF", 'git stash', BASH))
chk('eval "git stash" is opened', visits('eval "git stash"', 'git stash', BASH))
chk('cmd /c: the caret is dropped (git check^out)', visits('cmd /c "git check^out x"', 'git checkout x', BASH))
chk('cmd /c: the caret outside quotes is dropped', visits('cmd /c git check^out x', 'git checkout x', BASH))
chk('cmd /c: the caret inside quotes does not escape the quote', visits("cmd /c 'echo \"a^\" & git stash'", 'git stash', BASH))
chk('cmd //c (Git Bash) is opened', visits('cmd //c "git stash"', 'git stash', BASH))
chk('sudo -u x pkill y is seen as pkill y', visits('sudo -u x pkill y', 'pkill y', BASH))
chk("cat <<'EOF' | bash opens its body", visits("cat <<'EOF' | bash\ngit stash\nEOF", 'git stash', BASH))
{
  const groups = new Map()
  recorrer('kill -9 "$(pgrep chrome)"', 'C:/x', (p, _d, _c, ctx) => { groups.set(p[0], ctx.sentencia) }, BASH)
  chk('"$(...)" shares the outer statement', groups.get('kill') && groups.get('kill') === groups.get('pgrep'))
  const g2 = new Map()
  recorrer('pgrep chrome; kill -9 1', 'C:/x', (p, _d, _c, ctx) => { g2.set(p[0], ctx.sentencia) }, BASH)
  chk('two statements do not share a group', g2.get('kill') !== g2.get('pgrep'))
}
if (WIN) {
  chk('claveRuta turns /cygdrive/c/ like /c/', claveRuta('/cygdrive/c/x/y') === claveRuta('C:\\x\\y'))
  chk('claveRuta compares composed and decomposed accents', claveRuta('C:\\R\u00edo') === claveRuta('C:\\Ri\u0301o'))
  chk('claveRuta turns a Git Bash /c/', claveRuta('/c/x/y') === claveRuta('C:\\x\\y') && claveRuta('/c/x/y').startsWith('c:'))
  chk('claveRuta lower-cases and drops the trailing separator', claveRuta('C:\\X\\Y\\') === 'c:\\x\\y')
}
chk("cat <<'EOF' | pwsh opens its body", visits("cat <<'EOF' | pwsh\ngit stash\nEOF", 'git stash', BASH))
{
  const t = texts('git -C $(git rev-parse --show-toplevel) checkout -- x', BASH)
  chk('$(...) without quotes does not cut the outer command', t.includes('git -C $(git rev-parse --show-toplevel) checkout -- x'), t.join(' | '))
  chk('$(...) without quotes is walked', t.includes('git rev-parse --show-toplevel'), t.join(' | '))
}
chk('nested $(...) without quotes closes at the matching parenthesis', visits('git -C $(dirname $(pwd)) checkout -- x', 'git -C $(dirname $(pwd)) checkout -- x', BASH))
chk('${R} is not visited as a command', texts('git -C ${R} checkout -- x', BASH).length === 1, texts('git -C ${R} checkout -- x', BASH).join(' | '))
{
  const groups = new Map()
  recorrer('Start-Process git -ArgumentList "stash"', 'C:/x', (p, _d, _c, ctx) => { groups.set(p[0], ctx.sentencia) }, PS)
  chk('what is launched shares the statement of Start-Process', groups.get('git') && groups.get('git') === groups.get('Start-Process'))
}
chk('`...` without quotes does not cut the outer command (bash)', visits('git -C `pwd` checkout -- x', 'git -C `pwd` checkout -- x', BASH))
chk('${R} does not cut the command (bash)', visits('git -C ${R} checkout -- x', 'git -C ${R} checkout -- x', BASH))
chk('PowerShell: ${r} = git restore x is seen as git restore x', visits('${r} = git restore x', 'git restore x', PS))
chk('PowerShell: @(...) is one word', visits("Stop-Process -Name @('a','b')", 'Stop-Process -Name @(a,b)', PS))
chk('PowerShell: "@(git stash)" in double quotes is text, not walked', !visits('Write-Host "@(git stash)"', 'git stash', PS))
chk('PowerShell: @(...) is walked', visits('Stop-Process -Name @(Get-Content n.txt)', 'Get-Content n.txt', PS))
{
  const groups = new Map()
  recorrer('kill -9 $(pgrep chrome)', 'C:/x', (p, _d, _c, ctx) => { groups.set(p[0], ctx.sentencia) }, BASH)
  chk('$(...) without quotes shares the outer statement', groups.get('kill') && groups.get('kill') === groups.get('pgrep'))
}
chk('$(...) with ; inside does not split the statement', visits('echo $(cd /c/b; git stash)', 'git stash', BASH) && !visits('echo $(cd /c/b; git stash)', 'git stash)', BASH))
chk('an unclosed $( does not swallow the next line', visits('echo $(foo\ngit stash', 'git stash', BASH))
chk('arithmetic $((...)) does not swallow what follows', visits('echo $((1+2)); git stash', 'git stash', BASH))
chk('PowerShell: @{...} is cut (the block of a calculated property runs)', visits("gci | Select-Object @{n='x';e={ git stash }}", 'git stash', PS))
chk('a loose (...) still cuts (PowerShell)', visits('(Get-Process x).Id', 'Get-Process x', PS))
chk('PowerShell: Start-Process git -ArgumentList "stash" is seen as git stash', visits('Start-Process git -ArgumentList "stash"', 'git stash', PS))
chk("PowerShell: Start-Process git -ArgumentList @('stash') is seen as git stash", visits("Start-Process git -ArgumentList @('stash')", 'git stash', PS))
chk('PowerShell: Start-Process -FilePath git is seen as git', visits('Start-Process -FilePath git -ArgumentList "checkout -- x"', 'git checkout -- x', PS))
chk('start "" "https://x" launches nothing', texts('start "" "https://example.com"', BASH).length === 1)
chk('a common command is visited as is', texts('git status && npm test', BASH).join('|') === 'git status|npm test')
chk('a command already in words is visited without splitting it again', texts(['git', 'commit', '-m', 'a; b']).join('|') === 'git commit -m a; b')
chk('a cd already in words is not visited', texts(['cd', 'x']).length === 0)
chk('bash -c already in words is opened', visits(['bash', '-c', 'git stash'], 'git stash'))

console.log('== _lib_comandos: inline code (codigo: true) ==')
const CODE = { codigo: true }
chk('node -e is not opened without codigo: true', !visits(`node -e "require('child_process').execSync('git stash')"`, 'git stash', BASH))
chk('node -e opens its literals with codigo: true', visits(`node -e "require('child_process').execSync('git stash')"`, 'git stash', CODE))
chk('a python list is read as words', visits(`python -c "import subprocess; subprocess.run(['git','checkout','--','x'])"`, 'git checkout -- x', CODE))
chk('the program apart from its list', visits(`node -e "require('child_process').execFileSync('taskkill', ['/IM','x'])"`, 'taskkill /IM x', CODE))

console.log('== _lib_comandos: PowerShell options ==')
chk('pwsh -Comm "git stash" is opened (prefix of -Command)', visits('pwsh -Comm "git stash"', 'git stash', BASH))
chk('powershell /Co "git stash" is opened (slash and prefix)', visits('powershell -NoProfile /Co "git stash"', 'git stash', BASH))
chk('pwsh -ExecutionPolicy Bypass -c "git stash" is opened', visits('pwsh -ExecutionPolicy Bypass -c "git stash"', 'git stash', BASH))
chk('powershell -EncodedC x is not read as a command', !texts('powershell -EncodedC Z2l0', BASH).some(t => t === 'Z2l0'))
chk('powershell -Exec Bypass Stop-Process -Name x is opened (value and positional)', visits('powershell -Exec Bypass Stop-Process -Name x', 'Stop-Process -Name x', BASH))
chk('powershell -ec x is not read as a command (alias of -EncodedCommand)', !texts('powershell -ec Z2l0', BASH).some(t => t === 'Z2l0'))
chk('pwsh -wi Hidden -c "git stash" is opened: an option the table does not know does not hide -c', visits('pwsh -wi Hidden -c "git stash"', 'git stash', BASH))
chk('powershell Get-Process -Co x: both are read, the cmdlet and what follows -Co', visits('powershell Get-Process -Co x', 'Get-Process', BASH) && visits('powershell Get-Process -Co x', 'x', BASH))

console.log('== _lib_comandos: nombreDelScript ==')
{
  const n = c => nombreDelScript(palabras(c, '\\')) || {}
  chk('npm run Deploy:X keeps the case', n('npm run Deploy:X').nombre === 'Deploy:X')
  chk('npm run -w web deploy: the name is deploy and it runs in another package',
    n('npm run -w web deploy').nombre === 'deploy' && n('npm run -w web deploy').workspace === true)
  chk('pnpm --filter web deploy and yarn workspace web deploy run in another package',
    n('pnpm --filter web deploy').workspace === true && n('yarn workspace web deploy').workspace === true && n('yarn workspace web deploy').nombre === 'deploy')
  chk('npm --prefix app run deploy and --prefix=app give the folder', n('npm --prefix app run deploy').carpeta === 'app' && n('npm --prefix=app run deploy').carpeta === 'app')
  chk('npm run deploy -- --branch x carries the arguments without the --', n('npm run deploy -- --branch x').args.join(' ') === '--branch x')
  chk('yarn deploy --branch x carries the arguments', n('yarn deploy --branch x').args.join(' ') === '--branch x')
  chk('npm run deploy --branch x: npm keeps --branch and the script gets only x', n('npm run deploy --branch x').args.join(' ') === 'x')
  chk('npm run deploy runs in no other package and changes no folder', n('npm run deploy').workspace === false && n('npm run deploy').carpeta === null)
  chk('node x.js and a bare npm run are not a script', nombreDelScript(['node', 'x.js']) === null && nombreDelScript(['npm', 'run']) === null)
}

console.log(`\n${pass} OK, ${fail} failed`)
process.exit(fail ? 1 : 0)
