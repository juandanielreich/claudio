const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const os = require('os')

// Which event a command is: deploy, build or commit, or null. It reads the words of each
// command that runs with `recorrer` of `_lib_comandos.js`. It used to be a regex over the
// text: a `grep "git commit"` or a `git log --grep "deploy"` counted as a commit or a
// deploy and silenced the Git Safety warning, and a `git push` counted as a commit without
// being one. If a command has several, deploy wins, then build, then commit.
//
// The deploy is `esDeploy` of `_lib_deploy.js`, plus `railway up`. Both libs load only for
// commands.
//
// This hook runs on every tool, and almost no command is a commit, a build or a deploy: a
// glance at the text, without quotes or escape characters, discards the rest before
// loading the reader (about 3 to 4 ms). What the walk can detect always contains one of
// those words, so it doesn't change what is detected.

// The `railway` subcommand: the first word that is neither an option nor its value. An
// option takes the next word unless it is `up`: `railway --service api up` is a deploy and
// `railway logs --env up` isn't. An option without a value followed by `up`
// (`railway -d up`) is read correctly through that exception.
function subcomandoDeRailway(args) {
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('-')) return args[i]
    if (args[i + 1] !== undefined && !args[i + 1].startsWith('-') && args[i + 1] !== 'up') i++
  }
  return null
}

function eventoDeComando(cmd, cwd, powershell) {
  if (!/commit|deploy|build|railway/i.test(cmd.replace(/[\\`^"']/g, ''))) return null
  const { recorrer, leerGit, programa, leerGestor, leerLanzador } = require('./_lib_comandos')
  // The package manager and the launcher are read with their global options, workspace and
  // npx options (`npm --prefix app run build`, `npx -y vite build`).
  const { esDeploy } = require('./_lib_deploy')
  let deploy = false, build = false, commit = false
  recorrer(cmd, cwd, (p, dir) => {
    const prog = programa(p[0])
    const resto = p.slice(1).map(w => w.toLowerCase())
    const g = leerGit(p, dir)
    if (g) { if (g.sub === 'commit') commit = true; return }
    const [herramienta, ...args] = leerLanzador(p) || [prog, ...resto]
    if (esDeploy(p) || (herramienta === 'railway' && subcomandoDeRailway(args) === 'up')) { deploy = true; return }
    const gestor = leerGestor(p)
    const corre = gestor && (gestor[0] === 'run' || gestor[0] === 'run-script') ? gestor[1] : null
    // `build` as a prefix, like the old regex (`build:prod`, `build-storybook`).
    if (/^build/.test(corre || '') || (/^(vite|next|nuxt)$/.test(herramienta) && args.includes('build'))) build = true
  }, { powershell })
  return deploy ? 'deploy' : build ? 'build' : commit ? 'git_commit' : null
}

let inputData = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', chunk => { inputData += chunk })
process.stdin.on('end', () => {
  if (!inputData.trim()) process.exit(0)

  let json
  try { json = JSON.parse(inputData) } catch (_) { process.exit(0) }

  const toolName = json.tool_name
  const toolInput = json.tool_input || {}

  const filePath = toolInput.file_path || ''
  const isLogFile = filePath.endsWith('_claude_log.md')

  const UI_EXTENSIONS = ['.jsx', '.tsx', '.html', '.css', '.vue', '.svelte']
  const ext = path.extname(filePath).toLowerCase()
  const isUIFile = UI_EXTENSIONS.includes(ext)
  const fileName = path.basename(filePath)

  let eventType = null

  if (!isLogFile && (toolName === 'Write' || toolName === 'Edit')) {
    eventType = isUIFile ? 'ui' : 'code'
  } else if (toolName === 'Bash' || toolName === 'PowerShell') {
    // In its own try: if `_lib_comandos.js` or `_lib_deploy.js` don't load (an update that
    // forgot to copy them), this command loses its event, and the hook says so on stderr
    // instead of throwing.
    try {
      eventType = eventoDeComando(String(toolInput.command || ''), json.cwd || process.cwd(), toolName === 'PowerShell')
    } catch (e) {
      process.stderr.write('detect_significant_event: could not read the command (' + e.message + ')\n')
    }
  }

  if (!eventType) process.exit(0)

  const projectPath = process.cwd()
  const hash = crypto.createHash('md5').update(projectPath).digest('hex')
  const stateFile = path.join(os.tmpdir(), `claude_session_${hash}.json`)

  let state = { editCount: 0, filesEdited: [], uiFilesEdited: [], buildRan: false, deployRan: false }
  try {
    if (fs.existsSync(stateFile)) {
      const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
      state = { ...state, ...saved }
    }
  } catch (_) {}

  // Memory a subagent writes (`.claude/agent-memory/`) is not the session's own work: with
  // QA running per piece mid-session, every run inflated editCount and the edited-files
  // list, and the close listed it as something to review. The "no commit" warning does
  // come back, because that memory has to go into a commit just like the code.
  const isAgentMemory = /[\\/]\.claude[\\/]agent-memory[\\/]/.test(filePath ? path.resolve(filePath) : '')
  if (isAgentMemory && (eventType === 'ui' || eventType === 'code')) {
    state.gitCommitted = false
  } else if (eventType === 'ui') {
    state.editCount = (state.editCount || 0) + 1
    if (!state.filesEdited.includes(fileName)) state.filesEdited.push(fileName)
    if (!state.uiFilesEdited.includes(fileName)) state.uiFilesEdited.push(fileName)
  } else if (eventType === 'code') {
    state.editCount = (state.editCount || 0) + 1
    if (!state.filesEdited.includes(fileName)) state.filesEdited.push(fileName)
  } else if (eventType === 'build') {
    state.buildRan = true
  } else if (eventType === 'deploy') {
    state.buildRan = true
    state.deployRan = true
  } else if (eventType === 'git_commit') {
    state.gitCommitted = true
  }

  try { fs.writeFileSync(stateFile, JSON.stringify(state), 'utf8') } catch (_) {}

  process.exit(0)
})
