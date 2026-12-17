// 个人博客：文章存 KV，/admin 网页后台写作发布
const SITE_NAME = '我的博客';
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

async function getIndex(env) {
  const raw = await env.KV.get('posts:index');
  return raw ? JSON.parse(raw) : [];
}
async function saveIndex(env, index) { await env.KV.put('posts:index', JSON.stringify(index)); }

const CSS = `
:root{--bg:#faf9f7;--card:#fff;--text:#1f2328;--muted:#6b7280;--line:#e5e0d8;--accent:#b45309}
@media(prefers-color-scheme:dark){:root{--bg:#141311;--card:#1e1c1a;--text:#ece7df;--muted:#9c968c;--line:#33302b;--accent:#f0b35e}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.75}
.wrap{max-width:760px;margin:0 auto;padding:24px 20px 64px}
header.site{padding:40px 0 8px}header.site h1{margin:0;font-size:30px}header.site h1 a{color:var(--text);text-decoration:none}
header.site p{color:var(--muted);margin:6px 0 0}
.post-item{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;margin:16px 0}
.post-item h2{margin:0 0 6px;font-size:20px}.post-item h2 a{color:var(--text);text-decoration:none}
.post-item h2 a:hover{color:var(--accent)}
.meta{color:var(--muted);font-size:13px}.excerpt{color:var(--muted);margin:8px 0 0}
article h1{font-size:28px;line-height:1.4}article img{max-width:100%;border-radius:10px}
article pre{background:#111827;color:#e5e7eb;padding:16px;border-radius:10px;overflow:auto}
article code{font-family:ui-monospace,Menlo,monospace;font-size:.92em}
article blockquote{border-left:3px solid var(--accent);margin:16px 0;padding:4px 16px;color:var(--muted)}
a{color:var(--accent)}footer{color:var(--muted);font-size:13px;text-align:center;padding:24px}
.empty{text-align:center;color:var(--muted);padding:60px 0}
input,textarea,select{width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--text);font-size:15px;font-family:inherit}
textarea{min-height:420px;line-height:1.7;resize:vertical}
button{background:var(--accent);color:#fff;border:0;border-radius:10px;padding:11px 22px;font-size:15px;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
button.danger{background:#dc2626}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.field{margin:14px 0}.field label{display:block;font-size:13px;color:var(--muted);margin-bottom:6px}
.admin-item{display:flex;justify-content:space-between;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px;margin:10px 0}
`;

function layout(title, body) {
  return new Response(`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>${CSS}</style></head><body><div class="wrap">
<header class="site"><h1><a href="/">${SITE_NAME}</a></h1><p>${SITE_DESC}</p></header>
${body}</div><footer>© ${new Date().getFullYear()} ${SITE_NAME}</footer></body></html>`,
    { headers: { 'Content-Type': 'text/html;charset=utf-8' } });
}
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' });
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
    if (path.startsWith('/api/posts')) {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const index = await getIndex(env);
      if (path === '/api/posts' && request.method === 'GET') return json(index);
      if (path === '/api/posts' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const title = (body.title || '').trim(), content = body.content || '';
        if (!title) return json({ error: '标题不能为空' }, 400);
        const now = Date.now();
        if (body.id) {
          const item = index.find(p => p.id === body.id);
          if (!item) return json({ error: '文章不存在' }, 404);
          item.title = title; item.updated = now;
          item.excerpt = content.replace(/[#>*`\-\[\]()!]/g, '').trim().slice(0, 120);
          await env.KV.put('post:' + body.id, JSON.stringify({ ...item, content }));
          await saveIndex(env, index);
          return json(item);
        }
        const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
        const item = { id, title, created: now, updated: now, excerpt: content.replace(/[#>*`\-\[\]()!]/g, '').trim().slice(0, 120) };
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
          document.getElementById('pw').addEventListener('keydown',e=>{if(e.key==='Enter')login()});</script>`);
      }
      return layout('写文章', `
        <div class="row" style="justify-content:space-between"><h2 id="formTitle">写新文章</h2>
        <button class="ghost" onclick="resetForm()">新建</button></div>
        <input type="hidden" id="postId">
        <div class="field"><label>标题</label><input id="title" placeholder="文章标题"></div>
        <div class="field"><label>正文（支持 Markdown）</label><textarea id="content" placeholder="开始写吧…"></textarea></div>
        <div class="row"><button onclick="publish()">发布</button><span id="msg" class="meta"></span></div>
        <h3 style="margin-top:40px">已发布</h3><div id="list"></div>
        <script>
        async function load(){const posts=await(await fetch('/api/posts')).json();
          document.getElementById('list').innerHTML=posts.length?posts.map(p=>
          '<div class="admin-item"><div><strong>'+p.title.replace(/</g,'&lt;')+'</strong><div class="meta">'+new Date(p.created).toLocaleString('zh-CN')+'</div></div>'+
          '<div class="row"><button class="ghost" onclick="edit(\\''+p.id+'\\')">编辑</button>'+
          '<button class="danger" onclick="del(\\''+p.id+'\\')">删除</button></div></div>').join(''):'<p class="meta">还没有文章</p>';}
        async function publish(){const body={id:document.getElementById('postId').value||undefined,
          title:document.getElementById('title').value,content:document.getElementById('content').value};
          const r=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
          const d=await r.json();document.getElementById('msg').textContent=r.ok?'已发布 ✓':(d.error||'失败');
          if(r.ok){resetForm();load();}}
        async function edit(id){const p=await(await fetch('/api/posts/'+id)).json();
          document.getElementById('postId').value=p.id;document.getElementById('title').value=p.title;
          document.getElementById('content').value=p.content;document.getElementById('formTitle').textContent='编辑文章';
          window.scrollTo({top:0,behavior:'smooth'});}
        async function del(id){if(!confirm('确定删除这篇文章？'))return;
          await fetch('/api/posts/'+id,{method:'DELETE'});load();}
        function resetForm(){document.getElementById('postId').value='';document.getElementById('title').value='';
          document.getElementById('content').value='';document.getElementById('formTitle').textContent='写新文章';}
        load();</script>`);
    }

    // ---- 文章页 ----
    const pm = path.match(/^\/post\/([\w-]+)$/);
    if (pm) {
      const raw = await env.KV.get('post:' + pm[1]);
      if (!raw) return layout('未找到', '<div class="empty">文章不存在，<a href="/">回首页</a></div>');
      const post = JSON.parse(raw);
      return layout(post.title + ' · ' + SITE_NAME, `
        <article><h1>${esc(post.title)}</h1><p class="meta">${fmtDate(post.created)}</p>
        <div id="body"></div></article>
        <p style="margin-top:40px"><a href="/">← 回首页</a></p>
        <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/dompurify@3/dist/purify.min.js"></script>
        <script>document.getElementById('body').innerHTML=DOMPurify.sanitize(marked.parse(${JSON.stringify(post.content)}));</script>`);
    }

    // ---- 首页 ----
    if (path === '/') {
      const index = await getIndex(env);
      const body = index.length ? index.map(p => `
        <div class="post-item"><h2><a href="/post/${p.id}">${esc(p.title)}</a></h2>
        <div class="meta">${fmtDate(p.created)}</div>
        ${p.excerpt ? `<p class="excerpt">${esc(p.excerpt)}…</p>` : ''}</div>`).join('')
        : '<div class="empty">还没有文章，去 <a href="/admin">后台</a> 写第一篇吧</div>';
      return layout(SITE_NAME, body);
    }
    return layout('未找到', '<div class="empty">页面不存在，<a href="/">回首页</a></div>');
  }
};
