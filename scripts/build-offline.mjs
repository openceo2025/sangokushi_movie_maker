// Bundle the normal built app for a take-home, no-install guest preview. Not a movie export.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
const out = process.argv[2]
if (!out) throw new Error('Usage: node scripts/build-offline.mjs /path/to/atlas-studio.html (after npm --prefix web run build)')
const base=path.resolve('web/dist')
let html=await readFile(path.join(base,'index.html'),'utf8')
const js=html.match(/<script\b[^>]+src="([^"]+)"[^>]*><\/script>/)
const css=html.match(/<link\b[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)
if (!js || !css) throw new Error('No matching JS/CSS in build output')
const asset = p => readFile(path.join(base,p.replace(/^\//,'')),'utf8')
const script=await asset(js[1]), style=await asset(css[1])
html=html.replace(js[0],()=>'<script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
html=html.replace(css[0],()=>'<style>'+style.replace(/<\/style/gi,'<\\/style')+'</style>')
await writeFile(out,html)
console.log(out)
