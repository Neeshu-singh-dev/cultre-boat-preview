const gallery = document.querySelector('.custom-dual-scroll-slider');

if (gallery) {
  const viewport = gallery.querySelector('.custom-dual-scroll-slider-viewport');
  const leftTrack = gallery.querySelector('.left-slide .swiper-wrapper');
  const rightTrack = gallery.querySelector('.right-slide .swiper-wrapper');

  // Start the full image request before its slide enters either track's viewport.
  if ('IntersectionObserver' in window) {
    const galleryImageLoader = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.loading = 'eager';
        observer.unobserve(entry.target);
      }
    }, { root: viewport, rootMargin: '900px 0px' });

    viewport.querySelectorAll('[data-gallery-preview][loading="lazy"]').forEach((image) => {
      galleryImageLoader.observe(image);
    });
  }
  const textSlides = [...viewport.querySelectorAll('.custom-text-slider__slide')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const textPoses = [
    { phase: 0, x: -72, turn: 58, scale: 2, opacity: 0 },
    { phase: 0.12, x: -45, turn: 38, scale: 1.62, opacity: 1 },
    { phase: 0.24, x: -19, turn: 22, scale: 1.25, opacity: 1 },
    { phase: 0.35, x: 0, turn: 0, scale: 1, opacity: 1 },
    { phase: 0.49, x: 26, turn: -25, scale: 1.49, opacity: 1 },
    { phase: 0.60, x: 39, turn: -43, scale: 2.12, opacity: 1 },
    { phase: 0.72, x: 78, turn: -58, scale: 2.28, opacity: 0 },
  ];

  function mix(from, to, amount) {
    return from + (to - from) * amount;
  }

  function renderText(distance) {
    const settleDistance = Math.min(viewportHeight * 0.6, scrollTravel);
    const slidingEnd = scrollTravel - settleDistance;
    const gridProgress = settleDistance ? Math.max(0, (distance - slidingEnd) / settleDistance) : 0;
    const settle = gridProgress * gridProgress * (3 - 2 * gridProgress);
    const cycle = Math.min(distance, slidingEnd) / (1.08 * viewportHeight);
    const openingReveal = Math.min(1, distance / (viewportHeight * 0.2));

    textSlides.forEach((slide, index) => {
      const phase = (1.35 + cycle - index / textSlides.length) % 1;
      const next = textPoses.findIndex((pose) => phase < pose.phase);
      const from = textPoses[next < 0 ? textPoses.length - 1 : next - 1];
      const to = next < 0 ? from : textPoses[next];
      const amount = from === to ? 0 : (phase - from.phase) / (to.phase - from.phase);
      const x = mix(-mix(from.x, to.x, amount), (index - 1) * 26, settle);
      const turn = mix(-mix(from.turn, to.turn, amount), 0, settle);
      const scale = mix(mix(from.scale, to.scale, amount), 1, settle);
      const opacity = mix(mix(from.opacity, to.opacity, amount) * (index === 0 ? 1 : openingReveal), 1, settle);

      const edge = Math.min(1, Math.abs(turn) / 58);
      const edgeCurve = edge * edge * (3 - 2 * edge);
      const perspective = mix(540, 395, edgeCurve);
      slide.style.setProperty('--word-wave-strength', (edgeCurve * (1 - settle)).toFixed(3));
      slide.style.setProperty('--word-wave-position', (0.5 + x / 100).toFixed(3));
      slide.style.transform = 'translateX(' + x + '%) perspective(' + perspective + 'px) rotateY(' + turn + 'deg) scale(' + scale + ')';
      slide.style.opacity = opacity;
      slide.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    });
  }


  let leftTravel = 0;
  let rightTravel = 0;
  let scrollTravel = 0;
  let viewportHeight = 1;
  let frame = null;
  let lastFrameTime = null;
  let displayedTextDistance = null;

  function renderGallery(timestamp) {
    frame = null;
    const scrolled = -gallery.getBoundingClientRect().top;
    const progress = scrollTravel ? Math.max(0, Math.min(1, scrolled / scrollTravel)) : 0;

    const targetTextDistance = progress * scrollTravel;
    viewport.style.setProperty('--scroll-hint-opacity', Math.max(0, 1 - progress * 1.25));
    const elapsed = lastFrameTime === null ? 16 : timestamp - lastFrameTime;
    const smoothing = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / 105);
    displayedTextDistance ??= targetTextDistance;
    displayedTextDistance += (targetTextDistance - displayedTextDistance) * smoothing;

    const textIsMoving = Math.abs(targetTextDistance - displayedTextDistance) > 0.05;
    if (!textIsMoving) displayedTextDistance = targetTextDistance;
    if (reducedMotion.matches) {
      viewport.classList.toggle('is-text-grid', scrollTravel > 0 && targetTextDistance >= scrollTravel - 2);
      textSlides.forEach((slide) => slide.removeAttribute('style'));
    } else {
      viewport.classList.remove('is-text-grid');
      renderText(Math.min(displayedTextDistance, scrollTravel));
    }
    lastFrameTime = textIsMoving ? timestamp : null;
    if (textIsMoving) requestRender();

    leftTrack.style.transform = 'translateY(' + (-progress * leftTravel) + 'px)';
    rightTrack.style.transform = 'translateY(' + ((progress - 1) * rightTravel) + 'px)';

  }

  function requestRender() {
    if (frame === null) frame = requestAnimationFrame(renderGallery);
  }

  function measureGallery() {
    viewportHeight = Math.max(1, viewport.getBoundingClientRect().height);
    leftTravel = Math.max(0, leftTrack.getBoundingClientRect().height - viewportHeight);
    rightTravel = Math.max(0, rightTrack.getBoundingClientRect().height - viewportHeight);
    scrollTravel = Math.max(leftTravel, rightTravel);
    gallery.style.setProperty('--gallery-travel', scrollTravel + 'px');
    requestRender();
  }

  gallery.classList.add('is-scroll-gallery');
  measureGallery();

  const resizeObserver = new ResizeObserver(measureGallery);
  resizeObserver.observe(viewport);
  resizeObserver.observe(leftTrack);
  resizeObserver.observe(rightTrack);

  reducedMotion.addEventListener('change', requestRender);
  window.addEventListener('scroll', requestRender, { passive: true });
  gallery.addEventListener('dragstart', (event) => event.preventDefault());
}

