Object.assign(paths,{
  spark:'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9M19 2v6m-3-3h6m-3 12v5m-2.5-2.5h5',
  money:'M2 7q0-2 2-2h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 12h.01M18 12h.01',
  phone:'M7 4q0-2 2-2h6q2 0 2 2v16q0 2-2 2H9q-2 0-2-2zM11 18.5h2',
  reset:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21c0-9 16-9 16 0',
  camera:'M3 7q0-1 1-1h10q1 0 1 1v10q0 1-1 1H4q-1 0-1-1zM15 10l6-4v12l-6-4',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  arrowup:'M6 18 18 6M6 6h12v12',
  checkcircle:'M22 11v1a10 10 0 1 1-6-9M8 11l4 4L22 5',
  script:'M5 4q0-2 2-2h8l5 5v13q0 2-2 2H7q-2 0-2-2zM14 2v6h6M9 12h7M9 16h5',
  filter:'M4 6h5m4 0h7M4 17h10m4 0h2M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  saved:'M7.5 18H6a4.5 4.5 0 1 1-.3-9 7 7 0 0 1 13.1 1 4 4 0 0 1-.5 8h-1.5M9 14l2.3 2.3 4.2-4.2'
});
const qs=(s,base=document)=>base.querySelector(s),qa=(s,base=document)=>Array.from(base.querySelectorAll(s));
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=x=>String(x).padStart(2,'0'), clock=t=>pad(Math.floor(t/60))+':'+pad(Math.round(t%60)),uid=()=>'p-'+Math.random().toString(36).slice(2,12)+Date.now().toString(36);
const price=x=>!Number.isFinite(x)?'Price not checked':x>0&&x<.000001?'<$0.000001':'$'+x.toFixed(6).replace(/(\.\d\d\d*?)0+$/,'$1');
const sumPrice=x=>!Number.isFinite(x)?'Price not checked':'$'+x.toFixed(2);
const order=['idea','script','shots','chars','locs','frames','audio','video'];
const stages=['Idea','Viral script','Shot list','Characters','Locations','Base images','Audio','Video'];
const platforms=['Instagram Reels','YouTube Shorts','TikTok'];
const languages=['Hinglish','Hindi','English'];
let config=structuredClone(DEFAULTS),mode='demo',folder='',P,projectList=[],example,activeShot=0,pick=null,busy='',errors={},timer,dirty=false,saveState='',sequence=Promise.resolve(),saveCount=0,saveVersion=0,conflict=false;
const home=qs('#page'),pop=qs('#popup'),loader=qs('#upload');
const isLive=()=>mode==='live';
function make(sample=false){
  return {v:1,id:uid(),name:sample?'The Last Chai':'Untitled film',created:Date.now(),view:'idea',idea:{style:'cinematic-realistic',styleNotes:'',text:sample?Draft.idea:'',platform:platforms[0],lang:languages[0],tone:sample?'Heartwarming':''},script:null,ref:null,refLink:'',refNote:'',changes:'',
    setup:{maxLen:80,shotMax:8,aspect:'9:16',imgModel:config.image.default.model,imgSize:config.image.default.size,vidModel:config.video.default.model,vidRes:config.video.default.resolution},plan:null,prompts:{},assets:{},good:{},ok:{},voices:{},spend:[]};
}
const numberShots=()=>Math.ceil(P.setup.maxLen/8);
const validLength=()=>Number.isInteger(P.setup.maxLen)&&P.setup.maxLen>=3&&P.setup.maxLen<=240;
const planMatches=()=>P.plan&&P.plannedFor===P.setup.maxLen&&P.plan.shots.length===numberShots()&&P.plan.shots.reduce((a,b)=>a+b.dur,0)===P.setup.maxLen;
const frameKey=n=>'shot_'+pad(n),clipKey=n=>'vid_'+pad(n),audioKey=(n,j)=>'aud_'+pad(n)+'_'+(j+1);
const byId=id=>[...(P.plan?.chars||[]),...(P.plan?.locs||[])].find(x=>x.id===id);
const speaker=id=>id==='narrator'?'Narrator':byId(id)?.name||id;
const sampleLook=()=>lookOf(P)===defaultLook&&P.idea.style!=='custom'&&!P.idea.styleNotes;
const isSample=()=>P.idea.text.trim()===Draft.idea;
const samplePossible=k=>!!ART[k]&&P.sampleDesign&&P.setup.maxLen===80;
const oneShot=k=>/^(shot|aud|vid)_/.test(k)?P.plan?.shots[Number(k.split('_')[1])-1]:undefined;
const kindOf=k=>k.startsWith('vid_')?'video':k.startsWith('aud_')?'tts':'image';
const stageOf=k=>({char:'chars',loc:'locs',shot:'frames',aud:'audio',vid:'video'})[k.split('_')[0]];
const audioLines=()=>P.plan.shots.flatMap(s=>s.lines.map((l,j)=>({...l,n:s.n,j,key:audioKey(s.n,j)})));
const namesFor=stage=>['chars','locs'].includes(stage)?P.plan[stage].map(i=>i.id):stage==='audio'?audioLines().map(l=>l.key):P.plan.shots.map(s=>(stage==='video'?clipKey:frameKey)(s.n));
const done=stage=>stage==='idea'?!!P.script:!!P.ok[stage];
const allowed=stage=>stage==='idea'||(stage==='script'?!!P.script:order.slice(0,order.indexOf(stage)).every(done));
const available=k=>!!(P.assets[k]?.src||P.assets[k]?.stub);
const reviewed=stage=>namesFor(stage).every(k=>available(k)&&P.good[k]);
const lockable=stage=>stage==='script'?P.script.beats.every(b=>b.text.trim()&&b.visual.trim()):stage==='shots'?planMatches():stage==='audio'?(!isLive()||audioLines().every(l=>P.assets[l.key]?.src)):reviewed(stage);
const imageSpec=()=>config.image.models.find(m=>m.id===P.setup.imgModel);
const videoSpec=()=>config.video.models.find(m=>m.id===P.setup.vidModel);
const imgRate=()=>imageSpec()?.sizes[P.setup.imgSize]??null;
const secRate=()=>videoSpec()?.perSecond[P.setup.vidRes]??null;
const canQuoteSpeech=()=>[config.tts.tokensPerSecond,config.tts.perMillionTokens].every(Number.isFinite);
const speechRate=t=>canQuoteSpeech()?t.length/14.8*config.tts.tokensPerSecond*config.tts.perMillionTokens/1e6:null;
const costFor=k=>kindOf(k)==='image'?imgRate():kindOf(k)==='video'?(secRate()===null?null:oneShot(k).dur*secRate()):speechRate(audioLines().find(l=>l.key===k).text);
function estimate(){
  const planned=planMatches(),n=validLength()?numberShots():0,seconds=validLength()?P.setup.maxLen:0;
  const count=n+(planned?P.plan.chars.length+P.plan.locs.length:4);
  const base=imgRate()===null?null:count*imgRate(),video=secRate()===null?null:seconds*secRate();
  const speech=!canQuoteSpeech()?null:planned?audioLines().reduce((t,l)=>t+speechRate(l.text),0):P.script?P.script.beats.reduce((t,b)=>t+speechRate(b.vo.replace(/(?:^| \/ )[^:]+: /g,'')),0):speechRate({length:seconds*9});
  const writing=Number.isFinite(config.text.approxPerScript)?2*config.text.approxPerScript:null;
  const total=[base,video,speech,writing].every(Number.isFinite)&&n?base+video+speech+writing:null;
  return {n,count,seconds,base,video,speech,writing,total,planned,spent:P.spend.every(r=>Number.isFinite(r.cost))?P.spend.reduce((t,r)=>t+r.cost,0):null};
}
function flash(msg){
 const n=qs('#snack');n.textContent=msg;n.classList.add('show');clearTimeout(flash.t);flash.t=setTimeout(()=>n.classList.remove('show'),3200);
}
function fieldsAlert(s){const n=qs('#status');if(n)n.textContent=s;saveState=s;}
function download(name,content,mime='application/json'){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:mime}));a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function request(url,opts={}){
 const r=await fetch(url,{cache:'no-store',...opts});
 const data=await r.json().catch(()=>({error:'The local server did not return JSON.'}));
 if(!r.ok||data.error)throw Error(data.error||'Local request failed.');
 return data;
}
const endpoint=(suffix='')=>'/api/projects/'+P.id+suffix;
function change(){
 dirty=true;saveVersion++;clearTimeout(timer);fieldsAlert('Saving…');
 timer=setTimeout(()=>save().catch(handleSave),320);
}
function handleSave(error){
 fieldsAlert('Not saved'); const msg=String(error.message||error);errors.save=msg;
 const box=qs('#save-warn');if(box){box.hidden=false;box.textContent='Unsaved changes. '+msg+' Export a copy before reloading.';}flash('Not saved. '+msg);
}
function save(force=false){
 clearTimeout(timer);
 if(!dirty&&!force)return sequence;
 const film=P,copy=structuredClone(film),version=saveVersion;dirty=false;saveCount++;
 const job=async()=>{
   try{
     if(conflict)throw Error('Another tab saved this project. Reload for the latest copy.');
     if(mode==='demo'){
       const missing=Object.entries(copy.assets).filter(([k,v])=>v?.src?.startsWith('blob:'));
       for(const [k] of missing){delete copy.assets[k];delete copy.good[k];clearFrom(stageOf(k),copy);}
       const list=localFilms();list[copy.id]=copy;localStorage.setItem('vss-local-v2',JSON.stringify(list));
     }else{
       copy._prev=film._rev||'';copy._rev=uid();
       try{await request('/api/projects/'+film.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(copy)});}
       catch(ex){if(/another|updated|conflict|revision|newer|stale/i.test(ex.message))conflict=true;throw ex;}
       film._rev=copy._rev;
     }
     if(P===film&&version===saveVersion){
       dirty=false;delete errors.save;if(qs('#save-warn'))qs('#save-warn').hidden=true;fieldsAlert(mode==='demo'?'Demo mode':'Saved locally');
     }
     projectList=[{id:film.id,name:copy.name,updated:Date.now()},...projectList.filter(f=>f.id!==film.id)];
   }catch(ex){if(film===P)dirty=true;throw ex;}
   finally{saveCount--;}
 };
 sequence=sequence.catch(()=>{}).then(job);return sequence;
}
function localFilms(){
 try{return JSON.parse(localStorage.getItem('vss-local-v2')||'{}');}catch{return {};}
}
function remember(){try{localStorage.setItem('vss-current-'+mode,P.id);}catch{}}
function clearFrom(stage,film=P){
 for(const s of order.slice(order.indexOf(stage))){delete film.ok[s];}
}
function resetApprovals(stage,keepCurrent=false){
 clearFrom(stage);
 const index=order.indexOf(stage);
 for(const key of Object.keys(P.good))if(order.indexOf(stageOf(key))>=index+(keepCurrent?1:0))delete P.good[key];
 if(index<=order.indexOf('audio')){for(const key in P.assets)if(key.startsWith('aud_'))P.assets[key].needsReview=true;}
}
function replaceAsset(k,a){
 const old=P.assets[k];if(old?.src?.startsWith('blob:'))URL.revokeObjectURL(old.src);
 P.assets[k]=a;delete P.good[k];delete errors[k];clearFrom(stageOf(k));
 if(k.startsWith('char_')||k.startsWith('loc_'))for(const s of P.plan.shots){
   if(s.loc===k||s.chars.includes(k)){delete P.good[frameKey(s.n)];delete P.good[clipKey(s.n)];}
 }
 if(k.startsWith('shot_'))delete P.good[clipKey(oneShot(k).n)];
}
async function switchProject(id){
 Media.stop();await save();const film=id==='new'?make():id==='sample'?make(true):mode==='demo'?localFilms()[id]:await request('/api/projects/'+id);
 if(!film)throw Error('This project could not be opened.');
 P=film;prepareSavedPlan();conflict=false;errors={};activeShot=0;remember();if(id==='new'||id==='sample')await save(true);
 render();window.scrollTo(0,0);
}
function prepareSavedPlan(){
 if(!P.plan)return;
 if(!Object.hasOwn(P,'plannedFor'))P.plannedFor=P.plan.shots.reduce((n,s)=>n+s.dur,0);
 if(!planMatches())clearFrom('shots');
 initVoices();
}
async function boot(){
 if(new Date().getFullYear()>=2027)config.tts.perMillionTokens=config.tts.perMillionTokensFrom2027;
 if(location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname)){
   try{const info=await request('/api/status',{signal:AbortSignal.timeout(3000)});
   if(info.server){config=info.config;mode=info.live?'live':'manual';folder=info.folder;}}
   catch{}
 }
 let current='';try{current=localStorage.getItem('vss-current-'+mode);}catch{}
 example=make(true);example.script=Draft.script(example,false);example.plan=Draft.plan(example);
 try{
   const demos=localFilms();projectList=mode==='demo'?Object.values(demos).map(v=>({id:v.id,name:v.name,updated:v.created})).reverse():await request('/api/projects');
   const original=projectList.find(x=>x.id===current)||projectList[0];
   P=original?(mode==='demo'?demos[original.id]:await request('/api/projects/'+original.id)):make(true);
   if(!P)throw Error('Project missing.');
   prepareSavedPlan();
   if(!original)await save(true);
 }catch(ex){P||=make(true);handleSave(ex);}
 remember();render();
}
async function run(key,fn){
 if(busy)return;
 busy=key;delete errors[key];setWait(true);
 try{await fn();change();await save();}catch(ex){errors[key]=ex.message||String(ex);if(dirty&&saveState==='Saving…')handleSave(ex);}
 finally{busy='';setWait(false);render();}
 const el=qs('[data-failure]');if(el)el.scrollIntoView({block:'nearest'});
}
async function api(kind,body){
 if(!isLive())throw Error('Live generation requires a server key.');
 await save(true);
 let r;
 try{
   r=await request(endpoint('/gen'),{method:'POST',headers:{'Content-Type':'application/json','X-Project-Rev':P._rev},body:JSON.stringify({kind,...body})});
 }catch(error){
   // A provider can accept a billable request but return an unusable result.
   try{const latest=await request(endpoint());if(Array.isArray(latest.spend))P.spend=latest.spend;}
   catch{error.message+=' Could not refresh spend. Check the project log before trying again.';}
   throw error;
 }
 P.spend.push({at:new Date().toISOString(),kind,name:body.name,cost:r.cost,model:r.model});
 return r;
}
function uploadFile(k,f){
 if(mode==='demo')return Promise.resolve({src:URL.createObjectURL(f)});
 const ext=f.name.split('.').pop().toLowerCase();
 return request(endpoint('/upload?name='+encodeURIComponent(k)+'&ext='+encodeURIComponent(ext)+(k==='reference'?'&dir=reference':'')),{method:'POST',headers:{'X-Project-Rev':P._rev},body:f});
}
function checkVideo(file){
 return new Promise((resolve,reject)=>{
  const v=document.createElement('video'),url=URL.createObjectURL(file);v.muted=true;v.preload='metadata';
  const finish=ok=>{clearTimeout(t);const secs=v.duration;v.removeAttribute('src');v.load();URL.revokeObjectURL(url);if(ok)resolve(secs);else reject(Error('Choose a playable MP4, WebM or MOV video.'));};
  const t=setTimeout(()=>finish(false),12000);v.onerror=()=>finish(false);v.onloadedmetadata=()=>finish(!!v.videoWidth);v.src=url;
 });
}
async function acceptFile(k,file,origin='upload'){
 await save(true);
 if(k==='reference'){
    const ref=await Media.analyse(file,v=>{if(qs('#waiting'))qs('#waiting').textContent='Analysing locally · '+v+'%';});
    if(mode!=='demo')ref.src=(await uploadFile(k,file)).src;
    P.ref=ref;return;
 }
 let secs;
 if(kindOf(k)==='image')file=await Media.imagePNG(file);
 else if(kindOf(k)==='video')secs=await checkVideo(file);
 else if(!/\.wav$/i.test(file.name))throw Error('Choose a WAV recording.');
 const {src}=await uploadFile(k,file);
 replaceAsset(k,{src,by:'upload',example:origin==='example',at:Date.now(),secs,ext:file.name.split('.').pop().toLowerCase()});
}
function dummy(k){
 const shot=oneShot(k),person=P.plan?.chars.find(x=>x.id===k),loc=P.plan?.locs.find(x=>x.id===k);
 const subject=person||shot&&byId(shot.chars[0]);
 const palette=['#ce542e','#395e70','#7e5d98','#4b7c62','#b99648'];
 const colour=id=>palette[Array.from(id||'s').reduce((a,c)=>a+c.charCodeAt(0),0)%5];
 const figure=(id,x,y,z)=>`<g transform="translate(${x} ${y}) scale(${z})"><path d="M-28 70l-6 135h24L0 110l10 95h24L28 70" fill="#34372f"/><rect x="-38" y="-12" width="76" height="106" rx="24" fill="${colour(id)}"/><circle cy="-33" r="31" fill="#c9936e"/><path d="M-30-33Q-43-88 16-66Q43-60 28-25L14-49Q-2-28-30-33" fill="#28211d"/></g>`;
 const inner=person?figure(k,135,126,1.45):`<path d="M0 287L270 252V480H0" fill="#968575"/><rect x="10" y="85" width="116" height="151" fill="#f6c673"/><path d="M68 85V236M10 161H126" stroke="#646661" stroke-width="7"/><path d="M160 125h94v153h-94z" fill="${colour(k)}"/>${loc?'':(shot?.chars||[]).map((id,i)=>figure(id,shot.chars.length===1?135:71+i*115,177,1)).join('')}`;
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 480" width="270" height="480"><rect width="270" height="480" fill="#ded9ce"/>${inner}</svg>`);
}
function source(k){
 const a=P.assets[k];if(!a)return '';
 if(a.stub)return k.startsWith('vid_')?'':dummy(k);
 if(a.example&&mode==='demo')return ART[k];
 return /^(blob:|\/files\/[a-z0-9-]+\/assets\/[A-Za-z0-9_-]+\.[a-z0-9]+(?:\?v=[\w-]+)?$)/.test(a.src)?a.src:'';
}
function referenceKeys(k){
 if(k.startsWith('vid_'))return [frameKey(oneShot(k).n)];
 if(!k.startsWith('shot_'))return [];
 const s=oneShot(k);return [s.loc,...s.chars];
}
function promptFor(k){
 if(Object.hasOwn(P.prompts,k))return P.prompts[k];
 const person=byId(k),s=oneShot(k),end=stylePrompt(P)+' No captions, writing, logos, brands or watermarks. Vertical 9:16.';
 if(k.startsWith('char_'))return `Character reference for a vertical short film. ${person.name}. ${person.desc} Full body, front view, relaxed neutral pose, plain light grey background. Soft even light, sharp facial detail. Preserve this exact face, hair and clothing throughout. ${end}`;
 if(k.startsWith('loc_'))return `Location reference for a vertical short film. ${person.name}. ${person.desc} Empty setting without people. Eye-level wide view, lighting and textures true to the selected style. ${end}`;
 if(k.startsWith('shot_'))return `First frame of shot ${pad(s.n)}. Use these references in order. ${referenceKeys(k).map((id,i)=>'Image '+(i+1)+' = '+id+'.png ('+(i===0?'location, ':'')+speaker(id)+').').join(' ')} Preserve faces, hair, outfits, objects and lighting. ${s.framing}, ${s.angle}. At the start of the action, ${s.action} ${s.props?'Props include '+s.props+'.':''} ${end}`;
 return `Start with ${frameKey(s.n)}.png as the first frame. Make a ${s.dur}-second vertical shot. ${s.move}, ${s.framing}, ${s.angle}. ${s.action} ${s.lines.map(l=>speaker(l.who)+' says in '+P.idea.lang+' “'+l.text+'”').join(' ')} Include native audio. Sound design — ${s.sfx}. Keep the cast and location identical to the first frame. ${end}`;
}
function initVoices(){
 const cast=[...new Set(audioLines().map(l=>l.who))];
 cast.forEach((id,i)=>{
   P.voices[id]??={voice:isLive()?(id==='char_ramu'?'Charon':id==='char_aditya'?'Puck':config.tts.voices[i%config.tts.voices.length]):'auto',style:id==='char_ramu'?'Warm and unhurried':id==='char_aditya'?'Curious, conversational':''};
   if(isLive()&&!config.tts.voices.includes(P.voices[id].voice))P.voices[id].voice=config.tts.voices[i%config.tts.voices.length];
 });
}
async function generateAsset(k){
 const kind=kindOf(k),s=oneShot(k),setup=P.setup;
 let body={name:k};
 if(kind==='tts'){
   const l=audioLines().find(x=>x.key===k);
   body={...body,text:l.text,...P.voices[l.who]};
 }else{
   const refs=referenceKeys(k).map(x=>source(x));
   if(refs.some(src=>!src?.startsWith('/files/')))throw Error('Replace layout guides with approved image files first.');
   body={...body,prompt:promptFor(k),aspect:'9:16',...(kind==='image'?{model:setup.imgModel,size:setup.imgSize,refs}:{model:setup.vidModel,resolution:setup.vidRes,duration:s.dur,firstFrame:refs[0]})};
 }
 const result=await api(kind,body);
 replaceAsset(k,{src:result.src,by:'api',at:Date.now(),secs:result.secs,...(kind==='video'?{resolution:body.resolution}:{})});
}
