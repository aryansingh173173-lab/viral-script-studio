// Run with node test-server.cjs. All projects are temporary and all provider calls are simulated.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { createStudio, listenStudio } = require('./server.js');

const secret = 'vss-test-only-key';
const id = 'test-film', api = '/api/projects/' + id;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
// Only container signatures and byte ranges are under test. No codec is required.
const movie = Buffer.from('000000186674797069736f6d0000020069736f6d69736f320000000c6d64617400000100', 'hex');
const wav = Buffer.concat([
  Buffer.from('52494646a40b000057415645666d74201000000001000100c05d000080bb00000200100064617461800b0000', 'hex'),
  Buffer.alloc(2944)
]);
const script = {
  title: 'The missing ticket', hook: 'Check your pocket.',
  beats: [{ time: '0–8s', visual: 'Asha unfolds a ticket.', vo: 'Asha: I found it.', text: 'Found it!' }],
  payoff: 'She can board.', cta: 'Look again.', caption: 'One last train.',
  hashtags: ['#train'], why: ['A clear question', 'A quick reveal', 'A loop']
};
const plan = {
  chars: [{ id: 'char_asha', name: 'Asha', desc: 'Black hair, tan jacket.' }],
  locs: [{ id: 'loc_train', name: 'Platform', desc: 'Empty platform at dawn.' }],
  shots: [{ n: 1, dur: 8, loc: 'loc_train', angle: 'Eye level', framing: 'Close-up',
    move: 'Push in', action: 'Asha unfolds a ticket.', chars: ['char_asha'], props: 'Ticket',
    text: 'Found it!', lines: [{ who: 'char_asha', text: 'I found it.' }], sfx: 'Train bell' }]
};

