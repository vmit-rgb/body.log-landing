/*
 * Block 3, «твоя програма за одну розмову» (LANDING-STRUCTURE.md; Olesia,
 * 2026-11-29/30): a chat with an AI drawn the way the install animations are,
 * moved from the workspace prototype CHAT-ANIMATION.html. The phone stands
 * still, only the chat inside scrolls, and it scrolls up as a real chat:
 * new lines come in at the bottom and push the old ones up. It plays once,
 * when it comes on screen, and stays scrolled to the bottom; the person
 * scrolls up by hand. The chat ends in the AI (Olesia: no step into the app)
 * and has no «ще раз» (Olesia).
 *
 * The whole chat is HTML in the page, so it reads without JavaScript and to a
 * screen reader. With «reduce motion» it shows at once. The wheel or a key on
 * the chat while it plays stops the motion and shows it all (WCAG 2.2.2). A tap
 * doesn't (Olesia, 2026-12-03): the chat goes on, and a finger that scrolls up
 * keeps its place until it comes back to the bottom.
 */

/** The AI «types» this long before each of its lines. */
export const TYPING_MS = 1200;
/** The pause before the first line, once the chat is on screen. */
const START_MS = 720;
/** How long a line stays before the next one, when the markup says nothing. */
const HOLD_MS = 900;

export interface ChatEnv {
  readonly reducedMotion: boolean;
}

export function mountChat(doc: Document, { reducedMotion }: ChatEnv): void {
  const chat = doc.querySelector<HTMLElement>('[data-ai-chat]');
  const log = chat?.querySelector<HTMLElement>('[data-chat-log]');
  if (!chat || !log) return;
  const lines = [...chat.querySelectorAll<HTMLElement>('.msg')];
  const toBottom = () => { log.scrollTop = log.scrollHeight; };
  // off while a finger has scrolled the chat up, back on at the bottom
  let following = true;
  const follow = () => { if (following) toBottom(); };

  if (reducedMotion || typeof IntersectionObserver !== 'function') {
    toBottom();
    // the box may get its size only later (fonts, images above): keep it at the bottom then too
    requestAnimationFrame?.(toBottom);
    return;
  }

  lines.forEach((line) => line.classList.add('msg--waiting'));
  const timers: ReturnType<typeof setTimeout>[] = [];
  let dots: HTMLElement | null = null;
  let done = false;

  const showAll = () => {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    dots?.remove();
    dots = null;
    lines.forEach((line) => line.classList.remove('msg--waiting'));
    toBottom();
  };

  const play = () => {
    let at = START_MS;
    for (const line of lines) {
      if (line.classList.contains('msg--ai')) {
        const typingAt = at;
        timers.push(setTimeout(() => {
          dots = doc.createElement('li');
          dots.className = 'ai-chat__typing';
          dots.setAttribute('aria-hidden', 'true');
          dots.innerHTML = '<i></i><i></i><i></i>';
          line.before(dots);
          follow();
        }, typingAt));
        at += TYPING_MS;
      }
      timers.push(setTimeout(() => {
        dots?.remove();
        dots = null;
        line.classList.remove('msg--waiting');
        follow();
      }, at));
      at += Number(line.dataset.hold) || HOLD_MS;
    }
    timers.push(setTimeout(() => { done = true; }, at));
  };

  let started = false;
  const seen = new IntersectionObserver(([entry]) => {
    if (started || !entry?.isIntersecting) return;
    started = true;
    seen.disconnect();
    play();
  }, { threshold: 0.5 });
  seen.observe(chat);
  for (const type of ['wheel', 'keydown']) {
    log.addEventListener(type, showAll, { passive: true });
  }
  log.addEventListener('touchstart', () => { following = false; }, { passive: true });
  log.addEventListener('scroll', () => {
    if (log.scrollHeight - log.scrollTop - log.clientHeight < 8) following = true;
  }, { passive: true });
}
