// Tests hooks/check_kill_por_nombre.js: blocks killing processes by name and lets
// through killing by PID.
//
// Each case runs the hook alone in its own process, as Claude Code would if it were
// registered by itself; scripts/probar_check_comandos.js runs it through the dispatcher.
// A process per case (not an in-process require) keeps the suite runnable against an
// older hooks folder that doesn't export its check, which is how a new case is shown to
// fail on the old code: set CLAUDIO_HOOKS_DIR to that folder.
//
// Tests this repo's hooks/ folder, not an installed copy.
// Run: node scripts/probar_kill_por_nombre.js (exit code 1 if any case fails)

const { execFileSync } = require('child_process')
const path = require('path')
const HOOKS = process.env.CLAUDIO_HOOKS_DIR || path.join(__dirname, '..', 'hooks')
const HOOK = path.join(HOOKS, 'check_kill_por_nombre.js')

let pass = 0, fail = 0
function run(tool, command) {
  try { return execFileSync('node', [HOOK], { input: JSON.stringify({ tool_name: tool, tool_input: { command } }), encoding: 'utf8' }) }
  catch (e) { return 'CRASHED ' + (e.stderr || '') }
}
const blocks = out => { try { return JSON.parse(out).hookSpecificOutput.permissionDecision === 'deny' } catch (_) { return false } }
function chk(name, cond, extra = '') {
  if (cond) { pass++; console.log('  OK    ' + name) }
  else { fail++; console.log('  FAIL  ' + name + (extra ? ' :: ' + extra : '')) }
}