if (document.body.matches('.home-page, .pr-page')) {
  const isHomeCursor = document.body.classList.contains('home-page');
  const trailEnabled = window.matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  const spacing = 46;
  let lastPoint = null;

  const cursor = document.createElement('span');
  cursor.className = 'homepage-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.hidden = true;
  document.body.append(cursor);

  let pointer = null;
  let ring = null;
  let center = null;
  let ringFrame = null;
  let previousFrame = null;

  function renderRing(timestamp) {
    ringFrame = null;
    const elapsed = previousFrame === null ? 16 : timestamp - previousFrame;
    const step = 1 - Math.exp(-elapsed / (isHomeCursor ? 38 : 62));
    ring.x += (pointer.x - ring.x) * step;
    ring.y += (pointer.y - ring.y) * step;

    const centerStep = 1 - Math.exp(-elapsed / (isHomeCursor ? 14 : 24));
    center.x += (pointer.x - center.x) * centerStep;
    center.y += (pointer.y - center.y) * centerStep;

    const moving = Math.hypot(pointer.x - ring.x, pointer.y - ring.y) > 0.25;
    if (!moving) center = { ...pointer };
    cursor.style.setProperty('--cursor-x', center.x + 'px');
    cursor.style.setProperty('--cursor-y', center.y + 'px');
    if (!moving) ring = { ...pointer };
    cursor.style.setProperty('--ring-x', ring.x + 'px');
    cursor.style.setProperty('--ring-y', ring.y + 'px');
    previousFrame = moving ? timestamp : null;
    if (moving) ringFrame = requestAnimationFrame(renderRing);
  }


  function hideCursor() {
    if (ringFrame !== null) cancelAnimationFrame(ringFrame);
    ringFrame = previousFrame = ring = center = pointer = null;
    cursor.hidden = true;
    document.body.classList.remove('has-homepage-cursor');
    lastPoint = null;
  }


  window.addEventListener('pointermove', (event) => {
    if (!trailEnabled.matches || event.pointerType !== 'mouse') {
      hideCursor();
      return;
    }

    cursor.hidden = false;
    document.body.classList.add('has-homepage-cursor');

    const point = { x: event.clientX, y: event.clientY };
    pointer = point;
    if (!ring) {
      ring = { ...point };
      center = { ...point };
      cursor.style.setProperty('--cursor-x', point.x + 'px');
      cursor.style.setProperty('--cursor-y', point.y + 'px');
      cursor.style.setProperty('--ring-x', point.x + 'px');
      cursor.style.setProperty('--ring-y', point.y + 'px');
    }
    if (ringFrame === null) ringFrame = requestAnimationFrame(renderRing);
    const origin = lastPoint ?? point;
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const distance = Math.hypot(dx, dy);
    if (lastPoint && distance < spacing) return;

    const count = Math.min(4, Math.max(1, Math.floor(distance / spacing)));
    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) {
      const fraction = i / count;
      const dot = document.createElement('span');
      dot.className = 'cursor-trail-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.left = origin.x + dx * fraction + 'px';
      dot.style.top = origin.y + dy * fraction + 'px';
      dot.addEventListener('animationend', () => dot.remove(), { once: true });
      dot.addEventListener('animationcancel', () => dot.remove(), { once: true });
      fragment.append(dot);
    }
    document.body.append(fragment);
    lastPoint = point;
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', hideCursor);
  window.addEventListener('blur', hideCursor);
  trailEnabled.addEventListener('change', hideCursor);
}

const homeMenu = document.querySelector('.home-menu');
if (homeMenu) {
  const toggle = homeMenu.querySelector('summary');
  const content = document.querySelectorAll('main, .site-social-footer');

  function syncMenu() {
    toggle.setAttribute('aria-label', homeMenu.open ? 'Close menu' : 'Open menu');
    content.forEach((section) => { section.inert = homeMenu.open; });
  }

  homeMenu.addEventListener('toggle', syncMenu);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !homeMenu.open) return;
    homeMenu.open = false;
    syncMenu();
    toggle.focus();
  });
  syncMenu();
}




