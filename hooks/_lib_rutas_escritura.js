// The path of a Write or an Edit, normalized once, and the exemption for generated folders
// the write checks share. Not a hook: check_hardcoded_paths.js and check_no_emdash.js
// require it, so it must sit in the same folder.
//
// Why: the two checks had the same exemption regex copied, and each normalized the path
// inside that regex. With the raw path, `proj\node_modules\..\x.js` fell into the exemption,
// and although that was fixed in both copies, the scratchpad exemption still looked at the
// raw path: `%TEMP%\claude\p\s\scratchpad\..\..\..\..\x.js` passed as exempt. Normalizing on
// entry puts every test of the hook on the same path.
const path = require('path')

/** The payload's `file_path`, normalized (`..`, `.` and separators). Empty if missing. */
function rutaEscritura(json) {
  const cruda = String(((json && json.tool_input) || {}).file_path || '')
  return cruda ? path.normalize(cruda) : ''
}

/** Whether the path sits inside a folder that is generated or installed, not written by hand. */
const enCarpetaGenerada = ruta => /[\\/](node_modules|\.git|dist|build|\.next)[\\/]/.test(ruta)

module.exports = { rutaEscritura, enCarpetaGenerada }
