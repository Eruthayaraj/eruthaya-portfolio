/** Scroll progress for the 3D scene, header state and section reveals. */
import { CLASSES, SCROLL, SELECTORS } from './constants';

export interface SceneState {
  /** 0 = swell field, 1 = three asset-class clusters. */
  morph: number;
  /** Canvas opacity; 0 pauses rendering. */
  visibility: number;
  /** Index of the highlighted cluster. */
  focus: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function initReveals(): void {
  const targets = document.querySelectorAll(SELECTORS.reveal);
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add(CLASSES.revealed);
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: SCROLL.revealThreshold },
  );
  targets.forEach((target) => observer.observe(target));
}

export function trackScroll(onChange: (state: SceneState) => void): () => void {
  const assets = document.querySelector<HTMLElement>(SELECTORS.assetSection);
  const header = document.querySelector(SELECTORS.header);
  const passages = [...document.querySelectorAll<HTMLElement>(SELECTORS.passage)];
  let frame = 0;

  const measure = (): void => {
    frame = 0;
    const viewport = window.innerHeight;
    const rect = assets?.getBoundingClientRect();
    header?.classList.toggle(CLASSES.scrolled, window.scrollY > SCROLL.headerSolidAfterPx);

    const morph = rect ? clamp01((viewport * 0.85 - rect.top) / (viewport * 0.9)) : 0;
    const leaving = rect ? clamp01((viewport - rect.bottom) / (viewport * 0.55)) : 0;
    const inHero = 1 - clamp01(window.scrollY / (viewport * 0.8));
    const resting = SCROLL.restingOpacity + (1 - SCROLL.restingOpacity) * inHero;
    const visibility = (resting + (1 - resting) * morph) * (1 - leaving);

    // The active passage is the last one whose top has passed the lower-middle of the screen.
    let focus = 0;
    passages.forEach((passage, index) => {
      if (passage.getBoundingClientRect().top < viewport * 0.6) {
        focus = index;
      }
    });
    passages.forEach((passage, index) => {
      passage.classList.toggle(CLASSES.active, morph > 0.5 && index === focus);
    });

    onChange({ morph, visibility, focus });
  };

  const schedule = (): void => {
    if (!frame) {
      frame = requestAnimationFrame(measure);
    }
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  measure();
  return measure;
}

/** Shows the floating contact button only where it duplicates and covers nothing important. */
export function initFloatingContact(): void {
  const button = document.querySelector(SELECTORS.float);
  if (!button) {
    return;
  }
  const onScreen = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        onScreen.add(target);
      } else {
        onScreen.delete(target);
      }
    }
    button.classList.toggle(CLASSES.shown, onScreen.size === 0);
  });
  document.querySelectorAll(SELECTORS.floatBlockers).forEach((target) => observer.observe(target));
}
