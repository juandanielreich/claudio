---
name: project-update-231-acoplamientos
description: Acoplamientos de version que UPDATE.md no cubre tras 2.31.0 (despachador compartido, exports renombrados de _lib_comandos, settings con placeholder), medidos en scratch el 2026-11-30
metadata:
  type: project
---

Medido el 2026-11-30 sobre v2.30.0 contra HEAD 94fcc34, copiando hooks a scratch:

- Un check de comandos de 2.30.0 (sin `require.main`, con `readPayload` al cargar) dejado junto a los libs nuevos: `echo '{}' | node check_comandos.js` sale 0 limpio, pero todo Bash real sale 1 con TypeError (`statements is not a function`) y se lleva a los TRES checks, porque su listener de stdin se registra al `require`, fuera del try del despachador. El aislamiento por check no cubre efectos al cargar.
- Lado escritura: v2.30 `check_escritura.js` con checks nuevos, y al reves, bloquean bien (contrato `{reason}` compatible).
- `detect_significant_event.js` sin `_lib_deploy.js`: stderr y exit 0 en PostToolUse, mudo; el chequeo `'{}'` de INSTALL Step 4 sale antes de cargar libs y no lo ve.
- `git merge-file` de settings (base v2.30 con `<PATH_TO_CONFIG>`, local con rutas reales) da conflicto en el grupo de comandos; "take upstream" deja el placeholder literal y borra hooks propios del usuario en ese grupo. UPDATE.md no menciona `<PATH_TO_CONFIG>`.
- Step 2A de UPDATE.md no lee el CHANGELOG (solo 2B), asi que la nota "recopy these together" y el mapeo de exports no llegan por la via de tres puntas; `templates/` tampoco esta en su lista.

**Why:** el despachador compartido convierte la mezcla de versiones de archivos de hooks en una falla que el verificador documentado no ve.
**How to apply:** en cada release que toque `hooks/`, probar en scratch la mezcla "un archivo viejo + el resto nuevo" con un payload real, no solo `'{}'`, y revisar que Step 2A llegue a la nota de upgrade.

Nota: la memoria de claude-config `project_despachador_t2` dice que claudio-public no tiene `recorrer` ni despachador; desde 2.31.0 es falso.