console.log('== check_kill_por_nombre ==')
const BLOCK = [
  ['PowerShell', 'taskkill /F /IM chrome.exe /T'],
  ['Bash', 'taskkill -im node.exe -f'],
  ['PowerShell', 'Stop-Process -Name chrome -Force'],
  ['PowerShell', 'Stop-Process -ProcessName "node"'],
  ['PowerShell', 'Get-Process chrome | Stop-Process -Force'],
  ['PowerShell', 'Get-Process -Name msedge* | Stop-Process'],
  ['PowerShell', 'gps node | kill'],
  ['Bash', 'pkill -f vite'],
  ['Bash', 'npm test; killall node'],
  ['PowerShell', 'wmic process where name="chrome.exe" delete'],
  // Parameter prefixes and aliases PowerShell accepts.
  ['PowerShell', 'kill -Name chrome'],
  ['PowerShell', 'kill -n chrome -Force'],
  ['PowerShell', 'spps -n node'],
  ['PowerShell', 'Stop-Process -N chrome'],
  ['PowerShell', 'Stop-Process -Nam node'],
  ['PowerShell', 'Stop-Process -Name:chrome'],
  ['PowerShell', 'taskkill /FI "IMAGENAME eq chrome.exe" /F'],
  ['Bash', 'taskkill //FI "IMAGENAME eq node.exe" //F'],
  // Looking the process up by name, then killing "by PID" in the same statement.
  ['PowerShell', 'Stop-Process -Id (Get-Process chrome).Id'],
  ['PowerShell', 'taskkill /PID (Get-Process chrome).Id /F'],
  ['PowerShell', 'Get-Process | Stop-Process'],
  ['PowerShell', 'Get-Process -Name chrome | Select -Expand Id | % { Stop-Process -Id $_ }'],
  ['PowerShell', '(Get-Process chrome).Kill()'],
  ['PowerShell', 'Get-Process | Where-Object Name -eq chrome | Stop-Process'],
  ['PowerShell', 'Get-CimInstance Win32_Process -Filter "Name=\'chrome.exe\'" | Invoke-CimMethod -MethodName Terminate'],
  ['PowerShell', '[Diagnostics.Process]::GetProcessesByName("chrome") | % { $_.Kill() }'],
  ['PowerShell', 'wmic process where "name like \'%chrome%\'" delete'],
  ['PowerShell', 'Stop-Process `\n  -Name chrome'],
  ['Bash', 'echo `pkill node`'],
  ['Bash', 'powershell -c "kill -Name chrome"'],
  ['PowerShell', 'ps chrome | Stop-Process'],
  ['PowerShell', 'ps x | kill'],
  ['PowerShell', 'ps -Name chrome | spps'],
  ['PowerShell', 'Get-CimInstance Win32_Process -Filter "Name=\'chrome.exe\'" | Remove-CimInstance'],
  ['Bash', "ps aux | grep node | awk '{print $2}' | xargs kill"],
  ['Bash', 'pgrep vite | xargs kill'],
  ['PowerShell', 'wmic process where "commandline like \'%vite%\'" delete'],
  ['Bash', 'taskkill //IM node.exe //F'],
  ['PowerShell', 'Stop-Process -Name $n'],
  // The shared reader: substitutions in quotes, text piped to a shell, wrappers, xargs.
  // `bash -c "pkill node"`, `ls | xargs -I{} pkill {}` and the "$(...)" forms passed on 2.30.0.
  ['Bash', 'echo "$(taskkill /IM x.exe)"'],
  ['Bash', 'git commit -m "$(pkill node)"'],
  ['PowerShell', 'Write-Host "$(Stop-Process -Name x)"'],
  ['Bash', 'echo "taskkill /IM x.exe" | cmd'],
  ['Bash', 'echo "a \\" b"; pkill node'],
  ['PowerShell', 'Get-Process | % { Stop-Process -Name $_ }'],
  ['PowerShell', 'Stop-Process -Name ${n}'],
  ['PowerShell', 'Stop-Process -Name @("a","b")'],
  ['PowerShell', 'Stop-Process -Name (Get-Content names.txt)'],
  ['Bash', 'bash -c "pkill node"'],
  ['Bash', 'kill -9 $(pgrep chrome)'],
  ['Bash', 'ls | xargs -I{} pkill {}'],
  ['Bash', 'ls | xargs pkill'],
  ['Bash', 'cmd //c "taskkill /IM x.exe"'],
  ['Bash', 'cmd //c taskkill //IM x.exe'],
  ['Bash', 'cmd.exe //C "taskkill /F /IM x.exe"'],
  ['Bash', "cat <<'EOF' | bash\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | cmd\ntaskkill /IM x.exe\nEOF"],
  ['PowerShell', 'Start-Process taskkill -ArgumentList "/IM chrome.exe /F"'],
  ['PowerShell', 'saps taskkill "/IM chrome.exe"'],
  ['Bash', 'cmd //c start taskkill /IM chrome.exe'],
  ['PowerShell', 'Get-Process chrome | foreach Kill'],
  ['PowerShell', 'Get-Process chrome | ForEach-Object -MemberName Kill'],
  ['PowerShell', 'Get-Process chrome | % Kill'],
  ['PowerShell', 'wmic.exe process where (name="chrome.exe") delete'],
  ['Bash', 'sudo pkill node'],
  ['Bash', 'wmic.exe process where (name="chrome.exe") delete'],
  // What is launched can be a shell, and inline code is read with the command's rules.
  ['PowerShell', 'Start-Process cmd -ArgumentList "/c taskkill /F /IM chrome.exe"'],
  ['PowerShell', 'Start-Process powershell -ArgumentList "-Command Stop-Process -Name chrome"'],
  ['Bash', 'cmd //c "start cmd /c taskkill /F /IM chrome.exe"'],
  ['Bash', 'cmd //c "start /b taskkill /IM chrome.exe"'],
  ['PowerShell', 'Start-Process -FilePath taskkill -ArgumentList "/IM chrome.exe"'],
  ['Bash', "python3 -c \"import subprocess; subprocess.run(['taskkill','/F','/IM','chrome.exe'])\""],
  ['Bash', "python -c \"import os; os.system('taskkill /FI \\\"IMAGENAME eq x.exe\\\"')\""],
  ['Bash', "node --eval \"require('child_process').execSync('taskkill /IM x.exe')\""],
  ['Bash', "node -e \"require('child_process').execSync('powershell Stop-Process -Name x')\""],
  ['Bash', "python -c \"import os; os.system('powershell [Diagnostics.Process]::GetProcessesByName(1)')\""],
  ['PowerShell', '$p=Get-Process chrome | Stop-Process'],
  ['PowerShell', 'wmic process where (name="chrome.exe") delete'],
  // A pipe to a shell with redirections or -s, options with a value before -e/-c, and
  // Start-Process/start with options and arrays in any order.
  ['Bash', "cat <<'EOF' | bash 2>&1\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash > /tmp/log.txt 2>&1\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash -s x\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash -s -- x\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash -x\npkill node\nEOF"],
  ['Bash', "node -r dotenv/config -e \"require('child_process').execSync('taskkill /IM x.exe')\""],
  ['Bash', "python -W ignore -c \"import os; os.system('taskkill /IM x.exe')\""],
  ['Bash', "node --max-old-space-size 4096 -e \"require('child_process').execSync('taskkill /IM x.exe')\""],
  ['Bash', "python -Bc \"import os; os.system('taskkill /IM x.exe')\""],
  ['Bash', "python -c \"import subprocess; subprocess.run(['pkill','node'])\""],
  ['Bash', "python -c \"import subprocess; subprocess.run(['powershell','Stop-Process','-Name','x'])\""],
  ['Bash', "python -c \"import subprocess; subprocess.run(['powershell','-Command','Get-Process chrome | Stop-Process'])\""],
  ['Bash', "python -c \"import os; os.system('wmic process where name=\\\"x.exe\\\" delete')\""],
  ['Bash', "node --env-file .env -e \"require('child_process').execSync('taskkill /IM x.exe')\""],
  ['Bash', "node -e \"require('child_process').execFileSync('taskkill', ['/IM','node.exe','/F'])\""],
  // Windows PowerShell without -Command: the first loose word is the command.
  ['Bash', 'powershell Stop-Process -Name chrome'],
  ['Bash', 'powershell -ExecutionPolicy Bypass Stop-Process -Name chrome'],
  ['PowerShell', 'Start-Process -WindowStyle Hidden taskkill -ArgumentList "/IM chrome.exe"'],
  ['PowerShell', 'Start-Process -Verb RunAs cmd -ArgumentList "/c taskkill /IM chrome.exe"'],
  ['PowerShell', 'Start-Process -WorkingDirectory D:\\x taskkill "/IM chrome.exe"'],
  ['PowerShell', "Start-Process taskkill -ArgumentList @('/IM','chrome.exe')"],
  ['PowerShell', 'Start-Process cmd -ArgumentList @("/c","taskkill /IM chrome.exe")'],
  ['PowerShell', "Start-Process cmd -ArgumentList '/c','taskkill','/IM','chrome.exe'"],
  ['PowerShell', 'Start-Process -ArgumentList "/IM chrome.exe" -FilePath taskkill'],
  ['Bash', 'cmd //c start "title" taskkill /IM chrome.exe'],
  ['Bash', 'cmd /c start "t" taskkill /IM chrome.exe'],
  ['Bash', 'cmd //c "start /low taskkill /IM chrome.exe"'],
  ['Bash', 'cmd //c "start /D D:\\x taskkill /IM chrome.exe"'],
  // Terminators stuck to the shell of the pipe, bash escapes inside cmd //c, cmd interiors
  // with several quoted parts, python -I without a value.
  ['Bash', "cat <<'EOF' | bash; echo ok\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash|tee log\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash > log.txt\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash -x | tee log\npkill node\nEOF"],
  ['Bash', "cat <<'EOF' | bash 2>&1|tee log\npkill node\nEOF"],
  ['Bash', 'cmd //c "start \\"\\" taskkill /IM chrome.exe"'],
  ['Bash', 'cmd //c "\\"C:\\Windows\\System32\\taskkill.exe\\" /IM chrome.exe"'],
  ['Bash', 'cmd //c "start \\"\\" /b cmd /c taskkill /IM chrome.exe"'],
  ['Bash', 'cmd /c "taskkill" /IM "chrome.exe"'],
  ['Bash', 'cmd //c "C:/Windows/System32/taskkill.exe" /F /IM "chrome.exe"'],
  ['Bash', "python -I -c \"import os; os.system('taskkill /IM x.exe')\""],
  ['Bash', "python3 -Bc \"import os; os.system('taskkill /IM x.exe')\""],
  ['PowerShell', "Start-Process -ArgumentList '/IM chrome.exe' taskkill"],
  ['PowerShell', 'Start-Process -NoNewWindow taskkill "/IM chrome.exe"'],
  ['PowerShell', 'Start-Process -UseNewEnvironment taskkill "/IM chrome.exe"'],
  ['PowerShell', 'Stop-Process -Name 1chrome'],
  ['PowerShell', 'Stop-Process -Name _x'],
  ['Bash', 'node -e "require(\'child_process\').execSync(\'taskkill /F /IM chrome.exe\')"'],
  ['Bash', 'python -c "import os; os.system(\'pkill node\')"'],
  ['Bash', 'kill -9 "$(pgrep chrome)"'],
  ['Bash', 'taskkill //F //PID "$(pgrep chrome)"'],
  ['PowerShell', '$p = Get-Process chrome | Stop-Process'],
  ['Bash', 'tasklist | grep node | xargs -r -I{} taskkill //PID {}'],
  ['Bash', 'taskkill //PID $(tasklist | grep chrome | awk \'{print $2}\')'],
]
for (const [t, c] of BLOCK) chk('blocks: ' + c, blocks(run(t, c)))

