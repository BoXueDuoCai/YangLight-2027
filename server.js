#!/usr/bin/env node
'use strict';
/*
 * 羊光2027 · 多人羊愿墙服务端（零依赖，Node.js 18 以上，不需要 npm install）
 *
 * 启动：node server.js          （或 npm start）
 * 环境变量：
 *   PORT=3000              监听端口
 *   ADMIN_TOKEN=xxx        管理口令；也可以用同目录下的 admin-token.hash（只存哈希）
 *   REQUIRE_APPROVAL=1     首次启动时“先审核后展示”的默认值（之后以后台设置为准）
 *   DATA_DIR=./data        数据目录（默认是本文件旁的 data/），所有数据保存在 db.json
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const APP = 'yanglight2027';
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const LEGACY_FILE = path.join(DATA_DIR, 'wishes.json');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const TOKEN_FILE = path.join(__dirname, 'admin-token.hash');
const DEFAULT_APPROVAL = process.env.REQUIRE_APPROVAL === '1';
const DEFAULT_STICKS = (() => { try { return require('./sticks-default.json'); } catch (e) { return []; } })();
const GRADES = ['上上签', '上签'];
const LIMITS = { text: 40, name: 12, notice: 80, wishes: 5000, notices: 30, sticks: 500, visitors: 200000 };
const BAD = ['傻逼', '妈的', '他妈', '去死', '操你', '赌博', '色情', '裸聊', '毒品', '冰毒', '大麻', '枪支', '买凶', '代开发票', '刷单', '兼职加微', '贷款秒批', '翻墙', '炸弹', '自杀', '约炮', '博彩', '假证'];

/* ---------- 数据 ---------- */
const db = { wishes: [], settings: { approval: DEFAULT_APPROVAL }, notices: [], sticks: null, visitors: [], views: 0 };
let visitorSet = new Set();
let saveTimer = null;
let writing = false;

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const validWish = w => isObj(w) && typeof w.id === 'string' && typeof w.text === 'string' && typeof w.createdAt === 'number';
const validNotice = n => isObj(n) && typeof n.id === 'string' && typeof n.text === 'string' && typeof n.startAt === 'number' && typeof n.endAt === 'number';
const validStick = s => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.verse);
const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');

function load(){
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { raw = null; }
  if (isObj(raw)){
    db.wishes = Array.isArray(raw.wishes) ? raw.wishes.filter(validWish) : [];
    db.settings = Object.assign({ approval: DEFAULT_APPROVAL }, isObj(raw.settings) ? raw.settings : {});
    db.settings.approval = !!db.settings.approval;
    db.notices = Array.isArray(raw.notices) ? raw.notices.filter(validNotice) : [];
    db.sticks = Array.isArray(raw.sticks) && raw.sticks.length ? raw.sticks.filter(validStick) : null;
    db.visitors = Array.isArray(raw.visitors) ? raw.visitors.filter(h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)) : [];
    db.views = Math.max(0, Number(raw.views) || 0);
  } else {
    try { const j = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8')); if (isObj(j) && Array.isArray(j.wishes)) db.wishes = j.wishes.filter(validWish); } catch (e) {}
  }
  visitorSet = new Set(db.visitors);
}
function saveNow(){
  saveTimer = null;
  if (writing){ queueSave(); return; }
  writing = true;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ savedAt: new Date().toISOString(), wishes: db.wishes, settings: db.settings, notices: db.notices, sticks: db.sticks, visitors: db.visitors, views: db.views }));
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    console.error('[数据] 保存失败：' + e.message);
  } finally { writing = false; }
}
function queueSave(delay){
  if (saveTimer) return;
  saveTimer = setTimeout(saveNow, delay || 400);
}

