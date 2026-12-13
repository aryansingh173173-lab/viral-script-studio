const button=(op,html,cls='',label='',disabled=false,attrs='')=>`<button type="button" data-do="${e(op)}" class="${cls}" ${label?'aria-label="'+e(label)+'" title="'+e(label)+'"':''} ${disabled?'disabled':''} ${attrs}>${html}</button>`;
const ib=(cmd,sym,label,disabled=false)=>button(cmd,icon(sym,17),'ib',label,disabled);
const options=(pairs,current)=>pairs.map(item=>{const [key,name]=Array.isArray(item)?item:[item,item];return `<option value="${e(key)}" ${key===current?'selected':''}>${e(name)}</option>`;}).join('');
const select=(path,title,values,current,disabled=false)=>`<label>${title}<span class="select"><select data-key="${path}" ${disabled?'disabled':''}>${options(values,current)}</select>${icon('down',15)}</span></label>`;
const area=(path,title,val,lines=2,placeholder='',disabled=false,more='')=>`<label>${title}<textarea data-key="${path}" placeholder="${e(placeholder)}" rows="${lines}" ${disabled?'readonly':''} ${more}>${e(val)}</textarea></label>`;
const input=(path,title,val,hint='',disabled=false)=>`<label>${title}<input data-key="${path}" value="${e(val)}" placeholder="${e(hint)}" ${disabled?'readonly':''}></label>`;
const err=key=>errors[key]?`<p class="error" data-failure>${e(errors[key])}</p>`:'';
const tag=(txt,cls='')=>`<span class="tag ${cls}">${e(txt)}</span>`;
const paid=(cmd,title,cost,sym='spark',disabled=false,classes='primary')=>button(cmd,icon(sym,16)+title+' · '+e(price(cost)),classes,'',disabled||!Number.isFinite(cost));
const goButton=(s,label='Continue')=>button('go:'+s,label+' '+icon('arrow',16),'dark');
function brand(){
 return `<span class="mark"><svg width="33" height="33" viewBox="0 0 36 36" fill="none"><path d="M3 15V7Q3 4 6 4H14M22 4H30Q33 4 33 7V15M33 21V29Q33 32 30 32H22M14 32H6Q3 32 3 29V21" stroke="currentColor" stroke-width="3.35" stroke-linecap="round"/><path d="M14 12.3Q14 10.7 15.5 11.5L25 17Q26.5 18 25 19L15.5 24.5Q14 25.3 14 23.7Z" fill="currentColor"/></svg></span>Viral Script Studio`;
}
function platformIcon(i,size=18){
 const art=[
 '<rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.8" r="1.3"/>',
 '<path d="M14 1.7a4.8 4.8 0 1 1 4.2 8.6l-1 .5a4.8 4.8 0 0 1-.1 8.5l-7 3.2a4.8 4.8 0 1 1-4.3-8.6l1-.5A4.8 4.8 0 0 1 7 5z"/><path d="M10 8.6v7l6-3.5z" fill="white"/>',
 '<path d="M14 2h3q.7 5 5 5v3.7a10 10 0 0 1-5-1.5v7a6.7 6.7 0 1 1-7.3-6.7v3.8a3 3 0 1 0 3.6 3V2z"/>'
 ];return `<svg class="platform-icon p${i}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${art[i]}</svg>`;
}
function header(){
 qs('#top').innerHTML=`<div class="wrap top-line">
  <div class="row">${button('go:idea',brand(),'brand','Viral Script Studio home')}<div class="divider"></div>${button('projects',icon('folder',17)+'<span>Projects</span>'+icon('down',14),'projects','Projects')}</div>
  <div class="row actions">${button('mode','<i></i>'+({manual:'Manual Flow',demo:'Demo mode',live:'Live API'})[mode],'mode '+mode,'How this mode works')}
    ${button('guide',icon('book',17)+'<span>Guide</span>','quiet','Studio guide')}
    ${button('new',icon('plus',17)+'<span>New project</span>','outline new','New project')}</div></div>
    <div class="track-wrap"><nav class="wrap track" aria-label="Production steps">${order.map((key,i)=>{
      const active=P.view===key,ok=done(key),locked=!allowed(key);
      return button('go:'+key,`<span class="ordinal">${ok?icon('check',14):i+1}</span>${stages[i]}${locked?icon('lock',12):''}`,'step '+(active?'active ':'')+(ok?'complete':''),locked?'Approve '+stages[i-1]+' to unlock '+stages[i]:'',locked,active?'aria-current="step"':'');
    }).join('')}</nav></div>`;
}
function head(){
 const state=P.ok.video?'Film approved':P.view==='idea'&&!P.script&&isSample()?'Sample project':done(P.view)?'Approved':'In progress';
 const cost=estimate();
 return `<section class="heading"><div><div class="title-row"><h1>${e(P.name)}</h1>${tag(state,state.includes('pproved')?'green':'peach')}</div>
  <div class="meta" id="meta">${metaInfo()}</div></div>
  <div class="row toolbar"><span class="saved">${icon('saved',17)}<span id="status">${e(saveState|| (mode==='demo'?'Demo mode':'Saved locally'))}</span></span>
    ${button('cost',icon('money',17)+'<span>Estimate</span> <strong id="amount">'+e(sumPrice(cost.total))+'</strong>'+icon('down',14),'outline cost-button','Cost estimate and spend')}
    ${P.view==='idea'?button('sample-preview',icon('play',15)+'Play sample','dark'):P.plan&&P.ok.frames?button('preview',icon('play',15)+'Preview film','dark'):button('exports',icon('download',16)+'Export','dark')}</div></section>
  <p id="save-warn" class="error" ${!errors.save?'hidden':''}>${e(errors.save)}</p>`;
}
function metaInfo(){
 return `<span>${platformIcon(platforms.indexOf(P.idea.platform),16)}${e(P.idea.platform)}</span><i></i><span>${icon('phone',16)}9:16</span><i></i><span>${icon('language',16)}${e(P.idea.lang)}</span>${P.plan?`<i></i><span>${icon('clock',15)}${clock(P.setup.maxLen)}</span>`:''}`;
}
function costPanel(detail=false){
 const c=estimate(),secs=c.seconds,n=c.count;
 const row=(name,val,cls='')=>`<div class="line ${cls}"><span>${name}</span><b>${e(val)}</b></div>`;
 return `<section class="card budget"><div class="line"><h3>Production cost</h3>${detail?tag('USD'):ib('cost','info','Pricing details')}</div>
   ${row('Spent so far',price(c.spent),'spent')}
   <hr>${row('This film, if made here',sumPrice(c.total),'major')}
   <div class="bar"><span style="width:${c.total?100*c.base/c.total:0}%"></span></div>
   ${row(`<i class="swatch"></i>Base images · ${n}`,sumPrice(c.base))}
   ${row(`<i class="swatch charcoal"></i>Video · ${e(resolutionName(P.setup.vidRes))} · ${secs}s`,sumPrice(c.video))}
   ${row('Speech + text',sumPrice([c.speech,c.writing].every(Number.isFinite)?c.speech+c.writing:null))}
   <small>${c.planned?'Estimated API usage':'Assumes 2 characters and 2 locations'} · ${e(config.readOn)}. Flow credits are separate.</small>
   ${detail?`<hr><h4>Rates used</h4>${row(e(imageSpec()?.name)+' · '+e(P.setup.imgSize),price(imgRate())+' / image')+row('Omni Flash · '+e(resolutionName(P.setup.vidRes)),price(secRate())+' / sec')+row('Text · 2 calls',price(c.writing))+row('Speech · estimated',price(c.speech))}
     <p>Speech uses 14.8 characters per second, 25 tokens per second and ${price(config.tts.perMillionTokens)} per million audio tokens. Until the script is ready, the estimate assumes nine spoken characters per second of film.</p>
     <p>Rates are estimates from the local configuration, excluding taxes and extra input charges. Spent so far adds logged API estimates. Check the provider’s invoice for final charges.</p>
     <hr><h4>Generation log</h4>${P.spend.map(x=>row(e(x.name)+' · '+e(x.model||x.kind),price(x.cost))).join('')||'<p>No paid calls in this film.</p>'}`:''}</section>`;
}
function previewArt(){
 const s=example.plan.shots[activeShot],url=activeShot===0?ART.cover:ART[frameKey(s.n)];
 return `<div class="still ${activeShot?'portrait':''}" style="--back:url('${url}')">
 <img src="${url}" alt="${e(s.action)}">
 <div class="overlay-label">${icon('board',15)} SAMPLE ${pad(s.n)} / 10</div>
 <div class="controlbar">${ib('sample-preview','play','Play vertical sample from this shot')}<span>${clock(activeShot*8)} <em>/ 01:20</em></span>
 <input id="scrub" aria-label="Select a sample shot" type="range" min="0" max="9" value="${activeShot}" style="--pct:${activeShot/9*100}%">
 ${ib('prev','left','Previous example shot',!activeShot)+ib('next','right','Next example shot',activeShot===9)+ib('enlarge','full','Enlarge sample still')}</div></div>`;
}
function filmStrip(){
 return `<section class="examples"><div class="line"><h3>Sample storyboard</h3>${button('gallery',icon('grid',15)+'View all 10','quiet')}</div>
  <div class="strip">${example.plan.shots.map((s,i)=>button('pick:'+i,`<img src="${i?ART[frameKey(s.n)]:ART.cover}" alt=""><b>${pad(s.n)}</b><small>8s</small>`,'thumb '+(activeShot===i?'current':''),'Sample shot '+pad(s.n)+' · '+s.action)).join('')}</div>
  <p class="smallhint">${icon('info',14)} The Last Chai · Pre-made AI stills with a sample script. No video credits used.</p></section>`;
}
const resolutionName=value=>value==='4k'?'4K':value;
function videoResolution(){
 const current=P.setup.vidRes,locked=!!P.ok.video;
 const choices=Object.entries(videoSpec().perSecond).map(([value,rate])=>{
   const active=current===value;
   const label=config.video.resolutionLabels[value]||value;
   return button('resolution:'+value,e(resolutionName(value)),active?'selected':'',
     label+' · '+price(rate)+'/s',locked||!Number.isFinite(rate),'aria-pressed="'+active+'"');
 }).join('');
 const tier=current==='360p'?'Draft · ':['1080p','4k'].includes(current)?'Upscaled · ':'';
 return `<div><div class="line"><h4>Omni Flash resolution</h4><small aria-live="polite">${tier}Est. ${e(price(secRate()))}/s</small></div>
  <div role="group" aria-label="Omni Flash resolution" class="platforms">${choices}</div></div>`;
}
function ideaView(){
 const locked=!!P.script;
 return `<div class="idea-layout">
    <section class="image-stage">${previewArt()}</section>
    <section class="card form-card"><div class="line"><h2>Your idea</h2>${!locked?button(isSample()?'clear':'load-sample',isSample()?'Clear':icon('reset',14)+'Use sample','link'):tag('Script ready','green')}</div>
    <textarea aria-label="Your idea" placeholder="Describe your idea in one or two lines…" rows="3" data-key="idea.text" maxlength="4000" ${locked?'readonly':''}>${e(P.idea.text)}</textarea>
    <div><h4>Platform</h4><div class="platforms">${platforms.map((s,i)=>button('platform:'+i,platformIcon(i)+['Reels','Shorts','TikTok'][i],P.idea.platform===s?'selected':'',s,locked,`aria-pressed="${P.idea.platform===s}"`)).join('')}</div></div>
    <div class="two">${select('idea.lang','Language',languages,P.idea.lang,locked)+select('idea.tone','Tone', [['','Auto'],'Heartwarming','Cinematic','Funny','Dramatic','Suspenseful','Conversational','Inspirational','Educational','Playful'],P.idea.tone,locked)}</div>
    ${lookButton(locked)}
    ${videoResolution()}
    <div class="cta">${locked?`<div class="line">${button('edit-idea',icon('edit',15)+'Edit idea','outline')+goButton('script','View script')}</div>`:isLive()?paid('script','Generate script',config.text.approxPerScript,'spark',!P.idea.text.trim()):button('script',icon('spark',19)+'Generate script','primary','',!P.idea.text.trim())}
    ${err('script')}<small>${locked?'Editing the idea reopens the script.':isLive()?'One text request. No images or video yet.':'Local sample draft · No AI call or credits used'}</small></div>
   </section>
   ${filmStrip()}<div class="estimate-home">${costPanel()}</div>
 </div>`;
}
function gate(stage,label,disabledHint=''){
 const ok=P.ok[stage],next=order[order.indexOf(stage)+1];
 if(ok)return `<section class="gate accepted"><div class="row">${icon('checkcircle',19)}<strong>${stage==='video'?'Film approved':'Approved'}</strong>${button('reopen:'+stage,'Reopen','link')}</div>${next?goButton(next,'View '+stages[order.indexOf(next)].toLowerCase()):button('exports',icon('download',15)+'Export','dark')}</section>`;
 const ready=lockable(stage);
 return `<section class="gate">${!ready?`<p>${e(disabledHint||'Approve each item before continuing.')}</p>`:''}${button('approve:'+stage,icon('check',16)+label,'primary','',!ready)}${err('approve')}</section>`;
}
function refView(locked){
 const r=P.ref;
 return `<section class="card stack ref"><div class="line"><h3>Reference video</h3>${tag('Optional')}</div>
 <p>Choose a local video to measure its pacing. Only measurements and your note can go to the text model.</p>
 ${r?`<div class="line"><strong class="file-name">${e(r.name)}</strong>${!locked?ib('remove-ref','x','Remove reference'):''}</div>
 <div class="ref-pics">${r.thumbs.map(t=>`<img src="${e(t)}" alt="Reference frame">`).join('')}</div>
 <div class="metrics">${[['Duration',r.dur.toFixed(1)+'s'],['Shape',r.w===r.h?'Square':r.w>r.h?'Horizontal':'Vertical'],['Resolution',r.w+' × '+r.h],['Cuts',r.cuts],['Avg. shot',r.avg.toFixed(2)+'s'],['First cut',r.first==null?'None':r.first.toFixed(2)+'s']].map(([a,b])=>`<div><small>${e(a)}</small><b>${e(b)}</b></div>`).join('')}</div>`:''}
 ${locked?'':button('upload:reference',icon('export',17)+(r?'Replace video':'Choose video'),'drop')}
 ${err('reference')+input('refLink','Reference link',P.refLink,'Link only · no downloads',locked)+area('refNote','What do you like about it?',P.refNote,2,'The quick cuts, the opening line…',locked)}
 ${locked?'':isLive()?paid('rewrite-ref','Rewrite to match',config.text.approxPerScript,'spark',!r&&!P.refNote.trim(),'outline'):button('rewrite-ref',icon('reset',16)+'Rewrite to match','outline','',!r&&!P.refNote.trim())}
 ${err('rewrite-ref')}</section>`;
}
function scriptView(){
 const s=P.script,lock=P.ok.script;
 return `<div class="layout"><div class="stack">
   <section class="card story-head stack"><div class="line"><h2>Viral script</h2>${tag(P.scriptSource==='api'?'AI draft':'Local sample · no AI','peach')}</div>
     ${lookButton(lock,true)}
     ${videoResolution()}
     ${input('script.title','Title',s.title,'Film title',lock)+area('script.hook','Opening hook · first 2–3 seconds',s.hook,2,'',lock)}
   </section>
   <section class="stack beats">${s.beats.map((b,i)=>`<article class="card beat">
     <div class="line"><h3>Beat ${pad(i+1)}</h3>${tag(b.time)}</div>
     <div class="beat-body ${P.sampleDesign?'with-art':''}">${P.sampleDesign?`<img src="${ART[frameKey(i%10+1)]}" alt="Example look for beat ${i+1}">`:''}
     <div class="stack">${area('script.beats.'+i+'.visual','Visual',b.visual,2,'',lock)+area('script.beats.'+i+'.vo','Voice &amp; dialogue',b.vo,2,'Name: line / Name: line',lock)+input('script.beats.'+i+'.text','On-screen text',b.text,'Add an overlay',lock)}</div></div>
   </article>`).join('')}</section>
   <section class="card stack"><h3>Payoff &amp; publishing</h3>${area('script.payoff','Payoff',s.payoff,2,'',lock)+input('script.cta','Loop or call to action',s.cta,'',lock)+area('script.caption','Caption',s.caption,2,'',lock)+input('hashtags','Hashtags',s.hashtags.join(' '),'#shortfilm',lock)}
   ${button('copy:caption',icon('copy',15)+'Copy caption and hashtags','outline')}<h4>Why it could work</h4><ol>${s.why.map(t=>'<li>'+e(t)+'</li>').join('')}</ol></section>
   ${!lock?`<section class="card stack">${area('changes','What should change?',P.changes,2,'Try a faster hook or a shorter ending.')}
    ${isLive()?paid('rewrite','Regenerate script',config.text.approxPerScript,'reset'):button('rewrite',icon('reset',16)+'Rewrite draft','outline')}${err('rewrite')}</section>`:''}
   ${!lock?lookButton(false):""}
   ${gate('script','Approve script','Every beat needs a visual and on-screen text.')}</div>
   <aside class="stack">${refView(lock)}<div class="dynamic-cost">${costPanel()}</div></aside></div>`;
}
function setupCard(){
 const set=P.setup,lock=P.ok.shots;
 return `<section class="card stack"><h2>Plan your shots</h2>${lookButton(true,true)}<p>Choose a maximum runtime and the two generation models. Each vertical clip can last up to eight seconds.</p>
  <div class="two"><label>Maximum length (seconds)<input data-key="setup.maxLen" type="number" min="3" max="240" step="1" value="${set.maxLen}" ${lock?'readonly':''}></label>
    <div class="len" id="length-note">${lengthNote()}</div></div>
  <div class="two">${select('setup.imgModel','Image model',config.image.models.map(m=>[m.id,m.name]),set.imgModel,lock)+select('setup.imgSize','Image size',Object.keys(imageSpec().sizes).map(k=>[k,config.image.sizeLabels[k]||k]),set.imgSize,lock)}</div>
  ${imageSpec().warning?`<p class="notice">${e(imageSpec().warning)}</p>`:''}
  ${select('setup.vidModel','Video model',config.video.models.map(m=>[m.id,m.name]),set.vidModel,lock)}
  ${videoResolution()}
  <p class="hint">Images ${e(price(imgRate()))} each &nbsp;·&nbsp; Native sound</p>
  ${lock?'':isLive()?paid('plan',P.plan?'Replan shots':'Generate shot list',config.text.approxPerScript,'spark',!validLength()):button('plan',icon('film',16)+(P.plan?'Replan shots':'Create shot list'),'primary','',!validLength())}
  ${err('plan')}</section>`;
}
function lengthNote(){return validLength()?`<b>${numberShots()} shot${numberShots()===1?'':'s'}</b> · 3–8 sec each${P.plan&&!planMatches()?'<small>Plan out of date. Replan before approval.</small>':''}`:'Enter 3 to 240 whole seconds.';}
function planView(){
 let time=0;
 const sheets=P.plan?`<div class="card stack roster"><div class="line"><h2>Cast &amp; locations</h2>${tag(P.planSource==='api'?'AI draft':'Local draft')}</div>
 ${['chars','locs'].map(k=>P.plan[k].map((o,i)=>`<div class="cast">${samplePossible(o.id)?`<img src="${ART[o.id]}" alt="">`:''}<div><h4>${e(o.name)} <code>${e(o.id)}</code></h4>${P.ok.shots?'<p>'+e(o.desc)+'</p>':area('plan.'+k+'.'+i+'.desc','Description',o.desc,2)}</div></div>`).join('')).join('')}</div>
 ${P.plan.shots.map((s,i)=>{
   const start=time;time+=s.dur;
   return `<article class="card stack paper"><div class="line"><h3>Shot ${pad(s.n)}</h3>${tag(clock(start)+' – '+clock(time)+' · '+s.dur+'s')}</div>
    <div class="beat-body ${samplePossible(frameKey(s.n))?'with-art':''}">
     ${samplePossible(frameKey(s.n))?`<img src="${ART[frameKey(s.n)]}" alt="Prepared sample">`:''}
     <div><div class="chips">${[s.framing,s.angle,s.move].map(t=>tag(t)).join('')}</div><p class="bodycopy">${e(s.action)}</p>
     <dl>${[['Location',s.loc],['In frame',s.chars.join(', ')||'No characters'],['Props',s.props||'None'],['Text',s.text||'None'],['Spoken',s.lines.map(l=>speaker(l.who)+': '+l.text).join('\n')||'Silence'],['Sound',s.sfx||'Silence']].map(([k,v])=>`<dt>${k}</dt><dd>${e(v)}</dd>`).join('')}</dl>
     ${s.lines.reduce((t,l)=>t+l.text.length/14.8,0)>s.dur?'<p class="notice">The lines may run past this cut. Check the timing in Audio.</p>':''}</div></div></article>`;
 }).join('')}${gate('shots','Approve shot list','Replan after changing the script, visual style or length.')}`:'';
 return `<div class="layout"><div class="stack">${setupCard()+sheets}</div><aside class="stack"><div class="dynamic-cost">${costPanel()}</div>${P.plan?`<div class="card stack"><h3>Shot navigation</h3><div class="map">${P.plan.shots.map(s=>button('jump:'+s.n,pad(s.n),'ib')).join('')}</div></div>`:''}</aside></div>`;
}
