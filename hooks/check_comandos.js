// One PreToolUse hook for the checks that read commands (Bash, PowerShell and Agent).
//
// Why: check_cwd_sesion, check_kill_por_nombre and check_revertir_subagente used to run
// each in its own process, so every Bash call started node three times just for them. What
// dominates is starting node (about 55 ms per process), not the check.
//
// Loading, walking and output live in `_lib_despachador.js`, shared with check_escritura.js.
// Each check is still runnable alone (`require.main`), and its suite runs it that way;
// scripts/probar_check_comandos.js runs this file.
//
// Each check decides whether the tool is its concern: cwd looks at Bash, PowerShell and
// Agent; kill and revert, only at Bash and PowerShell. There is no switch per tool here.
//
// Order: the first one that finds something blocks, and its reason is what the session
// sees. cwd goes first because, standing in a subfolder, the session has to go back before
// anything else.
require('./_lib_despachador').despachar('check_comandos',
  ['./check_cwd_sesion', './check_kill_por_nombre', './check_revertir_subagente'])
