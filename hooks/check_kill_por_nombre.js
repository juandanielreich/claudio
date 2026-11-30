// Blocks killing processes by name (taskkill /IM, Stop-Process -Name, pkill, killall).
// Registered through check_comandos.js; still runnable alone.
//
// Why: a process is identified by its PID, not its name. Killing by name also takes down
// the user's own processes with the same name: an agent ran `taskkill /F /IM chrome.exe /T`
// to close a headless Chrome of its own and closed the user's real Chrome window. A rule
// in one agent's file wasn't enough: it covered one agent and depended on it being read.
// Hooks also run for subagents' tool calls, so this covers all of them.
//
// Allowed: killing by PID (`taskkill /PID`, `Stop-Process -Id`, `kill <n>`), the PID the
// agent itself noted when it launched the process.
//
// It looks at the words of each command that runs, not at the text: `recorrer` of
// `_lib_comandos.js` opens wrappers, shells, xargs, find -exec, eval, iex, `$(...)`, what
// `Start-Process`, `saps` or `start` launch (`Start-Process cmd -ArgumentList "/c taskkill
// /IM x"` opens the `cmd /c`) and the text that enters a shell (`echo "pkill x" | bash`),
// and what is the argument of a text program (`grep "taskkill /IM"`) stays an argument. An
// interpreter's inline code (`node -e`, `python -c`) is opened with `codigo: true`: each
// literal and each list of literals is read with the same rules as the command. One that
// starts with the form (`print('pkill is dangerous')`) is still denied, and the escapes of
// inline code are in the header of `comandosDelCodigo`.
//
// Accepted escapes, because they don't show up in real use: abbreviated Start-Process
// options or ones with a colon (`-File`, `-Wi Hidden`, `-FilePath:x`), a quoted redirection
// target with spaces, `node --title x -e`, a glued `start /D"C:\x"` and the PowerShell
// backtick inside `cmd /c`.
// Accepted limits: what goes in a variable (`iex $x`) or in an external script, the body of
// `python - <<'EOF'` (reading it as text gave false positives), a loop that looks up in one
// statement and kills in another (`for p in $(pgrep x); do kill $p; done`) and the double
// PowerShell here-string (see `recorrer`).

const { recorrer, programa } = require('./_lib_comandos')

// Whether the command kills: by its program (`kill` and `spps` are aliases of Stop-Process
// in PowerShell) or by a method (`$_.Kill()`, `% Kill`). The program is checked, not the
// text: `ps aux | grep kill` searches for the word, it doesn't kill.
const mata = p => /^(stop-process|spps|taskkill|kill|remove-ciminstance)$/.test(programa(p[0])) ||
  /\.(kill|terminate)$/i.test(p[0]) || (/^(%|foreach|foreach-object)$/i.test(p[0]) && p.slice(1).some(w => /^(kill|terminate)$/i.test(w)))

// PowerShell accepts any unique prefix of a parameter: -n, -na and -nam all mean -Name.
const PREFIJOS_NAME = 'n(a(m(e)?)?)?|ProcessName'
// `wmic process where name="x" delete`, checked on the statement from the `wmic` command on.
const WMIC = /\bwmic\b[\s\S]*\bprocess\b[\s\S]*\b(name|commandline)\s*(=|like)[\s\S]*\b(delete|terminate)\b/i
// `-Name` with any prefix, and the value stuck to it with a colon (`-Name:chrome`).
const OPCION_NOMBRE = new RegExp(`^-(${PREFIJOS_NAME})(:(.*))?$`, 'i')
// The value of -Name has to be a name: `Stop-Process -Name 4567` isn't one. A variable
// (`$_`, `${n}`) or a subexpression (`@(...)`, a single word; `(...)`, which `comandos` cuts,
// leaving -Name with no value) counts as a name: those were escapes.
function porNombre(p) {
  const i = p.findIndex((w, j) => j > 0 && OPCION_NOMBRE.test(w))
  if (i < 0) return false
  const pegado = OPCION_NOMBRE.exec(p[i])[6]
  const valor = pegado !== undefined && pegado !== '' ? pegado : p[i + 1]
  return valor === undefined || !/^\d+$/.test(valor)
}

