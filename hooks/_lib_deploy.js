// Whether a command (its words, from `recorrer` of _lib_comandos.js) is a deploy. Not a hook:
// detect_significant_event.js requires it to mark `deployRan` in the session state.
//
// Why a lib of its own: the definition of a deploy used to be a regex over the command text
// (`wrangler pages deploy|railway up`), so a `grep "wrangler deploy"` or a commit message
// that named it counted as a deploy, and wrangler called through npx, a package manager or
// its path didn't. Reading the words of each command that runs fixes both directions.
//
// Wrangler, a package manager script named `deploy*`, fly and firebase. `railway up` is
// read in detect_significant_event.js (`subcomandoDeRailway`). Adapt `esDeploy` if you
// deploy some other way (docs/adapting.md).
const { trasOpciones, opcionesConValor, sinExtension, leerGestor, nombreDelScript, leerLanzador } = require('./_lib_comandos')

const primeraPalabra = ws => ws.find(w => !w.startsWith('-')) || ''

// The options with a value of each program and the reading of package managers and
// launchers live in `_lib_comandos.js` (`opcionesConValor`, `leerGestor`, `leerLanzador`),
// which the build event of detect_significant_event.js also uses.
// Subcommands that run a package's binary: `npm exec`, `pnpm dlx`, `bun x`.
const CORREN_BINARIO = new Set(['exec', 'dlx', 'x'])
// `wrangler`, `wrangler@3`, `node_modules\.bin\wrangler.cmd`, `node_modules/wrangler/bin/wrangler.js`.
const esWrangler = w => sinExtension(w).replace(/^([^@]+)@.*$/, '$1') === 'wrangler'
const trasWrangler = ws => esWrangler(primeraPalabra(ws)) ? ws.slice(ws.indexOf(primeraPalabra(ws)) + 1) : null

/**
 * What goes after wrangler, in lower case, if the command runs wrangler; otherwise null.
 * Wrangler called by its path (`node node_modules/wrangler/bin/wrangler.js pages deploy`,
 * `node_modules\.bin\wrangler.cmd deploy`), with a version, with npx options before it
 * (`npx --no-install wrangler deploy`, `npx -p foo wrangler deploy`) and through a package
 * manager (`pnpm exec`, `npm exec --`, `pnpm dlx`, `yarn dlx`, `bun x`, and `yarn wrangler`
 * or `pnpm wrangler`, which run the binary directly).
 */
function argsDeWrangler(p) {
  const prog = sinExtension(p[0])
  if (prog === 'node' || prog === 'bun') {
    const script = trasOpciones(p, opcionesConValor(prog))
    if (script.length && esWrangler(script[0])) return script.slice(1).map(x => x.toLowerCase())
    if (prog === 'node') return null
  }
  if (esWrangler(p[0])) return p.slice(1).map(x => x.toLowerCase())
  const lanzado = leerLanzador(p)
  if (lanzado) return trasWrangler(lanzado)
  const gestor = leerGestor(p)
  if (!gestor) return null
  if (CORREN_BINARIO.has(gestor[0])) return trasWrangler(trasOpciones(gestor, opcionesConValor('npx')))
  if ((prog === 'yarn' || prog === 'pnpm') && gestor[0] === 'wrangler') return gestor.slice(1)
  return null
}

/** Whether the command is a deploy: wrangler (`argsDeWrangler`), `npm run deploy*`, fly, firebase. */
function esDeploy(p) {
  const wrangler = argsDeWrangler(p)
  if (wrangler) return wrangler.includes('deploy')
  // A package manager script is a deploy by its name, case-insensitive: when in doubt, deploy.
  const script = nombreDelScript(p)
  if (script) return /^deploy/i.test(script.nombre)
  const prog = sinExtension(p[0])
  const resto = p.slice(1).map(x => x.toLowerCase())
  // `fly deploy --build-only` builds the image and doesn't publish.
  if (prog === 'fly' || prog === 'flyctl') return resto.includes('deploy') && !resto.includes('--build-only')
  if (prog === 'firebase') return resto.includes('deploy')
  return false
}

module.exports = { esDeploy }
