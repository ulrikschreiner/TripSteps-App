import {readFileSync,readdirSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {extname} from 'node:path';
const mime={'.html':'text/html; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.ttf':'font/ttf'};
// Keep server code, tests and repository metadata out of the web root.
const clientFiles=new Set(['app.mjs', 'domain.mjs', 'hotel-photos.mjs', 'icon-192.png', 'icon-512.png', 'icon-v10-192.png', 'icon-v10-512.png', 'icon.svg', 'import-ui.mjs', 'index.html', 'intro-banff.webp', 'intro-lake.webp', 'intro-places.webp', 'intro.css', 'intro.mjs', 'location-search.mjs', 'manifest.webmanifest', 'maps-launch.mjs', 'new-york.mjs', 'photos.mjs', 'place-batch.mjs', 'share-config.mjs', 'share-data.mjs', 'share-ui.mjs', 'styles.css', 'sw.js', 'trip-import.mjs', 'vendor']);
const assets={};
function pack(dir){
 for(const f of readdirSync(dir||'.',{withFileTypes:true})){
  if(!dir&&!clientFiles.has(f.name))continue;
  const name=dir+f.name;
  if(f.isDirectory()){pack(name+'/');continue}
  if(['intro-places.webp','icon-192.png','icon-512.png'].includes(name))continue;
  assets[name]=[mime[extname(name)]||'application/octet-stream',readFileSync(name).toString('base64')];
 }
}
pack('');
mkdirSync('dist/server',{recursive:true});mkdirSync('dist/.openai',{recursive:true});
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
writeFileSync('dist/server/index.js',readFileSync('worker/index.js','utf8')+'\nconst assets='+JSON.stringify(assets)+';\n');
