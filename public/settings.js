Skins.start(true);
const $ = s => document.querySelector(s), el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const day = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
let timer; const toast = t => { const b = $('#toast'); b.textContent = t; b.hidden = false; clearTimeout(timer); timer = setTimeout(() => { b.hidden = true; }, 4000); };
const api = async (p, method = 'GET', body) => { const r = await fetch('/api/' + p, { method, body: body && JSON.stringify(body) }); if (r.status === 401) location.reload(); if (!r.ok) throw r; return r.json(); };
const guard = f => async e => { try { await f(e); } catch { toast('משהו השתבש. נסי שוב בעוד רגע.'); } };
// A button that asks for a second press before it acts
const twice = (text, sure, f) => { const b = el('button', text, 'link'); let armed = false; b.onclick = guard(async () => { if (!armed) { armed = true; b.textContent = sure; return; } await f(); }); return b; };

async function showDevices() {
  const { me, devices } = await api('devices');
  $('#devices').replaceChildren(...devices.map(d => { const li = el('li'), s = el('span', d.name + (d.id === me ? ' (המכשיר הזה)' : '')); s.append(el('em', 'כניסה אחרונה: ' + day(d.seen), 'was')); li.append(s, twice('הסרה', 'להסיר? לחצי שוב', async () => { await api('devices/' + d.id, 'DELETE'); d.id === me ? location.reload() : showDevices(); })); return li; }));
}
async function showTrash() {
  const t = await api('trash');
  $('#trash').replaceChildren(...(t.length ? t.map(r => { const li = el('li'), s = el('span', r.title); s.append(el('em', 'נמחק ב-' + day(r.at), 'was')); const b = el('button', 'שחזור', 'link'); b.onclick = guard(async () => { await api('restore', 'POST', { id: r.id }); toast('המתכון חזר.'); showTrash(); }); li.append(s, b); return li; }) : [el('li', 'אין מתכונים שנמחקו.')]));
}
$('#invite').onclick = guard(async () => {
  const { code } = await api('devices/invite', 'POST'), link = location.origin + '/pair#' + code, box = $('#code');
  const c = el('p', code, 'code'), b = el('button', 'העתקת קישור', 'btn alt'); c.dir = 'ltr';
  b.onclick = guard(async () => { await navigator.clipboard.writeText(link); toast('הקישור הועתק.'); });
  box.replaceChildren(el('p', 'במכשיר החדש פותחים את האתר ומקלידים את הקוד, או פותחים בו את הקישור. הקוד טוב לפעם אחת, ל-15 דקות.'), c, b); box.hidden = false;
});
$('#backup').onclick = guard(async () => {
  const docs = await api('docs'), ids = docs.map(d => d.data.photo).filter(Boolean), photos = {};
  for (const id of ids) { const b = await (await fetch('/_blob/' + id)).blob(); photos[id] = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); }
  const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ saved: new Date().toISOString(), docs, photos })], { type: 'application/json' })); a.download = `kitchen-${new Date().toISOString().slice(0, 10)}.json`; a.click();
});
guard(async () => { await Promise.all([showDevices(), showTrash()]); })();
