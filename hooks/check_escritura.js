// A single PreToolUse hook for all write checks.
//
// Why: the two checks that run on Write|Edit cover disjoint extensions. The path
// check looks at code and config (.js .ps1 .json .env and company), the em-dash
// check looks at .md. With one process per hook, each write started node twice and
// one of the two existed only to say the file wasn't its concern.
//
// The cost of joining them, not measured in milliseconds: the two checks share a blast
// radius. Loading, walking and output live in `_lib_despachador.js`, shared with
// check_comandos.js: each check loads and runs in its own try, so a missing or broken check
// is reported in the model's context and the other one keeps blocking. What a missing
// shared file does instead is in the dispatcher's header; scripts/probar_hooks.js tests it.
//
// Each check still lives in its own file and decides by itself whether the file being
// written is its concern. There is no switch per extension here: that knowledge belongs to
// each check, and duplicating it would guarantee they disagree one day.
//
// Order: the first one that finds something blocks, and its reason is what the session
// sees. The checks cover disjoint files, so order doesn't change the result today; if they
// ever overlap, the first in the list wins.
require('./_lib_despachador').despachar('check_escritura', ['./check_hardcoded_paths', './check_no_emdash'])