async function suite(temp) {
  const providerCalls = [];
  let textResult = script, rejectNext = false, useVideoFile = false;
  const polled=[];
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
  async function provider(url, opts) {
    const headers = new Headers(opts.headers);
    assert.equal(headers.get('x-goog-api-key'), secret);
    assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com');
    if (opts.method==='GET') {
      polled.push(String(url));
      if (url.endsWith('/files/demo-123')) return json({state:'ACTIVE'});
      assert.ok(url.endsWith('/files/demo-123:download?alt=media'));
      return new Response(movie);
    }
    assert.equal(headers.get('api-revision'),'2026-05-20');
    assert.match(String(url), /\/interactions$/);
    const body = JSON.parse(opts.body);
    providerCalls.push(body);
    if (rejectNext) {
      rejectNext = false;
      return json({ error: { message: 'Test provider declined this generation' } }, 400);
    }
    const type = body.response_format.type;
    if (type==='video' && useVideoFile) {
      return json({steps:[{type:'model_output',content:[{type:'video',uri:'https://generativelanguage.googleapis.com/v1beta/files/demo-123'}]}]});
    }
    const media = { image: [png, 'image/png'], audio: [wav, 'audio/wav'], video: [movie, 'video/mp4'] };
    const item = type === 'text' ? { type, text: JSON.stringify(textResult) }
      : { type, data: media[type][0].toString('base64'), mime_type: media[type][1] };
    return json({ steps: [{ type: 'model_output', content: [item] }] });
  }

  async function start(key, run) {
    const projects = path.join(temp, key ? 'live' : 'manual');
    fs.mkdirSync(projects);
    const server = createStudio({ projects, key, request: provider });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { address, port } = server.address();
    assert.equal(address, '127.0.0.1');
    const origin = 'http://127.0.0.1:' + port;
    function request(route, method = 'GET', data, extra = {}) {
      const headers = { Origin: origin, ...extra };
      const payload = Buffer.isBuffer(data) ? data : data === undefined ? null : Buffer.from(JSON.stringify(data));
      if (payload) {
        headers['Content-Length'] = payload.length;
        headers['Content-Type'] = Buffer.isBuffer(data) ? (extra['Content-Type'] || 'application/octet-stream') : 'application/json';
      }
      return new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: route, method, headers, agent: false }, res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () => {
            const bytes = Buffer.concat(chunks);
            const data = /application\/json/.test(res.headers['content-type']) ? JSON.parse(bytes.toString()) : null;
            resolve({ status: res.statusCode, headers: res.headers, data, bytes });
          });
        });
        req.on('error', reject);
        req.setTimeout(10000, () => req.destroy(new Error('Local test request timed out at ' + route)));
        req.end(payload);
      });
    }
    const ok = async (...args) => {
      const r = await request(...args);
      assert.ok(r.status >= 200 && r.status < 300, args[0] + ' returned ' + r.status + ' ' + JSON.stringify(r.data));
      assert.ok(!r.bytes.includes(secret), 'The response exposed the mock key');
      return r.data;
    };
    const blocked = async (...args) => {
      const before = providerCalls.length;
      const r = await request(...args);
      assert.ok(r.status >= 400, 'Expected refusal for ' + args[0] + ', got ' + r.status);
      assert.ok(!r.bytes.includes(secret));
      assert.equal(providerCalls.length, before, 'A blocked action reached the provider');
    };
    try { await run({ request, ok, blocked, dir: path.join(projects, id) }); }
    finally { await new Promise(resolve => server.close(resolve)); }
  }

  const p = {
    id, v: 1, name: 'Test', created: Date.now(), view: 'idea',
    idea: { text: 'Asha finds a lost ticket.', platform: 'Instagram Reels', lang: 'English', tone: 'Warm' },
    setup: { maxLen: 8, shotMax: 8, aspect: '9:16' }, prompts: {}, assets: {}, ok: {}, good: {},
    voices: { char_asha: { voice: 'Kore', style: 'Warm' } }, spend: []
  };
  const text = { kind: 'text', name: 'script', prompt: 'Write one script.', schema: { type: 'object' } };
  await start('', async ({ ok, blocked }) => {
    assert.equal((await ok('/api/status')).live, false);
    await blocked('/api/status', 'GET', null, { Host: 'other.invalid' });
    await blocked(api, 'PUT', p, { Origin: 'https://other.invalid' });
    await blocked('/api/projects/invalid_id', 'PUT', p);
    await ok(api, 'PUT', p);
    await ok(api, 'PUT', {...p,_rev:'rev-A'});
    await ok(api, 'PUT', {...p,_rev:'rev-B',_prev:'rev-A',name:'A newer title'});
    await blocked(api, 'PUT', {...p,_rev:'stale-tab',_prev:'rev-A'});
    assert.equal((await ok(api)).name,'A newer title');
    await blocked(api + '/gen', 'POST', text);
    assert.equal(providerCalls.length, 0);
    console.log('Passed local host, origin, project ID and no-key checks.');
  });

  await start(secret, async ({ request, ok, blocked, dir }) => {
    const status = await ok('/api/status');
    assert.ok(status.live && status.server);
    const config = status.config;
    const { model: imgModel, size: imgSize } = config.image.default;
    const { model: vidModel, resolution: vidRes } = config.video.default;
    Object.assign(p.setup, { imgModel, imgSize, vidModel, vidRes });
    const save = () => ok(api, 'PUT', p);
    const gen = body => ok(api + '/gen', 'POST', body);
    const deny = body => blocked(api + '/gen', 'POST', body);
    const fromDisk = file => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const upload = (name, ext, bytes, folder = 'assets') => ok(
      api + '/upload?name=' + name + '&ext=' + ext + '&dir=' + folder,
      'POST', bytes, { 'Content-Type': ext === 'png' ? 'image/png' : 'video/mp4' });
    const approve = (name, src, by = 'api') => {
      p.assets[name] = { src, by, at: Date.now() };
      p.good[name] = true;
    };
    for (let i = 0; i <= 33; i++) { p.name = 'Version ' + i; await save(); }
    const previous = fs.readdirSync(path.join(dir, 'backups')).filter(n => n.endsWith('.json'));
    assert.equal(previous.length, 30);
    const versions = previous.map(f => fromDisk('backups/' + f).name);
    for (let i = 3; i <= 32; i++) assert.ok(versions.includes('Version ' + i), 'Missing backup ' + i);
    assert.equal((await ok(api)).name, 'Version 33');
    assert.equal((await ok('/api/projects'))[0].id, id);

    const shots = { ...text, name: 'shots', prompt: 'Make a shot list.' };
    const image = { kind: 'image', name: 'char_asha', model: imgModel, size: imgSize, prompt: 'Asha in a tan jacket.', refs: [], aspect: '9:16' };
    const audio = { kind: 'tts', name: 'aud_01_1', text: 'I found it.', voice: 'Kore', style: 'Warm' };
    const video = { kind: 'video', name: 'vid_01', model: vidModel, resolution: vidRes, duration: 8, prompt: 'Push in.', aspect: '9:16' };
    for (const action of [shots, image, audio, video]) await deny(action);
    rejectNext = true;
    const failure = await request(api + '/gen', 'POST', text);
    assert.ok(failure.status >= 400);
    assert.match(failure.data.error, /Test provider declined/);
    assert.equal(providerCalls.length, 1, 'No automatic paid retry');
    assert.ok(!failure.bytes.includes(secret));
    p.script = (await gen(text)).data;
    assert.deepEqual(p.script, script);
    p.view = 'script'; await save();
    const original = Buffer.concat([movie, Buffer.from('private-reel-fixture')]);
    await upload('reference', 'mp4', original, 'reference');
    const ref = await upload('reference', 'mp4', movie, 'reference');
    const hist = path.join(dir, 'reference', 'history');
    assert.ok(fs.readdirSync(hist).some(f => fs.readFileSync(path.join(hist, f)).equals(original)));
    for (const [range, expected] of [['bytes=1-5', movie.subarray(1, 6)], ['bytes=9-', movie.subarray(9)], ['bytes=-5', movie.subarray(-5)]]) {
      const r = await request(ref.src, 'GET', undefined, { Range: range });
      assert.equal(r.status, 206);
      assert.deepEqual(r.bytes, expected);
      assert.match(r.headers['content-range'], /^bytes \d+-\d+\/\d+$/);
    }
    assert.equal((await request(ref.src, 'GET', undefined, { Range: 'bytes=1234567-' })).status, 416);
    console.log('Passed rolling backups, local reference history and range streaming checks.');
    await deny(shots);
    p.ok.script = true; p.view = 'shots'; await save();
    textResult = plan;
    p.plan = (await gen(shots)).data;
    assert.deepEqual(p.plan, plan);
    p.ok.shots = true; p.view = 'chars'; await save();
    const loc = { ...image, name: 'loc_train', prompt: 'Empty platform.' };
    await deny(loc);
    const generated = await gen(image);
    assert.equal(generated.model, imgModel);
    assert.ok(generated.cost > 0);
    const versioned = api + '/upload?name=char_asha&ext=png';
    const stale = await request(versioned,'POST',png,{'X-Project-Rev':'stale'});
    assert.equal(stale.status,409,'Reject a stale replacement before the file is written');
    assert.equal(fs.readdirSync(path.join(dir,'assets','history')).length,0);
    await blocked(api+'/gen','POST',image,{'X-Project-Rev':'stale'});
    const replacement = await upload('char_asha', 'png', png);
    await blocked(api+'/upload?name=char_asha&ext=png','POST',movie);
    assert.deepEqual((await request(replacement.src)).bytes,png,'A malformed image must not overwrite the accepted file.');
    assert.ok(fs.readdirSync(path.join(dir, 'assets', 'history')).some(f => f.includes('char_asha')));
    approve('char_asha', replacement.src, 'upload');
    p.ok.chars = true; p.view = 'locs'; await save();
    const location = await gen(loc);
    approve('loc_train', location.src);
    p.ok.locs = true; p.view = 'frames'; await save();
    const frame = { ...image, name: 'shot_01', refs: [location.src, replacement.src], prompt: 'Asha on the platform.' };
    await deny({ ...frame, refs: [ref.src, replacement.src] });
    const result = await gen(frame);
    assert.equal(providerCalls.at(-1).input.filter(i => i.type === 'image').length, 2);
    approve('shot_01', result.src);
    p.ok.frames = true; p.view = 'audio'; await save();
    const sound = await gen(audio);
    assert.ok(sound.secs > 0);
    assert.equal((await request(sound.src)).bytes.toString('ascii', 0, 4), 'RIFF');
    p.assets.aud_01_1 = { src: sound.src, by: 'api', secs: sound.secs, at: Date.now() };
    await deny({ ...video, firstFrame: result.src });
    p.ok.audio = true; p.view = 'video'; await save();
    await deny(video);
    await deny({ ...video, firstFrame: ref.src });
    const clip = await gen({ ...video, firstFrame: result.src });
    assert.equal(providerCalls.at(-1).input[0].type, 'image');
    assert.equal(clip.model, vidModel);
    assert.deepEqual((await request(clip.src)).bytes, movie);
    useVideoFile=true;
    const linked = await gen({ ...video, firstFrame: result.src });
    assert.deepEqual((await request(linked.src)).bytes,movie);
    assert.equal(polled.length,2,'One status check and one media download');
    approve('vid_01', linked.src);
    p.ok.video = true; await save();
    await deny({ ...video, firstFrame: result.src });
    const spend = fromDisk('spend.json');
    assert.deepEqual((await ok(api)).spend, spend, 'Reload must use the disk ledger, even after a stale client save');
    assert.deepEqual(spend.filter(t => t.cost > 0).map(t => t.kind), ['text', 'text', 'image', 'image', 'image', 'tts', 'video','video']);
    assert.equal(providerCalls.length, 9);
    assert.ok(!JSON.stringify(providerCalls).includes(movie.toString('base64')));
    assert.ok(!JSON.stringify(spend).includes(secret));
    console.log('Passed simulated generation, item locks, reference privacy, media history, error and spend checks.');
  });
}