/* ---------- 工具 ---------- */
function json(res, code, obj){
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function sendFile(res, file, type, headOnly){
  let data;
  try { data = fs.readFileSync(file); } catch (e) { return json(res, 404, { ok: false, error: 'not found' }); }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Content-Length': data.length });
  res.end(headOnly ? undefined : data);
}
function readBody(req){
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > 16384){ reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { resolve(null); }
    });
    req.on('error', reject);
  });
}
function clientIp(req){
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || (req.socket && req.socket.remoteAddress) || 'unknown';
}
function cleanText(s, max){
  if (typeof s !== 'string') return '';
  const t = s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return [...t].length > max ? [...t].slice(0, max).join('') : t;
}
function badWord(text){
  const compact = text.replace(/\s+/g, '');
  for (const w of BAD) if (compact.includes(w)) return true;
  return false;
}
function validateWish(body){
  if (!isObj(body)) return { error: '请求格式有误' };
  const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  let name = typeof body.name === 'string' ? body.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim() : '';
  if (!text) return { error: '先写点什么吧' };
  if ([...text].length > LIMITS.text) return { error: '愿望最多 ' + LIMITS.text + ' 字' };
  if ([...name].length > LIMITS.name) name = [...name].slice(0, LIMITS.name).join('');
  if (/(https?:\/\/|www\.)/i.test(text) || /\d{7,}/.test(text)) return { error: '不要填写链接或联系方式哦' };
  if (badWord(text)) return { error: '这条愿望不太适合上墙，换个说法试试吧' };
  return { text, name };
}
function publicView(w){
  return { id: w.id, text: w.text, name: w.name || '', likes: w.likes || 0, createdAt: w.createdAt };
}
function activeNotices(now){
  return db.notices.filter(n => n.startAt <= now && now <= n.endAt).sort((a, b) => a.startAt - b.startAt).map(n => ({ id: n.id, text: n.text }));
}
function stickList(){
  if (!db.sticks) db.sticks = DEFAULT_STICKS.map((a, i) => ({ id: 'd' + (i + 1), name: a[0], grade: a[1], verse: a.slice(2, 6), read: a[6], yi: a[7], ji: a[8] }));
  return db.sticks;
}
function stickView(s){ return { id: s.id, name: s.name, grade: s.grade, verse: s.verse, read: s.read, yi: s.yi, ji: s.ji }; }
function validateStick(b){
  if (!isObj(b)) return { error: '请求格式有误' };
  const name = cleanText(b.name, 8), grade = cleanText(b.grade, 4);
  const verse = (Array.isArray(b.verse) ? b.verse : []).map(l => cleanText(l, 12)).filter(Boolean);
  const read = cleanText(b.read, 80), yi = cleanText(b.yi, 20), ji = cleanText(b.ji, 20);
  if (!name) return { error: '请填写签名' };
  if (GRADES.indexOf(grade) < 0) return { error: '等级只能是“上上签”或“上签”' };
  if (verse.length !== 4) return { error: '签诗需要正好 4 句' };
  if (!read) return { error: '请填写解签' };
  return { stick: { name, grade, verse, read, yi: yi || '随心而行', ji: ji || '过于着急' } };
}

/* ---------- 频率限制（按访问者 IP，尽力而为） ---------- */
const posts = new Map();
const likes = new Map();
function allowPost(ip, now){
  const r = posts.get(ip) || { last: 0, hourStart: now, hourCount: 0 };
  if (now - r.hourStart > 3600000){ r.hourStart = now; r.hourCount = 0; }
  if (r.hourCount >= 30) return '写得有点快，休息一小时再来吧';
  if (now - r.last < 5000) return '发送太频繁了，歇几秒再写';
  r.last = now; r.hourCount++;
  posts.set(ip, r);
  return null;
}
function allowLike(ip, id, now){
  let m = likes.get(ip);
  if (!m){ m = new Map(); likes.set(ip, m); }
  const t = m.get(id);
  if (t && now - t < 86400000) return false;
  m.set(id, now);
  return true;
}
function trimMaps(){
  if (posts.size > 20000) posts.clear();
  if (likes.size > 20000) likes.clear();
}

