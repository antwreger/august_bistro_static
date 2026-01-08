import { useEffect } from 'react'

export default function useFadeNearHeader(sectionClass = 'fade-near-header-text', headerSelector = 'header', headerMaskClass = 'is-fading') {
  useEffect(() => {
    const header = document.querySelector(headerSelector);
    const sections = Array.from(document.querySelectorAll(`.${sectionClass}`));
    if (!header || !sections.length) return;

    let ticking = false;

    function isTouchingHeaderBottom(rect, headerBottomY, eps = 0.5) {
      return rect.top - eps <= headerBottomY && rect.bottom + eps >= headerBottomY;
    }

    function update() {
      const hb = header.getBoundingClientRect().bottom;
      let active = false;
      for (const el of sections) {
        const r = el.getBoundingClientRect();
        if (isTouchingHeaderBottom(r, hb)) { active = true; break; }
      }
      header.classList.toggle(headerMaskClass, active);
      ticking = false;
    }

    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
      header.classList.remove(headerMaskClass);
    };
  }, [sectionClass, headerSelector, headerMaskClass]);
}
