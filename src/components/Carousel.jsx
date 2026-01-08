import React, { useEffect } from 'react'

export default function Carousel() {
  useEffect(() => {
    const root = document.querySelector('#hero-bg');
    if (!root) return;
    const images = [
      './images/carousel/2.jpg',
      './images/carousel/3.jpg',
      './images/carousel/5.jpg',
      './images/carousel/6.jpg',
      './images/carousel/7.jpg',
      './images/carousel/8.jpg',
      './images/carousel/9.jpg',
      './images/carousel/11.jpg',
    ];
    const els = images.map(src => {
      const img = document.createElement('img');
      img.src = src; img.alt = '';
      root.appendChild(img);
      return img;
    });
    root.classList.add('no-animate');
    let idx = 0;
    const first = els[0];
    (first.decode?.() ?? Promise.resolve()).finally(() => {
      first.classList.add('is-visible', 'is-zooming');
      requestAnimationFrame(() => root.classList.remove('no-animate'));
    });

    let _timer = setInterval(() => {
      const nextIdx = (idx + 1) % els.length;
      const prev = els[idx];
      const next = els[nextIdx];
      (next.decode?.() ?? Promise.resolve()).catch(()=>{}).finally(() => {
        next.classList.add('is-visible', 'is-zooming');
        requestAnimationFrame(() => {
          prev.classList.remove('is-visible');
          const onEnd = (e) => {
            if (e.propertyName !== 'opacity') return;
            prev.removeEventListener('transitionend', onEnd);
            const saved = prev.style.transition;
            prev.style.transition = 'none';
            prev.classList.remove('is-zooming');
            prev.style.transform = 'scale(1)';
            prev.offsetHeight;
            prev.style.transition = saved || '';
          };
          prev.addEventListener('transitionend', onEnd);
          idx = nextIdx;
        });
      });
    }, 6000);

    return () => clearInterval(_timer);
  }, []);

  return null;
}
