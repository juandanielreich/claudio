// The output object of a PreToolUse hook that blocks, in one place.
//
// Why: `decision` plus `hookSpecificOutput` with `hookEventName`, `permissionDecision`
// and `permissionDecisionReason` is the output contract with Claude Code. If the runtime
// renames a field, every hook that wrote it by hand needs an edit, and the one that gets
// forgotten fails like a missing hook: it neither blocks nor warns. Not a hook: it has no
// settings.json entry, but _lib_despachador.js (and so check_escritura.js and
// check_comandos.js) requires it. It is required up front there, so a missing copy makes
// the hook fail visibly instead of letting a deny pass in silence.

// Hard block: the tool doesn't run and the model receives the reason.
//
// `decision: 'block'` is the top-level field that predates hookSpecificOutput, and it
// goes along for compatibility.
//
// One reason, no short version: the model receives only permissionDecisionReason, and a
// deny shows no permission prompt where the user would read a different text. A `short`
// variant used to go in that field, and the model lost what the long reason said about
// how to proceed (scripts/probar_deny_motivo.js). *(Holds while: Claude Code passes only
// permissionDecisionReason to the model on a deny. Observed 2026-10-05.)*
function deny(reason) {
  console.log(JSON.stringify({
    decision: 'block',
    reason,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason
    }
  }))
  process.exit(0)
}

// Asks the user for confirmation instead of blocking: the tool runs if the user approves.
//
// No top-level `decision`, and not by oversight: that field only understands 'block' and
// 'approve', so it has no equivalent for "ask". Sending 'block' here would turn the question
// into a refusal for any runtime that looks at the old field first.
function ask(reason) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: reason
    }
  }))
  process.exit(0)
}

// Lets the tool run and adds a line to the model's context (`additionalContext`). The
// dispatcher uses it to report a check that didn't load or threw. It doesn't exit: the
// caller decides that.
function escribirContexto(evento, texto) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: evento,
      additionalContext: texto,
    },
  }))
}

module.exports = { deny, ask, escribirContexto }
