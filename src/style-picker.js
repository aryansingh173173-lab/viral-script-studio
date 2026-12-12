
// Style artwork is for choosing a direction only. Prompts carry text, never poster pixels.
const looks=[...families,...recipes],defaultLook=families[0];
const findLook=id=>looks.find(x=>x.id===id)||defaultLook;
const lookOf=p=>findLook(p.idea.style);
const lookTitle=p=>p.idea.style==='custom'?'Custom direction':lookOf(p).name;
function artDirection(p){
 const look=lookOf(p),notes=p.idea.styleNotes?.trim();
 const brief=p.idea.style==='custom'&&notes?notes:look.essence+(notes?' '+notes:'');
 return (lookTitle(p)==='Vox Explainer'?'Paper documentary':lookTitle(p))+'. '+brief;
}
function stylePrompt(p){
 return 'Visual style for all beats, shot designs and transitions: '+artDirection(p)+' Apply the materials, palette and movement to this story only. Ignore example subjects. Reserve lettering for separate overlays in the edit. No brands, watermarks or embedded text.';
}
const examples=[null,7,8,5,29,17,14,19];
const motifs={
 'vox-explainer':['#eedab7','#362f27','#ef713d','<path fill="$" d="M65 25l152 -10 12 112 -152 11z"/><path d="M91 75l40 -20 11 10 46 -22M99 103l84 -9" stroke="@" stroke-width="9" fill="none"/>'],
 'line-boil':['#f4dab4','#182a26','#e46644','<circle cx="149" cy="81" r="55" fill="@"/><path d="M80 91Q80 21 155 25T208 108Q181 154 116 132T80 91M77 94Q87 11 150 28T209 104Q175 158 112 130T77 94M125 63v14m34-13v14m-34 16q18 23 38-3" stroke="$" fill="none" stroke-width="4"/>'],
 'liquid-motion':['#17334c','#6dd9f7','#ddf4fe','<path d="M0 110Q53 125 83 71T137 62Q166 114 191 82T288 43V162H0Z" fill="$"/><circle cx="206" cy="38" r="16" fill="$"/><path d="M82 95q32-64 49-20" stroke="@" stroke-width="7" fill="none"/>'],
 'shape-morph':['#eceae3','#1f398f','#f58939','<circle cx="64" cy="81" r="33" fill="$"/><rect x="111" y="49" width="64" height="64" rx="16" fill="@"/><path d="M192 113h75l-37-66z" fill="$"/>'],
 'sticker-explainer':['#ffc54a','#176590','#e14a2a','<g stroke="white" stroke-width="7"><path d="M35 60l98-36 28 88-101 21z" fill="$"/><path d="M194 26l12 38 44 7-34 27 6 39-36-22-39 11 14-38-26-32 42-1z" fill="@"/></g>'],
 'variety-captions':['#453d87','#fff29e','#ff5679','<path d="M20 100l45-27-14-39 62 17 33-36 22 33 66-23-13 43 45 31-65 10 3 29-65-19-65 19 7-24Z" fill="@"/><text x="142" y="101" text-anchor="middle" fill="$" font-size="70" font-weight="900">!?!</text>'],
 'visual-proof':['#18232b','#95c6fd','#ffb350','<path d="M80 115h117l-117-70z" stroke="$" fill="none" stroke-width="5"/><path fill="@" d="M80 115H49V84h31z"/><circle cx="197" cy="115" r="7" fill="@"/>'],
 custom:['#fff4df','#203533','#ed6b34','<circle cx="119" cy="81" r="49" fill="$"/><path fill="@" d="M122 127l58-92 55 92z"/>']
};
function swatch(id){
 if(motifs[id]){
  const [bg,ink,accent,shapes]=motifs[id];
  return `<svg class="sw" aria-hidden="true" viewBox="0 0 288 162"><rect width="288" height="162" fill="${bg}"/>${shapes.replaceAll('$',ink).replaceAll('@',accent)}</svg>`;
 }
 const look=findLook(id),n=look.thumb??examples[families.indexOf(look)];
 return n==null?`<img class="sw" alt="" src="${ART.cover}">`:`<span aria-hidden="true" class="sw poster" style="background-position:${n%6*20}% ${Math.floor(n/6)*12.5}%"></span>`;
}
function lookButton(locked,detail=false){
 const id=P.idea.style||defaultLook.id;
 return `<div class="look-field">${button('looks',swatch(id)+'<span><small>Video style</small><b>'+e(lookTitle(P))+'</b></span>'+(locked?'':'<span class="look-browse">Browse '+icon('grid',15)+'</span>'),'choose-look','Video style · '+lookTitle(P),locked)}
 ${detail?'<p>'+e(artDirection(P))+'</p>':''}</div>`;
}
let selection;
function openLooks(){
 if(P.ok.script)return;
 selection=P.idea.style||defaultLook.id;
 modal('Choose a video style',`<div class="look-top"><input id="look-search" type="search" aria-label="Search video styles" placeholder="Search 58 styles and 8 families">
 <select id="look-filter" aria-label="Style family"><option value="">All families</option>${options(families.map(x=>[x.id,x.name]))}</select></div>
 <div class="look-layout"><section id="look-focus"></section>
 <section id="look-scroll"><div id="look-options"></div><small>Style references from <a href="https://github.com/sarpstar/cinecode" target="_blank" rel="noreferrer">Cinecode</a> and LemoLab. Posters are for browsing only.</small></section></div>`,'wide style-dialog');
 drawChoices();focusLook(P.idea.styleNotes||'');
 qs('#look-filter').onchange=qs('#look-search').oninput=drawChoices;
 qs('#look-options').onclick=ev=>{
  const el=ev.target.closest('[data-look]');if(!el)return;
  selection=el.dataset.look;qa('[data-look]',pop).forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
  focusLook(qs('#style-notes').value);
 };
}
function drawChoices(){
 const q=qs('#look-search').value.trim().toLowerCase(),group=qs('#look-filter').value;
 const match=x=>(!group||x.base===group)&&[x.id,x.name,x.category,findLook(x.base).name,...(x.uses||[])].join(' ').toLowerCase().includes(q);
 const box=x=>`<button type="button" data-look="${x.id}" aria-pressed="${x.id===selection}">${swatch(x.id)}<span>${e(x.name)}</span></button>`;
 const list=recipes.filter(match),bases=families.filter(match);
 qs('#look-options').innerHTML=(list.length?'<h4>Styles · '+list.length+'</h4><div class="look-grid">'+list.map(box).join('')+'</div>':'')+
 (bases.length?'<h4>Base families</h4><div class="look-grid">'+bases.map(box).join('')+'</div>':'')+
 (!list.length&&!bases.length?'<p>No matching styles. Try another search or describe your own.</p>':'')+
 '<h4>Your own look</h4><div class="look-grid">'+box({id:'custom',name:'Custom direction'})+'</div>';
 qs('#look-scroll').scrollTop=0;
}
function focusLook(notes){
 const custom=selection==='custom',l=findLook(selection);
 qs('#look-focus').innerHTML=`<div class="look-detail">${swatch(selection)}<div><small>${custom?'Your own look':l.category||'Base family'}</small><h3>${custom?'Custom direction':e(l.name)}</h3></div></div>
 <p>${custom?'Describe the materials, colours, light and camera movement you want.':e(l.essence)}</p>
 <label>${custom?'Visual direction':'Style notes (optional)'}<textarea id="style-notes" rows="2" maxlength="800" placeholder="Warm amber light, slow camera moves…">${e(notes)}</textarea></label>
 <button type="button" class="primary" id="use-look">Use this style ${icon('check',15)}</button>
 ${P.script?'<small>Preserves your script edits. The new look guides planning and future generations.</small>':''}`;
 const notesEl=qs('#style-notes'),use=qs('#use-look');
 notesEl.oninput=()=>use.disabled=custom&&!notesEl.value.trim();notesEl.oninput();
 use.onclick=()=>{
   if(P.ok.script||use.disabled)return;
   if(P.idea.style!==selection||P.idea.styleNotes!==notesEl.value.trim()){
     P.idea.style=selection;P.idea.styleNotes=notesEl.value.trim();
     if(P.plan){P.plannedFor=null;resetApprovals('shots');}
     P.sampleDesign=!!P.script&&!isLive()&&isSample()&&selection===defaultLook.id&&!P.idea.styleNotes;
     change();
   }
   pop.close();render();flash('Video style saved · '+lookTitle(P));
 };
}
document.documentElement.style.setProperty('--look-atlas','url("'+ART.style_atlas+'")');
