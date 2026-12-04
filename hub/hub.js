(function () {
  'use strict';

  var grid = document.getElementById('game-grid');
  var games = Array.isArray(window.ARCADE_GAMES) ? window.ARCADE_GAMES : [];
  if (!grid) return;

  games.forEach(function (game) {
    var card = document.createElement('a');
    card.className = 'game-card';
    card.href = game.path;
    if (game.accent) {
      card.style.setProperty('--card-accent', game.accent);
    }

    var thumbWrap = document.createElement('div');
    thumbWrap.className = 'card-thumb-wrap';

    var img = document.createElement('img');
    img.className = 'card-thumb';
    img.src = game.thumb;
    img.alt = game.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    thumbWrap.appendChild(img);

    var body = document.createElement('div');
    body.className = 'card-body';

    var titleRow = document.createElement('div');
    titleRow.className = 'card-title-row';

    var title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = game.title;

    var badge = document.createElement('span');
    badge.className = 'card-play';
    badge.textContent = 'Chơi →';

    titleRow.appendChild(title);
    titleRow.appendChild(badge);

    var desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = game.tagline;

    body.appendChild(titleRow);
    body.appendChild(desc);

    card.appendChild(thumbWrap);
    card.appendChild(body);
    grid.appendChild(card);
  });
})();
