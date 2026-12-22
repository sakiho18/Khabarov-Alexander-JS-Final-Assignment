import './css/style.css';
import { play, runRound, createDefaultPlayers } from './js/game.js';
import { initArenaUI } from './js/ui/index.js';

window.rpgDemo = {
  play,
  runRound,
  createDefaultPlayers,
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initArenaUI);
} else {
  initArenaUI();
}
