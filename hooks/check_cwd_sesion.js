// Blocks Bash, PowerShell and Agent while the session sits in a subfolder of the project
// root. Registered through check_comandos.js; still runnable alone.
//
// Why: the Bash and PowerShell tools keep their working directory between calls, so a
// `cd agents` inside one command leaves the whole session standing there. What follows
// fails in two ways: a relative `node scripts/...` breaks (visible), and a subagent
// launched from there writes its memory to `agents/.claude/agent-memory/` (not visible).
// The mitigation used to be a behavior rule ("use absolute paths") and the model forgot it.
//
// `CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1` in settings.json (see
// settings.example.json) sends the main thread back to the project root after every
// command, which fixes the cause. Claude Code's docs limit that variable to the main
// thread, so this hook stays as the backstop for subagents. *(Holds while: the variable
// exists with that name and scope in Claude Code. Observed 2026-09-29.)*
//
// It reads the real directory the payload carries (`cwd`), not the command text: guessing
// the `cd`s by reading the command fails with quotes, subshells and commit messages, and
// looking at where the session ended up doesn't.
//
// Limits, on purpose:
//   - It only blocks a subfolder of the root. A session in another tree (another repo, a
//     worktree outside the root) passes: that isn't the observed case, and blocking it
//     would break legitimate flows such as EnterWorktree.
//   - The worktrees Claude Code creates live in `<root>/.claude/worktrees/`, inside the
//     root, and pass for the same reason.
//   - The call that ran the stray `cd` isn't blocked (the hook runs first, and at that
//     moment the session was still at the root). The next one is.

const { sentencias, comandos, palabras, quitarEnvoltorio, destinoDeCd, enWorktree, claveRuta: normalizar } = require('./_lib_comandos')

const ES_WIN = process.platform === 'win32'

// If the command starts with a change of directory, returns its resolved target. The `cd`
// is read by `destinoDeCd` of `_lib_comandos.js`, which skips options and redirections
// (`cd X 2>/dev/null`, `pushd X > /dev/null`, `Set-Location -Path X -PassThru`), and
// wrappers are removed by `quitarEnvoltorio`, with the same rule as `recorrer`. There used
// to be a copy here, with its own expansion of `~` and `$HOME`. The words are split without
// the escape character: in Bash, an unquoted Windows path with backslashes would be read as
// escapes.
function destinoDelCd(comando, cwd, powershell) {
  const primero = comandos(sentencias(comando)[0] || '')[0] || ''
  const destino = destinoDeCd(quitarEnvoltorio(palabras(primero), { powershell }), cwd)
  return destino ? normalizar(destino) : null
}

// Returns { reason } if the session is stuck in a subfolder, or null. check_comandos.js
// calls it in process; the file is still runnable alone.
function revisar(json) {
  if (!json || typeof json !== 'object') return null
  const tool = json.tool_name
  if (tool !== 'Bash' && tool !== 'PowerShell' && tool !== 'Agent') return null

  const raiz = normalizar(process.env.CLAUDE_PROJECT_DIR)
  const cwd = normalizar(json.cwd)
  if (!raiz || !cwd || cwd === raiz) return null

  const sep = ES_WIN ? '\\' : '/'
  const dentro = cwd.startsWith(raiz + sep)
  if (!dentro || enWorktree(cwd + sep)) return null

  // The command that goes back to the root has to be able to run.
  if (tool !== 'Agent') {
    const destino = destinoDelCd((json.tool_input || {}).command, json.cwd, tool === 'PowerShell')
    if (destino === raiz) return null
  }

  const raizReal = process.env.CLAUDE_PROJECT_DIR
  const volver = tool === 'PowerShell'
    ? 'Set-Location "' + raizReal + '"'
    : 'cd "' + raizReal.replace(/\\/g, '/') + '"'
  return {
    reason:
      'The session is standing in ' + json.cwd + ', a subfolder of the project, because an earlier cd ' +
      'persists between calls. Before going on, go back to the root with a command that starts with: ' + volver +
      ' (you can chain the rest after it). From now on use absolute paths or `git -C` instead of cd. ' +
      (tool === 'Agent' ? 'A subagent launched from there would write its memory to the wrong folder.' : ''),
  }
}

module.exports = revisar

// Alone, as its own hook (the suites run it this way), through the same dispatcher as check_comandos.js.
if (require.main === module) require('./_lib_despachador').despachar('check_cwd_sesion', [__filename])
