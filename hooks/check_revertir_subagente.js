// Blocks a subagent from reverting files with git (checkout, restore, stash, reset --hard,
// clean -f). Registered through check_comandos.js; still runnable alone.
//
// Why: with several sessions and subagents in the same folder, `git status` also shows
// someone else's work in progress, and a half-written file looks just like an abandoned
// leftover. A subagent once ran `git checkout` on a file another session was editing. The
// rule against reverting what you didn't touch lives in the main thread's CLAUDE.md and
// doesn't reach the subagent. A subagent has no reason to revert: it reports, and Claudio
// decides the fix with the user.
//
// It tells a subagent apart by the payload's `agent_id` field, which Claude Code only sends
// when the tool call comes from a subagent (hooks docs, "Subagent-Specific Fields"). The
// main thread isn't blocked: the CLAUDE.md rule governs there, and reverting your own work
// is sometimes the right call.
//
// A subagent working in its own worktree (`.claude/worktrees/`) passes: what it reverts
// there is its own.

// Each simple command that runs `git` is checked, not the whole text: a `grep "git
// restore"` or a commit message that names the form is not blocked. `checkout` and `switch`
// are blocked whole: with or without `--`, on a file or on a branch, in the shared folder
// they overwrite another session's work.
//
// The accepted escapes are those of the shared reader, listed in the header of
// check_kill_por_nombre.js (for example `Start-Process -Wi Hidden git`).
//
// An interpreter's inline code (`node -e`, `python -c`) is opened with `codigo: true`, as in
// kill: `execSync('git stash')` and `['git','checkout','--','x']` are read with
// `formaQueRevierte`. A regex over the text used to let `git clean -fd`, `git apply -R` and
// `restore --staged --worktree` through, and denied a string that only named the form.

const { recorrer, leerGit, enWorktree } = require('./_lib_comandos')

// Which form of reverting it is, or null if the subcommand doesn't overwrite files.
function formaQueRevierte(sub, args) {
  const tiene = re => args.some(a => re.test(a))
  if (sub === 'checkout' || sub === 'switch') return 'git ' + sub
  // `restore --staged` only unstages; with --worktree or -W it touches the file too.
  if (sub === 'restore') return tiene(/^(--staged|-S)$/) && !tiene(/^(--worktree|-W)$/) ? null : 'git restore'
  if (sub === 'stash') return ['list', 'show'].includes((args[0] || '').toLowerCase()) ? null : 'git stash'
  if (sub === 'reset') return tiene(/^--(hard|merge|keep)$/) ? 'git reset --hard' : null
  if (sub === 'clean') return tiene(/^(--force|-[a-z]*f[a-z]*)$/i) ? 'git clean -f' : null
  if (sub === 'apply') return tiene(/^(-R|--reverse)$/) ? 'git apply -R' : null
  if (sub === 'checkout-index') return 'git checkout-index'
  if (sub === 'read-tree') return tiene(/^(-u|--reset)$/) ? 'git read-tree -u' : null
  return null
}

// Returns { reason } if a subagent reverts, or null. check_comandos.js calls it in process;
// the file is still runnable alone.
function revisar(json) {
  if (!json || typeof json !== 'object') return null
  if (json.tool_name !== 'Bash' && json.tool_name !== 'PowerShell') return null
  if (!json.agent_id) return null
  const cmd = String((json.tool_input || {}).command || '')
  let hit = null
  // `recorrer` follows the `cd`s of the same command and opens wrappers, shells, xargs,
  // find -exec, `$(...)` and Start-Process: `GIT_TRACE=1 git stash`, `bash -c "git stash"`,
  // `xargs git checkout --` and `git -C $(git rev-parse --show-toplevel) checkout -- x` are
  // seen as git.
  recorrer(cmd, String(json.cwd || ''), (p, cwd) => {
    const g = leerGit(p, cwd)
    if (!g) return
    const forma = formaQueRevierte(g.sub, g.args)
    // The worktree exception looks at where the command points (-C, --work-tree), not
    // only at the cwd: from a worktree, `git -C <main> checkout` overwrites the main folder.
    if (forma && !enWorktree(g.destino)) { hit = forma; return true }
  }, { powershell: json.tool_name === 'PowerShell', codigo: true })
  if (!hit) return null
  return {
    reason:
      'Blocked: a subagent doesn\'t revert files or switch branches with `' + hit + '` in the shared folder. ' +
      'Another session may have work in progress, and a half-written file looks just like an abandoned ' +
      'leftover. Report what you found and leave the fix to Claudio. If you need to change code to test ' +
      'something, do it on a copy in the scratchpad. If you were only looking for text, use the Grep tool.',
  }
}

module.exports = revisar

// Alone, as its own hook (the suites run it this way), through the same dispatcher as check_comandos.js.
if (require.main === module) require('./_lib_despachador').despachar('check_revertir_subagente', [__filename])
