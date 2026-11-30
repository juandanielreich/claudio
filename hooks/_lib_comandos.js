// Splits a Bash or PowerShell command into what actually runs, for the hooks that read
// commands: check_kill_por_nombre.js, check_revertir_subagente.js and check_cwd_sesion.js
// (through check_comandos.js), and detect_significant_event.js (with _lib_deploy.js). Not a
// hook: it has no settings.json entry, but those hooks require it.
//
// Why: the hooks used to match the whole command text, and that failed in both
// directions. They blocked a `grep "git restore"` or a commit message that only named the
// form, and they merged two separate statements (`Get-Process node; Stop-Process -Id
// 4567`) as if they were one. Statements, commands and quotes are split here once, with
// the same rules for every hook.
//
// It is not a shell parser: it doesn't follow external scripts (except those in
// package.json, with `scripts: true` in `recorrer`), and only `rutaExpandida` expands
// variables, with the hook's environment and not the command's. What goes in a variable of
// the command itself or in another file is still an accepted escape.
//
// The identifiers are in Spanish on purpose: this file is a translation of the comments of
// the original it was ported from, with the code kept identical, so a later fix ports as a
// diff instead of a rewrite.

const fs = require('fs')
const os = require('os')
const path = require('path')

// PowerShell line continuation (a backtick at the end of a line) joins two lines.
const unirLineas = cmd => String(cmd || '').replace(/`\r?\n/g, ' ')

// The spans the shell evaluates whole, by its escape character: `$(`, `${` and the backtick
// in bash (`\`); `$(`, `${` and `@(` in PowerShell (the backtick). In cmd and with no escape
// there are none. `ejecuta`: whether what's inside runs (`${x}` doesn't); `enComillas`:
// whether it also opens inside double quotes (`"$(git stash)"`; `"@(...)"` is text). One
// table for `partir`, `finDeTramo` and `sustituciones`, which used to spread this over three
// places. `@{...}` isn't here, so it is cut: a hashtable can hold a block that runs
// (`@{e={ git stash }}` in Select-Object).
const TRAMOS = {
  '\\': [{ abre: '$(', ejecuta: true, enComillas: true }, { abre: '${', ejecuta: false }, { abre: '`', ejecuta: true, enComillas: true }],
  '`': [{ abre: '$(', ejecuta: true, enComillas: true }, { abre: '${', ejecuta: false }, { abre: '@(', ejecuta: true }],
}
/** The span that starts at `i` (an entry of TRAMOS), or null. */
const tramoEn = (t, i, escape) => (TRAMOS[escape] || []).find(x => t.startsWith(x.abre, i)) || null

// Where the span opened at `i` closes (the matching parenthesis or brace, counting nested
// ones and skipping what sits inside quotes, which in `"$(echo ')')"` doesn't close it; a
// backtick, at the next unescaped one), or -1.
function finDeTramo(t, i, escape) {
  if (t[i] === '`') {
    for (let j = i + 1; j < t.length; j++) { if (t[j] === '\\') j++; else if (t[j] === '`') return j }
    return -1
  }
  const abre = t[i + 1], cierra = abre === '(' ? ')' : '}'
  let prof = 0, dentro = null
  for (let j = i + 1; j < t.length; j++) {
    const d = t[j]
    if (dentro) {
      if (dentro === '"' && d === escape) j++
      else if (d === dentro) dentro = null
      continue
    }
    if (d === escape) j++
    else if (d === '"' || d === "'") dentro = d
    else if (d === abre) prof++
    else if (d === cierra && --prof === 0) return j
  }
  return -1
}

// Walks the text respecting single and double quotes, and cuts where `esCorte` returns the
// length of the separator (0 when there is no cut at that position).
//
// `escape` is the shell's escape character (`\` in bash, the backtick in PowerShell), or
// null to recognize none (what check_cwd_sesion.js does, since it only looks at the first
// command). With an escape, a `\"` inside double quotes doesn't close them (it used to
// desynchronize the split and hide a real statement), a `\;` outside quotes doesn't cut,
// and in PowerShell a backtick outside quotes is dropped (`git check`out` is `git checkout`).
//
// In bash and PowerShell, also, a span the shell evaluates whole (`$(...)`, `${...}`, the
// bash backtick and, in PowerShell, `@(...)`) is not cut inside: it is part of the word it
// sits in, as in `git -C $(git rev-parse --show-toplevel) checkout -- x`. `comandos` used to
// cut at the parenthesis and the `checkout` was left as a loose command no hook recognized.
// What runs inside is walked by `sustituciones`. An unclosed span is cut as before, so a
// stray `$(` doesn't swallow the rest of the command.
function partir(texto, esCorte, escape = null) {
  const partes = []
  let actual = '', comilla = null
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comilla) {
      actual += c
      // In cmd the caret doesn't escape inside quotes.
      if (escape && escape !== '^' && comilla === '"' && c === escape && i + 1 < texto.length) { actual += texto[++i]; continue }
      if (c === comilla) comilla = null
      continue
    }
    if (escape && c === escape && i + 1 < texto.length) {
      // `\` at the end of a line is bash's continuation: it joins the two lines.
      if (escape === '\\' && /[\r\n]/.test(texto[i + 1])) { if (texto[i + 1] === '\r' && texto[i + 2] === '\n') i++; i++; actual += ' '; continue }
      // The bash backslash stays (`desescapar` removes it when building the word); the
      // PowerShell backtick and the cmd caret are dropped: `git check^out` is `git checkout`.
      actual += (escape === '\\' ? c : '') + texto[++i]
      continue
    }
    // The glance at the character avoids the call on almost all of the text.
    const fin = (c === '$' || c === '@' || c === '`') && tramoEn(texto, i, escape) ? finDeTramo(texto, i, escape) : -1
    if (fin > i) { actual += texto.slice(i, fin + 1); i = fin; continue }
    if (c === '"' || c === "'") { comilla = c; actual += c; continue }
    const n = esCorte(texto, i)
    if (n > 0) { partes.push(actual); actual = ''; i += n - 1; continue }
    actual += c
  }
  partes.push(actual)
  return partes.map(p => p.trim()).filter(Boolean)
}

// Statements: what `;`, `&&`, `||` and a newline separate. A pipe and a parenthesis stay
// inside the same statement.
function sentencias(cmd, escape = null) {
  return partir(unirLineas(cmd), (t, i) => {
    if (t[i] === ';' || t[i] === '\n' || t[i] === '\r') return 1
    if ((t[i] === '&' && t[i + 1] === '&') || (t[i] === '|' && t[i + 1] === '|')) return 2
    return 0
  }, escape)
}

// Simple commands of a statement: also cuts at `|`, parentheses and braces, so
// `(Get-Process x).Id` or `foreach { ... }` become commands of their own. Closed spans
// (`$(...)`, `@(...)`, the bash backtick) are left whole by `partir`, and `sustituciones`
// opens what's inside; an unclosed backtick or parenthesis cuts as before.
//
// A bare `{}` doesn't cut: it is the argument of `xargs -I {}` and of `find -exec cmd {} ;`,
// not a block.
function comandos(sentencia, escape = null) {
  return partir(sentencia, (t, i) => {
    if ((t[i] === '{' && t[i + 1] === '}') || (t[i] === '}' && t[i - 1] === '{')) return 0
    return '|(){}`&'.includes(t[i]) ? 1 : 0
  }, escape)
}

// Words of a command, without the quotes around them. With an escape, as the shell reads
// them: without any quote (also those in the middle, `-m"a b"`) and without the escapes.
function palabras(comando, escape = null) {
  const partes = partir(comando, (t, i) => (/\s/.test(t[i]) ? 1 : 0), escape)
  return escape ? partes.map(p => desescapar(p, escape)) : partes.map(p => p.replace(/^(["'])([\s\S]*)\1$/, '$2'))
}

function desescapar(palabra, escape) {
  let salida = '', comilla = null
  for (let i = 0; i < palabra.length; i++) {
    const c = palabra[i]
    if (comilla === "'") { if (c === "'") comilla = null; else salida += c; continue }
    // Inside double quotes, the bash backslash escapes only `$`, the backtick, `"` and `\`:
    // `"C:\Users"` is still `C:\Users`.
    const escapa = comilla !== '"' || escape === '`' || (escape === '\\' && /[$`"\\]/.test(palabra[i + 1] || ''))
    if (c === escape && i + 1 < palabra.length && escapa) { salida += palabra[++i]; continue }
    if (c === '"') { comilla = comilla ? null : '"'; continue }
    if (c === "'" && !comilla) { comilla = "'"; continue }
    salida += c
  }
  return salida
}

// Program name, without its folder, without `.exe` and in lower case: `C:\x\git.exe` gives `git`.
const programa = palabra => String(palabra || '').split(/[\\/]/).pop().replace(/\.exe$/i, '').toLowerCase()

// A path as a command writes it, with its variables expanded: `$USERPROFILE`, `${HOME}`,
// `$env:USERPROFILE`, `%USERPROFILE%` and a leading `~`. Without this, a
// `cd "$USERPROFILE/dev/x"` resolved as a literal subfolder that doesn't exist. A variable
// missing from the environment stays as written.
//
// Also `$(pwd)`, `` `pwd` `` and `$PWD`, which are the command's folder and not the hook's,
// and Git Bash paths (`/c/Users/...`), which `path.resolve` would turn into
// `C:\c\Users\...`.
//
// With `casa`, `HOME` and `USERPROFILE` missing from the environment are `os.homedir()`.
// `destinoDeCd` asks for it.
function rutaExpandida(base, ruta, { casa = false } = {}) {
  const variable = n => process.env[n] ?? (casa && /^(home|userprofile)$/i.test(n) ? os.homedir() : undefined)
  const s = String(ruta || '')
    .replace(/\$\(\s*pwd\s*\)|`\s*pwd\s*`|\$\{PWD\}|\$PWD\b/g, () => path.resolve(base || '.'))
    .replace(/\$\{(\w+)\}|\$env:(\w+)|\$(\w+)|%(\w+)%/gi, (m, a, b, c, d) => variable(a || b || c || d) ?? m)
    .replace(/^~(?=$|[\\/])/, os.homedir())
  return path.resolve(base || '', desdeGitBash(s))
}

// On Windows, a Git Bash path (`/c/Users/...` or `/cygdrive/c/...`) as a Windows path
// (`C:\Users\...`); anything else, as is. Used by `rutaExpandida` and `claveRuta`.
function desdeGitBash(s) {
  const bash = process.platform === 'win32' && /^\/(?:cygdrive\/)?([a-zA-Z])(\/|$)(.*)$/.exec(s)
  return bash ? `${bash[1].toUpperCase()}:\\${bash[3]}` : s
}

// Git global options that take their value in the next word.
const GLOBAL_CON_VALOR = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env'])

// Returns { sub, args, destino } for a `git ...` command, or null if it isn't git.
// `destino` is the folder the command acts on, after `-C`, `--work-tree` and `--git-dir`.
function leerGit(p, cwd) {
  if (!p.length || programa(p[0]) !== 'git') return null
  let i = 1, destino = cwd, gitDir = null, workTree = false
  while (i < p.length && p[i].startsWith('-')) {
    const op = p[i]
    if (GLOBAL_CON_VALOR.has(op)) {
      if (op === '-C' || op === '--work-tree') destino = rutaExpandida(destino, p[i + 1])
      if (op === '--work-tree') workTree = true
      if (op === '--git-dir') gitDir = p[i + 1]
      i += 2
    } else {
      const eq = /^--(work-tree|git-dir)=(.*)$/.exec(op)
      if (eq && eq[1] === 'work-tree') { destino = rutaExpandida(destino, eq[2]); workTree = true }
      if (eq && eq[1] === 'git-dir') gitDir = eq[2]
      i += 1
    }
  }
  // Only `--git-dir`: the repo is the folder that contains the `.git` it names.
  if (gitDir && !workTree) {
    const dir = rutaExpandida(destino, gitDir)
    destino = path.basename(dir).toLowerCase() === '.git' ? path.dirname(dir) : dir
  }
  return { sub: (p[i] || '').toLowerCase(), args: p.slice(i + 1), destino }
}

// Words that wrap a command without changing which one it is: `timeout 60 git push`,
// `env X=1 git push`, `GIT_TRACE=0 git push`, and those of a bash `if`, `for` or `while`,
// which splitting at `;` leaves stuck in front (`then git push`). They used to pass silently.
const ENVOLTORIOS = new Set(['env', 'command', 'nohup', 'time', 'exec', 'builtin', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!'])
function sinEnvoltorio(p) {
  let i = 0
  while (i < p.length) {
    const w = programa(p[i])
    if (/^[A-Za-z_]\w*=/.test(p[i])) { i++; continue }
    if (w === 'timeout') { i++; while (i < p.length && (p[i].startsWith('-') || /^\d+(\.\d+)?[smhd]?$/.test(p[i]))) i++; continue }
    if (ENVOLTORIOS.has(w)) { i++; while (w === 'env' && i < p.length && p[i].startsWith('-')) i++; continue }
    break
  }
  return p.slice(i)
}

// A shell with the command in an argument: `bash -c "..."`, `pwsh -Command "..."`, `cmd /c ...`.
const SHELLS = { bash: ['-c'], sh: ['-c'], zsh: ['-c'], pwsh: ['-command', '-c'], powershell: ['-command', '-c'], cmd: ['/c', '/k'] }
function argumentoDeShell(p) {
  const prog = programa(p[0])
  const opciones = SHELLS[prog]
  if (!opciones) return null
  if (ES_POWERSHELL.has(prog)) return comandoDePowershell(p, prog)
  // `bash -lc` and `sh -ec` group the c with other options.
  const unix = SHELLS_UNIX.has(prog)
  const i = p.findIndex((x, j) => j > 0 && (opciones.includes(x.toLowerCase()) || (unix && /^-[a-z]*c[a-z]*$/.test(x))))
  return i > 0 ? p.slice(i + 1).join(' ') : null
}

// PowerShell's options (5.1 and 7) in one table, with their type: used by
// `comandoDePowershell` and `llevaValor`, which used to read them differently. PowerShell
// accepts `-` or `/` and any prefix of the long name from a minimum length (checked on 5.1:
// `/Co`, `-Com` and `-EncodedC` run), plus a few short aliases. Anything not listed is a flag.
const PS_CON_VALOR = ['executionpolicy', 'windowstyle', 'inputformat', 'outputformat', 'configurationname',
  'configurationfile', 'workingdirectory', 'version', 'psconsolefile', 'settingsfile', 'custompipename']
const PS_OPCIONES = [
  ['command', 'comando', 1], ['commandwithargs', 'comando', 8], ['file', 'archivo', 1], ['encodedcommand', 'codificado', 1],
  ...PS_CON_VALOR.map(n => [n, 'valor', 3]),
]
const PS_ALIAS = { cwa: 'comando', ec: 'codificado', ep: 'valor', ex: 'valor', w: 'valor', wd: 'valor', if: 'valor', of: 'valor', o: 'valor', v: 'valor' }
/** What a word is to PowerShell: 'comando' (command), 'archivo' (file), 'codificado' (encoded), 'valor' (takes the next word), 'bandera' (flag), or null if it isn't an option. */
function opcionDePowershell(w) {
  if (!/^[-/]./.test(w)) return null
  const n = w.slice(1).toLowerCase()
  if (Object.hasOwn(PS_ALIAS, n)) return PS_ALIAS[n]
  const o = PS_OPCIONES.find(([largo, , minimo]) => n.length >= minimo && largo.startsWith(n))
  return o ? o[1] : 'bandera'
}

// What `powershell`/`pwsh` runs as a command: what follows `-Command`, wherever it is (an
// option the table doesn't know, `-wi Hidden`, doesn't hide it). Also, in Windows PowerShell
// (5.1), the first word that isn't an option is a command (`powershell Stop-Process -Name
// x`), except after `-File` or `-EncodedCommand`; `pwsh` takes it as a file. If both are
// there, both go, as separate statements: when in doubt, read too much. Without the
// positional form it passed both typed in the shell and inside inline code.
function comandoDePowershell(p, prog) {
  const textos = []
  const k = p.findIndex((x, j) => j > 0 && opcionDePowershell(x) === 'comando')
  if (k > 0) textos.push(p.slice(k + 1).join(' '))
  for (let j = 1; prog === 'powershell' && j < p.length; j++) {
    const tipo = opcionDePowershell(p[j])
    if (tipo === 'comando' || tipo === 'archivo' || tipo === 'codificado') break
    if (tipo === 'valor') j++
    else if (!tipo) { textos.push(p.slice(j, k > j ? k : p.length).join(' ')); break }
  }
  return textos.length ? textos.join('\n') : null
}

// The shell lists of `recorrer` come from `SHELLS`: the bash-like ones take the command
// with `-c`, and PowerShell the one that takes `-command`.
const SHELLS_UNIX = new Set(Object.keys(SHELLS).filter(s => SHELLS[s].length === 1 && SHELLS[s][0] === '-c'))
const ES_POWERSHELL = new Set(Object.keys(SHELLS).filter(s => SHELLS[s].includes('-command')))
const alternativas = nombres => [...nombres].join('|')
const REDIRECCION = /^\d*[<>]|^&>/

// Shell options that take the next word as their value: `bash -o pipefail` (also grouped
// with others, `-eo pipefail`, and with `+`), `pwsh -ExecutionPolicy Bypass` (the table of
// `opcionDePowershell`).
function llevaValor(w, prog) {
  if (ES_POWERSHELL.has(prog)) return opcionDePowershell(w) === 'valor'
  return SHELLS_UNIX.has(prog) && (/^[-+][a-zA-Z]*[oO]$/.test(w) || /^--(rcfile|init-file)$/.test(w))
}

// Whether a shell (`prog`) with these words after it reads standard input: only options
// (with their value, `llevaValor`) or redirections (`bash -x 2>&1 > log`), or any operand
// after `-s` (`bash -s x`). `bash script.sh` feeds data to a script. A terminator cuts, also
// when stuck to the word (`bash;`, `bash|tee`, `2>&1|tee`). Options with `/` exist only in
// cmd and PowerShell: in bash, `/c/x/s.sh` is a script. Used by a heredoc piped to a shell
// and by `echo x | bash`.
function leeEntrada(ws, prog) {
  const unix = SHELLS_UNIX.has(prog)
  let conS = false
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i]
    if (/^[;&|]/.test(w)) break
    if (REDIRECCION.test(w)) {
      if (/[|;]/.test(w)) break
      if (/^(\d*[<>]+|&>)$/.test(w)) i++
      continue
    }
    if (w.startsWith('-') || w.startsWith(unix ? '+' : '/')) {
      if (unix && /^-[a-z]*s[a-z]*$/.test(w)) conS = true
      if (llevaValor(w, prog)) i++
      continue
    }
    if (!conS) return false
  }
  return true
}

// Whether the body of the heredoc this line opens goes to a shell: `bash <<'EOF'` or
// `cat <<'EOF' | bash`.
const SHELL_CON_HEREDOC = new RegExp(`^\\s*(?:[A-Za-z_]\\w*=\\S*\\s+)*(?:\\S*[\\\\/])?(${alternativas(SHELLS_UNIX)})(?:\\.exe)?\\s[^|;&]*<<(?!<)`)
const PIPE_A_SHELL = new RegExp(`<<(?!<)[^|;&]*\\|\\s*(?:\\S*[\\\\/])?(${alternativas(Object.keys(SHELLS))})(?:\\.exe)?(?=\\s|$|[;&|])`)
function abreShell(l) {
  if (SHELL_CON_HEREDOC.test(l)) return true
  const m = PIPE_A_SHELL.exec(l)
  return Boolean(m) && leeEntrada(l.slice(m.index + m[0].length).trim().split(/\s+/).filter(Boolean), m[1].toLowerCase())
}

/**
 * The command without the body of its heredocs (`<<EOF`, `<<'EOF'`, `<<-EOF`) or of
 * PowerShell here-strings (`@'` ... `'@`). The text of a file being written doesn't run,
 * and reading it as commands gave false positives. The body of a heredoc fed to a shell
 * (`abreShell`) is kept: those are commands that run.
 */
function sinHeredocs(cmd, { powershell = false } = {}) {
  const fuera = []
  let fin = null
  for (const l of String(cmd).split(/\r?\n/)) {
    if (fin) {
      const cierra = fin.ps ? l.startsWith(fin.marca) : (fin.tab ? l.replace(/^\t+/, '') : l).trim() === fin.marca
      // What follows the end of a here-string (`'@ | Out-File x`) does run.
      if (cierra) { if (fin.ps) fuera.push(l.slice(fin.marca.length)); fin = null }
      else if (fin.ejecuta) fuera.push(l)
      continue
    }
    // `<<<` is a one-line bash here-string: it opens nothing. The `@'` here-string exists
    // only in PowerShell: in Bash, a `grep` ending in `@"` used to swallow what followed. And
    // the other way round: `<<` is not a heredoc in PowerShell, where it swallowed the next line.
    const h = !powershell && /(?<!<)<<(?!<)(-?)\s*(['"]?)([A-Za-z_][\w-]*)\2/.exec(l)
    const ps = !h && powershell && /@(['"])\s*$/.exec(l)
    // The opening of a here-string is removed from the line: its loose quote would leave a
    // string open that would swallow what follows the end.
    fuera.push(ps ? l.slice(0, ps.index) + '""' : l)
    if (h) fin = { marca: h[3], tab: h[1] === '-', ejecuta: abreShell(l) }
    else if (ps) fin = { marca: ps[1] + '@', ps: true }
  }
  return fuera.join('\n')
}

const ES_CD = /^(cd|chdir|set-location|sl|pushd|push-location)$/

// If the words are a change of directory, where it leads from `cwd` (with `~`, `$HOME`,
// `$env:USERPROFILE` and `/c/` resolved by `rutaExpandida`); otherwise null. The one way to
// read a `cd`: used by `recorrer` and by check_cwd_sesion.js, which had its own copy.
//
// Takes the path: skips options (`-P`, `--`, `-PassThru`), reads the value of `-Path` and
// `-LiteralPath`, and stops at a redirection, because `cd X 2>/dev/null` used to take
// `2>/dev/null` as the target. `cd -` (back to the previous one) and a bare `cd` can't be
// resolved: null.
function destinoDeCd(p, cwd) {
  if (!p[1] || !ES_CD.test(programa(p[0]))) return null
  const ruta = r => rutaExpandida(cwd, r, { casa: true })
  for (let i = 1; i < p.length; i++) {
    const w = p[i]
    if (REDIRECCION.test(w)) return null
    if (/^-(path|literalpath)$/i.test(w)) return p[i + 1] ? ruta(p[i + 1]) : null
    const pegado = /^-(?:path|literalpath):(.+)$/i.exec(w)
    if (pegado) return ruta(pegado[1].replace(/^(["'])([\s\S]*)\1$/, '$2'))
    if (w === '-') return null
    if (w.startsWith('-')) continue
    return ruta(w)
  }
  return null
}

// Whether a path sits inside a worktree Claude Code creates (`<root>/.claude/worktrees/`).
// Used by check_revertir_subagente.js and check_cwd_sesion.js, which had a copy each.
const enWorktree = ruta => /[\\/]\.claude[\\/]worktrees[\\/]/.test(String(ruta || ''))

// Key of a path to compare it with another: Git Bash to Windows, resolved, without a
// trailing separator, in NFC (accents can arrive decomposed) and, on Windows, in lower case.
function claveRuta(p) {
  if (!p) return ''
  const s = path.resolve(desdeGitBash(String(p).trim())).replace(/[\\/]+$/, '').normalize('NFC')
  return process.platform === 'win32' ? s.toLowerCase() : s
}

// Command substitutions: outside quotes, the spans `partir` left whole (`$(...)`, the bash
// backtick and PowerShell's `@(...)`; `${...}` doesn't run anything by itself); inside
// double quotes, `"$(git stash)"` in both shells and `` "`git stash`" `` in bash. Single
// quotes run nothing.
function sustituciones(comando, escape) {
  const salida = []
  let comilla = null
  for (let i = 0; i < comando.length; i++) {
    const c = comando[i]
    // Inside single quotes there is no escape: `'\'` is a backslash and closes.
    if (comilla === "'") { if (c === "'") comilla = null; continue }
    if (escape && c === escape) { i++; continue }
    if (c === '"') { comilla = comilla ? null : '"'; continue }
    if (!comilla) {
      if (c === "'") { comilla = "'"; continue }
      // An unclosed one isn't opened: `partir` didn't leave it whole either, and what's
      // inside already arrived as loose commands.
      const tramo = (c === '$' || c === '@' || c === '`') && tramoEn(comando, i, escape)
      const fin = tramo && tramo.ejecuta ? finDeTramo(comando, i, escape) : -1
      if (fin > i) { salida.push(comando.slice(i + tramo.abre.length, fin)); i = fin }
      continue
    }
    const tramo = tramoEn(comando, i, escape)
    if (!tramo || !tramo.enComillas) continue
    // A parenthesis in quotes inside (`"$(echo ')'; git stash)"`) doesn't close it, and
    // neither does an escaped backtick. An unclosed `$(` runs to the end; an unclosed
    // backtick opens nothing.
    const fin = finDeTramo(comando, i, escape)
    if (fin < 0 && tramo.abre === '`') break
    const j = fin < 0 ? comando.length : fin
    salida.push(comando.slice(i + tramo.abre.length, j))
    i = j
  }
  return salida
}

// What follows the options of a launcher (`xargs -I {} cmd`, `sudo -u x cmd`): skips each
// option, and also its value if it is in `conValor`.
function trasOpciones(p, conValor) {
  let i = 1
  while (i < p.length && p[i].startsWith('-')) i += conValor.has(p[i]) ? 2 : 1
  return p.slice(i)
}
// The options that take the next word, per program, before the script, the package or the
// subcommand: `node -r dotenv/config x.js`, `npx -p foo wrangler`, `npm --prefix app run
// deploy`. One table for deploy detection and inline code: there used to be several that
// diverged (`node --env-file .env -e` got past kill and revert). Case-sensitive: `-C` of
// pnpm and npm is the folder.
const NODE_CON_VALOR = ['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--env-file', '--title', '--input-type', '--max-old-space-size']
const NPX_CON_VALOR = ['-p', '--package', '-c', '--call']
const PYTHON_CON_VALOR = ['-W', '-X']
const CON_VALOR = new Map(Object.entries({
  node: NODE_CON_VALOR, deno: NODE_CON_VALOR, bun: [...NODE_CON_VALOR, '--cwd', '--filter'],
  python: PYTHON_CON_VALOR, python3: PYTHON_CON_VALOR, py: PYTHON_CON_VALOR, ruby: ['-r', '-I', '-C', '-E'], perl: ['-I', '-M'],
  npx: NPX_CON_VALOR, bunx: NPX_CON_VALOR, pnpx: NPX_CON_VALOR,
  npm: ['--prefix', '-C', '-w', '--workspace'], pnpm: ['--dir', '-C', '--filter', '-F'], yarn: ['--cwd'],
  xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a'], sudo: ['-u', '-g', '-C', '-D', '-h', '-p', '-R', '-r', '-T', '-t'],
}).map(([prog, opciones]) => [prog, new Set(opciones)]))
const SIN_OPCIONES = new Set()
/** The options with a value of a program (`programa` already applied), or an empty set. */
const opcionesConValor = prog => CON_VALOR.get(prog) || SIN_OPCIONES

/**
 * The values of an option in some words, in order: `--branch x` and `--branch=x`, every
 * time it appears. The options in `conValor` are skipped with their value, so `-o --repo`
 * doesn't read `--repo` as an option. `nombreDelScript` uses it for the package manager's
 * folder option.
 */
function valoresDeOpcion(ws, nombre, conValor = SIN_OPCIONES) {
  const valores = []
  for (let i = 0; i < ws.length; i++) {
    if (ws[i] === nombre) valores.push(ws[++i] ?? '')
    else if (ws[i].startsWith(nombre + '=')) valores.push(ws[i].slice(nombre.length + 1))
    else if (conValor.has(ws[i])) i++
  }
  return valores
}

// A program's name without the extension of its Windows and Node wrappers.
const sinExtension = palabra => programa(palabra).replace(/\.(cmd|ps1|[cm]?js)$/, '')
const GESTORES = new Set(['npm', 'pnpm', 'yarn', 'bun'])
const LANZADORES = new Set(['npx', 'bunx', 'pnpx'])
// Options with a value of `yarn workspaces foreach` before the subcommand it runs.
const FOREACH_CON_VALOR = new Set(['--include', '--exclude', '--from', '-j', '--jobs'])

/**
 * What a package manager runs after its global options and its workspace (`npm --prefix
 * app run deploy`, `yarn workspace web run build`, `yarn workspaces foreach -A run deploy`),
 * in lower case, or null if it isn't a package manager. Used by deploy detection
 * (_lib_deploy.js) and the build event of detect_significant_event.js.
 */
function leerGestor(p) {
  const g = gestorEnCrudo(p)
  return g && g.resto.map(x => x.toLowerCase())
}

// The same, without lower-casing: `{ prog, resto, opciones, workspace }`, with the global
// options it skipped and whether it runs in another package of the workspace
// (`yarn workspace web`).
function gestorEnCrudo(p) {
  const prog = sinExtension(p[0])
  if (!GESTORES.has(prog)) return null
  let resto = trasOpciones(p, opcionesConValor(prog))
  const opciones = p.slice(1, p.length - resto.length)
  let workspace = false
  const sub = n => (resto[n] || '').toLowerCase()
  if (prog === 'yarn' && sub(0) === 'workspace') { resto = resto.slice(2); workspace = true }
  else if (prog === 'yarn' && sub(0) === 'workspaces' && sub(1) === 'foreach') { resto = trasOpciones(resto.slice(1), FOREACH_CON_VALOR); workspace = true }
  return { prog, resto, opciones, workspace }
}

// Package manager options that change the folder of the package.json, and those that run the
// script in another package of the workspace (with or without a value: `-w web`,
// `--workspaces`, `pnpm -r`).
const CARPETA_DEL_GESTOR = { npm: ['--prefix', '-C'], pnpm: ['--dir', '-C'], yarn: ['--cwd'], bun: ['--cwd'] }
const WORKSPACE_DEL_GESTOR = new Map(Object.entries({
  npm: ['-w', '--workspace', '--workspaces', '-ws'], pnpm: ['--filter', '-F', '-r', '--recursive'], yarn: [], bun: ['--filter'],
}).map(([g, o]) => [g, new Set(o)]))

/**
 * The script a package manager runs (`npm run x`, `npm run-script x`, `yarn x`, `pnpm x`),
 * with the name as written, because npm is case-sensitive (`Deploy:X` and `deploy:x` are two
 * scripts): `{ gestor, nombre, args, carpeta, workspace }`, or null. `args` is what the
 * manager appends to the script (what comes after the name, without the `--`), `carpeta` the
 * one of `--prefix`, `-C`, `--dir` or `--cwd`, and `workspace` says whether it runs in another
 * package. Options count before and after `run` (`npm run -w web deploy`). One reading for
 * `esDeploy` and for opening the script.
 */
function nombreDelScript(p) {
  const g = gestorEnCrudo(p)
  if (!g) return null
  let { resto, opciones } = g
  if (/^(run|run-script)$/i.test(resto[0] || '')) {
    const tras = trasOpciones(resto, opcionesConValor(g.prog))
    opciones = [...opciones, ...resto.slice(1, resto.length - tras.length)]
    resto = tras
  }
  if (!resto.length) return null
  // npm keeps the options before the `--` (they are its config: `npm run x --branch y` passes
  // only `y` to the script, checked with npm 11); yarn, pnpm and bun pass them on.
  let args = resto.slice(1)
  const corte = args.indexOf('--')
  if (g.prog === 'npm') {
    const antesDelCorte = corte < 0 ? args : args.slice(0, corte)
    const trasElCorte = corte < 0 ? [] : args.slice(corte + 1)
    args = [...antesDelCorte.filter(a => !a.startsWith('-')), ...trasElCorte]
  } else if (args[0] === '--') args.shift()
  const carpeta = CARPETA_DEL_GESTOR[g.prog].flatMap(o => valoresDeOpcion(opciones, o, opcionesConValor(g.prog))).pop() || null
  const workspace = g.workspace || opciones.some(o => WORKSPACE_DEL_GESTOR.get(g.prog).has(o.split('=')[0]))
  return { gestor: g.prog, nombre: resto[0], args, carpeta, workspace }
}

// How many nested scripts get opened (`a` calls `b` which calls `c`); the next one is
// visited without opening. It also cuts a cycle (`a` calls `a`).
const PROFUNDIDAD_SCRIPTS = 4
// A word that goes after the script, as the shell would write it: quoted if needed.
const citar = w => /^[\w@%+=:,./\\-]+$/.test(w) ? w : '"' + w.replace(/"/g, '\\"') + '"'

/**
 * The text a package manager's script runs, to walk it (`scripts: true`): `{ texto, dir,
 * cmdExe }`, or null if it can't be opened. Reads the package.json of the folder (the one of
 * `--prefix`, `-C`, `--dir` or `--cwd`, if given), looks up the exact name, appends what the
 * manager passes after it (`npm run x -- --branch y`) and puts it between its `prex` and its
 * `postx`. Not opened: another package of the workspace (which one isn't resolved), a name
 * that isn't there, or one that already has PROFUNDIDAD_SCRIPTS scripts open above it
 * (`abiertos`). npm and pnpm run the script with cmd on Windows; yarn and bun, with their own
 * shell, which reads like bash.
 */
function scriptDelGestor(p, cwd, abiertos) {
  const n = nombreDelScript(p)
  if (!n || n.workspace || !cwd || abiertos >= PROFUNDIDAD_SCRIPTS) return null
  const dir = n.carpeta ? rutaExpandida(cwd, n.carpeta) : path.resolve(cwd)
  let scripts
  try { scripts = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts } catch { return null }
  const tiene = k => Boolean(scripts) && Object.hasOwn(scripts, k) && typeof scripts[k] === 'string'
  if (!tiene(n.nombre)) return null
  const cuerpo = [scripts[n.nombre], ...n.args.map(citar)].join(' ')
  const texto = [tiene('pre' + n.nombre) && scripts['pre' + n.nombre], cuerpo, tiene('post' + n.nombre) && scripts['post' + n.nombre]]
    .filter(Boolean).join(' && ')
  return { texto, dir, cmdExe: process.platform === 'win32' && (n.gestor === 'npm' || n.gestor === 'pnpm') }
}

/** What `npx` and friends run after their options, in lower case, or null. */
function leerLanzador(p) {
  const prog = sinExtension(p[0])
  return LANZADORES.has(prog) ? trasOpciones(p, opcionesConValor(prog)).map(x => x.toLowerCase()) : null
}

// `Start-Process taskkill -ArgumentList "/IM x"`, `saps ...` and `start taskkill /IM x`
// launch it, so it is walked as one more command. It lives here and not in
// check_kill_por_nombre.js so revert also sees `Start-Process git -ArgumentList "stash"`.
const LANZA = /^(start-process|saps|start)$/
// Options of Start-Process (with `-`) and of cmd's `start` (with `/`), with and without a value.
const LANZAR_CON_VALOR = /^(-(windowstyle|verb|workingdirectory|credential|redirectstandard\w*)|\/(d|node|affinity))$/i
const LANZAR_SIN_VALOR = /^(-(nonewwindow|wait|passthru|loaduserprofile|usenewenvironment)|\/(b|min|max|wait|low|normal|high|realtime|abovenormal|belownormal|i|separate|shared))$/i

// The command `Start-Process`, `saps` or `start` launches, as text to walk. Skips the
// options and their values, in any order (`-WindowStyle Hidden`, `-Verb RunAs`,
// `-FilePath x`, `/D C:\x`); the first loose argument is the program and the rest are its
// arguments, like `-ArgumentList`, separated by spaces or commas, also as an array
// (`@('/IM','x')`, a single word since `partir` doesn't cut the `@(`). In cmd's `start`, a
// first quoted argument is the window title (`c` is the raw command).
function lanzado(p, c = '') {
  let prog = null
  const args = []
  let i = 1
  if (programa(p[0]) === 'start' && /^\s*\S*start(\.exe)?\s+"/i.test(c)) i = 2
  for (; i < p.length; i++) {
    const w = p[i]
    if (/^-filepath$/i.test(w)) { prog = p[++i]; continue }
    if (/^-(argumentlist|args)$/i.test(w)) { if (p[i + 1] !== undefined) args.push(p[++i]); continue }
    if (LANZAR_CON_VALOR.test(w)) { i++; continue }
    if (LANZAR_SIN_VALOR.test(w)) continue
    if (prog === null) prog = w
    else args.push(w)
  }
  // `start "" "https://..."` opens an address, it doesn't launch a program.
  if (prog === null || /^[a-z][\w+.-]*:\/\//i.test(prog)) return ''
  return [prog, ...args.flatMap(a => a.replace(/^@?\(([\s\S]*)\)$/, '$1').split(/[\s,]+/))].filter(Boolean).join(' ')
}

// An interpreter's inline code (`node -e "..."`, `python -c "..."`), or null. It isn't a
// shell command: `recorrer` opens it only with `codigo: true`, by its literals
// (`comandosDelCodigo`).
//
// The option counts only before the script (`node x.js -e "..."` passes `-e` to the
// script, not to node). Options with a value (`node -r dotenv/config`, `python -W ignore`,
// `-X importtime`) skip their value, and python groups flags (`-Bc "..."`); `-m` runs a
// module, and what follows is its own.
const INTERPRETE = /^(node|python3?|py|deno|bun|ruby|perl)$/
const OPCION_CODIGO = /^(-e|-c|-p|--eval|--print)$/
function codigoEnLinea(p) {
  const prog = programa(p[0])
  if (!INTERPRETE.test(prog)) return null
  const python = /^(python3?|py)$/.test(prog)
  const conValor = opcionesConValor(prog)
  for (let j = 1; j < p.length; j++) {
    const w = p[j]
    if (OPCION_CODIGO.test(w)) return p[j + 1] || ''
    if (python && /^-[A-Za-z]+c$/.test(w)) return p[j + 1] || ''
    if (python && w === '-m') return null
    if (conValor.has(w)) { j++; continue }
    if (!w.startsWith('-')) return null
  }
  return null
}

// The commands an interpreter's inline code can run, as text for `recorrer`: each quoted
// literal, as is (`execSync('git stash')`, `os.system('taskkill /IM x')`), and each list of
// literals as the words of a command (`['git','checkout','--','x']`, the subprocess form).
// In a list, a bare name between commas (`['git','-C',d,'stash']`) stays as one more word,
// and the program can go apart from its list (`execFileSync('taskkill', ['/IM','x'])`). The
// braces of an f-string or `.format` (`f'git -C {repo} stash'`) become the word inside: the
// reader took them for a bash group. Each hook used to look for its forms with a regex over
// the text, which diverged from its rules (`git clean -fd` got through) and denied text that
// named the form in the middle; one that starts with it is still denied
// (`print('pkill is dangerous')`), because it can't be told apart from a command.
//
// A one-line literal that reaches the newline unclosed isn't a literal: it's an apostrophe
// in a comment or in prose (`# it's`), and taking it as an opening misaligned the following
// ones. Comments are skipped (`#` in python, ruby and perl, except perl's `$#`; `//` and
// `/* */` in the JavaScript ones). Accepted escapes: what is built by concatenation
// (`'git ' + sub`); a JS regex with quotes on the same line as the command (`/"/g`), which
// misaligns the literals; and whatever comes after MAX_LITERALES, for cost.
const MAX_LITERALES = 500
function comandosDelCodigo(codigo, prog) {
  const js = /^(node|deno|bun)$/.test(prog)
  const literales = []
  let i = 0
  while (i < codigo.length && literales.length < MAX_LITERALES) {
    const ch = codigo[i]
    if (!js && ch === '#' && codigo[i - 1] !== '$') { const f = codigo.indexOf('\n', i); i = f < 0 ? codigo.length : f + 1; continue }
    if (js && codigo.startsWith('//', i)) { const f = codigo.indexOf('\n', i); i = f < 0 ? codigo.length : f + 1; continue }
    if (js && codigo.startsWith('/*', i)) { const f = codigo.indexOf('*/', i + 2); i = f < 0 ? codigo.length : f + 2; continue }
    if (ch !== '"' && ch !== "'" && ch !== '`') { i++; continue }
    const cierre = ch !== '`' && codigo.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch
    const unaLinea = cierre.length === 1 && ch !== '`'
    let j = i + cierre.length, texto = '', cerrado = false
    while (j < codigo.length) {
      if (codigo.startsWith(cierre, j)) { cerrado = true; break }
      if (unaLinea && codigo[j] === '\n') break
      if (codigo[j] === '\\' && j + 1 < codigo.length) {
        const e = codigo[j + 1]
        texto += e === 'n' ? '\n' : e === 't' ? '\t' : e
        j += 2
        continue
      }
      texto += codigo[j++]
    }
    if (!cerrado) { i++; continue }
    literales.push({ texto: texto.replace(/(?<!\$)\{([^{}\s]*)\}/g, (_, x) => x || 'x'), ini: i, fin: j + cierre.length })
    i = j + cierre.length
  }
  // The lists: literals separated only by a comma (and the opening of the list, if the
  // program goes apart), or by a bare name between commas. They go as words already split,
  // which `recorrer` opens without splitting them again.
  const grupos = []
  literales.forEach((l, k) => {
    const m = k && /^\s*,\s*(?:\[\s*)?(?:([\w.$]+)\s*,\s*)?$/.exec(codigo.slice(literales[k - 1].fin, l.ini))
    if (!m) grupos.push([])
    const g = grupos[grupos.length - 1]
    if (m && m[1]) g.push(m[1])
    g.push(l.texto)
  })
  return [...literales.map(l => l.texto), ...grupos.filter(g => g.length > 1)]
}

// Without wrappers (`sinEnvoltorio`), with two differences per shell: PowerShell has no
// `VAR=x` prefixes nor `then`/`do`, so there `name="x"` is an argument (removing it emptied
// `wmic process where (name="x") delete`), but it does have assignments (`$r = git stash`,
// `$p=Get-Process x`), which are removed so the program is what follows the `=`; and in
// bash, a command that is only an assignment (`name=x` in parentheses) is kept.
function quitarEnvoltorio(p, { powershell = false } = {}) {
  if (powershell) {
    if (/^\$[\w:{}.]+$/.test(p[0] || '') && p[1] === '=') return p.slice(2)
    const m = /^\$[\w:{}.]+=(.+)$/.exec(p[0] || '')
    return m ? [m[1], ...p.slice(1)] : p
  }
  const q = sinEnvoltorio(p)
  return q.length ? q : p
}

// The commands of `find ... -exec cmd {} ;` (also -execdir, -ok, -okdir), which end in
// `;`, `\;` or `+`.
function comandosDeFind(p) {
  const salida = []
  for (let i = 1; i < p.length; i++) {
    if (!/^-(exec|execdir|ok|okdir)$/.test(p[i])) continue
    let j = i + 1
    while (j < p.length && !/^(\\?;|\+)$/.test(p[j])) j++
    salida.push(p.slice(i + 1, j))
    i = j
  }
  return salida
}

/**
 * Walks what the command runs and calls `visitar(palabras, cwd, comando)` for each simple
 * command, already without wrappers, in order. It follows the `cd`s (which aren't visited)
 * and opens `bash -c`, `pwsh -Command` and `cmd /c` by recursion: a `cd` inside the inner
 * shell doesn't leave it. If `visitar` returns `true`, the walk stops and returns `true`.
 *
 * It also opens `cmd //c`, knows the shell's escape character (the caret in `cmd /c`),
 * `$(...)`, `@(...)` and the bash backtick, with or without double quotes
 * (`sustituciones`), `xargs cmd`, `sudo cmd`, `find -exec cmd`, `eval`,
 * `iex`/`Invoke-Expression`, what `Start-Process`/`saps`/`start` launch (`lanzado`) and the
 * text that enters a shell through standard input (`echo "x" | bash`, `bash <<< "x"`,
 * `bash <<'EOF'`). `xargs`, `eval` and `iex` aren't visited themselves: what they run is;
 * `find` and `Start-Process` are, besides what they run.
 *
 * With `codigo: true`, it also opens an interpreter's inline code (`node -e`, `python -c`):
 * each literal and each list of literals is walked as a command (`comandosDelCodigo`). Kill
 * and revert ask for it; the others don't, because a loose literal (`'x.json'`) would be
 * read as a command and change what they measure.
 *
 * With `scripts: true`, it opens a package manager's script (`npm run x`, `yarn x`) by the
 * text its package.json gives (`scriptDelGestor`), and walks it in that package.json's
 * folder; the manager isn't visited if its script was opened. No hook in this repo asks for
 * it today; detect doesn't, because a deploy script that runs `node upload.js` would lose
 * its event.
 *
 * `cmd` can also be a command already split into words (an array): it is opened as is,
 * without splitting it again.
 *
 * Accepted escapes: what goes in a variable (`iex $x`, visited as `$x`) or in another file,
 * what inline code builds by concatenation, and a `$(...)` inside a double PowerShell
 * here-string (`@"` ... `"@`), whose body is dropped whole.
 *
 * `visitar` gets as fourth argument `{ powershell, sentencia }`: whether the command runs
 * in PowerShell, and an object that is the same for every command of one statement
 * (`Get-Process x | Stop-Process` are two commands of one statement; `a; b`, two).
 *
 * `grupo` is internal: the outer statement of a `"$(...)"`, so `kill -9 "$(pgrep chrome)"`
 * stays in the same statement as the `pgrep`.
 */
const IMPRIMEN = new Set(['echo', 'printf', 'write-output', 'write-host'])
function recorrer(cmd, cwd0, visitar, { powershell = false, cmdExe = false, grupo = null, codigo = false, scripts = false, abiertos = 0 } = {}) {
  const escape = cmdExe ? '^' : powershell ? '`' : '\\'
  let cwd = cwd0
  let ctx = null

  // What's inside (a shell, eval, a substitution, what is launched, a script) is walked with
  // the options always inherited (`codigo`, `scripts` and how many scripts are open) and the
  // `cwd` of that moment, except a script's, which runs in its package.json's folder.
  const sub = (texto, { dir = cwd, ...opciones } = {}) => recorrer(texto, dir, visitar, { codigo, scripts, abiertos, ...opciones })
  // A shell as the program: the text it gets is walked with its rules.
  const enShell = (texto, prog) => sub(texto, { powershell: ES_POWERSHELL.has(prog), cmdExe: prog === 'cmd' })

  // Opens the words of an already split command: shells, xargs, sudo, find, eval, iex and
  // a shell's `<<<` here-string.
  function abrir(p, c) {
    p = quitarEnvoltorio(p, { powershell })
    if (!p.length) return false
    const prog = programa(p[0])
    const interior = argumentoDeShell(p)
    // `cmd //c ...` is the Git Bash form (the double slash keeps it from turning `/c` into a
    // path). What goes to cmd is read two ways and both are walked: the words the outer
    // shell passes, already without its escapes (`"start \"\" taskkill"` is
    // `start "" taskkill`), and the raw text, which keeps quotes the outer one didn't use
    // (`start "title" taskkill`). Reading only one lost one or the other.
    if (prog === 'cmd') {
      const i = p.findIndex((x, j) => j > 0 && /^\/{1,2}[ck]$/i.test(x))
      if (i > 0) {
        const resto = p.slice(i + 1)
        const unidas = resto.length === 1 ? resto[0] : resto.map(w => (/\s/.test(w) || w === '' ? `"${w}"` : w)).join(' ')
        const crudo = (/(?:^|\s)\/{1,2}[ck]\s+([\s\S]*)$/i.exec(c) || [])[1]
        for (const texto of new Set([unidas, crudo].filter(Boolean))) if (enShell(texto, 'cmd')) return true
        return false
      }
    }
    if (interior) return enShell(interior, prog)
    if (prog === 'xargs' || prog === 'sudo') return abrir(trasOpciones(p, opcionesConValor(prog)), c)
    if (prog === 'eval') return sub(p.slice(1).join(' '), { powershell })
    if (prog === 'iex' || prog === 'invoke-expression') {
      return sub(p.slice(1).filter(w => !/^-command$/i.test(w)).join(' '), { powershell: true })
    }
    if (prog === 'find') for (const sub of comandosDeFind(p)) if (abrir(sub, c)) return true
    const i = p.indexOf('<<<')
    if (SHELLS_UNIX.has(prog) && i > 0 && p[i + 1] !== undefined && enShell(p[i + 1], prog)) return true
    // What is launched goes in the same statement; Start-Process itself is visited too, like find.
    const t = LANZA.test(prog) ? lanzado(p, c) : ''
    if (t && sub(t, { powershell, grupo: ctx.sentencia })) return true
    // Each command of the inline code, in its own statement: two literals of the code are not
    // a pipeline. The interpreter itself is visited too, like find.
    const enLinea = codigo ? codigoEnLinea(p) : null
    if (enLinea) for (const texto of comandosDelCodigo(enLinea, prog)) if (sub(texto)) return true
    // A package manager's script, instead of the manager: like xargs, what it runs is visited.
    const guion = scripts ? scriptDelGestor(p, cwd, abiertos) : null
    if (guion) return sub(guion.texto, { dir: guion.dir, cmdExe: guion.cmdExe, abiertos: abiertos + 1 })
    return visitar(p, cwd, c, ctx) === true
  }

  // A command already split into words (what another walk visited): opened as is.
  if (Array.isArray(cmd)) {
    ctx = { powershell, sentencia: grupo || {} }
    return cmd.length > 0 && !destinoDeCd(cmd, cwd) && abrir([...cmd], cmd.join(' '))
  }

  // A shell with no command and no file (`bash`, `cmd`, `pwsh -NoProfile`, `bash -x 2>&1`):
  // it reads standard input.
  const shellSolo = p => Object.hasOwn(SHELLS, programa(p[0])) && leeEntrada(p.slice(1), programa(p[0]))

  for (const s of sentencias(sinHeredocs(cmd, { powershell }), escape)) {
    let anterior = null
    ctx = { powershell, sentencia: grupo || {} }
    for (const c of comandos(s, escape)) {
      for (const s2 of sustituciones(c, escape)) if (sub(s2, { powershell, grupo: ctx.sentencia })) return true
      const p = quitarEnvoltorio(palabras(c, escape), { powershell })
      const previo = anterior
      anterior = p
      if (!p.length) continue
      const destino = destinoDeCd(p, cwd)
      if (destino) {
        cwd = destino
        continue
      }
      // `echo "git stash" | bash`: what the previous command prints goes into the shell.
      if (previo && IMPRIMEN.has(programa(previo[0])) && shellSolo(p)) {
        if (enShell(previo.slice(1).filter(w => !/^-[a-z]+$/i.test(w)).join(' '), programa(p[0]))) return true
      }
      if (abrir(p, c)) return true
    }
  }
  return false
}

module.exports = {
  sentencias, comandos, palabras, programa, leerGit, quitarEnvoltorio,
  recorrer, destinoDeCd, enWorktree, claveRuta, rutaExpandida, trasOpciones,
  opcionesConValor, valoresDeOpcion, sinExtension, leerGestor, nombreDelScript, leerLanzador, desdeGitBash,
}
