function setWait(show){
 if(show){
   if(pop.open)pop.close();
   modal('Working on this item',`<div class="row"><i class="spinner"></i><b id="waiting">${busy==='reference'?'Reading the video on this computer…':isLive()?'Waiting for the result…':'Saving to your project…'}</b></div><p>${busy.startsWith('vid_')?'Video generation may take several minutes. ':''}There are no automatic retries.</p>`);
   qs('.ib',pop).hidden=true;
 }else if(pop.open)pop.close();
}
function go(stage){
 if(!allowed(stage))return;
 Media.stop();P.view=stage;change();render();window.scrollTo(0,0);
}
function projectMenu(){
 modal('Projects',`<p>${mode==='demo'?'Saved locally in this browser. Uploads are temporary.':'Projects on this computer, newest first.'}</p><div class="menu">${projectList.map(f=>button('open:'+f.id,`<span><b>${e(f.id===P.id?P.name:f.name)}</b><small>${e(new Date(f.updated).toLocaleString())}</small></span>${icon(f.id===P.id?'check':'right',16)}`,'choice')).join('')}</div>
 <div class="buttons">${button('new',icon('plus',14)+'New project','dark')+button('sample','New sample','outline')}</div>`);
}
function reopenPrompt(stage,idea=false){
 modal(idea?'Edit the idea?':'Reopen '+stages[order.indexOf(stage)].toLowerCase()+'?',`<p>${idea?'Editing the idea clears the current script and shot list.':'This clears this approval and all later approvals.'} Your files stay in the project. Regenerate or review each changed item before continuing.</p><div class="buttons right">${button('close','Cancel','outline')+button(idea?'confirm-idea':'confirm:'+stage,'Confirm reopen','primary')}</div>`);
}
async function draft(action){
 if(P.ok.script)return;
 const rewrite=action!=='script',requestKey=rewrite?action:'script';
 await run(requestKey,async()=>{
   if(!P.idea.text.trim())throw Error('Describe your idea first.');
   const data=isLive()?Draft.normalizeScript((await api('text',{name:'script',prompt:Draft.scriptPrompt(P,rewrite),schema:Draft.scriptSchema})).data):Draft.script(P,rewrite);
   P.name=data.title;P.script=data;P.scriptSource=isLive()?'api':'local';P.sampleDesign=!isLive()&&isSample()&&sampleLook();
   P.good={};P.ok={};P.plan=null;P.plannedFor=null;P.view='script';P.prompts={};P.assets={};P.voices={};P.changes='';
   window.scrollTo(0,0);
 });
}
async function plan(){
 if(!P.ok.script||P.ok.shots||!validLength())return;
 await run('plan',async()=>{
   const plan=isLive()?Draft.normalizePlan((await api('text',{name:'shots',prompt:Draft.planPrompt(P),schema:Draft.planSchema})).data,P):Draft.plan(P);
   P.plan=plan;P.plannedFor=P.setup.maxLen;P.planSource=isLive()?'api':'local';P.prompts={};P.voices={};P.good={};P.assets={};clearFrom('shots');initVoices();
 });
 if(!errors.plan)qs('.roster')?.scrollIntoView({block:'start'});
}
function invalidate(stage){
 resetApprovals(stage,true);
}
function approve(stage){
 if(!allowed(stage)||!lockable(stage)||P.ok[stage])return;
 if(stage==='script'){
   if(!P.script.title.trim()){flash('Enter a title before approving.');return;}
   P.name=P.script.title.trim();
 }
 if(stage==='audio')for(const k of namesFor('audio'))if(P.assets[k])delete P.assets[k].needsReview;
 P.ok[stage]=true;
 if(stage==='video'){
   P.completedAt=new Date().toISOString();change();render();window.scrollTo(0,0);
   modal(namesFor(stage).some(k=>P.assets[k].stub)?'Rehearsal approved':'Film approved',`<p>${namesFor(stage).some(k=>P.assets[k].stub)?'The sequence includes stills. Reopen Video and upload the finished clips to join a video file.':'All clips have been reviewed in order. Export the project record or join the clips in your editor.'}</p><div class="buttons">${button('preview',icon('play',14)+'Play film','dark')+button('exports','Export','outline')}</div>`);return;
 }
 go(order[order.indexOf(stage)+1]);
}
function copyContent(k){
 if(k==='join')return joinCommand();
 if(k==='caption')return P.script.caption+'\n\n'+P.script.hashtags.join(' ');
 return promptFor(k);
}
async function copy(k,b){
 const content=copyContent(k);let copied=false;
 try{await navigator.clipboard.writeText(content);copied=true;}catch{
  const a=document.createElement('textarea');a.value=content;a.style.position='fixed';a.style.left='-900px';
  (pop.open?pop:document.body).append(a);a.select();copied=document.execCommand('copy');a.remove();
 }
 if(!copied){modal('Copy text',`<textarea rows="12" readonly>${e(content)}</textarea>`);qs('textarea',pop).select();return;}
 const prev=b.innerHTML;b.innerHTML=icon('check',15)+'Copied';setTimeout(()=>b.innerHTML=prev,1600);
}
function sampleSelect(i){
 if(i<0||i>=10)return;
 activeShot=i;
 const stage=qs('.image-stage');
 if(!stage)return;
 stage.innerHTML=previewArt();
 qa('.thumb').forEach((b,j)=>b.classList.toggle('current',j===i));centerThumb();
}
function askUpload(k){
 if(k!=='reference'&&(!allowed(stageOf(k))||P.ok[stageOf(k)]))return;
 pick=k;loader.value='';loader.accept=k==='reference'||kindOf(k)==='video'?'.mp4,.mov,.m4v,.webm':kindOf(k)==='tts'?'.wav':'image/png,image/jpeg,image/webp,image/avif';loader.click();
}
loader.addEventListener('change',async()=>{
 const file=loader.files[0],key=pick;pick=null;
 if(file&&key)await run(key,()=>acceptFile(key,file));
});
function exportProjects(){
 modal('Export project',`<p>Save the script, camera directions and decisions. Media files stay inside your local project folder.</p><div class="menu">
  ${button('dl:json','Project record · JSON'+icon('download',16),'choice')}
  ${button('dl:script','Script and shot list · TXT'+icon('download',16),'choice','',!P.script)}
  ${button('dl:srt','Timed dialogue · SRT'+icon('download',16),'choice','',!P.plan)}
  ${button('dl:captions','On-screen text · SRT'+icon('download',16),'choice','',!P.plan)}</div>
  <small>Subtitle timings divide the planned shot among its lines. Fine-tune against the final sound in your editor.</small>${folder?'<code>'+e(folder+'\\'+P.id)+'</code>':''}`);
}
function exportPart(type){
 const name=P.name.replace(/[\\/:*?<>|"]/g,'-').slice(0,70);
 if(type==='json')return download(name+'.json',JSON.stringify(P,null,2));
 if(type==='script'){
   const s=P.script,parts=[s.title,'Video style — '+artDirection(P),s.hook,...s.beats.map(b=>[b.time,b.visual,b.vo,b.text].join('\n')),s.payoff,s.cta,s.caption,s.hashtags.join(' '),...s.why];
   if(P.plan)parts.push(...P.plan.shots.map(s=>['Shot '+s.n+' · '+s.dur+'s',s.loc+' · '+s.chars.join(', '),s.angle+' · '+s.framing+' · '+s.move,s.action,s.props,s.lines.map(l=>speaker(l.who)+': '+l.text).join('\n'),s.text,s.sfx].join('\n')));
   return download(name+'.txt',parts.join('\n\n'),'text/plain');
 }
 const stamp=t=>new Date(Math.round(1000*t)).toISOString().slice(11,23).replace('.',',');
 let at=0,cues=[];
 for(const shot of P.plan.shots){
    const texts=type==='srt'?shot.lines.map(l=>l.text):[shot.text];
    texts.forEach((v,i)=>{if(v)cues.push([cues.length+1,stamp(at+i*shot.dur/texts.length)+' --> '+stamp(at+(i+1)*shot.dur/texts.length),v].join('\r\n'));});
    at+=shot.dur;
 }
 download(name+(type==='srt'?'-dialogue':'-overlays')+'.srt',cues.join('\r\n\r\n')+'\r\n','text/plain');
}
document.addEventListener('click',async evt=>{
 const b=evt.target.closest('[data-do]');if(!b||b.disabled||busy||!P)return;
 const [op,k]=b.dataset.do.split(':');
 if(pop.open&&!['close','copy'].includes(op))pop.close();
 try{
 switch(op){
  case 'projects':projectMenu();break;
  case 'new':case 'sample':case 'open':await switchProject(op==='open'?k:op);break;
  case 'go':go(k);break;
  case 'guide':help();break;
  case 'looks':openLooks();break;
  case 'mode':modeInfo();break;
  case 'cost':modal('Estimated cost',costPanel(true));break;
  case 'close':pop.close();break;
  case 'exports':exportProjects();break;
  case 'dl':exportPart(k);break;
  case 'sample-preview':Media.preview(example,key=>ART[key]||'',{sample:true,start:activeShot,stillsOnly:true});break;
  case 'preview':case 'clip':Media.preview(P,source,{start:k?oneShot(k).n-1:0,single:op==='clip',stillsOnly:P.view==='audio',sample:!!P.plan?.shots.some(s=>P.assets[clipKey(s.n)]?.stub)});break;
  case 'gallery':modal('Sample storyboard',`<div class="gallery">${example.plan.shots.map((s,i)=>button('pick:'+i,`<img src="${ART[frameKey(s.n)]}" alt="${e(s.action)}"><strong>Shot ${pad(s.n)}</strong>`,'tile')).join('')}</div><p>Pre-made AI stills · 10 shots · 80 seconds</p>`,'wide');break;
  case 'pick':sampleSelect(+k);break;
  case 'next':sampleSelect(activeShot+1);break;
  case 'prev':sampleSelect(activeShot-1);break;
  case 'enlarge':case 'zoom':modal(k?k:'Sample still '+pad(activeShot+1),`<img class="full-img" src="${e(k?source(k):activeShot?ART[frameKey(activeShot+1)]:ART.cover)}" alt="Selected still">`,'wide');break;
  case 'clear':case 'load-sample':
   P.idea.text=op==='clear'?'':Draft.idea;P.name=op==='clear'?'Untitled film':'The Last Chai';change();render();qs('[data-key="idea.text"]').focus();break;
  case 'resolution':
   if(P.ok.video||k===P.setup.vidRes||!Number.isFinite(videoSpec().perSecond[k]))break;
   P.setup.vidRes=k;change();render();
   qs('[data-do="resolution:'+k+'"]')?.focus({preventScroll:true});
   break;
  case 'platform':P.idea.platform=platforms[+k];change();render();break;
  case 'script':case 'rewrite':case 'rewrite-ref':await draft(op);break;
  case 'approve':approve(k);break;
  case 'edit-idea':reopenPrompt('script',true);break;
  case 'reopen':reopenPrompt(k);break;
  case 'confirm-idea':P.script=null;P.plan=null;P.ok={};P.good={};P.prompts={};P.assets={};P.voices={};P.name=isSample()?'The Last Chai':'Untitled film';go('idea');break;
  case 'confirm':invalidate(k);change();render();flash('Reopened. All files have been kept.');break;
  case 'plan':await plan();break;
  case 'jump':qa('.paper')[+k-1]?.scrollIntoView({block:'center'});break;
  case 'item':document.getElementById('asset-'+k)?.scrollIntoView({block:'center'});break;
  case 'end':(qs('.asset-card:not(.approved)')||qs('.gate'))?.scrollIntoView({block:'center'});break;
  case 'copy':await copy(k,b);break;
  case 'reset':delete P.prompts[k];change();render();break;
  case 'upload':askUpload(k);break;
  case 'remove-ref':P.ref=null;change();render();break;
  case 'stub':replaceAsset(k,{stub:true,at:Date.now()});change();render();break;
  case 'example':await run(k,async()=>{
    if(mode==='demo'){replaceAsset(k,{example:true,src:ART[k].startsWith('data:')?'sample':ART[k],at:Date.now()});return;}
    const resp=await fetch(ART[k]);if(!resp.ok)throw Error('Could not read the sample image.');
    await acceptFile(k,new File([await resp.blob()],k+'.webp',{type:'image/webp'}),'example');
  });break;
  case 'generate':await run(k,()=>generateAsset(k));break;
  case 'good':{
    if(!available(k)||P.ok[stageOf(k)])return;
    P.good[k]=!P.good[k];change();render();
    if(P.good[k]){
     const next=qs('.asset-card:not(.approved)')||qs('.gate');
     if(next)next.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  }break;
  case 'listen':{
   const l=audioLines().find(line=>line.key===k);
   b.disabled=true;b.innerHTML=icon('sound',15)+'Playing';
   const result=await Media.line(P,l.n,l.j,source);b.disabled=false;b.innerHTML=icon('play',15)+(source(k)?'Play WAV':'Play line');
   if(!result&&b.isConnected)flash('No matching local voice available. Choose a voice or upload a WAV.');
  }break;
 }
 }catch(ex){flash(ex.message||String(ex));}
});
function setValue(path,value){
 const keys=path.split('.');if(keys.some(k=>['__proto__','constructor','prototype'].includes(k)))return;
 const last=keys.pop(),target=keys.reduce((t,k)=>t[k],P);
 target[last]=value;
}
function refreshCost(){
 if(qs('#amount'))qs('#amount').textContent=sumPrice(estimate().total);
 if(qs('.dynamic-cost'))qs('.dynamic-cost').innerHTML=costPanel();
}
document.addEventListener('input',ev=>{
 const el=ev.target;
 if(el.id==='scrub'){
    const i=+el.value;activeShot=i;const st=qs('.still'),url=i?ART[frameKey(i+1)]:ART.cover;
    st.style.setProperty('--back',`url("${url}")`);st.classList.toggle('portrait',!!i);qs('img',st).src=url;
    qs('.overlay-label').innerHTML=icon('board',15)+' SAMPLE '+pad(i+1)+' / 10';
    qs('.controlbar span').innerHTML=clock(i*8)+' <em>/ 01:20</em>';el.style.setProperty('--pct',i/9*100+'%');
    qs('[data-do="next"]').disabled=i===9;qs('[data-do="prev"]').disabled=i===0;
    qa('.thumb').forEach((a,j)=>a.classList.toggle('current',j===i));centerThumb();return;
 }
 const path=el.dataset.key;if(!path||el.tagName==='SELECT'||el.readOnly||busy)return;
 if(path==='hashtags')P.script.hashtags=el.value.split(/\s+/).filter(Boolean);
 else setValue(path,el.type==='number'?Number(el.value):el.value);
 if(path==='idea.text'){
    P.name=isSample()?'The Last Chai':P.idea.text.trim().slice(0,45)||'Untitled film';
    qs('h1').textContent=P.name;const elem=qs('[data-do="clear"],[data-do="load-sample"]');
    elem.dataset.do=el.value?'clear':'load-sample';elem.textContent=el.value?'Clear':'Use sample';
    qs('[data-do="script"]').disabled=!el.value.trim();qs('.title-row .tag').textContent=isSample()?'Sample project':'In progress';
 }
 if(path==='refNote')qs('[data-do="rewrite-ref"]').disabled=!P.ref&&!el.value.trim();
 if(path==='script.title'){P.name=el.value;qs('h1').textContent=P.name;}
 if(path.startsWith('script.')||path==='hashtags'){
   if(P.plan&&(/^script\.(beats\.|hook|cta|payoff)/.test(path)))P.plannedFor=null;
   qs('[data-do="approve:script"]').disabled=!lockable('script');
 }
 if(path==='setup.maxLen'){
   if(P.plan)P.plannedFor=null;
   qs('#length-note').innerHTML=lengthNote();qs('[data-do="plan"]').disabled=!validLength();
   if(qs('[data-do="approve:shots"]'))qs('[data-do="approve:shots"]').disabled=true;
 }
 if(path.startsWith('voices.'))markVoice(path.split('.')[1]);
 if(path.startsWith('prompts.')){
   const k=path.slice(8);if(P.good[k]){delete P.good[k];const card=el.closest('.asset-card');card.classList.remove('approved');const b=qs('[data-do^="good:"]',card);b.textContent='Approve again';qs('.gate button').disabled=true;}
 }
 change();if(P.view==='shots'||P.view==='script')refreshCost();
});
function markVoice(who){
 for(const l of audioLines())if(l.who===who&&P.assets[l.key])P.assets[l.key].needsReview=true;
}
document.addEventListener('change',ev=>{
 const el=ev.target,path=el.dataset.key;
 if(el.tagName!=='SELECT'||!path||el.disabled)return;
 setValue(path,el.value);
 if(path==='setup.imgModel'&&imgRate()==null)P.setup.imgSize=Object.keys(imageSpec().sizes)[0];
 if(path.startsWith('voices.'))markVoice(path.split('.')[1]);
 change();render();
});
document.addEventListener('keydown',evt=>{
 if(!P||busy||pop.open||qs('dialog[open]')||P.view!=='idea'||evt.target.closest('input,textarea,select'))return;
 if(evt.key==='ArrowRight')sampleSelect(activeShot+1);
 if(evt.key==='ArrowLeft')sampleSelect(activeShot-1);
});
pop.addEventListener('cancel',ev=>{if(busy)ev.preventDefault();});
pop.addEventListener('click',ev=>{if(ev.target===pop&&!busy){const r=pop.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)pop.close();}});
window.addEventListener('beforeunload',evt=>{if(dirty||saveCount||busy){evt.preventDefault();evt.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)save().catch(handleSave);});
boot().catch(ex=>{home.innerHTML='<p class="error">'+e(ex.message)+'</p>';});
