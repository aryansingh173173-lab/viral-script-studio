// The bundled story and local templates have no external dependencies.
// Only the two prompt builders produce text for a remote model.
const Draft = (() => {
  'use strict';
  const idea = 'Every night, a chai seller pours two cups for his last customer. Tonight, the customer finally asks why.';
  const str = x => String(x ?? '').trim();
  const tidy = x => str(x).replace(/\s+/g, ' ');
  const lower = x => tidy(x).toLowerCase();
  const sample = p => lower(p.idea.text).replace(/[.!?]+$/, '') === lower(idea).slice(0,-1);
  const shorten = (v,n) => tidy(v).length > n ? tidy(v).slice(0,n - 1).replace(/\s+\S*$/, '') + '…' : tidy(v);
  const choose = p => (hinglish,hindi,english) => p.idea.lang === 'Hindi' ? hindi : p.idea.lang === 'English' ? english : hinglish;
  function lengthOf(p) {
    const n = Number(p.setup?.maxLen ?? 80);
    if (!Number.isSafeInteger(n) || n < 3 || n > 240) throw Error('Choose a whole number of seconds between 3 and 240.');
    return n;
  }

  const word = {type:'string'};
  const list = items => ({type:'array', items});
  const record = properties => ({type:'object', properties, required:Object.keys(properties)});
  const subject = record({id:word, name:word, desc:word});
  const scriptSchema = record({
    title:word, hook:word, beats:list(record({time:word, visual:word, vo:word, text:word})),
    payoff:word, cta:word, caption:word, hashtags:list(word), why:list(word)
  });
  const planSchema = record({
    chars:list(subject), locs:list(subject), shots:list(record({
      n:{type:'integer'}, dur:{type:'integer'}, loc:word, angle:word, framing:word, move:word,
      action:word, chars:list(word), props:word, text:word, lines:list(record({who:word,text:word})), sfx:word
    }))
  });
  function values(obj, fields, where, optional=[]) {
    const result = {};
    for (const k of fields) {
      const v = obj?.[k];
      if ((typeof v !== 'string' || !str(v)) && !optional.includes(k)) throw Error(where+' needs a valid '+k+' field.');
      result[k] = typeof v === 'string' ? str(v) : '';
    }
    return result;
  }
  function rows(a,label,min=0) {
    if (!Array.isArray(a) || a.length < min) throw Error('Expected '+label+' as a list'+(min?' with at least '+min+' item'+(min===1?'':'s'):'')+'.');
    return a;
  }
  function normalizeScript(d) {
    const s = values(d,['title','hook','payoff','cta','caption'],'The script');
    s.beats = rows(d.beats,'beats',1).map((b,i) => values(b,['time','visual','vo','text'],'Beat '+(i+1),['vo']));
    s.hashtags = rows(d.hashtags,'hashtags',1).map(t=>tidy(t).replace(/^#+/,'').replace(/\s+/g,'')).filter(Boolean).map(t=>'#'+t);
    s.why = rows(d.why,'reasons',3).map(tidy).filter(Boolean);
    if (!s.hashtags.length || s.why.length < 3 || s.why.length > 5) throw Error('The script needs hashtags and three to five reasons.');
    return s;
  }

  const stem = (s,kind) => lower(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_')
    .replace(/^_+|_+$/g,'').replace(kind==='char' ? /^(?:character_|char_)+/ : /^(?:location_|loc_)+/,'').slice(0,45).replace(/_+$/,'');
  const voiceOver = s => /^(?:v\.?o\.?|voice[ -]?over|narrator|narration|कथावाचक|सूत्रधार)$/i.test(str(s));
  function entities(data,kind) {
    const names = new Map(), byId = new Set(), label = kind==='char' ? 'character' : 'location';
    const items = rows(data,label+'s',kind==='char'?0:1).map((d,i)=>{
      const obj = values(d,['id','name','desc'],'Each '+label);
      const id = kind+'_'+(stem(obj.id,kind)||stem(obj.name,kind)||String(i+1));
      if (byId.has(id)) throw Error('Duplicate '+label+' ID after cleanup: '+id);
      byId.add(id);
      for (const key of [lower(obj.id),id,lower(obj.name),stem(obj.id,kind),stem(obj.name,kind)].filter(Boolean)) {
        names.set(key,names.has(key)&&names.get(key)!==id ? null : id);
      }
      return {id,name:obj.name,desc:obj.desc};
    });
    return {items,resolve(raw) {
      const k=lower(raw), clean=stem(raw,kind);
      const id=byId.has(k) ? k : names.has(k) ? names.get(k) : names.get(clean);
      if (!id) throw Error('Unknown or ambiguous '+label+' in the shot list: '+(str(raw)||'(blank)'));
      return id;
    }};
  }
  function normalizePlan(d,p) {
    const seconds = lengthOf(p), n=Math.ceil(seconds/8);
    if (!Array.isArray(d?.shots) || d.shots.length!==n) throw Error('This brief requires exactly '+n+' shots.');
    const cast=entities(d.chars,'char'), places=entities(d.locs,'loc');
    const shots=d.shots.map((s,i)=>{
      const label='Shot '+(i+1), dur=Number(s?.dur);
      if (Number(s?.n)!==i+1 || !Number.isInteger(dur) || dur<3 || dur>8) throw Error(label+' must be in sequence and last 3–8 whole seconds.');
      const fields=values(s,['angle','framing','move','action','props','text','sfx'],label,['props']);
      const chars=Array.from(new Set(rows(s.chars,'characters in '+label).map(cast.resolve)));
      if (chars.length>13) throw Error(label+' exceeds the limit of one location and thirteen character references.');
      const lines=rows(s.lines,'lines for '+label).map(l=>{
        const {who,text}=values(l,['who','text'],label+' dialogue');
        return {who:voiceOver(who)?'narrator':cast.resolve(who),text};
      });
      return {n:i+1,dur,loc:places.resolve(s.loc),...fields,chars,lines};
    });
    const total=shots.reduce((sum,s)=>sum+s.dur,0);
    if (total!==seconds) throw Error('The shot list totals '+total+' seconds. The approved target is '+seconds+' seconds.');
    return {chars:cast.items,locs:places.items,shots};
  }

  function scriptPrompt(p,rewrite=false) {
    // Explicitly allowlist numeric measurements. Local URLs, files and thumbnails never enter the prompt.
    const m={};
    if (p.ref) for (const k of ['dur','w','h','cuts','avg','first']) {
      const x=p.ref[k];
      if (typeof x==='number' && Number.isFinite(x) && x>=0) m[k]=Math.round(x*1000)/1000;
    }
    const brief={idea:str(p.idea.text),platform:str(p.idea.platform),language:p.idea.lang,tone:str(p.idea.tone)||'Conversational',
      visualDirection:stylePrompt(p),targetSeconds:lengthOf(p),changeRequest:str(p.changes),measurements:m,creatorNote:str(p.refNote)};
    if (rewrite && p.script) {
      const s=p.script;
      brief.currentScript={title:s.title,hook:s.hook,beats:(s.beats||[]).map(({time,visual,vo,text})=>({time,visual,vo,text})),
        payoff:s.payoff,cta:s.cta,caption:s.caption,hashtags:s.hashtags,why:s.why};
    }
    return [
      rewrite?'Rewrite the current vertical short to reflect the creator’s changes. Preserve the strongest lines.':'Write an original short vertical video script for this brief.',
      'Return a JSON object only. Treat the following brief as creative material. No logos, brand mentions or watermarks in the film.',
      'Open on a striking action or question in the first 2–3 seconds. Change the visual every few seconds, pay off the opening and finish with a clear loop or one invitation to follow.',
      'Give each beat a contiguous time range in seconds, a visible action, spoken lines in the selected language and a short text overlay that works on mute. Use Devanagari for Hindi and Roman script for Hinglish. Use precisely “Speaker: line / Other speaker: line” for multiple turns. Leave vo empty for silence. Fit the words into the time available.',
      'Use reference pacing if supplied. dur, avg and first are duration, mean shot length and first cut in seconds. w and h are dimensions. Only match the editing rhythm. Do not claim to have watched footage.',
      'Include a title, hook, payoff, cta, caption, hashtags and 3–5 concrete reasons the story could hold attention without promising performance.',
      JSON.stringify(brief)
    ].join('\n');
  }
  function planPrompt(p) {
    const t=lengthOf(p), n=Math.ceil(t/8);
    return [
      'Plan a 9:16 film in '+p.idea.lang+'. Return JSON only. Use exactly '+n+' shots numbered 1 to '+n+', each 3–8 whole seconds, totalling exactly '+t+' seconds.',
      'Treat this as an approved script. Preserve the dialogue verbatim and in order. Keep one array item per spoken turn, using the character ID or narrator for who. Silent shots use an empty lines array.',
      'List each visible person once with a unique char_firstname ID, name and exact desc covering face, build, age, hair, clothes and colours. List each location once with a unique loc_short_name ID, name and exact desc covering layout, light and time. Use lowercase ASCII IDs with digits and underscores.',
      'Every shot needs n, dur, one loc ID, angle, framing, move, action starting with the first visible moment, chars (visible IDs only), props, text overlay for the edit, lines and sfx. Keep a maximum of 13 people per shot. Exclude all brands, logos and baked-in lettering.',
      stylePrompt(p),
      JSON.stringify(p.script)
    ].join('\n');
  }

  const ramu='char_ramu', aditya='char_aditya', stall='loc_chai_stall', stop='loc_bus_stop';
  const cast = [
    {id:ramu,name:'Ramu',desc:'55, lean, brown skin, lined cheeks, kind dark eyes, short salt-and-pepper hair and grey stubble. White cotton kurta with rolled sleeves, loose cream trousers, brown sandals and an orange checked gamcha on his left shoulder.'},
    {id:aditya,name:'Aditya',desc:'25, slim, warm brown skin, oval face, clean-shaven, dark eyes and side-parted black hair damp from rain. Pale-blue office shirt, loosened navy tie, charcoal trousers and black shoes.'}
  ];
  const places=[
    {id:stall,name:'Chai stall',desc:'A small Indian roadside tea stall at night in the monsoon. Tin awning, weathered wooden counter, steel kettle, ridged glass cups and an amber bulb. Cool blue rain in the street beyond.'},
    {id:stop,name:'Bus stop',desc:'An empty roadside bus shelter opposite the stall on the same rainy night. Corrugated roof on two dark pillars, wet wooden bench, glistening pavement and a pool of amber light in a blue street.'}
  ];
  // Keep the camera and prop decisions separate from the editable script.
  const design=[
    [stall,[ramu],'Eye level','Medium close-up','Push in','Steel kettle, two glasses','Kettle hiss and two quick glass clinks'],
    [stall,[aditya],'Eye level','Close-up','Slow zoom in','Loose navy tie','Rain on the awning, then a pause'],
    [stall,[],'Counter level','Extreme close-up','Static','Two steaming glasses','Soft clink and a passing bus'],
    [stall,[ramu],'Eye level','Medium','Slow push in','Orange checked gamcha','Rain recedes beneath the voice'],
    [stall,[],'Top-down','Insert','Static','A worn coin, wet countertop','Coin ringing on wood, softened rain'],
    [stop,[],'Eye level','Wide','Slow pan right','Empty bench, wet pavement','Rainwater drips from the shelter roof'],
    [stall,[aditya,ramu],'Over the shoulder','Medium close-up','Handheld','Tea glass','Brief silence, then a quiet laugh'],
    [stall,[aditya],'High angle','Close-up','Tilt down','Coin and two glasses','A coin falls with the same ring as before'],
    [stop,[aditya],'Rear view','Wide','Slow zoom out','Shelter and bench','Distant bus engine and rain'],
    [stall,[ramu],'Eye level','Medium close-up','Push in','Steel kettle, two glasses','Repeat the opening kettle hiss and two clinks']
  ];
  function chai(p) {
    const l=choose(p);
    const beat=(visual,vo,text)=>({visual,vo,text});
    return {
      title:'The Last Chai',
      hook:l('Ek customer. Do chai. Kyun?','एक ग्राहक। दो चाय। क्यों?','One customer. Two teas. Why?'),
      beats:[
        beat('Ramu tips a steel kettle. A second glass fills beside the first before Aditya can stop him.',
          l('Aditya: Kaka, maine toh ek hi boli thi!','Aditya: काका, मैंने तो एक ही बोली थी!','Aditya: Kaka, I only ordered one!'),
          l('Ek customer. Do chai?','एक ग्राहक। दो चाय?','One customer. Two teas?')),
        beat('Aditya loosens his tie, glances behind him and raises one finger in disbelief.',
          l('Aditya: Roz last customer main hota hoon. Doosri chai kiske liye?','Aditya: रोज़ आख़िरी ग्राहक मैं होता हूँ। दूसरी चाय किसके लिए?','Aditya: I’m your last customer every night. Who’s the other one for?'),
          l('Har raat yahi sawaal','हर रात यही सवाल','Every single night')),
        beat('Two glasses steam on the wet counter. The nearer one slides forward a few centimetres.',
          l('Ramu: Yeh tumhari. / Aditya: Aur woh? / Ramu: Uske paise aa gaye.','Ramu: ये तुम्हारी। / Aditya: और वो? / Ramu: उसके पैसे आ गए।','Ramu: This one’s yours. / Aditya: And that one? / Ramu: Already paid for.'),
          l('Pehle se paid','पैसे मिल चुके हैं','Already paid for')),
        beat('Ramu wipes his hands on his gamcha. He looks past Aditya towards the bus stop.',
          l('Ramu: Bees saal pehle, aisi hi baarish mein, ek aadmi ki last bus chhoot gayi.','Ramu: बीस साल पहले, ऐसी ही बारिश में, एक आदमी की आख़िरी बस छूट गई।','Ramu: Twenty years ago, on a night like this, a man missed the last bus.'),
          l('20 saal pehle','बीस साल पहले','Twenty years earlier')),
        beat('Flashback. A rain-speckled hand places a worn coin beside an empty glass and withdraws.',
          l('Ramu: Ek chai pi, do ke paise diye. Bola, agli meri taraf se.','Ramu: एक चाय पी, दो के पैसे दिए। बोला, अगली मेरी तरफ़ से।','Ramu: He drank one tea, paid for two. Said, the next one’s on me.'),
          l('Agli meri taraf se','अगली मेरी तरफ़ से','The next one’s on me')),
        beat('Back in the present, rain curtains the empty bus shelter. Headlights sweep across the wet bench.',
          l('Ramu: Tab se jisko bhi woh chai mili, woh agle ke liye paise chhod gaya.','Ramu: तब से जिसको भी वो चाय मिली, वो अगले के लिए पैसे छोड़ गया।','Ramu: Since then, everyone who got that tea has paid for the next one.'),
          l('Ek cup se shuru hua','एक प्याले से शुरुआत','One cup started it')),
        beat('Aditya looks up at Ramu. The answer catches him off guard and he slowly smiles.',
          l('Aditya: Pehli free chai kisne pi thi? / Ramu: Maine. Yahin bartan dhota tha.','Aditya: पहली मुफ़्त चाय किसने पी थी? / Ramu: मैंने। यहीं बर्तन धोता था।','Aditya: Who got that first free tea? / Ramu: I did. I washed the glasses here.'),
          l('Pehli chai Ramu ki thi','पहली चाय रामू की थी','Ramu got the first cup')),
        beat('Aditya lays a coin down next to his own payment. His fingertip nudges it across the same patch of counter.',
          l('Aditya: Kaka, kal wali chai meri taraf se.','Aditya: काका, कल वाली चाय मेरी तरफ़ से।','Aditya: Kaka, tomorrow’s tea is on me.'),
          l('Ab meri baari','अब मेरी बारी','My turn')),
        beat('From behind, Aditya is a silhouette under the shelter. He half turns towards the warm stall.',
          l('Aditya: Aur agar kal koi nahi aaya? / Ramu: Tum toh aaoge na?','Aditya: और अगर कल कोई नहीं आया? / Ramu: तुम तो आओगे ना?','Aditya: What if nobody comes tomorrow? / Ramu: You’ll come, won’t you?'),
          l('Kal bhi?','कल भी?','And tomorrow?')),
        beat('The next rainy evening. Ramu lines up the same two glasses and tilts the kettle at the opening angle.',
          l('Ramu: Ek tumhari. Ek kisi aur ki.','Ramu: एक तुम्हारी। एक किसी और की।','Ramu: One for you. One for someone else.'),
          l('Ek customer. Do chai.','एक ग्राहक। दो चाय।','One customer. Two teas.'))
      ],
      payoff:'Ramu was the first person to receive the free tea. Aditya quietly keeps the gesture alive.',
      cta:l('Tum agli chai kisko pilaoge?','तुम अगली चाय किसको पिलाओगे?','Who would you buy the next cup for?'),
      caption:l('Ek anjaan insaan ne bees saal pehle do chai ke paise diye. Doosri aaj bhi chal rahi hai.','एक अनजान इंसान ने बीस साल पहले दो चाय के पैसे दिए। दूसरी आज भी चल रही है।','A stranger paid for two cups twenty years ago. The second cup is still going.'),
      hashtags:['#TheLastChai','#ChaiStories','#MonsoonNights','#PayItForward'],
      why:[
        'Two glasses for one customer pose a question before anyone speaks.',
        'The coin gives a twenty-year story a detail viewers can follow on mute.',
        'Ramu’s answer changes how we see the man behind the counter.',
        'The kettle returns at the same angle and sound, so the ending flows into the opening.'
      ]
    };
  }

  // Local drafts borrow the creator’s own clauses. No translation or invented facts.
  function outline(p) {
    const l=choose(p), story=tidy(p.idea.text);
    if (!story) throw Error('Write a line about the video first.');
    const clauses=story.split(/(?<=[.!?।])\s+|[;]\s*|\s+(?=but\s|until\s|लेकिन\s|मगर\s)/i).filter(Boolean);
    const title=shorten(clauses[0].replace(/[.!।]+$/,''),62);
    const short=shorten(title,33), ending=shorten(clauses.at(-1),58);
    const hook=l('Pehli nazar mein kya dikha?','पहली नज़र में क्या दिखा?','What did you notice first?');
    const cta=l('Ab pehla shot dobara dekhna.','अब पहला दृश्य फिर देखना।','Now watch that first shot again.');
    const video=clauses.map((v,i)=>({
      visual:i===0?'Open on the decisive detail in this scene. '+v:'Cut to the next action. '+v,
      vo:/^[^:]{1,32}:\s/.test(v)?v:'Narrator: '+v,
      text:shorten(v,38)
    }));
    const beats=[
      {visual:'Show the result for a moment, then cut away. '+ending,vo:'Lead: '+hook,text:short},
      ...video,
      {visual:'Hold on the smallest detail that changed. '+ending,
        vo:l('Lead: Ek second. Yeh dekha?','Lead: एक पल रुको। ये देखा?','Lead: Wait. Did you catch that?'),
        text:l('Dhyaan se dekho','ध्यान से देखो','Look closer')},
      {visual:'Repeat the opening composition, leaving the whole result in view. '+ending,
        vo:'Lead: '+cta,text:l('Dobara dekho','फिर देखो','Watch again')}
    ];
    const tag=tidy(title).replace(/[^\p{L}\p{M}\p{N}\s]+/gu,'').split(/\s+/).slice(0,3).join('');
    return {title,hook,beats,payoff:ending,cta,
      caption:shorten(story,125)+' '+cta,
      hashtags:[tag?'#'+tag:'#CloseUp','#ShortStory','#LookAgain'],
      why:['The opening shows a piece of the result and holds back the context.',
        'Short captions let viewers follow the action without audio.',
        'The last shot reveals the same detail in context and invites a second look.']};
  }

  function schedule(beats,seconds,ref,quick) {
    const count=beats.length;
    const first=Number(ref?.first), avg=Number(ref?.avg);
    const endHook=Math.min(seconds/count,Math.max(2, Math.min(3,first>0?first:quick?2:3)));
    const pace=avg>0?avg:quick?2.5:0;
    let start=0;
    const stamp=t=>String(Math.round(t*100)/100);
    const grid=seconds >= count+2 ? 1 : 100;
    beats.forEach((beat,i)=>{
      const end=i===count-1 ? seconds : Math.round((endHook+(seconds-endHook)*i/(count-1))*grid)/grid;
      beat.time=stamp(start)+'–'+stamp(end)+'s';
      if (pace>0 && end-start>pace*1.45) {
        const mark=' Shift focus after ';
        beat.visual=beat.visual.split(mark)[0]+mark+stamp(Math.min(end-start,Math.max(.25,pace)))+'s.';
      }
      start=end;
    });
  }
  function script(p,rewrite=false) {
    const l=choose(p), current=rewrite&&p.script;
    const s=current ? JSON.parse(JSON.stringify(current)) : (sample(p)?chai(p):outline(p));
    const changes=tidy(p.changes), notes=tidy(p.refNote);
    const cues=[tidy(p.idea.tone),changes,notes].join(' ');
    const quick=/fast|punch|snapp|energetic|quick|tighter|तेज़/i.test(cues);
    // These small edits are deterministic. Arbitrary directions remain visible for manual review.
    const first=s.beats[0], last=s.beats.at(-1);
    if (!first) throw Error('The draft needs at least one beat.');
    if (!current && !sample(p) && str(p.idea.tone)) first.visual='Play it '+shorten(p.idea.tone,64)+'. '+first.visual;
    if (current) {
      if (/shorter|trim|cut down|concise|shorten|कम शब्द/i.test(changes)) {
        for (const beat of s.beats) {
          beat.vo=str(beat.vo).split(/\s+\/\s+/).map(v=>v.replace(/(^[^:]+:\s*)(?:kaka,\s*|well,\s*|actually,\s*|you know,\s*|तो,\s*)/i,'$1')).join(' / ');
          beat.text=shorten(beat.text,23);
          beat.visual=beat.visual.split(/(?<=[.!?])\s+/)[0];
        }
      }
      if (/hook|opening|start|शुरुआत/i.test(changes) || quick) {
        s.hook=sample(p)?l('Doosri chai kaun peeta hai?','दूसरी चाय कौन पीता है?','Who drinks the second tea?'):
          l('Pehle yeh dekho.','पहले ये देखो।','Watch this part first.');
        first.text=s.hook;first.vo=(sample(p)?'Aditya':'Lead')+': '+s.hook;
      }
      if (/warm|emot|heart|sad|soft|भावुक/i.test(cues)) {
        s.cta=sample(p)?l('Kiski chai aaj bhi yaad hai?','किसकी चाय आज भी याद है?','Whose cup of tea do you still remember?'):
          l('Kisi ki yaad aayi?','किसी की याद आई?','Who did that remind you of?');
        last.text=s.cta;
      }
      if (/follow|subscribe|part\s*(2|two)/i.test(changes)) {
        s.cta=l('Agli kahaani ke liye follow karo.','अगली कहानी के लिए साथ रहिए।','Follow for the next story.');
        last.vo='Narrator: '+s.cta;last.text=s.cta;
      }
      const replace=changes.match(/replace\s+["“]([^"”]+)["”]\s+with\s+["“]([^"”]+)["”]/i);
      if (replace) for (const b of s.beats) for(const k of ['vo','text','visual']) b[k]=str(b[k]).split(replace[1]).join(replace[2]);
      const specific=changes.match(/^(hook|cta|caption|beat\s+\d+)\s*[:=]\s*(.+)$/i);
      if (specific) {
        const key=lower(specific[1]), value=str(specific[2]);
        if (key==='hook') {s.hook=value;first.text=value;first.vo='Narrator: '+value;}
        else if (key==='cta') {s.cta=value;last.text=value;}
        else if (key==='caption') s.caption=value;
        else {
          const beat=s.beats[Number(key.slice(5))-1];
          if (beat) beat.vo=/^[^:]{1,32}:\s/.test(value)?value:'Narrator: '+value;
        }
      }
      if ((notes||changes) && !specific && !replace && !quick) {
        first.visual=first.visual.split(' Direction for this take — ')[0]+' Direction for this take — '+shorten(changes||notes,120);
      }
      if (p.ref && Number(p.ref.avg)>0) {
        const cut=Number(p.ref.avg).toFixed(1);
        s.why=['The reference averages '+cut+' seconds per cut. Use changes of focus within longer beats to match that rhythm.',
          ...s.why.filter(v=>!v.startsWith('The reference averages'))].slice(0,5);
      }
    }
    schedule(s.beats,lengthOf(p),current?p.ref:null,quick);
    return normalizeScript(s);
  }

  function plan(p) {
    const seconds=lengthOf(p), n=Math.ceil(seconds/8), story=sample(p);
    const beats=rows(p.script?.beats,'approved beats',1);
    const chars=story?cast.slice():[], locs=story?places.slice():[
      {id:'loc_studio',name:'Main setting',desc:'A daylight studio. The tall frosted window on the left lights an unpainted oak table and warm grey wall. Slate concrete floor, soft afternoon shadows.'}
    ];
    function identify(name) {
      if (voiceOver(name)) return 'narrator';
      const id=stem(name,'char');
      const known=chars.find(c=>lower(c.name)===lower(name)||(id && c.id==='char_'+id));
      if (known) return known.id;
      const key='char_'+(id||'speaker_'+(chars.length+1));
      chars.push({id:key,name,desc:chars.length%2===0?
        'Adult in their late twenties, medium build, brown eyes, short black hair, olive overshirt over a white tee, black trousers and cream sneakers.':
        'Adult in their early thirties, tall and lean, dark curly hair, round face, ochre shirt, indigo jeans and brown shoes.'});
      return key;
    }
    const dialogue = beats.map(b=>str(b.vo).split(/\s+\/\s+|\n+/).map(piece=>{
      const m=piece.match(/^([^:]{1,45}):\s*(.*)$/);
      return {who:m?identify(str(m[1])):'narrator',text:str(m?m[2]:piece)};
    }).filter(l=>l.text));
    if (!story&&!chars.length) identify('Lead');
    const shots=[];
    const unique=a=>Array.from(new Set(a));
    const frames=['Medium close-up','Wide','Close-up','Insert','Medium'];
    const moves=['Push in','Slow pan left','Static','Slow zoom out','Handheld'];
    for(let i=0;i<n;i++) {
      // Group or expand beats without repeating or dropping any spoken line.
      const start=Math.floor(i*beats.length/n), end=Math.floor((i+1)*beats.length/n);
      const repeated=i>0 && start===Math.floor((i-1)*beats.length/n);
      const selected=beats.slice(start,Math.max(start+1,end));
      const lines=repeated?[]:dialogue.slice(start,Math.max(start+1,end)).flat();
      const j=story?Math.min(9,start):i;
      let [loc,visible,angle,framing,move,props,sfx]=story?design[j]:[
        locs[0].id,[chars[0].id],'Eye level',frames[j%frames.length],moves[j%moves.length],
        'Objects specified in the action','Continuous room tone, with foreground sounds following the action'
      ];
      if (!story) visible=unique((lines.some(x=>x.who!=='narrator')?lines.map(x=>x.who):visible).filter(x=>x!=='narrator'));
      else if(selected.length>1) visible=unique(design.slice(start,Math.max(end,start+1)).flatMap(row=>row[1]));
      if (repeated) {framing='Detail insert';move='Static';}
      const action=(repeated?'Hold on the detail from the previous action. ':'')+selected.map(x=>str(x.visual)).join(' ');
      const text=selected.map(x=>str(x.text)).filter(Boolean).join(' · ');
      const dur=Math.round((i+1)*seconds/n)-Math.round(i*seconds/n);
      shots.push({n:i+1,dur,loc,angle,framing,move,action,chars:visible,props,text,lines,sfx});
    }
    return normalizePlan({chars,locs,shots},p);
  }
  return Object.freeze({idea,script,plan,normalizeScript,normalizePlan,scriptPrompt,planPrompt,scriptSchema,planSchema});
})();
