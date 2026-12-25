// Every dish is served on a plate: her photo if there is one, otherwise its main ingredients.
Skins.add({
  id: 'fine-dining', name: 'מסעדת יוקרה', css: 'skins/fine-dining/skin.css',
  // x, y (centre) and size of each ingredient on a 200-wide plate, the biggest one first
  spots: [[], [[100, 100, 84]], [[82, 94, 72], [124, 112, 56]], [[82, 84, 66], [124, 98, 54], [90, 126, 50]], [[80, 82, 62], [122, 84, 50], [82, 124, 46], [122, 124, 48]], [[100, 98, 60], [72, 76, 42], [128, 74, 42], [74, 126, 42], [128, 126, 42]]],
  // Nobody serves a can or a bottle: show the food inside it, or leave it in the kitchen
  inside: { 'canned-food': 'tomato', oats: 'grains', cocomilk: 'coconut' },
  kitchen: 'soy vinegar syrup soymilk nutmilk oatmilk glass-of-milk oil oliveoil beverage-box baking yeast flour nutflour starch sugar mustard ketchup mayo wine-glass broth vanilla droplet'.split(' '),
  art(r, items, url) {
    if (url) return `<span class="pic plate"><img src="${url}" alt="" loading="lazy"></span>`;
    const grams = new Map();
    for (const p of items) if (p.food && p.food.group !== 'תבלינים' && !STAPLES.includes(p.key)) { const i = Icons.id(p.food), id = this.inside[i] || i; grams.set(id, (grams.get(id) || 0) + (p.grams || 0)); }
    const food = [...grams].filter(x => !this.kitchen.includes(x[0])), top = (food.length ? food : [...grams]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0]), turn = [...r.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
    const on = this.spots[top.length].map(([x, y, s], i) => { const a = turn * Math.PI / 180, X = 100 + (x - 100) * Math.cos(a) - (y - 100) * Math.sin(a), Y = 100 + (x - 100) * Math.sin(a) + (y - 100) * Math.cos(a); return `<use href="#i-${top[i]}" x="${(X - s / 2).toFixed(1)}" y="${(Y - s / 2).toFixed(1)}" width="${s}" height="${s}"/>`; });
    return `<svg class="pic plate" viewBox="0 0 200 200" aria-hidden="true"><circle class="rim" cx="100" cy="100" r="99"/><circle class="well" cx="100" cy="100" r="73"/>${on.slice(1).join('')}${on[0] || ''}</svg>`;
  }
});
