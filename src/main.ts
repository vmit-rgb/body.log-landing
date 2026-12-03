import './styles/fonts.css';
import './styles/tokens.css';
import './styles/landing.css';
import './styles/glass.css';
import './styles/motion.css';
import './styles/install-demo.css';
import { leaveLoading } from './boot';
import { mountInstallDemos } from './install-demo';
import { mountFlight } from './flight';
import { mountHero } from './hero-scene';
import { wireCases } from './cases';
import { mountChat } from './ai-chat';
import { safeStore, startLook } from './look';
import { initLanding } from './landing';
import { detectPlatform } from './platform';
import { wireReveal } from './reveal';
import { wireToTop } from './totop';
import { wireStickyStart } from './sticky-start';

// the visitor's theme and accent (the head script put the kept ones on already); the row under the settings
startLook(document, {
  lang: document.documentElement.lang === 'en' ? 'en' : 'uk',
  store: safeStore(() => window.localStorage),
  systemLight: window.matchMedia('(prefers-color-scheme: light)'),
});
// B4 (FIXES-1.0.1.md): the drawn phones under the install steps, in the page's language
const demos = mountInstallDemos(document, {
  lang: document.documentElement.lang === 'en' ? 'en' : 'uk',
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  icon: `${import.meta.env.BASE_URL}favicon.png`,
});
initLanding(
  document,
  detectPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }),
  // Same breakpoint as the desktop layout in landing.css.
  window.matchMedia('(min-width: 1024px)').matches,
  undefined,
  demos,
);
mountFlight(document);
// block 1 (LANDING-STRUCTURE.md): this month's ASCII scene and the switcher < month >
mountHero(document, {
  lang: document.documentElement.lang === 'en' ? 'en' : 'uk',
  now: new Date(),
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)'),
});
// block 2: three made-up cases, each phone turns to its own sections
wireCases(document, document.documentElement.lang === 'en' ? 'en' : 'uk');
// block 3: the chat with an AI, played once when it comes on screen
mountChat(document, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
wireToTop(document);
// «як почати» stuck to the bottom of a phone once the hero's button is gone
wireStickyStart(document, window.matchMedia('(min-width: 1024px)').matches);
wireReveal(document, leaveLoading(document, performance.now()));
