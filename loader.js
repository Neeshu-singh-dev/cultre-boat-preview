(() => {
  const loader = document.querySelector('.page-loader');
  if (!loader) return;

  const count = loader.querySelector('.page-loader-count');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  const maximumWait = 3000;
  let loaded = document.readyState !== 'loading';
  let frame;

  function reveal() {
    cancelAnimationFrame(frame);
    clearTimeout(fallback);
    count.textContent = '100';
    loader.classList.add('is-finished');
    window.setTimeout(() => { loader.hidden = true; }, reducedMotion ? 0 : 280);
  }

  function update(now) {
    const elapsed = now - start;
    const duration = loaded ? 450 : 1600;
    const next = Math.max(Number(count.textContent), Math.floor(1 + 94 * (1 - Math.exp(-elapsed / (duration / 3)))));
    count.textContent = next;
    if (loaded && elapsed >= (reducedMotion ? 0 : 450)) {
      reveal();
    } else {
      frame = requestAnimationFrame(update);
    }
  }

  const fallback = window.setTimeout(reveal, maximumWait);
  if (document.body.classList.contains('home-page')) {
    loaded = false;
    document.addEventListener('DOMContentLoaded', () => {
      const openingImages = [...document.querySelectorAll('[data-opening-gallery-image]')];
      Promise.allSettled(openingImages.map((image) => image.decode())).then(() => { loaded = true; });
    }, { once: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => { loaded = true; }, { once: true });
  }
  loader.hidden = false;
  frame = requestAnimationFrame(update);
})();
