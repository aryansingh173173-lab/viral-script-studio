function assetCard(k,stage,i){
 const a=P.assets[k],src=source(k),locked=P.ok[stage],ok=!!P.good[k],video=stage==='video',ready=available(k),shot=oneShot(k);
 const references=referenceKeys(k),title=byId(k)?.name||((video?'Clip ':'Shot ')+pad(shot.n));
 const thumbnail=src||video&&source(frameKey(shot.n));
 const label=a?.stub?(video?'Still rehearsal · no MP4':'Drawn layout · no AI'):a?.example?'Sample AI still':a?.by==='upload'?'Uploaded':a?.by==='api'?'API result'+(video&&a.resolution?' · '+resolutionName(a.resolution):''):video?'First frame':'';
 const isSampleAsset=samplePossible(k);
 return `<article id="asset-${k}" class="card asset-card ${ok?'approved':''}"><div class="line"><div class="row wraprow"><h3>${e(title)}</h3>
  <code>${e(k)}.${e(a?.ext||(video?'mp4':'png'))}</code>${shot?tag(shot.dur+'s'):''}</div>${ok?tag('Approved','green'):tag(ready?'In review':'Waiting')}</div>
  <div class="asset-grid"><div class="asset-preview">
   ${video&&src?`<video src="${e(src)}" controls playsinline preload="metadata"></video>`:thumbnail?button((video?'clip:':'zoom:')+k,`<img src="${e(thumbnail)}" alt="${e(title)}">${video?icon('play',27):icon('full',19)}`,'pic','View '+title):`<div class="blank">${icon(stage==='chars'?'user':stage==='locs'?'pin':'image',32)}<span>9:16</span></div>`}
   ${label?`<small>${e(label)}</small>`:''}</div>
   <div class="item-details">
   ${references.length?`<div class="ref-ordered">${references.map((ref,j)=>`<a href="${e(source(ref))}" download="${e(ref)}.png" title="Download ${e(ref)}"><img src="${e(source(ref))}" alt=""><span>${j+1} · ${e(ref)}.png</span>${icon('download',13)}</a>`).join('')}</div>`:''}
   ${area('prompts.'+k,video?'Clip prompt':stage==='frames'?'First-frame prompt':stage==='chars'?'Character prompt':'Location prompt',promptFor(k),video||references.length?6:5,'Write a prompt',locked)}
   <div class="buttons">${button('copy:'+k,icon('copy',15)+'Copy prompt','outline sm')}${!locked?button('reset:'+k,'Reset','quiet'):''}${src&&!a?.stub?`<a class="quiet" download="${e(k)}.${e(a?.ext||(video?'mp4':'png'))}" href="${e(src)}">${icon('download',15)} Save file</a>`:''}</div>
   ${!locked?`<div class="buttons">${button('upload:'+k,icon('export',16)+(video?'Upload clip from Flow':'Upload image'),'dark sm')}
   ${isLive()?paid('generate:'+k,video?'Generate '+resolutionName(P.setup.vidRes):'Generate here',costFor(k),'spark',false,'outline sm'):isSampleAsset?button('example:'+k,'Use sample still','outline sm'):button('stub:'+k,video?'Rehearse with still':'Draw layout','outline sm')}</div>`:''}
   ${err(k)}${a?.secs&&video&&Math.abs(a.secs-shot.dur)>.2?`<p class="notice">The file is ${a.secs.toFixed(1)}s. The preview follows the planned ${shot.dur}s. Joining keeps the original length.</p>`:''}
   </div></div>
   ${locked?'':`<div class="line footrow"><span>${ready?ok?'Accepted for this stage':'Review the result before approving.':video?'Choose a clip, or rehearse the timing.':'Choose an image to review.'}</span>
   ${button('good:'+k,icon(ok?'reset':'check',15)+(ok?'Undo approval':video?a?.stub?'Approve rehearsal':'Approve clip':'Approve image'),(ok?'outline':'primary')+' sm','',!ready)}</div>`}
 </article>`;
}
function joinCommand(){
 return 'Set-Location -LiteralPath ".\\projects\\'+P.id+'\\assets"\n'+P.plan.shots.map(s=>{
   const key=clipKey(s.n),ext=(P.assets[key]?.src||'').split('?')[0].split('.').pop()||'mp4';
   return `"file '${key}.${['mp4','mov','webm','m4v'].includes(ext)?ext:'mp4'}'"`;
 }).join(',\n')+' | Set-Content -Encoding ascii -LiteralPath clips.txt\nffmpeg -f concat -safe 0 -i clips.txt -c copy -n film.mp4';
}
function mediaView(stage){
 const [title,reason,approval]=({
   chars:['Character references','Keep the same face, hair and wardrobe across the film. Copy a prompt to Flow, then upload the full-body result.','Approve all characters'],
   locs:['Location references','Build each set without people. Keep time of day, light and layout consistent.','Approve all locations'],
   frames:['First frames','Attach the location first, then the characters in the numbered order. Save each approved image for the clip stage.','Approve all base images'],
   video:['Video clips','Use each approved first frame as the start of its clip. Native audio plays with uploaded clips. Subtitles remain editable overlays.','Approve film']
 })[stage];
 const keys=namesFor(stage),count=keys.filter(k=>P.good[k]).length,video=stage==='video',stubs=keys.filter(k=>P.assets[k]?.stub).length;
 const ready=keys.every(k=>source(k));
 return `<div class="layout"><div class="stack"><div class="card stack"><div class="line"><h2>${title}</h2>${tag(video?videoSpec().name:P.setup.imgSize+' · '+imageSpec().name)}</div>
   <p>${reason}</p>${!keys.length?'<p>No images required in this stage. Continue to the next step.</p>':''}
   ${video?videoResolution():''}
   ${video&&!P.ok.video?'<small>Applies to new clips. Existing files keep their resolution. Use matching sizes when joining clips.</small>':''}
   ${!isLive()&&video?'<p class="hint">Still rehearsals demonstrate the edit. Upload real clips to join a finished file.</p>':''}
  </div>
  ${keys.map((k,i)=>assetCard(k,stage,i)).join('')}
  ${video?`<section class="card stack"><div class="line"><h3>Final sequence</h3>${tag(keys.filter(k=>source(k)).length+' / '+keys.length+' video files')}</div>
  ${button('preview',icon('play',15)+'Play whole film','dark')}
  ${!ready?'<p>Missing clips play as stills with reference audio. Add real video files for a complete export.</p>':''}
  ${mode!=='demo'?`<details ${ready?'open':''}><summary>Join clips with FFmpeg</summary>
   <p>Run in PowerShell from the studio folder once all video files are present. Use clips with matching codecs and dimensions. The join retains native audio and leaves captions for editing.</p>
   <pre>${e(joinCommand())}</pre>${button('copy:join',icon('copy',15)+'Copy command','outline sm')}</details>`:'<p>Start the local server to save clips and get the join command.</p>'}</section>`:''}
  ${gate(stage,video&&stubs?'Approve rehearsal':approval)}</div>
  <aside class="stack"><div class="card stack jump"><div class="line"><h3>${stages[order.indexOf(stage)]}</h3><b>${count} / ${keys.length}</b></div>
    <progress value="${count}" max="${keys.length||1}"></progress>
    <div class="map">${keys.map((k,i)=>button('item:'+k,P.good[k]?icon('check',14):pad(i+1),'ib '+(P.good[k]?'yes':''),k)).join('')}</div>
    ${stubs?`<p class="notice">${stubs} ${video?'still rehearsal(s)':'layout placeholder(s)'} in this step.</p>`:''}
    ${video?button('preview',icon('play',14)+'Play whole film','outline'):''}
    ${P.ok[stage]?button('reopen:'+stage,icon('reset',14)+'Reopen stage','outline sm'):button('end',reviewed(stage)?'Continue to approval':'Review remaining items','quiet')}
   </div>${costPanel()}</aside></div>`;
}
function audioView(){
 const list=audioLines(),people=[...new Set(list.map(l=>l.who))],lock=P.ok.audio;
 const choices=isLive()?config.tts.voices:[['auto','Automatic local voice'],...Media.localVoices().map(v=>[v.id,v.name+' · '+v.lang])];
 return `<div class="layout"><div class="stack">
  <section class="card stack"><div class="line"><h2>Voices</h2>${tag(isLive()?'Live TTS · WAV':'Local playback')}</div>
  <p>${isLive()?'Select one voice per speaker and generate each line individually, or upload a WAV recording.':'Choose an installed voice or upload a WAV. If your device lacks a matching voice, the preview keeps the subtitles.'}</p>
  ${people.map(id=>`<div class="voice"><h4>${e(speaker(id))}</h4><div class="two">
  ${select('voices.'+id+'.voice','Voice',choices,P.voices[id].voice,lock)+input('voices.'+id+'.style','Speaking style',P.voices[id].style,'Warm, relaxed',lock)}</div></div>`).join('')||'<p>No spoken lines in this film.</p>'}
  ${!isLive()?'<small>Style notes guide generated speech. The local voice follows your device settings.</small>':''}</section>
  ${P.plan.shots.map(s=>`<article class="card stack"><div class="line"><h3>Shot ${pad(s.n)}</h3>${tag(s.dur+'s')}</div>
  <div class="audio-row"><img src="${e(source(frameKey(s.n)))}" alt="Shot ${s.n}"><div class="stack">
  ${s.lines.map((l,j)=>{
    const key=audioKey(s.n,j),a=P.assets[key];
    return `<div><h4>${e(speaker(l.who))} &nbsp; <code>${key}.wav</code></h4>
    <p class="quote">${e(l.text)}</p><div class="buttons">
    ${button('listen:'+key,icon('play',14)+(a?.src?'Play WAV':'Play line'),'outline sm')}
    ${!lock&&isLive()?paid('generate:'+key,a?.src?'Regenerate':'Generate WAV',costFor(key),'mic',false,'primary sm'):''}
    ${!lock?button('upload:'+key,icon('export',14)+'Upload WAV','quiet'):''}
    ${a?.src?`<a href="${e(source(key))}" download="${key}.wav" class="quiet">${icon('download',15)} WAV</a>`:''}</div>
    ${a?.needsReview?'<p class="notice">This recording predates an edit. Check or replace it.</p>':''}${err(key)}</div>`;
  }).join('')||'<p>No spoken lines.</p>'}
  <small>${icon('sound',14)} ${e(s.sfx)}</small>
  </div></div></article>`).join('')}
  ${gate('audio','Approve audio','Generate or upload each WAV first.')}</div>
  <aside class="stack"><section class="card stack"><h3>Listen before filming</h3><p>Play the first frames with camera moves, timed lines and captions.</p>
  ${button('preview',icon('play',15)+'Preview the whole film','dark')}<small>${list.filter(l=>source(l.key)).length} WAV files · ${list.length} lines</small></section>${costPanel()}</aside></div>`;
}
function render(){
 if(!P)return;
 if(!order.includes(P.view)||!allowed(P.view))P.view=order.filter(allowed).at(-1)||'idea';
 const stage=P.view;document.title=P.name+' · Viral Script Studio';header();
 const view=({idea:ideaView,script:scriptView,shots:planView,audio:audioView})[stage];
 home.innerHTML=head()+(view?view():mediaView(stage))+`<footer><span>${icon('lock',14)} ${mode==='demo'?'Demo · Uploads last only for this session':'Local project · Reference videos stay on this computer'}</span><div class="row">${button('exports',icon('download',15)+'Export project','quiet')+button('guide','Guide '+icon('arrow',15),'quiet')}</div></footer>`;
 const active=qs('.step.active'),track=qs('.track');
 if(active&&track)track.scrollLeft=active.getBoundingClientRect().left-track.getBoundingClientRect().left+(active.offsetWidth-track.clientWidth)/2;
 if(stage==='idea')centerThumb();
}
function centerThumb(){
 const el=qs('.thumb.current'),rail=qs('.strip');
 if(rail&&el)rail.scrollLeft=el.offsetLeft+el.offsetWidth/2-rail.offsetWidth/2;
}
function modal(title,content,style=''){
 pop.className=style;pop.innerHTML=`<div class="line pop-title"><h2 id="pop-title">${e(title)}</h2>${ib('close','x','Close')}</div><div class="pop-body stack">${content}</div>`;
 if(!pop.open)pop.showModal();pop.scrollTop=0;
}
function help(){
 modal('Studio guide',`<p>Use the sample or start a new project. You approve each step before the next one opens.</p>
  <ol class="guide">${['Choose a platform, language and tone. Write a short idea or use The Last Chai.','Edit every beat’s visual, speech and on-screen text. A reference file stays local. The script model gets only timing measurements and your notes. Pasted links stay here.','Choose the maximum length and models. Eight seconds per shot makes ten clips for an 80-second film.','Copy each character prompt into Flow and bring the image back. Approve each one, then approve the group.','Repeat for empty locations. Reference names follow your project from here on.','Start every shot with the location, then the cast in the order shown. A sample still is pre-made AI art. A drawn layout is an offline placeholder.','Choose one voice per person. Listen to the complete 9:16 storyboard before buying clips.','Start each clip from its approved frame. Preview the sequence, approve the film and copy the FFmpeg command for compatible clips.'].map((x,i)=>`<li><b>${stages[i]}</b><p>${x}</p></li>`).join('')}</ol>
  <p>Reopening a step clears its approval and later decisions. The local server keeps up to 30 project backups and stores replaced files in history folders.</p>
  ${button('mode','How generation works '+icon('arrow',16),'outline')}`);
}
function modeInfo(){
 modal('Generation modes',`<h3>${({manual:'Manual Flow',demo:'Demo mode',live:'Live API'})[mode]} is active</h3>
 <p><b>Demo</b> runs without a server. Scripts and shot lists are local templates. Blob uploads last for the session only. The bundled sample artwork was generated in advance.</p>
 <p><b>Manual Flow</b> saves projects to disk. Copy prompts to Flow, then bring back the results. No API key is needed. Your own Flow credits apply.</p>
 <p><b>Live API</b> uses the server key for text, images, speech and video. Each paid call requires a specific click. To enable it, set GEMINI_API_KEY in the local .env file and restart the server. Keep the key out of this page.</p>
 ${folder?'<small>Project folder</small><code>'+e(folder)+'</code>':''}
 ${button('cost','View price breakdown','outline')}`);
}
