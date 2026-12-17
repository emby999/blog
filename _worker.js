// 个人博客：文章存 KV，/admin 网页后台写作发布
const SITE_NAME = '小七的小破站';
const SITE_DESC = '记录技术与生活';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function authToken(env) { return sha256('blog-auth:' + (env.ADMIN_PASSWORD || '')); }
async function isAuthed(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(/blog_auth=([a-f0-9]{64})/);
  return m && m[1] === await authToken(env);
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json;charset=utf-8', ...headers } });
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }


function makeExcerpt(content) {
  return content
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#>*`\-\[\]()!|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().slice(0, 110);
}

async function getIndex(env) {
  const raw = await env.KV.get('posts:index');
  return raw ? JSON.parse(raw) : [];
}
async function saveIndex(env, index) { await env.KV.put('posts:index', JSON.stringify(index)); }

const CSS = `
:root{--bg:#f7f5f0;--card:rgba(255,255,255,0);--text:#1c1917;--muted:#78716c;--line:#e7e2d9;--accent:#9a3412;--accent-soft:#fdf0e7;--shadow:0 1px 2px rgba(28,25,23,.05),0 8px 24px -12px rgba(28,25,23,.18)}
@media(prefers-color-scheme:dark){:root{--bg:#121110;--card:rgba(20,18,16,0);--text:#ede8e0;--muted:#a39e93;--line:#2e2a26;--accent:#fb923c;--accent-soft:#2a1e14;--shadow:none}}
*{box-sizing:border-box}
html,body{max-width:100%;overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.8;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
.wrap{max-width:720px;margin:0 auto;padding:0 20px 72px}
header.site{padding:36px 0 20px;border-bottom:1px solid var(--line);margin-bottom:20px}
header.site h1{margin:0;font-size:27px;letter-spacing:.02em;font-weight:800}
header.site h1 a{color:var(--text);text-decoration:none}
header.site p{color:var(--muted);margin:8px 0 0;font-size:15px}
.post-item{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px 26px;margin:18px 0;box-shadow:var(--shadow);transition:transform .15s ease,border-color .15s ease}
.post-item:hover{transform:translateY(-2px);border-color:var(--accent)}
.post-item h2{margin:0 0 8px;font-size:21px;line-height:1.45;font-weight:700}
.post-item h2 a{color:var(--text);text-decoration:none}
.post-item h2 a:hover{color:var(--accent)}
.meta{color:var(--muted);font-size:13px;letter-spacing:.03em}
.excerpt{color:var(--muted);margin:10px 0 0;font-size:15px;line-height:1.75;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.read-more{display:inline-block;margin-top:14px;font-size:14px;font-weight:600;color:var(--accent);text-decoration:none}
article{font-size:17px}
article h1{font-size:30px;line-height:1.4;margin:8px 0 10px;font-weight:800}
article h2{font-size:23px;margin:34px 0 12px}article h3{font-size:19px;margin:28px 0 10px}
article p{margin:14px 0}article img{max-width:100%;border-radius:12px}
article pre{background:#1c1917;color:#e7e5e4;padding:18px;border-radius:12px;overflow:auto;line-height:1.6}
article code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;background:var(--accent-soft);padding:2px 6px;border-radius:6px}
article pre code{background:none;padding:0}
article blockquote{border-left:3px solid var(--accent);margin:18px 0;padding:2px 18px;color:var(--muted);background:var(--accent-soft);border-radius:0 10px 10px 0}
article table{border-collapse:collapse;width:100%;margin:16px 0;font-size:15px}
article th,article td{border:1px solid var(--line);padding:8px 12px;text-align:left}
a{color:var(--accent)}footer{color:var(--muted);font-size:13px;text-align:center;padding:28px 20px;border-top:1px solid var(--line)}
.cat-grid{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:var(--shadow)}
.cat-item{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:15px 18px;text-decoration:none;border-bottom:1px solid var(--line);transition:background .15s ease}
.cat-item:last-child{border-bottom:0}
.cat-item:hover{background:var(--bg)}
.cat-item:hover{border-color:var(--accent)}
.cat-name{font-size:16px;font-weight:600;color:var(--text);line-height:1.45;overflow-wrap:anywhere}
.cat-count{color:var(--muted);font-size:13px;white-space:nowrap}
.drag-handle{cursor:grab;color:var(--muted);margin-right:4px;user-select:none}
.admin-item.dragging{opacity:.45;border-color:var(--accent)}
.admin-item[draggable=true]{cursor:grab}
.toolbar{margin-bottom:8px}.toolbar button{padding:7px 14px;font-size:13px}
.check{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--muted);cursor:pointer}
.prev-next{display:flex;justify-content:space-between;gap:16px;margin-top:44px;padding-top:20px;border-top:1px solid var(--line);font-size:15px}
.copy-btn{position:absolute;top:8px;right:8px;padding:4px 12px;font-size:12px;background:rgba(255,255,255,.14);color:#e7e5e4;border-radius:8px}
article strong{color:var(--accent);font-weight:700}
article h2{border-left:4px solid var(--accent);padding-left:12px}
article a{text-decoration:underline;text-underline-offset:3px;word-break:break-all}
article li{margin:6px 0}
.post-full{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px 20px;max-width:100%;overflow:hidden;margin:20px 0;box-shadow:var(--shadow)}
.post-full-title{font-size:23px;line-height:1.45;margin:0 0 6px;font-weight:800}
article{font-size:16px;line-height:1.7}
article p{margin:10px 0}
.link-row{display:block;max-width:100%;overflow:hidden;padding:10px 14px;margin:8px 0;background:var(--bg);border:1px solid var(--line);border-radius:12px}
.link-name{display:block;font-weight:700;color:var(--accent);overflow-wrap:anywhere}
.link-url{display:block;color:var(--muted);font-size:13px;line-height:1.5;text-decoration:none;overflow-wrap:anywhere;word-break:break-all}
.link-url:hover{color:var(--accent);text-decoration:underline}
body::before{content:'';position:fixed;inset:0;background:url(/bg) center top/cover no-repeat;opacity:1;z-index:-1}
@media(prefers-color-scheme:dark){body::before{opacity:.6}}
.cat-grid,.post-full,.post-card{backdrop-filter:none;-webkit-backdrop-filter:none}
.search input{background:rgba(255,255,255,0);backdrop-filter:none;-webkit-backdrop-filter:none}
@media(prefers-color-scheme:dark){.search input{background:rgba(20,18,16,0)}}
header.site h1,header.site p{text-shadow:0 1px 8px rgba(255,255,255,.65)}
@media(prefers-color-scheme:dark){header.site h1,header.site p{text-shadow:0 1px 8px rgba(0,0,0,.7)}}
.cat-grid,.search input,.post-full,.post-card{border:1px solid rgba(255,255,255,.35);box-shadow:none}
@media(prefers-color-scheme:dark){.cat-grid,.search input,.post-full,.post-card{border-color:rgba(255,255,255,0)}}
.cat-name,.cat-count,.search input{color:#111;text-shadow:0 0 6px rgba(255,255,255,.9),0 1px 3px rgba(255,255,255,.9)}
.search input::placeholder{color:rgba(0,0,0,.55)}
header.site h1{color:#111;text-shadow:0 0 8px rgba(255,255,255,.85)}
header.site p{color:#222;text-shadow:0 0 6px rgba(255,255,255,.85)}
.empty{text-align:center;color:var(--muted);padding:64px 0}
input,textarea{width:100%;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--text);font-size:16px;font-family:inherit}
input:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
textarea{min-height:440px;line-height:1.75;resize:vertical}
button{background:var(--accent);color:#fff;border:0;border-radius:12px;padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
button.danger{background:#dc2626}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.field{margin:16px 0}.field label{display:block;font-size:13px;color:var(--muted);margin-bottom:7px;font-weight:600}
.admin-item{display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 20px;margin:12px 0}
@media(max-width:560px){header.site{padding:36px 0 20px;border-bottom:1px solid var(--line);margin-bottom:20px}header.site h1{margin:0;font-size:27px;letter-spacing:.02em;font-weight:800}.post-item{padding:20px}article h1{font-size:25px}}
`