// The forms that kill by name in a single command, or null.
function formaDelComando(p, powershell) {
  const prog = programa(p[0])
  if (prog === 'taskkill' && p.some(w => /^[\/-]+im$/i.test(w))) return 'taskkill /IM'
  // /FI filters by image or window name: it is killing by name with another syntax.
  if (prog === 'taskkill' && p.some(w => /^[\/-]+fi$/i.test(w))) return 'taskkill /FI'
  if ((prog === 'stop-process' || prog === 'spps') && porNombre(p)) return 'Stop-Process -Name'
  // `kill` as an alias of Stop-Process only exists in PowerShell. In bash, `kill -n 9 <pid>`
  // and `kill -n TERM <pid>` are legitimate: there -n is the signal.
  if (prog === 'kill' && powershell && porNombre(p)) return 'kill -Name'
  if (prog === 'pkill' || prog === 'killall') return 'pkill / killall'
  if (p.some(w => /(^|[.:])GetProcessesByName$/i.test(w))) return 'GetProcessesByName'
  return null
}

// Looking processes up by name (or all of them) and killing what comes out in the same
// statement, even "by PID": `Stop-Process -Id (Get-Process chrome).Id`, `Get-Process |
// Stop-Process` or `ps aux | grep x | xargs kill`. Get-Process -Id <n> passes, and two
// separate statements (`Get-Process node; Stop-Process -Id 4567`) are two things.
// `Win32_Process ... | Invoke-CimMethod -MethodName Terminate` is the same idea through CIM.
// `tasklist | grep x | xargs taskkill //PID` is looking up by name and killing.
const BUSCA = new Set(['get-process', 'gps', 'ps', 'pgrep', 'get-ciminstance', 'gcim', 'get-wmiobject', 'gwmi', 'tasklist'])
function formaDeLaSentencia(cs) {
  const busca = cs.some(p => BUSCA.has(programa(p[0])) && !p.some(w => /^-id$/i.test(w)))
  if (busca && cs.some(p => !BUSCA.has(programa(p[0])) && mata(p))) return 'looking the process up by name and killing it'
  const texto = cs.map(p => p.join(' ')).join(' | ')
  if (/\b(Win32_Process|Invoke-CimMethod)\b[\s\S]*\b(Terminate|Remove-CimInstance)\b/i.test(texto)) return 'Win32_Process ... Terminate'
  // `wmic process where (name="x") delete`: `comandos` cuts at the parenthesis, so the text
  // of the statement is checked from the `wmic` command on, and only if there is one (a
  // `grep` or a commit that name the form don't run it).
  const i = cs.findIndex(p => programa(p[0]) === 'wmic')
  if (i >= 0 && WMIC.test(cs.slice(i).map(p => p.join(' ')).join(' | '))) return 'wmic process where name=... delete'
  return null
}

// Returns { reason } if the command kills by name, or null. check_comandos.js calls it in
// process; the file is still runnable alone.
function revisar(json) {
  if (!json || typeof json !== 'object') return null
  if (json.tool_name !== 'Bash' && json.tool_name !== 'PowerShell') return null
  const cmd = String((json.tool_input || {}).command || '')
  let hit = null
  const porSentencia = new Map()
  recorrer(cmd, String(json.cwd || ''), (p, _dir, _c, ctx) => {
    const forma = formaDelComando(p, ctx.powershell)
    if (forma) { hit = forma; return true }
    if (!porSentencia.has(ctx.sentencia)) porSentencia.set(ctx.sentencia, [])
    porSentencia.get(ctx.sentencia).push(p)
  }, { powershell: json.tool_name === 'PowerShell', codigo: true })
  if (!hit) for (const cs of porSentencia.values()) { hit = formaDeLaSentencia(cs); if (hit) break }
  if (!hit) return null
  return {
    reason:
      'Blocked: `' + hit + '` kills processes by name and takes down the user\'s own processes with the same name ' +
      '(this is how the user\'s real Chrome got closed once). Kill only the process you launched, by its PID: ' +
      'note the PID when you launch it (`$p = Start-Process ... -PassThru; $p.Id`, or `$!` in bash) and use ' +
      '`Stop-Process -Id <pid>` or `taskkill /PID <pid> /T`. If it is a server of yours and you didn\'t note the PID, get it from its port: ' +
      '`$id = (Get-NetTCPConnection -LocalPort <port> -State Listen).OwningProcess` and then `Stop-Process -Id $id`. ' +
      'If you know neither the PID nor the port, don\'t kill it: note it in your report.',
  }
}

module.exports = revisar

// Alone, as its own hook (the suites run it this way), through the same dispatcher as check_comandos.js.
if (require.main === module) require('./_lib_despachador').despachar('check_kill_por_nombre', [__filename])
