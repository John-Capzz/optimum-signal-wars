// Entry point: fonts, styles, screen registry, boot.
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './styles/main.css';

import { initRouter, registerScreens, go } from './ui/router.js';
import { splashScreen } from './ui/screens/splash.js';
import { menuScreen } from './ui/screens/menu.js';
import { setupScreen } from './ui/screens/setup.js';
import { campaignScreen } from './ui/screens/campaign.js';
import { battleScreen } from './ui/screens/battle.js';
import { shopScreen } from './ui/screens/shop.js';
import { profileScreen } from './ui/screens/profile.js';
import { settingsScreen } from './ui/screens/settings.js';
import { rewardScreen } from './reward/turbocard.js';
import { unlockAudio } from './audio/audio.js';

registerScreens({
  splash: splashScreen,
  menu: menuScreen,
  setup: setupScreen,
  campaign: campaignScreen,
  battle: battleScreen,
  shop: shopScreen,
  profile: profileScreen,
  settings: settingsScreen,
  reward: rewardScreen,
});

initRouter(document.getElementById('app'));
// any first interaction unlocks Web Audio (autoplay policies)
window.addEventListener('pointerdown', unlockAudio, { once: true });
// stop pinch-zoom / double-tap zoom on iOS during play
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// test/debug hook used by tests/*.mjs (harmless in production)
window.__go = go;

go('splash');