function layout(title, body, desc, noBg) {
  return new Response(`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(desc || SITE_DESC)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc || SITE_DESC)}"><meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>✍️</text></svg>">
<link rel="alternate" type="application/rss+xml" title="RSS" href="/rss.xml">
<style>${CSS}${noBg ? 'body::before{display:none}.admin-item{background:#fffdf9}input,textarea{background:#fffdf9;color:#222;text-shadow:none}@media(prefers-color-scheme:dark){.admin-item,input,textarea{background:#211d1a;color:#eee}}' : ''}</style></head><body><div class="wrap">
<header class="site"><h1><a href="/">${SITE_NAME}</a></h1><p>${SITE_DESC}</p></header>
${body}</div><footer>© ${new Date().getFullYear()} ${SITE_NAME}</footer></body></html>`,
    { headers: { 'Content-Type': 'text/html;charset=utf-8' } });
}
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' });
}



// 服务端 Markdown 渲染（不依赖外部 CDN）
function mdInline(s) {
  return esc(s)
    .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
function renderMarkdown(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let html = '', inCode = false, codeBuf = [], listType = null, para = [];
  const flushPara = () => { if (para.length) { html += '<p>' + para.map(mdInline).join('<br>') + '</p>'; para = []; } };
  const flushList = () => { if (listType) { html += listType === 'ul' ? '</ul>' : '</ol>'; listType = null; } };
  for (const line of lines) {
    if (/^```/.test(line)) {
      if (inCode) { html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'; codeBuf = []; inCode = false; }
      else { flushPara(); flushList(); inCode = true; }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) { flushPara(); flushList(); const n = h[1].length; html += `<h${n}>${mdInline(h[2])}</h${n}>`; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); flushList(); html += '<hr>'; continue; }
    const bq = line.match(/^>\s?(.*)/);
    if (bq) { flushPara(); flushList(); html += `<blockquote>${mdInline(bq[1])}</blockquote>`; continue; }
    const ul = line.match(/^\s*[-*+]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.、)]\s+(.*)/);
    if (ul || ol) {
      flushPara();
      const type = ul ? 'ul' : 'ol';
      if (listType !== type) { flushList(); html += type === 'ul' ? '<ul>' : '<ol>'; listType = type; }
      html += `<li>${mdInline((ul || ol)[1])}</li>`;
      continue;
    }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    flushList();
    para.push(line.trim());
  }
  if (inCode) html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>';
  flushPara(); flushList();
  // 紧凑化：<p><strong>名称</strong><br><a>链接</a></p> -> 一行条目
  html = html.replace(/<strong>([^<]+)<\/strong><br><a href="([^"]+)"[^>]*>[^<]*<\/a>(<br>)?/g,
    '</p><div class="link-row"><span class="link-name">$1</span><a class="link-url" href="$2" target="_blank" rel="noopener">$2</a></div><p>');
  html = html.replace(/<p>\s*<\/p>/g, '');
  // 单独链接段落也紧凑化
  html = html.replace(/<p><a href="([^"]+)"[^>]*>([^<]*)<\/a><\/p>/g,
    '<div class="link-row"><a class="link-url" href="$1" target="_blank" rel="noopener">$2</a></div>');
  return html;
}


async function prevNext(env, post) {
  const index = (await getIndex(env)).filter(p => p.status !== 'draft' && (p.category || '未分类') === (post.category || '未分类'));
  const i = index.findIndex(p => p.id === post.id);
  if (i === -1) return '';
  const prev = index[i - 1], next = index[i + 1];
  if (!prev && !next) return '';
  return `<div class="prev-next">${prev ? `<a href="/post/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="/post/${next.id}">${esc(next.title)} →</a>` : '<span></span>'}</div>`;
}
function postCard(p) {
  return `<div class="post-item"><h2><a href="/post/${p.id}">${esc(p.title)}</a></h2>
    <div class="meta">${p.pinned ? '📌 置顶 · ' : ''}${fmtDate(p.created)}${p.category ? ' · ' + esc(p.category) : ''}</div>
    ${p.excerpt ? `<p class="excerpt">${esc(p.excerpt)}</p>` : ''}
    <a class="read-more" href="/post/${p.id}">阅读全文 →</a></div>`;
}
function searchBox(q) {
  return `<form action="/search" method="get" style="margin:4px 0 22px">
    <input name="q" value="${esc(q)}" placeholder="搜索文章…" autocomplete="off"></form>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ---- API ----
    if (path === '/api/login' && request.method === 'POST') {
      const { password } = await request.json().catch(() => ({}));
      if (!env.ADMIN_PASSWORD || password !== env.ADMIN_PASSWORD) return json({ error: '密码错误' }, 401);
      return json({ ok: true }, 200, { 'Set-Cookie': `blog_auth=${await authToken(env)}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` });
    }


    if (path === '/api/upload' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const form = await request.formData().catch(() => null);
      const file = form && form.get('file');
      if (!file || typeof file.arrayBuffer !== 'function') return json({ error: '没有文件' }, 400);
      if (file.size > 5 * 1024 * 1024) return json({ error: '图片不能超过 5MB' }, 400);
      if (!String(file.type || '').startsWith('image/')) return json({ error: '只能上传图片' }, 400);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await env.KV.put('img:' + id, await file.arrayBuffer(), { metadata: { type: file.type } });
      return json({ url: '/img/' + id });
    }
    if (path === '/bg') {
      const bgIds = ["hd1a28385ae3f00", "hd1a28385ae4001", "hd1a28385ae4102", "hd1a28385ae4103", "hd1a28385ae4304", "hd1a28385b25705", "hd1a28385b30106", "hd1a28385b35b07", "hd1a28385b62408", "hd1a28385b68609", "hd1a28385b6af10", "hd1a28385b79c11", "hd1a28385b7fb12", "hd1a28385baf413", "hd1a28385bb7514", "hd1a28385bba015", "hd1a28385bd0b16", "hd1a28385bd9717", "hd1a28385bf2918", "hd1a28385c09a19", "hd1a28385c10d20", "hd1a28385c26321", "hd1a28385c3d522", "hd1a28385c46523", "hd1a28385c59f24", "hd1a28385c64325", "hd1a28385c87626", "hd1a28385c89927", "hd1a28385ca8b28", "hd1a28385caee29", "hd1a28385cb0630", "hd1a28385ccdb31", "hd1a28385ced232", "hd1a28385d19033", "hd1a28385d43534", "hd1a28385d45735", "hd1a28385d55c36", "hd1a28385d66737", "hd1a28385d6cd38", "hd1a28385da1c39", "an1a28388fe3500", "an1a28388fe3501", "an1a28388fe3502", "an1a28388fe3703", "an1a28388fe3904", "an1a28389025b05", "an1a28389033c06", "an1a28389048807", "an1a2838904cb08", "an1a2838904d209", "an1a28389051410", "an1a28389073d11", "an1a283890bd712", "an1a283890c4413", "an1a283890c4b14", "an1a283890ca615", "an1a283890d4916", "an1a28389110517", "an1a2838912e318", "an1a28389133219", "an1a2838913b220", "an1a28389155b21", "an1a2838916d622", "an1a28389184a23", "an1a2838918a024", "an1a28389192625", "an1a283891b3d26", "an1a283891ca527", "an1a283891cdb28", "an1a283891d2029", "an1a283891dfc30", "an1a2838921be31", "an1a2838921e832", "an1a28389229d33", "an1a28389233734", "an1a28389242135", "an1a2838926d636", "an1a28389284337", "an1a28389290a38", "an1a2838929c939", "pr1a2839e3e0800", "pr1a2839e3e0801", "pr1a2839e3e0802", "pr1a2839e3e0a03", "pr1a2839e3e0c04", "pr1a2839e441905", "pr1a2839e445a06", "pr1a2839e45a107", "pr1a2839e45cc08", "pr1a2839e47b009", "pr1a2839e47db10", "pr1a2839e489a11", "pr1a2839e4a5f12", "pr1a2839e4b7913", "pr1a2839e4be914", "pr1a2839e4ebe15", "pr1a2839e4ec316", "pr1a2839e4fc817", "pr1a2839e510718", "pr1a2839e516819", "pr1a2839e522220", "pr1a2839e560d21", "pr1a2839e56e522", "pr1a2839e573123", "pr1a2839e57a724", "pr1a2839e5bed25", "pr1a2839e5bef26", "pr1a2839e5c2027", "pr1a2839e5e9728", "pr1a2839e5eb029", "pr1a2839e60a230", "pr1a2839e631a31", "pr1a2839e63b032", "pr1a2839e63f633", "pr1a2839e648a34", "pr1a2839e652d35", "pr1a2839e675e36", "pr1a2839e695637", "pr1a2839e695f38", "pr1a2839e698839", "pr1a2839e6a6b40", "pr1a2839e6c0641", "pr1a2839e6d6842", "pr1a2839e6f2543", "pr1a2839e6feb44", "pr1a2839e6fee45", "pr1a2839e714546", "pr1a2839e71d047", "pr1a2839e742948", "pr1a2839e75da49", "pr1a2839e767350"];
      const pick = bgIds[Math.floor(Math.random() * bgIds.length)];
      return new Response(null, { status: 302, headers: { Location: '/img/' + pick, 'Cache-Control': 'no-store' } });
    }
    if (path.startsWith('/img/')) {
      const { value, metadata } = await env.KV.getWithMetadata('img:' + path.slice(5), { type: 'arrayBuffer' });
      if (!value) return new Response('Not found', { status: 404 });
      return new Response(value, { headers: { 'Content-Type': (metadata && metadata.type) || 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    }
    if (path === '/api/export' && request.method === 'GET') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const index = await getIndex(env);
      const posts = [];
      for (const item of index) {
        const raw = await env.KV.get('post:' + item.id);
        if (raw) posts.push(JSON.parse(raw));
      }
      return new Response(JSON.stringify({ exported_at: new Date().toISOString(), posts }, null, 2), {
        headers: { 'Content-Type': 'application/json;charset=utf-8',
                   'Content-Disposition': 'attachment; filename="blog-backup.json"' } });
    }
    if (path === '/rss.xml') {
      const index = (await getIndex(env)).filter(p => p.status !== 'draft');
      const items = index.map(p => `<item><title>${esc(p.title)}</title><link>${url.origin}/post/${p.id}</link><guid>${url.origin}/post/${p.id}</guid><pubDate>${new Date(p.created).toUTCString()}</pubDate><description>${esc(p.excerpt || '')}</description><category>${esc(p.category || '')}</category></item>`).join('');
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(SITE_NAME)}</title><link>${url.origin}/</link><description>${esc(SITE_DESC)}</description>${items}</channel></rss>`,
        { headers: { 'Content-Type': 'application/rss+xml;charset=utf-8' } });
    }
    if (path === '/sitemap.xml') {
      const index = (await getIndex(env)).filter(p => p.status !== 'draft');
      const urls = [`${url.origin}/`, ...index.map(p => `${url.origin}/post/${p.id}`)];
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`,
        { headers: { 'Content-Type': 'application/xml;charset=utf-8' } });
    }
    if (path === '/robots.txt') {
      return new Response(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`,
        { headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    }
    if (path === '/api/order' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const { ids } = await request.json().catch(() => ({}));
      if (!Array.isArray(ids)) return json({ error: '参数错误' }, 400);
      const index = await getIndex(env);
      const byId = Object.fromEntries(index.map(p => [p.id, p]));
      const sorted = ids.map(id => byId[id]).filter(Boolean);
      for (const p of index) if (!ids.includes(p.id)) sorted.push(p);
      await saveIndex(env, sorted);
      return json({ ok: true });
    }
    if (path === '/api/category-order' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const { names } = await request.json().catch(() => ({}));
      if (!Array.isArray(names)) return json({ error: '参数错误' }, 400);
      await env.KV.put('categories:order', JSON.stringify(names));
      return json({ ok: true });
    }
    if (path.startsWith('/api/posts')) {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const index = await getIndex(env);
      if (path === '/api/posts' && request.method === 'GET') return json(index);
      if (path === '/api/posts' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const title = (body.title || '').trim(), content = body.content || '';
        const category = (body.category || '').trim() || '未分类';
        const status = body.status === 'draft' ? 'draft' : 'published';
        const pinned = !!body.pinned;
        if (!title) return json({ error: '标题不能为空' }, 400);
        const now = Date.now();
        if (body.id) {
          const item = index.find(p => p.id === body.id);
          if (!item) return json({ error: '文章不存在' }, 404);
          item.title = title; item.category = category; item.status = status; item.pinned = pinned; item.updated = now;
          item.excerpt = makeExcerpt(content);
          await env.KV.put('post:' + body.id, JSON.stringify({ ...item, content }));
          await saveIndex(env, index);
          return json(item);
        }
        const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
        const item = { id, title, category, status, pinned, created: now, updated: now, excerpt: makeExcerpt(content) };
        index.unshift(item);
        await env.KV.put('post:' + id, JSON.stringify({ ...item, content }));
        await saveIndex(env, index);
        return json(item);
      }
      const m = path.match(/^\/api\/posts\/([\w-]+)$/);
      if (m && request.method === 'GET') {
        const raw = await env.KV.get('post:' + m[1]);
        return raw ? json(JSON.parse(raw)) : json({ error: '不存在' }, 404);
      }
      if (m && request.method === 'DELETE') {
        await env.KV.delete('post:' + m[1]);
        await saveIndex(env, index.filter(p => p.id !== m[1]));
        return json({ ok: true });
      }
      return json({ error: '方法不支持' }, 405);
    }

    // ---- 后台 ----
    if (path === '/admin') {
      if (!await isAuthed(request, env)) {
        return layout('登录', `<div style="max-width:360px;margin:60px auto">
          <h2>后台登录</h2><div class="field"><label>密码</label>
          <input id="pw" type="password" placeholder="输入后台密码"></div>
          <button onclick="login()">登录</button><p id="err" style="color:#dc2626"></p></div>
          <script>async function login(){const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('pw').value})});
          if(r.ok)location.reload();else document.getElementById('err').textContent='密码错误';}
          document.getElementById('pw').addEventListener('keydown',e=>{if(e.key==='Enter')login()});</script>`, null, true);
      }
      return layout('写文章', `
        <div class="row" style="justify-content:space-between"><h2 id="formTitle">写新文章</h2>
        <button class="ghost" onclick="resetForm()">新建</button></div>
        <input type="hidden" id="postId">
        <div class="field"><label>标题</label><input id="title" placeholder="文章标题"></div>
        <div class="field"><label>分类</label><input id="category" list="catList" placeholder="比如：Quantumult X / CF相关"><datalist id="catList"></datalist></div>
        <div class="field"><label>正文（支持 Markdown，可粘贴图片）</label>
        <div class="row toolbar"><button type="button" class="ghost" onclick="wrapText('**','**','加粗')">加粗</button><button type="button" class="ghost" onclick="linePrefix('## ')">标题</button><button type="button" class="ghost" onclick="wrapText('[','](https://)','链接文字')">链接</button><button type="button" class="ghost" onclick="wrapText(String.fromCharCode(96),String.fromCharCode(96),'code')">代码</button><button type="button" class="ghost" onclick="wrapText(String.fromCharCode(96,96,96)+'\n','\n'+String.fromCharCode(96,96,96),'代码块')">代码块</button><button type="button" class="ghost" onclick="document.getElementById('imgFile').click()">插入图片</button><input type="file" id="imgFile" accept="image/*" style="display:none" onchange="uploadImg(this.files[0])"></div>
        <textarea id="content" placeholder="开始写吧…"></textarea></div>
        <div class="row"><label class="check"><input type="checkbox" id="pinned" style="width:auto"> 置顶</label></div>
        <div class="row"><button onclick="publish('published')">发布</button><button class="ghost" onclick="publish('draft')">存草稿</button><a href="/api/export"><button type="button" class="ghost">备份导出</button></a><span id="msg" class="meta"></span></div>
        <h3 style="margin-top:40px">分类排序</h3><p class="meta">拖动分类调整首页顺序（手机可用 ↑↓）</p><div id="catOrder"></div>
        <h3 style="margin-top:32px">已发布</h3><p class="meta">拖动文章调整顺序（手机可用 ↑↓）</p><div id="list"></div>
        <script>
        let POSTS=[];
        async function load(){POSTS=await(await fetch('/api/posts')).json();
          document.getElementById('catList').innerHTML=[...new Set(POSTS.map(p=>p.category).filter(Boolean))].map(c=>'<option value="'+c.replace(/"/g,'&quot;')+'">').join('');
          renderCats();renderPosts();}
        function cats(){const seen=[];for(const p of POSTS){const c=p.category||'未分类';if(!seen.includes(c))seen.push(c);}return seen;}
        function renderCats(){const list=cats();
          document.getElementById('catOrder').innerHTML=list.length?list.map((c,i)=>
          '<div class="admin-item" draggable="true" data-cat="'+c.replace(/"/g,'&quot;')+'"><div><span class="drag-handle">⠿</span> <strong>'+c.replace(/</g,'&lt;')+'</strong></div>'+
          '<div class="row"><button class="ghost" onclick="moveCat('+i+',-1)">↑</button><button class="ghost" onclick="moveCat('+i+',1)">↓</button></div></div>').join('')
          :'<p class="meta">还没有分类</p>';
          bindDrag('catOrder','data-cat',async names=>{await fetch('/api/category-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names})});});}
        async function moveCat(i,d){const list=cats();const j=i+d;if(j<0||j>=list.length)return;
          [list[i],list[j]]=[list[j],list[i]];
          await fetch('/api/category-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names:list})});
          POSTS.sort((a,b)=>list.indexOf(a.category||'未分类')-list.indexOf(b.category||'未分类'));
          renderCats();}
        function renderPosts(){
          document.getElementById('list').innerHTML=POSTS.length?POSTS.map((p,i)=>
          '<div class="admin-item" draggable="true" data-id="'+p.id+'"><div><span class="drag-handle">⠿</span> <strong>'+p.title.replace(/</g,'&lt;')+'</strong><div class="meta">'+(p.category||'未分类')+' · '+new Date(p.created).toLocaleString('zh-CN')+'</div></div>'+
          '<div class="row"><button class="ghost" onclick="movePost('+i+',-1)">↑</button><button class="ghost" onclick="movePost('+i+',1)">↓</button>'+
          '<button class="ghost" onclick="edit(\\\''+p.id+'\\\')">编辑</button>'+
          '<button class="danger" onclick="del(\\\''+p.id+'\\\')">删除</button></div></div>').join(''):'<p class="meta">还没有文章</p>';
          bindDrag('list','data-id',async ids=>{await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})});
            POSTS.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));renderCats();});}
        async function movePost(i,d){const j=i+d;if(j<0||j>=POSTS.length)return;
          [POSTS[i],POSTS[j]]=[POSTS[j],POSTS[i]];renderPosts();
          await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:POSTS.map(p=>p.id)})});}
        function bindDrag(containerId,attr,onDrop){const box=document.getElementById(containerId);let dragEl=null;
          box.querySelectorAll('.admin-item').forEach(el=>{
            el.addEventListener('dragstart',()=>{dragEl=el;el.classList.add('dragging');});
            el.addEventListener('dragend',async()=>{el.classList.remove('dragging');
              const values=[...box.querySelectorAll('.admin-item')].map(x=>x.getAttribute(attr));await onDrop(values);});
            el.addEventListener('dragover',e=>{e.preventDefault();if(!dragEl||dragEl===el)return;
              const rect=el.getBoundingClientRect();const after=(e.clientY-rect.top)>rect.height/2;
              box.insertBefore(dragEl,after?el.nextSibling:el);});});}
        async function publish(status){const body={id:document.getElementById('postId').value||undefined,status:status,pinned:document.getElementById('pinned').checked,
          title:document.getElementById('title').value,category:document.getElementById('category').value,content:document.getElementById('content').value};
          const r=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
          const d=await r.json();document.getElementById('msg').textContent=r.ok?(status==='draft'?'草稿已保存 ✓':'已发布 ✓'):(d.error||'失败');
          if(r.ok){resetForm();load();}}
        async function edit(id){const p=await(await fetch('/api/posts/'+id)).json();
          document.getElementById('postId').value=p.id;document.getElementById('title').value=p.title;document.getElementById('category').value=p.category||'';document.getElementById('pinned').checked=!!p.pinned;
          document.getElementById('content').value=p.content;document.getElementById('formTitle').textContent='编辑文章';
          window.scrollTo({top:0,behavior:'smooth'});}
        async function del(id){if(!confirm('确定删除这篇文章？'))return;
          await fetch('/api/posts/'+id,{method:'DELETE'});load();}
        function resetForm(){document.getElementById('postId').value='';document.getElementById('title').value='';document.getElementById('category').value='';document.getElementById('pinned').checked=false;
          document.getElementById('content').value='';document.getElementById('formTitle').textContent='写新文章';}

        function insertAtCursor(text){const ta=document.getElementById('content');const s=ta.selectionStart;
          ta.value=ta.value.slice(0,s)+text+ta.value.slice(ta.selectionEnd);ta.focus();
          ta.selectionStart=ta.selectionEnd=s+text.length;}
        function wrapText(before,after,placeholder){const ta=document.getElementById('content');
          const sel=ta.value.slice(ta.selectionStart,ta.selectionEnd)||placeholder;
          insertAtCursor(before+sel+after);}
        function linePrefix(prefix){const ta=document.getElementById('content');
          const s=ta.selectionStart;const lineStart=ta.value.lastIndexOf(String.fromCharCode(10),s-1)+1;
          ta.value=ta.value.slice(0,lineStart)+prefix+ta.value.slice(lineStart);ta.focus();}
        async function uploadImg(file){if(!file)return;
          document.getElementById('msg').textContent='图片上传中…';
          const form=new FormData();form.append('file',file);
          const r=await fetch('/api/upload',{method:'POST',body:form});const d=await r.json();
          if(r.ok){insertAtCursor(String.fromCharCode(10)+'![]('+d.url+')'+String.fromCharCode(10));document.getElementById('msg').textContent='图片已插入 ✓';}
          else document.getElementById('msg').textContent=d.error||'上传失败';}
        document.getElementById('content').addEventListener('paste',e=>{
          const item=[...(e.clipboardData||{}).items||[]].find(i=>i.type.startsWith('image/'));
          if(item){e.preventDefault();uploadImg(item.getAsFile());}});
                load();</script>`, null, true);
    }

    // ---- 文章页 ----
    const pm = path.match(/^\/post\/([\w-]+)$/);
    if (pm) {
      const raw = await env.KV.get('post:' + pm[1]);
      if (!raw) return layout('未找到', '<div class="empty">文章不存在，<a href="/">回首页</a></div>');
      const _peek = JSON.parse(raw);
      if (_peek.status === 'draft' && !await isAuthed(request, env)) return layout('未找到', '<div class="empty">文章不存在，<a href="/">回首页</a></div>');
      const post = JSON.parse(raw);
      return layout(post.title + ' · ' + SITE_NAME, `
        <article><h1>${esc(post.title)}</h1>
        <p class="meta">${fmtDate(post.created)}${post.category ? ' · <a href="/category/' + encodeURIComponent(post.category) + '">' + esc(post.category) + '</a>' : ''}</p>
        ${renderMarkdown(post.content)}</article>
        ${await prevNext(env, post)}
        <p style="margin-top:40px"><a href="/">← 回首页</a></p>
        <script>document.querySelectorAll('article pre').forEach(pre=>{const b=document.createElement('button');b.textContent='复制';b.className='copy-btn';b.onclick=()=>{navigator.clipboard.writeText(pre.innerText);b.textContent='已复制';setTimeout(()=>b.textContent='复制',1500);};pre.style.position='relative';pre.appendChild(b);});</script>`,
        post.excerpt || SITE_DESC);
    }

    // ---- 搜索 ----
    if (path === '/search') {
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const index = await getIndex(env);
      const hits = q ? index.filter(p => p.status !== 'draft').filter(p => (p.title + ' ' + (p.category || '') + ' ' + (p.excerpt || '')).toLowerCase().includes(q)) : [];
      const body = searchBox(q) + (hits.length ? hits.map(postCard).join('')
        : `<div class="empty">没找到「${esc(q)}」相关的内容</div>`);
      return layout('搜索 · ' + SITE_NAME, body);
    }

    // ---- 分类页 ----
    const cm = path.match(/^\/category\/(.+)$/);
    if (cm) {
      const name = decodeURIComponent(cm[1]);
      const index = await getIndex(env);
      const posts = index.filter(p => p.status !== 'draft' && (p.category || '未分类') === name)
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
      let fullPosts = [];
      for (const item of posts) {
        const rawPost = await env.KV.get('post:' + item.id);
        if (rawPost) fullPosts.push(JSON.parse(rawPost));
      }
      const body = `<p class="meta"><a href="/">← 全部分类</a></p><h2 style="font-size:26px;margin:6px 0 4px">${esc(name)}</h2>`
        + `<p class="meta">共 ${posts.length} 篇</p>`
        + (fullPosts.length ? fullPosts.map(post => `
          <article class="post-full"><h2 class="post-full-title">${post.pinned ? '📌 ' : ''}${esc(post.title)}</h2>
          <p class="meta">${fmtDate(post.created)}</p>
          ${renderMarkdown(post.content)}</article>`).join('')
          : '<div class="empty">这个分类下还没有文章</div>');
      return layout(name + ' · ' + SITE_NAME, body);
    }

    // ---- 首页：只显示分类 ----
    if (path === '/') {
      const index = await getIndex(env);
      const counts = {};
      for (const p of index.filter(p => p.status !== 'draft')) counts[p.category || '未分类'] = (counts[p.category || '未分类'] || 0) + 1;
      const orderRaw = await env.KV.get('categories:order');
      const order = orderRaw ? JSON.parse(orderRaw) : [];
      const pinnedCats = new Set(index.filter(p => p.status !== 'draft' && p.pinned).map(p => p.category || '未分类'));
      const cats = Object.entries(counts).sort((a, b) => {
        const pa = pinnedCats.has(a[0]) ? 1 : 0, pb = pinnedCats.has(b[0]) ? 1 : 0;
        if (pa !== pb) return pb - pa;
        const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        return b[1] - a[1];
      });
      const body = searchBox('') + (cats.length ? '<div class="cat-grid">' + cats.map(([name, n]) => `
        <a class="cat-item" href="/category/${encodeURIComponent(name)}">
          <span class="cat-name">${pinnedCats.has(name) ? '📌 ' : ''}${esc(name)}</span><span class="cat-count">${n} 篇 →</span></a>`).join('') + '</div>'
        : '<div class="empty">还没有文章，去 <a href="/admin">后台</a> 写第一篇吧</div>');
      return layout(SITE_NAME, body);
    }
    return layout('未找到', '<div class="empty">页面不存在，<a href="/">回首页</a></div>');
  }
};
