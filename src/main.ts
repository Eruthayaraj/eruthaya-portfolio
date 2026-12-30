import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/hero.css';
import './styles/sections.css';
import './styles/custom.css';
import './styles/responsive.css';
import { initCertLightbox } from './certLightbox';
import { CLASSES, MEDIA, SCENE, SELECTORS } from './constants';
import { initFloatingContact, initReveals, trackScroll, type SceneState } from './scroll';
import { initSipWidget } from './sipWidget';
import type { HeroField } from './three/heroField';

function hasWebGl(): boolean {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

function whenIdle(task: () => void): void {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(task, { timeout: SCENE.idleTimeoutMs });
  } else {
    globalThis.setTimeout(task, SCENE.idleTimeoutMs);
  }
}

function boot(): void {
  const root = document.documentElement;
  root.classList.add(CLASSES.js);

  let field: HeroField | null = null;
  let state: SceneState = { morph: 0, visibility: 1, focus: 0 };
  initReveals();
  trackScroll((next) => {
    state = next;
    field?.update(next);
  });
  initSipWidget();
  initFloatingContact();
  initCertLightbox();

  const motion = window.matchMedia(MEDIA.reducedMotion);
  const host = document.querySelector<HTMLElement>(SELECTORS.sceneHost);
  if (motion.matches || !host || !hasWebGl()) {
    return;
  }

  const drop = (): void => {
    field?.dispose();
    field = null;
    root.classList.remove(CLASSES.has3d);
  };

  whenIdle(() => {
    void import('./three/heroField')
      .then(({ createHeroField }) => {
        if (motion.matches) {
          return;
        }
        field = createHeroField(host, drop);
        field.update(state);
        root.classList.add(CLASSES.has3d);
      })
      .catch(drop); // The static CSS scene stays in place.
  });

  motion.addEventListener('change', () => {
    if (motion.matches) {
      drop();
    }
  });
}

boot();
