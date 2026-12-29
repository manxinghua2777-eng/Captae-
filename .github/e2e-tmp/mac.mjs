import { execFileSync, spawn, spawnSync } from 'child_process';
import fs from 'fs'; import path from 'path';
const W = process.env.W, HOME = W + '/home', DATA = HOME + '/data', S = W + '/shots', BIN = process.env.APP + '/Contents/MacOS';
for (const d of [DATA, S]) fs.mkdirSync(d, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let n = 0, k = 0, child, LOG;
const log = (...a) => console.log(...a);
const sh = (c, ...a) => { const r = spawnSync(c, a, { encoding: 'utf8', timeout: 120000 }); return (r.stdout + r.stderr).trim(); };
const shot = name => sh('screencapture', '-x', `${S}/${String(++n).padStart(2, '0')}-${name}.png`);
const look = v => sh(W + '/look', ...(v === undefined ? [] : [String(v)]));
const step = async (name, f) => { try { const r = await f(); log('✓', name, r === undefined ? '' : JSON.stringify(r)); return r; } catch (e) { log('✗', name, String(e.stack || e).slice(0, 700)); shot('fail'); } };
async function ev(js, ms = 15000) {
  const id = 'E2E' + (++k); const f = DATA + '/eval.tmp';
  fs.writeFileSync(f, `(async()=>{const invoke=window.__TAURI_INTERNALS__.invoke,sleep=t=>new Promise(r=>setTimeout(r,t));let r;try{r=await(async()=>{${js}})()}catch(e){r='ERR '+(e&&e.message||e)}invoke('js_log',{level:'info',msg:'${id}<<'+JSON.stringify(r===undefined?null:r)+'>>'})})()`);
  fs.renameSync(f, DATA + '/eval.js');
  for (let t = 0; t < ms; t += 200) { await sleep(200); const m = fs.readFileSync(LOG, 'utf8').match(new RegExp(id + '<<([\\s\\S]*?)>>')); if (m) { try { return JSON.parse(m[1]); } catch { return m[1]; } } }
  throw new Error('页面没有回话：' + js.slice(0, 80));
}
const env = { ...process.env, CAPTAE_HOME: HOME, CAPTAE_LOG: 'info', CAPTAE_TEST_NO_CLIPBOARD: '1', CAPTAE_TEST_ONTOP: '1', CAPTAE_TEST_PLAYER_AO: 'null', CAPTAE_LIBMPV: process.env.APP + '/Contents/Frameworks/libmpv.2.dylib' };
const start = async (rec) => {
  LOG = `${W}/shots/app-${++n}.log`; fs.writeFileSync(LOG, ''); const fd = fs.openSync(LOG, 'a'); let v;
  if (rec) { v = spawn('screencapture', ['-v', '-V', '7', `${S}/${rec}.mov`], { stdio: 'inherit' }); await sleep(1500); }
  child = spawn(BIN + '/captae-desktop', [], { env, stdio: ['ignore', fd, fd] });
  if (rec) await new Promise(r => { v.on('exit', r); setTimeout(() => { v.kill('SIGKILL'); r(); }, 12000); });
  await sleep(3000); await ev('return 1', 40000);
};
const stop = async () => { child.kill('SIGTERM'); await sleep(2500); };
const state = () => ev(`return [document.documentElement.dataset.theme, matchMedia('(prefers-color-scheme: dark)').matches, innerWidth+'x'+innerHeight]`);
const nav = p => ev(`const b=[...document.querySelectorAll('button,a')].find(b=>new RegExp('^${p}(\\\\s*\\\\d+)?$').test(b.innerText.trim()));b.click();await sleep(1200);return b.innerText`);
const pick = t => ev(`await invoke('set_settings',{patch:{theme:'${t}'}});await sleep(900);return document.documentElement.dataset.theme`);
const key = (k, c) => ev(`(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',code:'${c || k}',bubbles:true,cancelable:true}));await sleep(300);return 1`);

fs.writeFileSync(DATA + '/settings.json', JSON.stringify({ autoUpdate: false, language: 'en' }));
await step('系统外观能换', async () => [look(), look(1), look(0), look(1)]);
await sleep(1500);
await step('深色系统、跟随系统启动', async () => { await start('launch-dark'); shot('dark-first'); return state(); });
await step('关掉引导', async () => { const r = await ev(`const b=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Skip');b&&b.click();await sleep(1500);return !!b`); shot('dark-noguide'); return r; });
await step('下两个素材', async () => { const o = []; for (const u of ['https://download.blender.org/peach/trailer/trailer_480p.mov', 'https://pbs.twimg.com/media/HaVOSdDXsAAExYs?format=jpg&name=small']) { const r = spawnSync(BIN + '/captae', ['download', u, '--json'], { env, encoding: 'utf8', timeout: 180000 }); o.push((r.stdout + r.stderr).slice(-250)); } return o; });
for (const p of ['Downloads', 'Library', 'Subscriptions']) await step('深色 ' + p, async () => { await nav(p); shot('dark-' + p); });
await step('跟着系统变', async () => { const o = []; for (const v of [0, 1]) { look(v); await sleep(1800); shot('follow-' + v); o.push(await state()); } return o; });
await step('选定以后不跟', async () => { const o = [await pick('light')]; look(0); await sleep(1000); look(1); await sleep(1500); o.push(await state()); shot('picked-light-sys-dark'); o.push(await pick('dark')); look(0); await sleep(1500); o.push(await state()); shot('picked-dark-sys-light'); o.push(await pick('')); await sleep(800); o.push(await state()); shot('back-to-system-light'); look(1); await sleep(1500); o.push(await state()); return o; });
await step('素材右键菜单', async () => { await nav('Library'); const r = await ev(`const c=document.querySelector('[aria-label*="trailer_480p"]');const b=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:b.x+60,clientY:b.y+60}));await sleep(700);return c.outerHTML.slice(0,160)`); shot('menu'); await key('Escape'); return r; });
await step('播放器', async () => { const r = await ev(`const c=document.querySelector('[aria-label*="trailer_480p"]');c.click();await sleep(1200);[...document.querySelectorAll('button')].find(b=>b.ariaLabel==='Expand').click();await sleep(4000);return [document.querySelector('.pl')?.className,document.querySelector('.pl')?.innerText.slice(0,200),document.documentElement.dataset.under]`); shot('player-dark'); return r; });
const full = async (from, to, tag) => { look(from); await sleep(1200); shot(`${tag}-before`); await key('f', 'KeyF'); await sleep(2800); shot(`${tag}-full`); look(to); await sleep(1800); shot(`${tag}-full-switched`); const a = await state(); await key('Escape'); await sleep(2800); shot(`${tag}-back`); return [a, await state()]; };
await step('全屏里深换浅', () => full(1, 0, 'd2l'));
await step('全屏里浅换深', () => full(0, 1, 'l2d'));
await step('关掉播放器', async () => { await key('Escape'); await sleep(900); shot('player-closed'); });
await step('窗口拉窄', async () => { const r = []; for (const [w, h] of [[820, 640], [1200, 780]]) { r.push(sh('osascript', '-e', `tell application "System Events" to tell (first process whose unix id is ${child.pid}) to set size of window 1 to {${w}, ${h}}`)); await sleep(1200); r.push(await state()); shot('w' + w); if (w < 900) { r.push(await ev(`const b=[...document.querySelectorAll('button')].find(b=>/sidebar/i.test(b.ariaLabel||b.title));b&&b.click();await sleep(700);return b&&b.ariaLabel`)); shot('narrow-side'); } } return r; });
await step('登录窗口', async () => { const r = await ev(`await invoke('login_open',{site:'youtube'});await sleep(6000);return 1`, 25000); shot('login-dark'); look(0); await sleep(1800); shot('login-light'); look(1); await sleep(1500); shot('login-dark2'); await ev(`await invoke('login_close');return 1`); return r; });
await step('设置', async () => { await ev(`const b=[...document.querySelectorAll('button')].find(b=>/settings/i.test(b.ariaLabel||b.title||''));b.click();await sleep(900);return 1`); shot('settings-dark'); await key('Escape'); });
await step('退出', stop);
await step('浅色系统启动', async () => { look(0); await sleep(1500); await start('launch-light'); shot('light-first'); const s = await state(); await nav('Library'); shot('light-Library'); await stop(); return s; });
await step('选定深色、系统浅色启动', async () => { fs.writeFileSync(DATA + '/settings.json', JSON.stringify({ ...JSON.parse(fs.readFileSync(DATA + '/settings.json')), theme: 'dark' })); await start('launch-picked-dark'); shot('picked-dark-first'); const s = await state(); await stop(); return s; });
log(fs.readdirSync(S).filter(f => /log$/.test(f)).map(f => fs.readFileSync(S + '/' + f, 'utf8').split('\n').filter(l => /ERROR|WARN|panic|libmpv|播放器/.test(l) && !/E2E\d/.test(l)).slice(0, 40).join('\n')).join('\n----\n'));
process.exit(0);
