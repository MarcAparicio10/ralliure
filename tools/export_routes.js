// Exports every catalogue route as JSON (name, genre, points) for the tools.
const fs = require('fs'), vm = require('vm')
const ctx = {window: {}}; vm.createContext(ctx)
for (const f of ['routes.js', 'catalog.js', 'catalog2.js'])
 vm.runInContext(fs.readFileSync(f, 'utf8').replace(/^const /gm, 'var '), ctx)
const all = [...ctx.routes.map(r => ({name: r.name, genre: 'car', p: r.p})), ...ctx.extraRoutes.map(r => ({name: r.name, genre: r.genre, p: r.p}))]
fs.mkdirSync('tools/out', {recursive: true})
fs.writeFileSync('tools/out/all_routes.json', JSON.stringify(all))
console.log(all.length, 'routes')
