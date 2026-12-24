#!/bin/sh
cd "$(dirname "$0")"
{ cat src/head.html; echo "(()=>{"; cat src/core.js src/core2.js src/core3.js src/core4.js src/rig.js src/render.js src/gfx.js src/comms.js src/ui.js; echo "})();"; echo "</script>"; echo "</body>"; echo "</html>"; } > index.html
wc -c index.html
