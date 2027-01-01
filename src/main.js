import { Game } from './game/Game.js';

const game = new Game(document.getElementById('viewport'));
window.__LUMENFALL__ = game;
game.init().catch(err => {
  console.error('[LUMENFALL] boot failed', err);
  document.getElementById('toast-text').textContent = 'Boot error: ' + (err?.message || err);
  document.getElementById('toast').classList.add('show');
});
