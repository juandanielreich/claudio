// A dispatcher: one PreToolUse hook that runs several checks in one process. Not a hook:
// check_escritura.js and check_comandos.js require it, so it must sit in the same folder.
//
// Why: the two dispatchers had the same pattern copied (load each check in its own try, walk
// them, deny with the first one that finds something), and one process per check started
// node once per check on every Write or every Bash call.
//
// A check's contract: it exports `revisar(json, crudo)` (as the module itself, or as a
// field), which returns (or promises) null, `{ reason }` to deny, `{ action: 'ask', reason,
// alPreguntar? }` to ask (what the check stores for having asked goes in `alPreguntar`, and
// runs only if the question goes out: see emitirPregunta), or `{ contexto, alSalir? }` to let
// the call through with a line in the model's context (`alSalir` runs only if that context
// goes out). Each check decides whether the tool is its concern; the dispatcher has no switch
// per tool.
//
// The cost of joining them is a shared blast radius. So:
//   - each check loads in its own try (the try around the call doesn't cover `require`, and
//     one missing file would take every check down); a missing one is reported on stderr
//     and, as a line in the model's context, asking it to tell the user;
//   - each call goes in its own try, and a check that throws doesn't take the others down;
//     it also leaves a line in the model's context, because a control that fails silently is
//     a control that is off;
//   - the whole body goes in a try that ends with exit 0: an uncaught exception exits with
//     code 1 and Claude Code shows it as an error that doesn't block.
//
// What a missing file does (scripts/probar_hooks.js and probar_check_comandos.js test each
// row; none of them passes silently):
//   - a check file, or a lib only checks use (`_lib_text.js`, `_lib_rutas_escritura.js`,
//     `_lib_comandos.js`): that check is skipped and the model gets a "did not load" line;
//     the other checks keep blocking;
//   - this file, `_lib_stdin.js` or `_lib_hook_salida.js`: the dispatcher itself can't load,
//     node exits with code 1 and Claude Code shows the hook error on every call. The tool
//     runs unchecked but the failure is visible. `_lib_hook_salida.js` is required here up
//     front for that reason: required lazily inside the try below, a missing one turned a
//     deny into a silent pass.
// Up to 2.30.0 check_escritura.js wrote its own output to avoid depending on any shared file.
// That trade-off is now this one: one copy of the dispatch logic, and a missing shared file
// is loud instead of impossible. Updating means copying every `_lib_*.js` (UPDATE.md).
//
// Order: the first check that denies wins, and its reason is what the session sees. A
// question (`ask`) doesn't stop the walk: the first one is kept and the walk goes on, because
// if the user approves it the tool would run without the checks that came after it. If
// nobody denies, the first question goes out. One JSON output on stdout, never two: if nobody
// denied or asked, the context lines go together.

const path = require('path')
const { readPayload } = require('./_lib_stdin')
const salida = require('./_lib_hook_salida')

function despachar(nombre, archivos) {
  // A check that doesn't load (a half-written file) reports the same way as one that throws:
  // with only stderr and exit code 0 the control went off more quietly than when it was
  // registered on its own, where Claude Code showed the hook error.
  const sinCargar = []
  const chequeos = archivos.map(archivo => {
    // A check exports `revisar` as the module, or as a field if it exports more things.
    try { const m = require(archivo); return { archivo, revisar: typeof m === 'function' ? m : m.revisar } } catch (e) {
      process.stderr.write(nombre + ': could not load ' + archivo + ' (' + (e.code || e.message) + '), skipping it\n')
      sinCargar.push(`${nombre}: the check ${path.basename(archivo, '.js')} did not load (${e.code || e.message}); the tool runs without that control. Tell the user.`)
      return null
    }
  }).filter(Boolean)

  readPayload(async (json, crudo) => {
    try {
      const contexto = [...sinCargar]
      const alSalir = []
      let pregunta = null
      for (const { archivo, revisar } of chequeos) {
        let r
        try { r = await revisar(json, crudo) } catch (e) {
          contexto.push(`${nombre}: the check ${path.basename(archivo, '.js')} threw (${e.message}); the tool runs without that control. Tell the user.`)
          continue
        }
        if (!r) continue
        if (r.reason && r.action === 'ask') { if (!pregunta) pregunta = r; continue }
        if (r.reason) {
          salida.deny(r.reason)
          return
        }
        if (r.contexto) {
          contexto.push(r.contexto)
          if (typeof r.alSalir === 'function') alSalir.push(r.alSalir)
        }
      }
      if (pregunta) {
        emitirPregunta(pregunta)
        return
      }
      if (contexto.length) {
        salida.escribirContexto('PreToolUse', contexto.join('\n'))
        // What a check stores for having warned is stored only here, once the context went
        // out: a deny or a question discards it (same rule as `alPreguntar`).
        for (const f of alSalir) { try { f() } catch (e) { process.stderr.write(nombre + ': alSalir failed (' + e.message + ')\n') } }
      }
    } catch (e) {
      process.stderr.write(nombre + ': unexpected failure (' + e.message + ')\n')
    }
    process.exit(0)
  })
}

/**
 * Emits a question and only then runs its `alPreguntar`: what a check stores for having
 * asked ("already warned in this session") is stored only if the question really goes out.
 * If another check denies afterwards, the question is dropped and its mark isn't written;
 * otherwise the warning would never come back for the rest of the session. None of the checks
 * in this repo asks today; the branch is here so the contract is the same for any that does.
 */
function emitirPregunta(r) {
  if (typeof r.alPreguntar === 'function') {
    try { r.alPreguntar() } catch (e) { process.stderr.write('alPreguntar failed (' + e.message + ')\n') }
  }
  salida.ask(r.reason)
}

module.exports = { despachar, emitirPregunta }