// Optional launcher test uses loopback sockets but never opens a window.
async function exercisePorts(temp) {
  const instance=()=>createStudio({projects:path.join(temp,'launcher'),key:''});
  const first=instance(),second=instance(),probe=instance(),manual=instance();
  const otherCopy=createStudio({projects:path.join(temp,'copy'),key:''});
  const legacy=http.createServer((req,res)=>res.end(JSON.stringify({
    server:true,folder:fs.realpathSync(path.join(temp,'launcher')),config:{video:{maxShotSeconds:8}}
  })));
  const busy=http.createServer((req,res)=>{res.writeHead(404);res.end('Unrelated test service');});
  const close=server=>new Promise(resolve=>server.listening?server.close(resolve):resolve());
  try {
    try {
      assert.deepEqual(await listenStudio(first,5178),{url:'http://localhost:5178/',reused:false});
      assert.equal(first.address().address,'127.0.0.1');
      assert.deepEqual(await listenStudio(probe,5178,true),{url:'http://localhost:5178/',reused:true});
      await close(first);
      await listenStudio(busy,5178);
    } catch (error) {
      if (!['EADDRINUSE','EACCES'].includes(error.code)) throw error;
      console.log('Port 5178 already busy. Checking the existing condition without stopping that service.');
    }
    await assert.rejects(listenStudio(manual,5178,false),e=>['EADDRINUSE','EACCES'].includes(e.code));
    const launched=await listenStudio(second,5178,true);
    assert.equal(launched.reused,false);
    assert.notEqual(second.address().port,5178);
    assert.equal(launched.url,'http://localhost:'+second.address().port+'/');
    assert.equal(second.address().address,'127.0.0.1');
    assert.deepEqual(await listenStudio(probe,second.address().port,true),{url:launched.url,reused:true});
    // The same release in another directory must get an independent server.
    const another=await listenStudio(otherCopy,5178,true);
    assert.equal(another.reused,false);
    assert.ok(![5178,5179].includes(otherCopy.address().port));
    assert.notEqual(another.url,launched.url);
    assert.equal(another.url,'http://localhost:'+otherCopy.address().port+'/');
    // An older server serving the same folder lacks the release header.
    const port=second.address().port;
    await close(second);
    await listenStudio(legacy,port);
    const alternate=await listenStudio(probe,5178,true);
    assert.equal(alternate.reused,false);
    assert.ok(![5178,5179,5180,port].includes(probe.address().port));
    assert.equal(alternate.url,'http://localhost:'+probe.address().port+'/');
    assert.equal(probe.address().address,'127.0.0.1');
    console.log('Passed strict CLI, launcher fallback and matching build/folder reuse:',launched.url,another.url,alternate.url);
  } finally {
    await Promise.all([first,second,probe,manual,busy,otherCopy,legacy].map(close));
  }
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vss-test-'));
  const savedFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw Error('Network requests are disabled during this suite.'); };
  try {
    await suite(temp);
    if (process.argv.includes('--ports')) await exercisePorts(temp);
  }
  finally {
    globalThis.fetch = savedFetch;
    if (path.dirname(temp) === path.resolve(os.tmpdir()) && /^vss-test-[a-z0-9]+$/i.test(path.basename(temp))) {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
