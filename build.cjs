'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=(...n)=>fs.readFileSync(path.join(__dirname,...n),'utf8');
const files=fs.readdirSync(path.join(__dirname,'public','media')).filter(n=>n.endsWith('.webp'));
const css=['style','media','style-picker'].map(n=>read('src',n+'.css')).join('\n');
const code=['icons','draft','media','core','looks','style-picker','views','produce','events'].map(n=>read('src',n+'.js')).join('\n');
new Function(code);
for(const portable of [false,true]){
  const map=Object.fromEntries(files.map(n=>[n.replace('.webp',''),portable?'data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'public','media',n),'base64'):'media/'+n]));
  const html=read('src','shell.html')
  .replace('/*STYLES*/',()=>css)
  .replace('/*PROGRAM*/',()=>`'use strict';\nconst ART=${JSON.stringify(map)}, DEFAULTS=${read('config.json')};\n`+code.replace(/<\/script/gi,'<\\/script'));
  fs.writeFileSync(path.join(__dirname,portable?'Viral-Script-Studio.html':'public/index.html'),html);
}
console.log('Built the server page and portable HTML.');