/* ---------- 管理口令 ---------- */
let ADMIN_HASH = null;
function loadAdminHash(){
  try {
    const parts = fs.readFileSync(TOKEN_FILE, 'utf8').trim().split(':');
    if (parts.length === 2 && /^[0-9a-f]{32}$/.test(parts[0]) && /^[0-9a-f]{64}$/.test(parts[1])) ADMIN_HASH = { salt: Buffer.from(parts[0], 'hex'), hash: Buffer.from(parts[1], 'hex') };
  } catch (e) { ADMIN_HASH = null; }
}
function adminAuth(req){
  if (!ADMIN_TOKEN && !ADMIN_HASH) return { code: 403, error: '服务器未配置管理口令（ADMIN_TOKEN 或 admin-token.hash），管理功能未开启' };
  const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/);
  const got = m ? m[1].trim() : '';
  if (ADMIN_TOKEN){
    const a = Buffer.from(got), b = Buffer.from(ADMIN_TOKEN);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return null;
  }
  if (ADMIN_HASH && crypto.timingSafeEqual(crypto.scryptSync(got, ADMIN_HASH.salt, 32), ADMIN_HASH.hash)) return null;
  return { code: 401, error: '口令不正确' };
}
function stats(now){
  return {
    visitors: db.visitors.length, views: db.views,
    wishes: db.wishes.filter(w => (w.status || 'published') === 'published').length,
    pending: db.wishes.filter(w => w.status === 'pending').length,
    notices: db.notices.length, activeNotices: activeNotices(now || Date.now()).length,
    sticks: stickList().length, approval: !!db.settings.approval
  };
}

/* ---------- 管理接口 ---------- */
async function handleAdmin(req, res, url, body){
  const denied = adminAuth(req);
  if (denied) return json(res, denied.code, { ok: false, error: denied.error });
  const p = url.pathname, now = Date.now();
  let m;
  if (req.method === 'GET' && p === '/api/admin/wishes'){
    const status = url.searchParams.get('status') || 'pending';
    const list = db.wishes
      .filter(w => status === 'all' ? true : (w.status || 'published') === status)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 200)
      .map(w => Object.assign(publicView(w), { status: w.status || 'published' }));
    return json(res, 200, { ok: true, approval: !!db.settings.approval, stats: stats(now), wishes: list });
  }
  if ((m = p.match(/^\/api\/admin\/wishes\/(\w+)\/approve$/)) && req.method === 'POST'){
    const w = db.wishes.find(x => x.id === m[1]);
    if (!w) return json(res, 404, { ok: false, error: '愿望不存在' });
    w.status = 'published'; w.publishedAt = now; queueSave();
    return json(res, 200, { ok: true, wish: publicView(w) });
  }
  if ((m = p.match(/^\/api\/admin\/wishes\/(\w+)$/)) && req.method === 'DELETE'){
    const i = db.wishes.findIndex(x => x.id === m[1]);
    if (i < 0) return json(res, 404, { ok: false, error: '愿望不存在' });
    db.wishes.splice(i, 1); queueSave();
    return json(res, 200, { ok: true });
  }
  // 站点设置：审核开关
  if (p === '/api/admin/settings'){
    if (req.method === 'GET') return json(res, 200, { ok: true, approval: !!db.settings.approval, stats: stats(now) });
    if (req.method === 'POST'){
      db.settings.approval = !!(isObj(body) && body.approval === true);
      queueSave();
      return json(res, 200, { ok: true, approval: db.settings.approval });
    }
  }
  // 公告
  if (p === '/api/admin/notices'){
    if (req.method === 'GET') return json(res, 200, { ok: true, notices: db.notices.slice().sort((a, b) => a.startAt - b.startAt).map(n => ({ id: n.id, text: n.text, startAt: n.startAt, endAt: n.endAt, active: n.startAt <= now && now <= n.endAt })) });
    if (req.method === 'POST'){
      const text = cleanText(body && body.text, LIMITS.notice);
      const startAt = Number(body && body.startAt), endAt = Number(body && body.endAt);
      if (!text) return json(res, 400, { ok: false, error: '请填写公告内容' });
      if (!(startAt > 0 && endAt > startAt)) return json(res, 400, { ok: false, error: '请设置正确的起止时间' });
      if (badWord(text)) return json(res, 400, { ok: false, error: '公告内容不合适，请修改' });
      if (db.notices.length >= LIMITS.notices) db.notices.shift();
      db.notices.push({ id: 'n_' + crypto.randomBytes(6).toString('hex'), text, startAt, endAt, createdAt: now });
      queueSave();
      return json(res, 200, { ok: true });
    }
  }
  if ((m = p.match(/^\/api\/admin\/notices\/(\w+)$/)) && req.method === 'DELETE'){
    const i = db.notices.findIndex(n => n.id === m[1]);
    if (i < 0) return json(res, 404, { ok: false, error: '公告不存在' });
    db.notices.splice(i, 1); queueSave();
    return json(res, 200, { ok: true });
  }
  // 羊年签
  if (p === '/api/admin/sticks'){
    if (req.method === 'GET') return json(res, 200, { ok: true, sticks: stickList().map(stickView) });
    if (req.method === 'POST'){
      const v = validateStick(body);
      if (v.error) return json(res, 400, { ok: false, error: v.error });
      if (stickList().length >= LIMITS.sticks) return json(res, 400, { ok: false, error: '签太多啦' });
      const s = Object.assign({ id: 's_' + crypto.randomBytes(6).toString('hex') }, v.stick);
      stickList().push(s); queueSave();
      return json(res, 200, { ok: true, stick: stickView(s) });
    }
  }
  if ((m = p.match(/^\/api\/admin\/sticks\/(\w+)$/)) && req.method === 'PUT'){
    const s = stickList().find(x => x.id === m[1]);
    if (!s) return json(res, 404, { ok: false, error: '签不存在' });
    const v = validateStick(body);
    if (v.error) return json(res, 400, { ok: false, error: v.error });
    Object.assign(s, v.stick); queueSave();
    return json(res, 200, { ok: true, stick: stickView(s) });
  }
  if ((m = p.match(/^\/api\/admin\/sticks\/(\w+)$/)) && req.method === 'DELETE'){
    const list = stickList(), i = list.findIndex(x => x.id === m[1]);
    if (i < 0) return json(res, 404, { ok: false, error: '签不存在' });
    if (list.length <= 1) return json(res, 400, { ok: false, error: '至少要保留一支签' });
    list.splice(i, 1); queueSave();
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { ok: false, error: '接口不存在' });
}

