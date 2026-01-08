import { useEffect } from 'react'

export default function useScrollToMiddle() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll('a[href^="#"]'));
    if (!links.length) return;

    const customScrollRules = { '#meny': { behavior: 'smooth', block: 'start', offset: 36 } };

    function onClick(event) {
      const link = event.currentTarget;
      const id = link.getAttribute('href');
      const target = document.querySelector(id);
      if (!target) return;
      event.preventDefault();
      const rule = customScrollRules[id];
      if (rule && rule.block === 'start' && rule.offset) {
        const rect = target.getBoundingClientRect();
        const scrollTop = window.scrollY + rect.top - rule.offset;
        window.scrollTo({ top: scrollTop, behavior: rule.behavior });
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      history.pushState(null, '', id);
    }

    links.forEach(l => l.addEventListener('click', onClick));
    return () => links.forEach(l => l.removeEventListener('click', onClick));
  }, []);
}
