// MobKit AI — boot the three study tools.

import { initChat } from './chat.js';
import { initKey } from './key.js';
import { initNotes } from './notes.js';
import { initTest } from './quiz.js';
import { checkHealth, initGuideModal, initMobileTabs } from './ui.js';

function boot() {
  initMobileTabs();
  initGuideModal();
  initKey();
  initChat();
  initNotes();
  initTest();
  checkHealth();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