// PR PAGE

if (typeof Swiper !== 'undefined') {
  document.querySelectorAll('.custom-cinema-slideshow').forEach(function (root) {

      var el = root.querySelector('.custom-cinema-slideshow__swiper');
      if (root.hasAttribute('data-autoplay-reverse')) el.dir = 'rtl';
      const track = el.querySelector('.swiper-wrapper');
      if (track.children.length === 6) {
        for (const slide of [...track.children]) {
          const copy = slide.cloneNode(true);
          copy.setAttribute('aria-hidden', 'true');
          copy.querySelector('img').alt = '';
          track.append(copy);
        }
      }
      var imgs = Array.prototype.slice.call(el.querySelectorAll('img'));
      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Auto-width slides need real image sizes, so wait for the images first
      // (with a 4s safety timeout so one slow image can't block the slider).
      var ready = Promise.race([
        Promise.all(imgs.map(function (img) {
          return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
        })),
        new Promise(function (resolve) { setTimeout(resolve, 4000); })
      ]);

      let edgeFrame = null;
      const pixelsPerSecond = 85;
      let transitionStart = null;

      function renderEdges(swiper) {
        edgeFrame = null;
        if (swiper.destroyed) return;

        const halfWidth = swiper.width / 2;
        const translate = swiper.getTranslate();
        swiper.slides.forEach((slide, index) => {
          const position = (swiper.slidesGrid[index] + translate) / halfWidth * (swiper.rtlTranslate ? -1 : 1);
          const edge = Math.max(0, Math.min(1, (Math.abs(position) - 0.62) / 0.38));
          const angle = halfWidth < 300 ? 0 : -Math.sign(position) * edge * 20;
          slide.style.setProperty('--cinema-tilt', angle + 'deg');
          slide.style.setProperty('--cinema-hinge', position < 0 ? 'right center' : 'left center');
        });
        if (swiper.animating) edgeFrame = requestAnimationFrame(() => renderEdges(swiper));
      }

      ready.then(function () {
        var swiper = new Swiper(el, {
          centeredSlides: true,
          slidesPerView: 'auto',
          spaceBetween: 24,
          loop: true,
          speed: reduceMotion ? 0 : 3600,
          grabCursor: true,
          slideToClickedSlide: true,
          autoplay: {
            enabled: !reduceMotion,
            delay: reduceMotion ? 3500 : 0,
            disableOnInteraction: false,
            pauseOnMouseEnter: true
          },
          mousewheel: {
            forceToAxis: true,   // only sideways wheel/trackpad moves it, page scroll stays free
            thresholdDelta: 10,
            thresholdTime: 500
          },
          keyboard: { enabled: true, onlyInViewport: true },
          on: {
            setTransition(swiper, duration) {
              transitionStart = duration > 0 ? swiper.translate : null;
            },
            setTranslate(swiper) {
              if (transitionStart !== null) {
                const distance = Math.abs(swiper.translate - transitionStart);
                swiper.wrapperEl.style.transitionDuration = (distance / pixelsPerSecond) + "s";
                transitionStart = null;
              }
              if (edgeFrame === null && !reduceMotion) {
                edgeFrame = requestAnimationFrame(() => renderEdges(swiper));
              }
            }
          }
        });



        // If any image finishes loading late, re-measure
        imgs.forEach(function (img) {
          img.addEventListener('load', function () { swiper.update(); });
        });
      });
    });
}

const celebritySlider = document.querySelector('.pr-celebrity-slider');
if (celebritySlider && typeof Swiper !== 'undefined') {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swiper = new Swiper(celebritySlider.querySelector('.pr-celebrity-swiper'), {
    slidesPerView: 1,
    slidesPerGroup: 1,
    speed: reduceMotion ? 0 : 450,
    loop: true,
    autoplay: {
      enabled: !reduceMotion,
      delay: 3500,
      disableOnInteraction: false,
      pauseOnMouseEnter: true,
    },
    navigation: {
      prevEl: celebritySlider.querySelector('.pr-celebrity-prev'),
      nextEl: celebritySlider.querySelector('.pr-celebrity-next'),
    },
    pagination: {
      el: celebritySlider.querySelector('.pr-celebrity-pagination'),
      clickable: true,
    },
    breakpoints: {
      768: { slidesPerView: 2, slidesPerGroup: 2 },
    },
  });

}
