import { useEffect } from 'react'

export default function useFadeOnScroll(className = 'fade-on-scroll') {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll(`.${className}`));
    if (!els.length) return;

    let ticking = false;
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

    function update() {
      const winH = window.innerHeight;
      const center = winH / 2;
      const fadeDist = winH / 2;
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        const distFromCenter = Math.abs(rect.top + rect.height / 2 - center);
        const t = clamp(distFromCenter / fadeDist, 0, 1);
        el.style.opacity = (1 - t).toFixed(3);
      }
      ticking = false;
    }

    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
      // reset inline opacity
      for (const el of els) el.style.opacity = '';
    };
  }, [className]);
}
