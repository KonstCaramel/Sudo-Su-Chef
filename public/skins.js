// Skins: the skeleton (index.html, base.css, app.js) never decides how things look.
// To add a skin: make skins/<id>/skin.css and skins/<id>/skin.js, and load the .js in index.html after this file.
// skin.js calls Skins.add({
//   id, name,              name is shown in the picker, in Hebrew
//   css,                   path of its stylesheet; it must set every --token listed at the top of base.css
//   art(recipe, items)     HTML for the picture of a recipe; it gets class "pic" and also handles r.photo.
//                          Without art, a recipe shows its photo or nothing
// })
// Ingredient pictures come from icons.js; a skin styles them through .ic
// The picker at the foot of the page appears by itself once there are two skins.
const Skins = (() => {
  const all = new Map(), KEY = 'skin'; let cur = null;
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  return {
    add(s) { all.set(s.id, s); }, list: () => [...all.values()], get current() { return cur; },
    start() { this.use(all.has(saved()) ? saved() : all.keys().next().value, true); },
    use(id, quiet) {
      const s = all.get(id); if (!s || s === cur) return; cur = s;
      const old = document.getElementById('skin-css'), done = () => { document.documentElement.dataset.skin = id; dispatchEvent(new Event('skinchange')); };
      if (old?.getAttribute('href') !== s.css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = s.css; l.onload = () => { old?.remove(); done(); }; l.id = 'skin-css'; if (old) old.id = ''; document.head.append(l); } else done();
      if (!quiet) try { localStorage.setItem(KEY, id); } catch {}
    }
  };
})();