const ALLOW = [
  ['PowerShell', 'taskkill /PID 12345 /T /F'],
  ['PowerShell', 'Stop-Process -Id 12345'],
  ['PowerShell', '$p = Start-Process node -PassThru; Stop-Process -Id $p.Id'],
  ['Bash', 'kill 12345'],
  ['PowerShell', 'Get-Process chrome | Select-Object Id, StartTime'],
  ['Bash', 'git log --oneline'],
  ['Bash', 'grep -rn "killall" docs/'],
  ['PowerShell', 'Get-Process -Name chrome'],
  ['PowerShell', 'Get-Process -Id 4321 | Stop-Process'],
  ['PowerShell', 'tasklist /FI "IMAGENAME eq chrome.exe"'],
  ['Bash', 'kill -9 $!'],
  ['Bash', 'kill -n 9 12345'],
  ['Bash', 'kill %1'],
  ['Bash', 'ps aux | grep node'],
  ['Bash', 'npx kill-port 5173'],
  ['PowerShell', 'Get-NetTCPConnection -LocalPort 5173 | Select-Object OwningProcess'],
  // Text that only names the forms, and two separate statements that inspect and then
  // kill by PID.
  ['PowerShell', 'Get-Process node; Stop-Process -Id 4567'],
  ['PowerShell', 'Get-Process node | Format-Table; Stop-Process -Id 4567'],
  ['Bash', 'git commit -m "do not use ps chrome | kill or taskkill /IM"'],
  ['Bash', 'echo "Get-Process and then kill"'],
  ['Bash', 'grep -rn "taskkill /IM" docs/'],
  ['Bash', 'kill -n TERM 1234'],
  // grep searches for the word, it doesn't kill.
  ['Bash', 'ps aux | grep kill'],
  ['Bash', "cat > note.md <<'EOF'\npkill node\nEOF"],
  ['PowerShell', 'Stop-Process -Name:1234'],
  ['Bash', 'node -e "console.log(1)"'],
  // A text in inline code that only names the form is not denied (2.30.0 denied the first).
  ['Bash', "node -e \"console.log('use taskkill /IM with care')\""],
  ['Bash', "python -c \"print('using pkill does not work')\""],
  ['Bash', 'powershell -File x.ps1 -Name chrome'],
  ['Bash', 'pwsh Stop-Process.ps1 -Name chrome'],
  ['Bash', 'grep -n "wmic process where name=chrome.exe delete" notes.md'],
  ['Bash', 'echo "- wmic process where (name=\'x\') delete is blocked now" >> _claude_log.md'],
  ['PowerShell', 'Select-String -Pattern "wmic process where name=x delete" -Path notes.md'],
  ['Bash', 'git commit -m "kill: wmic process where name=x delete no longer passes"'],
  ['Bash', 'node scripts/x.js -e "pkill node"'],
  ['Bash', "cat <<'EOF' | bash scripts/read.sh\npkill node\nEOF"],
  ['Bash', 'echo "wmic process where name=x delete" | wmic os get caption'],
  ['Bash', 'python -X importtime -c "import send_log"'],
  ['Bash', 'python -m pytest -c pkill.ini'],
  ['PowerShell', 'Start-Process -WindowStyle Hidden notepad'],
  ['Bash', 'cmd //c start "" "https://example.com/pkill"'],
  ['Bash', 'cmd //c dir'],
  ['Bash', "git commit -m \"$(cat <<'EOF'\ndo not use pkill or taskkill /IM\nEOF\n)\""],
  ['Bash', "echo '$(pkill node)'"],
]
for (const [t, c] of ALLOW) chk('allows: ' + c, run(t, c).trim() === '')
chk('other tools are left alone', (() => { try { return execFileSync('node', [HOOK], { input: JSON.stringify({ tool_name: 'Read', tool_input: { command: 'taskkill /IM x' } }), encoding: 'utf8' }).trim() === '' } catch (_) { return false } })())

for (const raw of ['null', '[]', '', '{bad json']) {
  let out
  try { out = execFileSync('node', [HOOK], { input: raw, encoding: 'utf8' }); chk('payload ' + JSON.stringify(raw) + ' does not crash', out.trim() === '') }
  catch (e) { chk('payload ' + JSON.stringify(raw) + ' does not crash', false, String(e.stderr).slice(0, 80)) }
}

console.log('\n' + pass + ' OK, ' + fail + ' failed')
process.exit(fail ? 1 : 0)