/* ---------- 请求入口 ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const headOnly = req.method === 'HEAD';
  let body = null;
  try {
    if ((req.method === 'GET' || headOnly) && (p === '/' || p === '/index.html')) return sendFile(res, path.join(__dirname, 'index.html'), 'text/html; charset=utf-8', headOnly);
    if ((req.method === 'GET' || headOnly) && p === '/admin.html') return sendFile(res, path.join(__dirname, 'admin.html'), 'text/html; charset=utf-8', headOnly);
    if (req.method === 'GET' && p === '/favicon.ico') { res.writeHead(204); return res.end(); }

    if (req.method === 'GET' && p === '/api/health'){
      return json(res, 200, Object.assign({ ok: true, app: APP, approval: !!db.settings.approval }, stats()));
    }
    if (p === '/api/wishes' && req.method === 'GET'){
      const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 100));
      const now = Date.now();
      const published = db.wishes.filter(w => (w.status || 'published') === 'published').sort((a, b) => b.createdAt - a.createdAt);
      return json(res, 200, { ok: true, app: APP, approval: !!db.settings.approval, total: published.length, wishes: published.slice(0, limit).map(publicView), notices: activeNotices(now), stats: { visitors: db.visitors.length, views: db.views } });
    }
    const needsBody = req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE';
    if (needsBody) body = await readBody(req);

    if (p === '/api/wishes' && req.method === 'POST'){
      const now = Date.now(), ip = clientIp(req);
      const limited = allowPost(ip, now);
      if (limited) return json(res, 429, { ok: false, error: limited });
      const v = validateWish(body);
      if (v.error) return json(res, 400, { ok: false, error: v.error });
      const key = crypto.randomBytes(12).toString('hex');
      const pending = !!db.settings.approval;
      const w = { id: 'w_' + crypto.randomBytes(8).toString('hex'), text: v.text, name: v.name, likes: 0, createdAt: now, status: pending ? 'pending' : 'published', publishedAt: pending ? 0 : now, keyHash: sha256(key) };
      db.wishes.push(w);
      if (db.wishes.length > LIMITS.wishes) db.wishes = db.wishes.filter(x => x.status === 'pending').concat(db.wishes.filter(x => x.status !== 'pending').slice(-LIMITS.wishes));
      queueSave(); trimMaps();
      console.log('[愿望] ' + (pending ? '待审核 ' : '') + JSON.stringify(v.text) + ' / ' + ip);
      return json(res, 200, { ok: true, pending, wish: Object.assign(publicView(w), { key }) });
    }
    let m;
    if ((m = p.match(/^\/api\/wishes\/(\w+)$/)) && req.method === 'PUT'){
      const w = db.wishes.find(x => x.id === m[1]);
      const key = isObj(body) ? String(body.key || '') : '';
      if (!w || !w.keyHash || !key || w.keyHash !== sha256(key)) return json(res, 403, { ok: false, error: '只能编辑自己写下的愿望' });
      const v = validateWish(body);
      if (v.error) return json(res, 400, { ok: false, error: v.error });
      w.text = v.text; w.name = v.name;
      if (db.settings.approval && w.status !== 'pending') w.status = 'pending';
      queueSave();
      return json(res, 200, { ok: true, pending: w.status === 'pending', wish: publicView(w) });
    }
    if ((m = p.match(/^\/api\/wishes\/(\w+)$/)) && req.method === 'DELETE'){
      const i = db.wishes.findIndex(x => x.id === m[1]);
      const key = String((isObj(body) && body.key) || url.searchParams.get('key') || '');
      if (i < 0) return json(res, 404, { ok: false, error: '愿望不存在' });
      if (!db.wishes[i].keyHash || !key || db.wishes[i].keyHash !== sha256(key)) return json(res, 403, { ok: false, error: '只能删除自己写下的愿望' });
      db.wishes.splice(i, 1); queueSave();
      return json(res, 200, { ok: true });
    }
    if ((m = p.match(/^\/api\/wishes\/(\w+)\/like$/)) && req.method === 'POST'){
      const now = Date.now(), ip = clientIp(req);
      const w = db.wishes.find(x => x.id === m[1] && (x.status || 'published') === 'published');
      if (!w) return json(res, 404, { ok: false, error: '愿望不存在' });
      if (allowLike(ip, w.id, now)) { w.likes = (w.likes || 0) + 1; queueSave(); }
      return json(res, 200, { ok: true, wish: publicView(w) });
    }
    // 访问统计：只保存访客随机编号的哈希，不记录任何个人信息
    if (p === '/api/visit' && req.method === 'POST'){
      const vid = isObj(body) && typeof body.vid === 'string' ? body.vid : '';
      if (vid.length >= 8 && vid.length <= 64){
        const h = sha256(vid);
        if (!visitorSet.has(h) && db.visitors.length < LIMITS.visitors){ visitorSet.add(h); db.visitors.push(h); }
        db.views++;
        queueSave(1500);
      }
      return json(res, 200, { ok: true, visitors: db.visitors.length, views: db.views });
    }
    if (p === '/api/sticks' && req.method === 'GET'){
      return json(res, 200, { ok: true, app: APP, sticks: stickList().map(s => [s.name, s.grade].concat(s.verse, [s.read, s.yi, s.ji])) });
    }
    if (p.startsWith('/api/admin/')) return await handleAdmin(req, res, url, body);
    if (p.startsWith('/api/')) return json(res, 404, { ok: false, error: '接口不存在' });
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (e) {
    console.error('[错误] ' + (e && e.stack || e));
    if (!res.headersSent) json(res, 500, { ok: false, error: '服务器开小差了，请稍后再试' });
    else res.end();
  }
});

load();
loadAdminHash();
server.listen(PORT, () => {
  console.log('羊光2027 多人羊愿墙服务已启动：http://localhost:' + PORT);
  console.log('  数据文件：' + DB_FILE);
  console.log('  审核模式' + (db.settings.approval ? '已开启' : '未开启') + '（可在 /admin.html 的“站点设置”里切换）');
  console.log('  管理后台：' + (ADMIN_TOKEN ? '已通过 ADMIN_TOKEN 配置' : (ADMIN_HASH ? '已通过 admin-token.hash 配置' : '未配置管理口令，/admin.html 不可用')));
});
let closing = false;
function shutdown(){
  if (closing) return; closing = true;
  if (saveTimer){ clearTimeout(saveTimer); saveTimer = null; saveNow(); }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
