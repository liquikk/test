// Полка вариантов в любом размере: то же, что видит игрок в каталоге
const G = [
  { k: 'post', name: 'Почта на краю света', a: 'медведь с письмом', b: 'медведь на посылке', win: 'a' },
  { k: 'compote', name: 'Капитан Компот', a: 'капитан с банкой', b: 'капитан в банке', win: 'a' },
  { k: 'mole', name: 'Метро крота', a: 'крот с буром', b: 'крот в окне поезда', win: 'b' }];
const $ = i => document.getElementById(i);
$('covers').innerHTML = G.map(g => `<img src="out/${g.k}-cover.jpg" width="1200" height="705" alt="Обложка игры «${g.name}»" loading="lazy">`).join('');
$('shelf').innerHTML = G.map(g => `<figure><div class="pair">${['a', 'b'].map(v => `<span class="${g.win === v ? 'win' : ''}"><img src="out/${g.k}-icon-${v}.jpg" width="768" height="768" alt="${g.name}: ${g[v]}${g.win === v ? ', выбран' : ''}"></span>`).join('')}</div><figcaption>${g.name}</figcaption></figure>`).join('');
const set = () => { const v = $('size').value; $('px').textContent = v; $('shelf').style.setProperty('--s', v + 'px'); }; $('size').oninput = set; set();
