// Loopback-only, dependency-free production workspace. Node 18+.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const { randomUUID, createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

const PUBLIC = path.join(__dirname, 'public');
const instances = new WeakMap();
function buildId() {
  const hash = createHash('sha256');
  for (const file of [__filename, path.join(PUBLIC,'index.html'), path.join(__dirname,'config.json')]) {
    if (fs.existsSync(file)) hash.update(fs.readFileSync(file));
  }
  return 'viral-studio-'+hash.digest('hex').slice(0,24);
}
const TYPES = {
  html: 'text/html; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm',
  mov: 'video/quicktime', wav: 'audio/wav'
};
const MEDIA = { image: ['png','jpg','jpeg','webp'], video: ['mp4','webm','mov','m4v'], tts: ['wav'] };
const stages = ['script','shots','chars','locs','frames','audio','video'];
const pad = n => String(n).padStart(2, '0');
const safeId = id => typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(id);
const safeName = name => typeof name === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(name);
const object = x => x && typeof x === 'object' && !Array.isArray(x);
function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), {status});
}
function keyFromEnv() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const env = path.join(__dirname, '.env');
  if (!fs.existsSync(env)) return '';
  const match = fs.readFileSync(env,'utf8').match(/^[ \t]*GEMINI_API_KEY[ \t]*=[ \t]*([^\r\n#]*)/m);
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '').trim() : '';
}
function getConfig() {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'),'utf8'));
  check(cfg.apiBase === 'https://generativelanguage.googleapis.com/v1beta', 'Check apiBase in config.json.');
  if (Date.now() >= Date.UTC(2027,0,1)) cfg.tts.perMillionTokens = cfg.tts.perMillionTokensFrom2027;
  return cfg;
}
function reply(res, data, status = 200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
async function readJSON(req) {
  const chunks = [];
  let size = 0;
  for await (const bytes of req) {
    size += bytes.length;
    check(size <= 8 * 1024 * 1024, 'Project data is too large. Use a separate media upload.', 413);
    chunks.push(bytes);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { check(false, 'Expected JSON data.'); }
  check(object(data), 'Expected a JSON object.');
  return data;
}
function pathCheck(parent, ...parts) {
  let result = parent;
  for (const part of parts) {
    result = path.join(result, part);
    const st = fs.lstatSync(result, {throwIfNoEntry:false});
    check(!st || !st.isSymbolicLink(), 'Linked project paths cannot be used.', 403);
  }
  return result;
}
function serve(req, res, file) {
  const stat = fs.statSync(file,{throwIfNoEntry:false});
  check(stat?.isFile(), 'File not found.', 404);
  const type = TYPES[path.extname(file).slice(1).toLowerCase()];
  check(type, 'File type not supported.', 415);
  const headers = {'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':stat.size};
  const range = req.headers.range;
  let start = 0, end = stat.size-1;
  if (range !== undefined) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      start = match[1] ? Number(match[1]) : Math.max(0,stat.size-Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end,Number(match[2]));
    }
    if (!match || (!match[1] && !match[2]) || start>end || start>=stat.size) {
      res.writeHead(416, {'Content-Range':'bytes */'+stat.size});res.end();return;
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    headers['Content-Length'] = end-start+1;
  }
  res.writeHead(range!==undefined?206:200,headers);
  if (req.method === 'HEAD' || !stat.size) return res.end();
  const stream = fs.createReadStream(file,{start,end});
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

// Complete the write on the same volume before replacing the old file.
function writeJSON(file,data) {
  const temp = file+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(temp,JSON.stringify(data,null,2),{flag:'wx'});
    fs.renameSync(temp,file);
  } finally { fs.rmSync(temp,{force:true}); }
}
const readFileJSON = file => JSON.parse(fs.readFileSync(file,'utf8'));
function spend(dir) {
  const file = pathCheck(dir,'spend.json');
  if (!fs.existsSync(file)) return [];
  const entries = readFileJSON(file);
  check(Array.isArray(entries), 'Could not read spend.json. Check the project folder.',500);
  return entries;
}
function project(dir) {
  const file = pathCheck(dir,'project.json');
  check(fs.existsSync(file),'Save the project first.',404);
  return {...readFileJSON(file), spend:spend(dir)};
}
function listProjects(root) {
  const projects = [];
  for (const d of fs.readdirSync(root,{withFileTypes:true})) {
    if (!d.isDirectory() || !safeId(d.name)) continue;
    try {
      const file = pathCheck(root,d.name,'project.json');
      if (!fs.existsSync(file)) continue;
      const p = readFileJSON(file);
      projects.push({id:d.name,name:p.name || d.name,updated:fs.statSync(file).mtimeMs});
    } catch { /* One damaged project must not hide other projects. */ }
  }
  return projects.sort((a,b) => b.updated-a.updated);
}
function saveProject(dir,id,data) {
  check(!data.id || data.id===id,'The project ID does not match the URL.');
  if (Object.hasOwn(data,'_rev')) {
    check(typeof data._rev==='string' && data._rev.length>0 && data._rev.length<=256,'Invalid project revision.');
  }
  const backups = pathCheck(dir,'backups');
  fs.mkdirSync(backups,{recursive:true});
  const current = pathCheck(dir,'project.json');
  const old = fs.readdirSync(backups).filter(n=>/^project-[\da-f-]+\.json$/.test(n)).sort();
  if (fs.existsSync(current)) {
    // The compare and the replacement are synchronous, with no yield between them.
    const previous=readFileJSON(current)._rev;
    if (previous) check(data._rev && data._prev===previous && data._rev!==previous,
      'This project changed in another tab. Reload its latest version before saving or replacing media.',409);
    // A fast sequence of saves may share a millisecond. Always retain them in order.
    const last = Number(old.at(-1)?.split('-')[1]?.split('.')[0]) || 0;
    const name = 'project-'+Math.max(Date.now(),last+1)+'.json';
    fs.copyFileSync(current,path.join(backups,name),fs.constants.COPYFILE_EXCL);
    old.push(name);
  }
  const ledger = spend(dir);
  if (!fs.existsSync(path.join(dir,'spend.json'))) writeJSON(path.join(dir,'spend.json'),ledger);
  writeJSON(current,{...data,id,spend:ledger});
  for (const file of old.slice(0,-30)) fs.unlinkSync(pathCheck(backups,file));
}
function detect(bytes) {
  const ascii = (i,n)=>bytes.toString('ascii',i,i+n);
  if (bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a') return 'png';
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'jpg';
  if (ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP') return 'webp';
  if (ascii(0,4)==='RIFF' && ascii(8,4)==='WAVE') return 'wav';
  if (bytes.subarray(0,4).toString('hex')==='1a45dfa3') return 'webm';
  if (['ftyp','moov','mdat','wide','free'].includes(ascii(4,4))) return 'mp4';
  return '';
}
function commitMedia(dir,id,sub,name,ext,temp) {
  const history = pathCheck(dir,'history');
  fs.mkdirSync(history,{recursive:true});
  const token = Date.now()+'-'+randomUUID().slice(0,8);
  const target = pathCheck(dir,name+'.'+ext);
  const old = fs.readdirSync(dir).filter(n=>path.parse(n).name===name);
  const saved = [];
  try {
    for (const n of old) {
      const from=pathCheck(dir,n), to=path.join(history,name+'.'+token+path.extname(n));
      fs.renameSync(from,to);saved.push([from,to]);
    }
    fs.renameSync(temp,target);
  } catch (e) {
    for (const [from,to] of saved) fs.renameSync(to,from);
    throw e;
  }
  return `/files/${id}/${sub}/${name}.${ext}?v=${token}`;
}
async function storeMedia(projectDir,id,sub,name,ext,source) {
  const dir = pathCheck(projectDir,sub);
  fs.mkdirSync(dir,{recursive:true});
  const temp=path.join(dir,'.'+randomUUID()+'.tmp');
  const max = (MEDIA.video.includes(ext)?2048:64)*1024*1024;
  try {
    if (Buffer.isBuffer(source)) {
      check(source.length<=max,'Generated media file too large.',413);
      fs.writeFileSync(temp,source,{flag:'wx'});
    } else {
      check(Number(source.headers['content-length'] || 0)<=max,'File is too large.',413);
      let size=0;
      const limit=new Transform({transform(chunk,_,done){
        size+=chunk.length;
        if (size>max) done(Object.assign(new Error('File is too large.'),{status:413}));
        else done(null,chunk);
      }});
      await pipeline(source,limit,fs.createWriteStream(temp,{flags:'wx'}));
    }
    const fd=fs.openSync(temp,'r'), bytes=Buffer.alloc(16);
    try {fs.readSync(fd,bytes,0,bytes.length,0);} finally {fs.closeSync(fd);}
    const expected = ({jpeg:'jpg',mov:'mp4',m4v:'mp4'})[ext] || ext;
    check(detect(bytes)===expected,'The file contents do not match its extension. Check the media file.',415);
    return commitMedia(dir,id,sub,name,ext,temp);
  } finally {fs.rmSync(temp,{force:true});}
}

// Approval is checked again here, even if a stale tab still shows an action.
function target(p,name) {
  check(safeName(name),'Invalid item name.');
  if (name==='script') return {kind:'text',stage:'script'};
  if (['plan','shots','shot-list'].includes(name)) return {kind:'text',stage:'shots'};
  if (p.plan?.chars?.some(c=>c.id===name) && name.startsWith('char_')) return {kind:'image',stage:'chars'};
  if (p.plan?.locs?.some(l=>l.id===name) && name.startsWith('loc_')) return {kind:'image',stage:'locs'};
  const m=/^(shot|vid|aud)_(\d+)(?:_([1-9]\d*))?$/.exec(name);
  const shot = m && p.plan?.shots?.find(s=>pad(s.n)===m[2]);
  check(shot,'The item is not in the saved shot list.',409);
  if (m[1]==='aud') {
    const line=shot.lines?.[Number(m[3])-1];
    check(line,'The spoken line is not in the saved shot list.',409);
    return {kind:'tts',stage:'audio',shot,line};
  }
  check(!m[3],'Invalid shot or clip name.');
  return m[1]==='shot'?{kind:'image',stage:'frames',shot}:{kind:'video',stage:'video',shot};
}
function requireOpen(p,item) {
  const approved = p.ok || {};
  for (const stage of stages.slice(0,stages.indexOf(item.stage))) {
    check(approved[stage]===true,`Approve ${stage} before using this step.`,409);
    if (stage==='script') check(p.script?.beats?.length,'Save a script before planning shots.',409);
    if (stage==='shots') {
      const shots=p.plan?.shots;
      check(Array.isArray(shots) && shots.length,'Save the shot list first.',409);
      const max=Number(p.setup?.maxLen);
      check((!Object.hasOwn(p,'plannedFor') || p.plannedFor===max) && max>0 && shots.length===Math.ceil(max/8) && shots.every((s,i)=>s.n===i+1 && +s.dur>0 && +s.dur<=8) &&
        shots.reduce((sum,s)=>sum+Number(s.dur),0)<=max+0.001,'Replan with the selected running time before continuing.',409);
    }
    if (['chars','locs','frames'].includes(stage)) {
      const keys=stage==='frames'?p.plan.shots.map(s=>'shot_'+pad(s.n)):p.plan[stage].map(x=>x.id);
      for (const key of keys) check(p.good?.[key] && (p.assets?.[key]?.src || p.assets?.[key]?.stub),`Approve ${key} before continuing.`,409);
    }
  }
  check(!approved[item.stage],`Reopen ${item.stage} to make changes.`,409);
  if (item.stage==='script') check(String(p.idea?.text||'').trim(),'Save your idea first.',409);
}
function approvedImage(dir,p,name,src) {
  const entry=p.assets?.[name];
  check(safeName(name) && p.good?.[name] && entry && !entry.stub && src && src===entry.src,
    `Approve and save ${name} as an image before generating this item.`,409);
  const match=/^\/files\/([a-z0-9-]+)\/assets\/([A-Za-z0-9_-]+)\.(png|jpe?g|webp)(?:\?[^#]*)?$/.exec(src);
  check(match && match[1]===p.id && match[2]===name,'Only approved project images may be used as references.');
  const file=pathCheck(dir,'assets',name+'.'+match[3]);
  const bytes=fs.readFileSync(file);
  check(MEDIA.image.includes(detect(bytes)),'Expected an approved reference image.');
  return {type:'image',mime_type:TYPES[match[3]],data:bytes.toString('base64')};
}
function outputs(j,type) {
  const steps=j.steps?.filter(s=>s.type==='model_output') || [];
  return steps.flatMap(s=>s.content||[]).concat(j.outputs||[]).filter(v=>v?.type===type);
}
function wav(pcm) {
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
  h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);
  h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
  return Buffer.concat([h,pcm]);
}
function paidRequest(cfg,p,dir,b,item) {
  const setup=p.setup || {};
  const prompt=String(b.prompt||'').trim();
  if (item.kind!=='tts') check(prompt && !/data:(?:image|video|audio)\/|\/files\/[^/]+\/reference\//i.test(prompt),
    'Use a text-only prompt. Local reference media is never shared.');
  check(!b.aspect || b.aspect==='9:16','Only vertical 9:16 output is supported.');
  if (item.kind==='text') {
    check(Number.isFinite(cfg.text.approxPerScript),'Text price not checked. Check the local configuration.');
    check(!b.refs && !b.firstFrame,'Text requests cannot include media.');
    return {cost:cfg.text.approxPerScript,body:{model:cfg.text.model,input:prompt,
      response_format:{type:'text',mime_type:'application/json',schema:b.schema||{}}}};
  }
  if (item.kind==='image') {
    const model=b.model || setup.imgModel || cfg.image.default.model, size=b.size || setup.imgSize || cfg.image.default.size;
    const spec=cfg.image.models.find(m=>m.id===model);
    check(spec && Object.hasOwn(spec.sizes,size) && Number.isFinite(spec.sizes[size]),'Image price not checked. Choose a priced image model and size.');
    check((!setup.imgModel || setup.imgModel===model) && (!setup.imgSize || setup.imgSize===size),'Save the selected image settings first.',409);
    const names=item.shot?[item.shot.loc,...(item.shot.chars||[])]:[];
    const refs=b.refs||[];
    check(Array.isArray(refs) && names.length<=14 && refs.length===names.length,'Attach the approved location first, then each character (14 references maximum).');
    const input=[{type:'text',text:prompt},...names.map((name,i)=>approvedImage(dir,p,name,refs[i]))];
    return {cost:spec.sizes[size],body:{model,input,response_format:{type:'image',aspect_ratio:'9:16',image_size:size}}};
  }
  if (item.kind==='tts') {
    check([cfg.tts.tokensPerSecond,cfg.tts.perMillionTokens].every(Number.isFinite),'Speech price not checked. Check the local configuration.');
    const chosen=p.voices?.[item.line.who]||{};
    const voice=b.voice || chosen.voice || 'Kore';
    check(cfg.tts.voices.includes(voice) && (!chosen.voice || chosen.voice===voice),'Save the speaker’s selected voice first.',409);
    check(b.text && b.text===item.line.text,'Use the saved line for this speaker.',409);
    const text={type:'text',text:b.text};
    if (b.style) text.annotations=[{type:'speech_metadata',style:String(b.style)}];
    const cost=b.text.length/14.8*cfg.tts.tokensPerSecond*cfg.tts.perMillionTokens/1e6;
    return {cost,body:{model:cfg.tts.model,input:[{type:'user_input',content:[text]}],
      response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}}};
  }
  const model=b.model || setup.vidModel || cfg.video.default.model;
  const resolution=b.resolution || setup.vidRes || cfg.video.default.resolution;
  const spec=cfg.video.models.find(m=>m.id===model);
  check(spec && Object.hasOwn(spec.perSecond,resolution) && Number.isFinite(spec.perSecond[resolution]),'Video price not checked. Choose a priced resolution.');
  check((!setup.vidModel || setup.vidModel===model) && (!setup.vidRes || setup.vidRes===resolution),'Save the selected video settings first.',409);
  const dur=Math.max(cfg.video.minClipSeconds,Math.ceil(+item.shot.dur));
  check(dur===Number(b.duration) && dur<=cfg.video.maxShotSeconds,'Use the saved shot duration (3–8 whole seconds).');
  const image=approvedImage(dir,p,'shot_'+pad(item.shot.n),b.firstFrame);
  return {cost:dur*spec.perSecond[resolution],body:{model,input:[image,{type:'text',text:prompt}],store:true,
    response_format:{type:'video',aspect_ratio:'9:16',resolution,duration:dur+'s',delivery:'uri'}}};
}
async function google(request,cfg,key,suffix,body,asBytes=false,timeout=15*60*1000) {
  const headers={'x-goog-api-key':key};
  if (body) Object.assign(headers,{'Content-Type':'application/json','Api-Revision':cfg.apiRevision});
  const response=await request(cfg.apiBase+suffix,{
    method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
    signal:AbortSignal.timeout(timeout),redirect:'error'
  });
  if (response.ok && asBytes) return Buffer.from(await response.arrayBuffer());
  const raw=await response.text();
  let data;
  try { data=JSON.parse(raw); } catch { data={}; }
  const error=(Array.isArray(data)?data[0]:data)?.error;
  check(response.ok && !error,`Google (${response.status}) · ${error?.message || error?.status || raw.slice(0,600)}`,502);
  return data;
}
async function downloadVideo(request,cfg,key,uri) {
  const id=String(uri).match(/(?:^|\/)files\/([a-zA-Z0-9_-]+)(?:[/?#: ]|$)/)?.[1];
  check(id,'Google returned an unreadable video file ID.',502);
  const endpoint='/files/'+id, deadline=Date.now()+15*60*1000;
  while (Date.now()<deadline) {
    const status=await google(request,cfg,key,endpoint,null,false,Math.max(1,deadline-Date.now()));
    const file=status.file||status;
    if (file.state==='ACTIVE') return google(request,cfg,key,endpoint+':download?alt=media',null,true);
    check(file.state!=='FAILED',file.error?.message||'Google could not finish this video.',502);
    await delay(5000);
  }
  throw new Error('Timed out waiting 15 minutes for this video. No new generation was started.');
}
async function generate(dir,p,b,cfg,key,request) {
  const item=target(p,b.name);
  check(item.kind===b.kind,'Item name does not match the generation type.');
  requireOpen(p,item);
  check(key,'No API key. Add GEMINI_API_KEY to the server .env and restart, or upload from Flow.');
  const {body,cost}=paidRequest(cfg,p,dir,b,item);
  const ledger=spend(dir);
  const response=await google(request,cfg,key,'/interactions',body);
  // Record a successful provider response even if later parsing or delivery fails.
  const entry={at:new Date().toISOString(),kind:b.kind,name:b.name,model:body.model,cost};
  ledger.push(entry);
  writeJSON(pathCheck(dir,'spend.json'),ledger);
  const result={cost,model:body.model};
  if (b.kind==='text') {
    const data=response.output_text || outputs(response,'text').map(x=>x.text).join('');
    try {result.data=JSON.parse(data.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));}
    catch {throw new Error('Google returned invalid structured text. Check the estimate log before generating again.');}
    return result;
  }
  const type=b.kind==='tts'?'audio':b.kind;
  const out=outputs(response,type).find(x=>x.data || x.uri);
  check(out,`Google returned no ${type}. Check the estimate log before generating again.`,502);
  let bytes=out.data?Buffer.from(out.data,'base64'):null;
  if (type==='video' && !bytes) bytes=await downloadVideo(request,cfg,key,out.uri);
  check(bytes?.length,'The generated media file is empty.',502);
  if (type==='audio') {
    if (detect(bytes)!=='wav') bytes=wav(bytes);
    result.secs=Math.max(0,(bytes.length-44)/48000);
    result.cost=entry.cost=result.secs*cfg.tts.tokensPerSecond*cfg.tts.perMillionTokens/1e6;
    writeJSON(pathCheck(dir,'spend.json'),ledger);
  }
  const ext=detect(bytes);
  check(MEDIA[b.kind].includes(ext),'Google returned an unsupported file format.',502);
  result.src=await storeMedia(dir,p.id,'assets',b.name,ext,bytes);
  return result;
}

function createStudio({projects=path.join(__dirname,'projects'),key=keyFromEnv(),request=globalThis.fetch}={}) {
  fs.mkdirSync(projects,{recursive:true});
  const root=fs.realpathSync(projects);
  const build=buildId();
  const pending=new Set();
  const server=http.createServer(async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      const host=req.headers.host;
      check(['localhost','127.0.0.1'].some(x=>host===x+':'+req.socket.localPort),'Use the local studio address.',403);
      check(!req.headers.origin || req.headers.origin==='http://'+host,'Only same-origin requests are allowed.',403);
      check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']) || req.headers['sec-fetch-mode']==='navigate','Open the studio directly.',403);
      check(req.url.startsWith('/') && !req.url.startsWith('//') && !req.url.split('?')[0].includes('\\') && !req.url.split('?')[0].includes('..'),'Invalid local path.');
      const url=new URL(req.url,'http://'+host), route=url.pathname;
      const read=['HEAD','GET'].includes(req.method);
      if (read && (route==='/'||route==='/index.html')) return serve(req,res,pathCheck(PUBLIC,'index.html'));
      const media=route.match(/^\/media\/([A-Za-z0-9_-]{1,80}\.(?:png|webp))$/);
      if (read && media) return serve(req,res,pathCheck(PUBLIC,'media',media[1]));
      if (read && route==='/api/status') {
        res.setHeader('X-Viral-Studio-Build',build);
        return reply(res,{server:true,live:!!key,config:getConfig(),folder:root});
      }
      if (read && route==='/api/projects') return reply(res,listProjects(root));
      const file=route.match(/^\/files\/([a-z0-9-]+)\/(assets|reference)\/([A-Za-z0-9_-]{1,80})\.(png|jpg|jpeg|webp|wav|mp4|webm|m4v|mov)$/);
      if (read && file && safeId(file[1])) return serve(req,res,pathCheck(root,file[1],file[2],file[3]+'.'+file[4]));
      const match=route.match(/^\/api\/projects\/([a-z0-9-]+)(?:\/(gen|upload))?$/);
      check(match && safeId(match[1]),'Unknown route or project.',404);
      const [,id,action]=match;
      const dir=pathCheck(root,id);
      if (!action && read) return reply(res,project(dir));
      if (!action && req.method==='PUT') {
        const data=await readJSON(req);
        saveProject(dir,id,data);
        return reply(res,{saved:true});
      }
      check(action && req.method==='POST','Method not allowed.',405);
      check(!pending.has(id),'Wait for the current item to finish.',409);
      pending.add(id);
      try {
        const b=action==='gen'?await readJSON(req):null;
        const p=project(dir), query=url.searchParams;
        const revision=req.headers['x-project-rev'];
        if (revision!==undefined) check(p._rev===revision,'This project changed. Reload before replacing media.',409);
        if (action==='gen') return reply(res,await generate(dir,p,b,getConfig(),key,request));
        const sub=query.get('dir') || 'assets',name=query.get('name'),ext=(query.get('ext')||'').toLowerCase();
        check(['assets','reference'].includes(sub) && safeName(name),'Invalid upload name or folder.');
        if (sub==='reference') {
          check(name==='reference' && MEDIA.video.includes(ext),'Use a video file as the local reference.');
          check(p.script?.beats?.length && !p.ok?.script,'Open a script for review first.',409);
        } else {
          const item=target(p,name);
          check(MEDIA[item.kind]?.includes(ext),'Unsupported media type for this item.',415);
          requireOpen(p,item);
        }
        return reply(res,{src:await storeMedia(dir,id,sub,name,ext,req)});
      } finally { pending.delete(id); }
    } catch (error) {
      let message=String(error.message||error);
      if (key) message=message.replaceAll(key,'[redacted]');
      if (res.headersSent) res.destroy();
      else reply(res,{error:message},error.status || 500);
    }
  });
  server.requestTimeout=30*60*1000;
  instances.set(server,{root,build});
  return server;
}

function probeStudio(server,port) {
  const expected=instances.get(server);
  if (!expected) return false;
  return new Promise(resolve=>{
    const probe=http.get({hostname:'127.0.0.1',port,path:'/api/status',agent:false},res=>{
      if (res.statusCode!==200 || res.headers['x-viral-studio-build']!==expected.build) {
        res.destroy();resolve(false);return;
      }
      let raw='';
      res.on('data',part=>{raw+=part;if (raw.length>131072) probe.destroy();});
      res.on('error',()=>resolve(false));
      res.on('end',()=>{
        try {
          const status=JSON.parse(raw);
          resolve(status.server===true && status.folder===expected.root);
        } catch {resolve(false);}
      });
    });
    const timeout=setTimeout(()=>{probe.destroy();resolve(false);},2500);
    probe.on('error',()=>resolve(false));
    probe.on('close',()=>clearTimeout(timeout));
  });
}
async function listenStudio(server,port,open=false) {
  const url='http://localhost:'+port+'/';
  try {
    await new Promise((resolve,reject)=>{
      const failed=error=>{server.removeListener('listening',ready);reject(error);};
      const ready=()=>{server.removeListener('error',failed);resolve();};
      server.once('error',failed);
      server.once('listening',ready);
      server.listen(port,'127.0.0.1');
    });
    return {url:'http://localhost:'+server.address().port+'/',reused:false};
  } catch (error) {
    if (!open || !['EADDRINUSE','EACCES'].includes(error.code)) throw error;
    if (await probeStudio(server,port)) return {url,reused:true};
    // The Windows launcher alone can fall back. Never redirect to an unrelated service.
    if (port===5178 || port===5179) return listenStudio(server,port+1,true);
    if (port===5180) return listenStudio(server,0,false);
    throw error;
  }
}
module.exports={createStudio,listenStudio};
if (require.main===module) {
  const port=Number(process.env.PORT || 5178);
  const open=process.argv.includes('--open') && process.platform==='win32';
  const key=keyFromEnv();
  const server=createStudio({key});
  listenStudio(server,port,open).then(({url,reused})=>{
    console.log('Viral Script Studio is ready at '+url);
    if (!reused) {
      console.log(key?'Live mode. Check prices before each generation.':'Manual Flow mode. No API key required.');
      console.log('Keep this window open. Press Ctrl+C to stop the server.');
    }
    if (open) execFile('cmd.exe',['/d','/c','start','',url],{windowsHide:true},err=>{if(err)console.log('Open '+url);});
  }).catch(error=>{console.error('Could not start the studio: '+error.message);process.exitCode=1;});
}
