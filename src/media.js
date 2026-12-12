/* Browser-only reference analysis, local speech and vertical review player. */
const Media = (() => {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const time = t => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60));
  const clamp = (t, lo, hi) => Math.min(hi, Math.max(lo, t));
  const speech = window.speechSynthesis;
  let narration = null, showing = null;

  // Always use local object URLs. Neither source pixels nor thumbnails reach a model.
  function mediaEvent(element, names, begin, delay = 12000) {
    return new Promise((resolve, reject) => {
      let timer;
      function clear() {
        clearTimeout(timer);
        names.forEach(name => element.removeEventListener(name, done));
        element.removeEventListener('error', error);
      }
      function done() { clear(); resolve(); }
      function error() {
        clear();
        reject(new Error('This browser could not decode the video. Try an H.264 MP4 or WebM file.'));
      }
      names.forEach(name => element.addEventListener(name, done));
      element.addEventListener('error', error);
      timer = setTimeout(error, delay);
      try { begin(); } catch { error(); }
    });
  }
  async function analyse(file, onProgress = () => {}) {
    if (!file || !file.size) throw new Error('Select a video that contains at least one frame.');
    const url = URL.createObjectURL(file), v = document.createElement('video');
    v.preload = 'auto';
    v.muted = v.playsInline = true;
    onProgress(0);
    try {
      await mediaEvent(v, ['loadeddata'], () => { v.src = url; });
      if (!Number.isFinite(v.duration)) {
        // Some WebM recordings do not store a duration. Scanning the last cluster reveals it.
        await mediaEvent(v, ['seeked'], () => { v.currentTime = 1e9; });
      }
      const dur = v.duration, w = v.videoWidth, h = v.videoHeight;
      if (!w || !h || !Number.isFinite(dur) || dur <= 0) throw new Error('Video duration or resolution is unavailable.');
      async function seek(seconds) {
        const target = clamp(seconds, 0, Math.max(0, dur - 0.001));
        if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - target) < 0.0001) return;
        await mediaEvent(v, ['seeked'], () => { v.currentTime = target; });
      }
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = clamp(Math.round(32 * h / w), 1, 512);
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      const step = Math.max(0.25, dur / 240), diffs = [];
      let prev;
      for (let i = 0; i < 240 && i * step < dur; i++) {
        await seek(i * step);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        if (prev) {
          let sum = 0;
          for (let j = 0; j < pixels.length; j += 4) {
            for (let k = j; k < j + 3; k++) sum += Math.abs(prev[k] - pixels[k]);
          }
          diffs.push({value: sum * 4 / (pixels.length * 3), when: i * step});
        }
        prev = pixels;
        onProgress(Math.floor(95 * i * step / dur));
      }
      const sorted = diffs.map(d => d.value).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : 0;
      const cuts = diffs.filter(d => d.value > Math.max(22, 3 * median));
      const thumbs = [];
      const scale = Math.min(240 / Math.max(w, h), 1);
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      for (const fraction of [0.05, 0.30, 0.55, 0.80]) {
        await seek(fraction * dur);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        thumbs.push(canvas.toDataURL('image/jpeg', 0.8));
        onProgress(96 + thumbs.length);
      }
      return {name: file.name, dur, w, h, cuts: cuts.length, avg: dur / (cuts.length + 1), first: cuts[0]?.when ?? null, thumbs};
    } finally {
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    }
  }
  async function imagePNG(file) {
    if (!file?.size || !/^image\/(?:png|jpeg|webp|avif)$/i.test(file.type)) {
      throw new Error('Choose a PNG, JPEG, WebP or AVIF image.');
    }
    let image;
    try {
      image = await createImageBitmap(file);
      if (!image.width || !image.height || image.width * image.height > 64000000) {
        throw new Error('Image exceeds the 64 megapixel limit.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('Cannot save this image.');
      return new File([png], file.name.replace(/\.[^.]+$/, '') + '.png', {type: 'image/png'});
    } catch (e) {
      throw new Error(e.name === 'InvalidStateError' ? 'This image could not be decoded. Choose a different file.' : e.message);
    } finally { image?.close(); }
  }

  function installed() {
    return (speech?.getVoices() || []).filter(v => v.localService && v.voiceURI).sort((a, b) => a.voiceURI.localeCompare(b.voiceURI));
  }
  function localVoices() {
    return installed().map(v => ({id: v.voiceURI, name: v.name, lang: v.lang}));
  }
  function voice(p, who) {
    const id = p.voices?.[who]?.voice;
    const options = installed();
    const exact = options.find(v => v.voiceURI === id);
    if (exact) return exact;
    const langs = p.idea?.lang === 'Hindi' ? [/^hi/i] :
      p.idea?.lang === 'Hinglish' ? [/^en[-_]IN/i, /^en/i, /^hi/i] : [/^en[-_]IN/i, /^en/i];
    for (const re of langs) {
      const matches = options.filter(v => re.test(v.lang));
      if (matches.length) {
        const ids = Object.keys(p.voices || {});
        return matches[Math.max(0, ids.indexOf(who)) % matches.length];
      }
    }
    return null;
  }
  function silence() {
    if (!narration) return;
    const previous = narration;
    narration = null;
    previous.finish(false);
    if (previous.audio) previous.audio.pause();
    if (previous.utterance) speech?.cancel();
  }
  function speak(p, shot, i, getSrc, skip = 0, slot = 0) {
    silence();
    const entry = shot?.lines?.[i];
    if (!entry?.text) return Promise.resolve(false);
    const src = getSrc('aud_' + pad(shot.n) + '_' + (i + 1));
    return new Promise(resolve => {
      const job = narration = {};
      let timer;
      function finish(result) {
        clearTimeout(timer);
        if (narration === job) narration = null;
        resolve(result);
      }
      job.finish = finish;
      function talk() {
        if (narration !== job) return;
        const chosen = voice(p, entry.who);
        if (!chosen || !window.SpeechSynthesisUtterance) return finish(false);
        const words = entry.text.trim().split(/\s+/);
        const offset = Math.floor((slot ? clamp(skip / slot, 0, 1) : 0) * words.length);
        const utterance = job.utterance = new SpeechSynthesisUtterance(words.slice(offset).join(' '));
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
        utterance.rate = slot ? clamp(words.length / (slot * 2.45), 0.96, 1.27) : 1;
        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);
        try { speech.speak(utterance); } catch { finish(false); }
      }
      if (!src) return talk();
      const audio = job.audio = new Audio(src);
      audio.onended = () => finish(true);
      const failed = () => {
        if (narration !== job || job.utterance) return;
        audio.pause();
        talk();
      };
      audio.onerror = failed;
      if (skip) audio.currentTime = skip;
      audio.play().catch(failed);
      timer = setTimeout(() => {
        if (narration === job && audio.readyState < 2) failed();
      }, 7500);
    });
  }
  function line(p, n, index, getSrc) {
    stop();
    return speak(p, p.plan?.shots?.find(s => s.n === n), index, getSrc);
  }
  function stop() {
    showing?.close(false);
    silence();
  }

  const glyph = {
    prev:'M6 5v14M18 5l-9 7 9 7z', next:'M18 5v14M6 5l9 7-9 7z',
    toggle:'M8 5v14M16 5v14', play:'M6 4v16l13-8z',
    mute:'M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
    unmute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
    stop:'M6 6l12 12M6 18 18 6',
    captions:'M3 5h18v14H3zM10 10q-4-3-4 2t4 2m8-4q-4-3-4 2t4 2'
  };
  const icon = k => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${k==='toggle'?3:1.8}" stroke-linecap="round" stroke-linejoin="round" fill="${['play','prev','next'].includes(k)?'currentColor':'none'}"><path d="${glyph[k]}"/></svg>`;
  const button = (name, label, withLabel = false) => `<button class="vp-control" type="button" data-vp="${name}" title="${label}" aria-label="${label}">${icon(name)}${withLabel?label:''}</button>`;

  // A shot clock shared by imagery, lines, captions and the seek bar.
  function preview(p, getSrc, opts = {}) {
    stop();
    const all = p.plan?.shots || [];
    if (!all.length) return false;
    const start = clamp(Number(opts.start) || 0, 0, all.length - 1);
    const shots = opts.single ? [all[start]] : all;
    const at = [0];
    shots.forEach(s => at.push(at.at(-1) + Number(s.dur)));
    const total = at.at(-1);
    if (!(total > 0) || !Number.isFinite(total)) return false;
    const dialog = document.createElement('dialog');
    dialog.className = 'vp-overlay';
    dialog.setAttribute('aria-label', 'Vertical film preview');
    dialog.innerHTML = `<div class="vp-top"><div><span class="vp-kicker"></span><h2></h2></div>${button('stop','Stop',true)}</div>
      <div class="vp-stage">
        <div class="vp-frame">
          <div class="vp-visual"></div>
          <div class="vp-title"></div>
          <div class="vp-sub"></div>
        </div>
      </div>
      <div class="vp-player">
        <div class="vp-details"><div class="vp-shot"></div><div class="vp-feedback" role="status"></div><div class="vp-clock"><span class="vp-now"></span> / ${time(total)}</div></div>
        <div class="vp-track"><input type="range" aria-label="Preview position" min="0" max="${total}" step="0.01">${at.slice(1,-1).map(t=>`<i style="left:${100*t/total}%"></i>`).join('')}</div>
        <div class="vp-controls">${button('mute','Mute')}${button('prev','Previous shot')}${button('toggle','Pause')}${button('next','Next shot')}${button('captions','Show subtitles')}</div></div>`;
    const get = q => dialog.querySelector(q);
    const control = name => get(`[data-vp="${name}"]`);
    const bar = get('input'), visual = get('.vp-visual'), sub = get('.vp-sub');
    const status = get('.vp-feedback'), now = get('.vp-now');
    get('h2').textContent = opts.title || p.script?.title || p.name || 'Film preview';
    get('.vp-kicker').textContent = opts.sample ? 'Sample preview' : opts.stillsOnly ? 'Storyboard preview' : 'Film preview';
    const limitMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const prevOverflow = document.documentElement.style.overflow;
    const previousFocus = document.activeElement;
    const owner = showing = {close};
    let i = -1, position = opts.single ? 0 : at[start], last = performance.now(), raf = 0;
    let running = true, dragging = false, muted = !!opts.silent, captions = true;
    let clip = null, move = null, lineIndex = -1, cues = [], fallback = false, voiceError = false;
    function close(completed = false) {
      if (showing !== owner) return;
      showing = null;
      cancelAnimationFrame(raf);
      release();
      dialog.close();
      dialog.remove();
      document.documentElement.style.overflow = prevOverflow;
      previousFocus?.focus({preventScroll:true});
      opts.onClose?.({completed});
    }
    function release() {
      silence();
      lineIndex = -1;
      if (clip) {
        const old = clip;
        clip = null;
        old.onerror = null;
        old.pause();
        old.removeAttribute('src');
        old.load();
      }
      move?.cancel();
      move = null;
    }
    function relabel(name, symbol, label) {
      const btn = control(name);
      btn.innerHTML = icon(symbol);
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }
    function controls() {
      relabel('toggle', running ? 'toggle' : 'play', running ? 'Pause' : 'Play');
      relabel('mute', muted ? 'unmute' : 'mute', muted ? 'Unmute' : 'Mute');
      control('captions').setAttribute('aria-pressed', captions);
      control('prev').disabled = i <= 0;
      control('next').disabled = i >= shots.length - 1;
      feedback();
    }
    function feedback() {
      const k = !running ? 'Paused' : fallback ? 'Clip unavailable · still preview' : muted ? 'Muted' :
        clip ? 'Clip audio' : voiceError ? 'No local voice · subtitles only' : '';
      status.textContent = k;
    }
    function startClip() {
      if (!clip || !running || dragging) return;
      const target = clip;
      target.muted = muted;
      target.currentTime = Math.max(0, position - at[i]);
      target.play().catch(e => {
        if (target !== clip || !running || dragging || e.name === 'AbortError') return;
        if (e.name === 'NotAllowedError') {
          pause();
          status.textContent = 'Press play to begin';
          return;
        }
        target.onerror?.();
      });
    }
    function still(shot) {
      const source = getSrc('shot_' + pad(shot.n));
      const image = document.createElement('img');
      function unavailable() {
        if (visual.contains(image)) visual.textContent = 'Frame ' + pad(shot.n) + ' unavailable';
      }
      visual.replaceChildren(image);
      if (!source) return unavailable();
      image.alt = shot.action || '';
      image.onerror = unavailable;
      image.src = source;
      if (limitMotion.matches || !image.animate) return;
      const motion = String(shot.move || '').toLowerCase();
      const frames = /handheld|wobble/.test(motion) ? ['scale(1.055)','scale(1.06) translate(-1%,1%)','scale(1.045) translate(1%,-.8%)','scale(1.05)'] :
        /pan|track/.test(motion) ? (/left/.test(motion) ? ['scale(1.14) translateX(-5%)','scale(1.14) translateX(5%)'] : ['scale(1.14) translateX(5%)','scale(1.14) translateX(-5%)']) :
        /out|pull|back/.test(motion) ? ['scale(1.17)','scale(1)'] :
        /zoom|push|dolly/.test(motion) ? ['scale(1)','scale(1.17)'] : null;
      if (frames) {
        move = image.animate(frames.map(transform => ({transform})), {duration: shot.dur * 1000, fill:'both', easing: 'ease-in-out'});
        move.pause();
      }
    }
    function load(n) {
      release();
      i = n;
      const shot = shots[i];
      voiceError = fallback = false;
      const src = !opts.stillsOnly && getSrc('vid_' + pad(shot.n));
      if (src) {
        const v = clip = document.createElement('video');
        v.playsInline = true;
        v.preload = 'auto';
        v.poster = getSrc('shot_' + pad(shot.n)) || '';
        v.onerror = () => {
          if (clip !== v) return;
          release();
          fallback = true;
          still(shot);
          feedback();
        };
        visual.replaceChildren(v);
        v.src = src;
        startClip();
      } else still(shot);
      get('.vp-title').textContent = shot.text || '';
      get('.vp-shot').textContent = 'Shot ' + pad(shot.n) + ' / ' + pad(all.length);
      const lines = shot.lines || [];
      const lengths = lines.map((item, index) => {
        const asset = p.assets?.['aud_' + pad(shot.n) + '_' + (index + 1)];
        return Number(asset?.secs) || Math.max(1, item.text.length / 14.8);
      });
      const sum = lengths.reduce((a, b) => a + b, 0);
      let tick = 0;
      cues = lengths.map((length, j) => {
        const cue = {start:tick, duration:shot.dur * length / sum, line:lines[j]};
        tick += cue.duration;
        return cue;
      });
      controls();
    }
    function draw() {
      if (showing !== owner) return;
      const target = at.findIndex(t => t > position);
      const n = target < 0 ? shots.length - 1 : target - 1;
      if (n !== i) load(n);
      const elapsed = position - at[i];
      if (move) move.currentTime = elapsed * 1000;
      const idx = cues.findIndex(c => elapsed < c.start + c.duration);
      if (idx !== lineIndex) {
        silence();
        lineIndex = idx;
        const cue = cues[idx];
        if (cue && !muted && running && !dragging && !clip && !opts.silent) {
          voiceError = false;
          feedback();
          const current = i;
          speak(p, shots[i], idx, getSrc, elapsed - cue.start, cue.duration).then(ok => {
            if (!ok && showing === owner && current === i && idx === lineIndex && running && !muted && !dragging) {
              voiceError = true;
              feedback();
            }
          });
        }
      }
      const caption = captions && cues[idx] ? cues[idx].line.text : '';
      if (sub.textContent !== caption) sub.textContent = caption;
      now.textContent = time(position);
      if (!dragging) bar.value = String(position);
      bar.style.setProperty('--vp-progress', (100 * position / total) + '%');
    }
    function tick(ts) {
      if (showing !== owner) return;
      if (running && !dragging) {
        position += Math.max(0, ts - last) / 1000;
        if (position >= total) return close(true);
        draw();
      }
      last = ts;
      raf = requestAnimationFrame(tick);
    }
    function pause() {
      running = !running;
      if (running) {
        last = performance.now();
        lineIndex = -1;
        startClip();
      } else {
        silence();
        clip?.pause();
      }
      controls();
      draw();
    }
    function seek(t) {
      const before = i;
      position = clamp(t, 0, total - .001);
      silence();
      lineIndex = -1;
      last = performance.now();
      draw();
      if (clip && i === before) {
        if (!running || dragging) clip.currentTime = position - at[i];
        else startClip();
      }
    }
    function command(name) {
      switch (name) {
        case 'stop': close(); break;
        case 'toggle': pause(); break;
        case 'prev': case 'next': {
          const next = i + (name === 'prev' ? -1 : 1);
          if (next >= 0 && next < shots.length) seek(at[next]);
          break;
        }
        case 'mute':
          muted = !muted;
          if (clip) clip.muted = muted;
          if (muted) silence();
          else lineIndex = -1;
          controls();
          draw();
          break;
        case 'captions':
          captions = !captions;
          controls();
          draw();
          break;
      }
    }
    dialog.addEventListener('click', event => {
      event.stopPropagation();
      const btn = event.target.closest('[data-vp]');
      if (btn) command(btn.dataset.vp);
      else if (event.target.closest('.vp-frame')) pause();
    });
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    dialog.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.target === bar) return;
      const action = {' ': 'toggle', ArrowLeft:'prev', ArrowRight:'next', m:'mute', c:'captions'}[e.key];
      if (action) { e.preventDefault(); command(action); }
    });
    bar.addEventListener('pointerdown', () => {
      dragging = true;
      silence();
      clip?.pause();
    });
    bar.addEventListener('input', () => seek(Number(bar.value)));
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      seek(Number(bar.value));
    }
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);
    bar.addEventListener('lostpointercapture', endDrag);
    document.body.append(dialog);
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    control('toggle').focus({preventScroll:true});
    draw();
    raf = requestAnimationFrame(tick);
    return true;
  }
  window.addEventListener('pagehide', stop);
  localVoices();
  return Object.freeze({analyse, preview, line, stop, localVoices, imagePNG});
})();
