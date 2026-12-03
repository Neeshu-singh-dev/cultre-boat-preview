(() => {
  const home = document.querySelector('.home-page');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!home || motion.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'homepage-water';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  async function loadTexture(unit, path, repeat) {
    const image = new Image();
    image.src = path;
    await image.decode();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  }

  async function start() {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, [
      'attribute vec2 position;',
      'void main() { gl_Position = vec4(position, 0.0, 1.0); }'
    ].join('\n')));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, [
      'precision mediump float;',
      'uniform vec2 size;',
      'uniform float time;',
      'uniform vec3 ripples[4];',
      'uniform sampler2D normals;',
      'uniform sampler2D light;',
      'void main() {',
      '  vec2 uv = gl_FragCoord.xy / size;',
      '  vec2 aspect = vec2(size.x / size.y, 1.0);',
      '  vec2 surface = uv * aspect;',
      '  vec2 normal = texture2D(normals, surface * 0.7 + time * vec2(0.016, -0.012)).rg - 0.5;',
      '  vec2 shift = normal * 0.16;',
      '  float highlight = 0.0;',
      '  for (int i = 0; i < 4; i++) {',
      '    vec2 delta = (uv - ripples[i].xy) * aspect;',
      '    float distance = length(delta);',
      '    float age = ripples[i].z;',
      '    float ring = distance - age * 0.14;',
      '    float envelope = exp(-abs(ring) * 24.0) * max(0.0, 1.0 - age / 1.8);',
      '    float wave = sin(ring * 35.0) * envelope;',
      '    shift += delta / max(distance, 0.002) * wave * 0.013;',
      '    highlight += max(wave, 0.0) * exp(-distance * 9.0) * 0.018;',
      '  }',
      '  vec2 drift = vec2(sin(time * 0.27), cos(time * 0.20)) * 0.14;',
      '  vec2 lightUV = (uv - 0.5) * 0.71 + 0.5 + drift + shift;',
      '  float glow = texture2D(light, lightUV).r;',
      '  float reflection = texture2D(light, vec2(1.0 - lightUV.x, lightUV.y) - drift * 0.33).r;',
      '  float illumination = smoothstep(0.08, 0.34, mix(glow, reflection, 0.35));',
      '  float alpha = illumination * 0.19 + highlight;',
      '  gl_FragColor = vec4(vec3(0.61, 0.77, 0.91) * alpha, alpha);',
      '}'
    ].join('\n')));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

    await Promise.all([
      loadTexture(0, 'Media/water7.jpg', true),
      loadTexture(1, 'Media/water14copy2.webp', false)
    ]);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const size = gl.getUniformLocation(program, 'size');
    const time = gl.getUniformLocation(program, 'time');
    const ripples = gl.getUniformLocation(program, 'ripples[0]');
    gl.uniform1i(gl.getUniformLocation(program, 'normals'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'light'), 1);

    const gallery = home.querySelector('.custom-dual-scroll-slider-viewport');
    const photos = [...gallery.querySelectorAll('.custom-dual-scroll-slider-grid img')];
    const visiblePhotos = new Set();
    const photoTextures = new Map();
    const drawnPhotos = new Set();
    const photoProgram = gl.createProgram();
    gl.attachShader(photoProgram, compile(gl.VERTEX_SHADER, [
      'attribute vec2 position;',
      'void main() { gl_Position = vec4(position, 0.0, 1.0); }'
    ].join('\n')));
    gl.attachShader(photoProgram, compile(gl.FRAGMENT_SHADER, [
      'precision mediump float;',
      'uniform vec2 size;',
      'uniform float time;',
      'uniform vec3 ripples[4];',
      'uniform vec4 photoRect;',
      'uniform float photoZoom;',
      'uniform sampler2D photo;',
      'uniform sampler2D normals;',
      'void main() {',
      '  vec2 uv = gl_FragCoord.xy / size;',
      '  vec2 aspect = vec2(size.x / size.y, 1.0);',
      '  vec2 normal = texture2D(normals, uv * aspect * 0.7 + time * vec2(0.016, -0.012)).rg - 0.5;',
      '  vec2 shift = normal * 0.013;',
      '  for (int i = 0; i < 4; i++) {',
      '    vec2 delta = (uv - ripples[i].xy) * aspect;',
      '    float distance = length(delta);',
      '    float age = ripples[i].z;',
      '    float ring = distance - age * 0.14;',
      '    float envelope = exp(-abs(ring) * 24.0) * max(0.0, 1.0 - age / 1.8);',
      '    shift += delta / max(distance, 0.002) * sin(ring * 35.0) * envelope * 0.014;',
      '  }',
      '  vec2 point = uv + shift / aspect;',
      '  vec2 imageUV = (point - photoRect.xy) / photoRect.zw;',
      '  vec2 edge = min(imageUV, 1.0 - imageUV) * photoRect.zw * size;',
      '  float coverage = smoothstep(-0.6, 0.6, min(edge.x, edge.y));',
      '  if (coverage <= 0.0) discard;',
      '  vec2 sampleUV = (imageUV - 0.5) / photoZoom + 0.5;',
      '  vec3 color = texture2D(photo, vec2(sampleUV.x, 1.0 - sampleUV.y)).rgb * 0.72;',
      '  gl_FragColor = vec4(color * coverage, coverage);',
      '}'
    ].join('\n')));
    gl.bindAttribLocation(photoProgram, position, 'position');
    gl.linkProgram(photoProgram);
    if (!gl.getProgramParameter(photoProgram, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(photoProgram));
    const photoSize = gl.getUniformLocation(photoProgram, 'size');
    const photoTime = gl.getUniformLocation(photoProgram, 'time');
    const photoRipples = gl.getUniformLocation(photoProgram, 'ripples[0]');
    const photoRect = gl.getUniformLocation(photoProgram, 'photoRect');
    const photoZoom = gl.getUniformLocation(photoProgram, 'photoZoom');
    const zoomByPhoto = new WeakMap();
    const canHover = matchMedia('(hover: hover) and (pointer: fine)');
    const upload = document.createElement('canvas');
    const uploadContext = upload.getContext('2d');
    gl.useProgram(photoProgram);
    gl.uniform1i(gl.getUniformLocation(photoProgram, 'photo'), 2);
    gl.uniform1i(gl.getUniformLocation(photoProgram, 'normals'), 0);

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visiblePhotos.add(entry.target);
        else visiblePhotos.delete(entry.target);
      }
    });
    photos.forEach(photo => observer.observe(photo));

    const points = new Float32Array(12);
    const born = new Float64Array(4).fill(-Infinity);
    let slot = 0;
    let lastX = -Infinity;
    let lastY = -Infinity;
    let lastRipple = -Infinity;
    let frame = 0;
    let lost = false;
    const started = performance.now();
    const wordPadding = 24;
    const wordByLabel = new Map();
    const wordResize = new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        const word = wordByLabel.get(target);
        if (!word || contentRect.width < 1 || contentRect.height < 1) continue;
        prepareWord(word, contentRect.width, contentRect.height);
      }
    });
    const words = [...gallery.querySelectorAll('.custom-text-slider__heading')].flatMap(label => {
      const output = document.createElement('canvas');
      const texture = document.createElement('canvas');
      const brush = output.getContext('2d');
      const ink = texture.getContext('2d');
      if (!brush || !ink) return [];
      output.className = 'homepage-word-canvas';
      output.setAttribute('aria-hidden', 'true');
      label.append(output);
      const word = {
        label,
        slide: label.closest('.custom-text-slider__slide'),
        width: 0,
        output, texture, brush, ink
      };
      wordByLabel.set(label, word);
      wordResize.observe(label);
      return [word];
    });
    document.fonts.ready.then(() => {
      words.forEach(word => {
        if (word.width) prepareWord(word, word.width, word.height);
      });
    });

    function prepareWord(word, width, height) {
      const { label, output, texture, brush, ink } = word;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      word.width = width;
      word.height = height;
      texture.width = Math.ceil(width * density);
      texture.height = Math.ceil(height * density);
      output.width = Math.ceil((width + 2 * wordPadding) * density);
      output.height = Math.ceil((height + 2 * wordPadding) * density);
      brush.setTransform(density, 0, 0, density, 0, 0);
      ink.setTransform(density, 0, 0, density, 0, 0);
      const style = getComputedStyle(label);
      ink.font = [style.fontWeight, style.fontSize, style.fontFamily].join(' ');
      ink.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      ink.textBaseline = 'middle';
      ink.textAlign = 'center';
      ink.fillStyle = '#fff';
      ink.fillText(label.textContent.trim().toUpperCase(), width / 2, height / 2);
    }
    let lastDraw = -Infinity;

    function rippleAt(x, y, aspect) {
      let wave = 0;
      for (let i = 0; i < points.length; i += 3) {
        const age = points[i + 2];
        if (age >= 1.8) continue;
        const distance = Math.hypot((x - points[i]) * aspect, y - points[i + 1]);
        const ring = distance - age * 0.14;
        wave += Math.sin(ring * 35) * Math.exp(-Math.abs(ring) * 24) * (1 - age / 1.8);
      }
      return Math.max(-1, Math.min(1, wave));
    }

    function bendWords(seconds, viewportWidth, viewportHeight) {
      const aspect = viewportWidth / Math.max(1, viewportHeight);
      const wavelength = Math.max(180, Math.min(620, viewportWidth * .45));
      const spatialFrequency = 2 * Math.PI / wavelength;
      words.forEach(({ label, slide, width, height, brush, texture }) => {
        if (!width || slide.style.visibility === 'hidden') return;
        const x = Number(slide.style.getPropertyValue('--word-wave-position') || '0.5');
        const canvasWidth = width + 2 * wordPadding;
        const canvasHeight = height + 2 * wordPadding;
        brush.clearRect(0, 0, canvasWidth, canvasHeight);
        const strips = Math.ceil(width / 3);
        const sourceStep = texture.width / strips;
        const step = width / strips;
        const span = Math.min(1, width / 270);
        const left = x * viewportWidth - width / 2;
        const drift = screenX => Math.sin(screenX * spatialFrequency - seconds * 1.45) * 5;
        for (let i = 0; i < strips; i++) {
          const screenX = left + i * step;
          const sampleX = screenX + step / 2;
          const phase = sampleX * spatialFrequency;
          const swell = Math.sin(phase - seconds * 1.45);
          const crossWave = Math.sin(phase / .59 - seconds * 2.15 + .8);
          const ripple = rippleAt(sampleX / Math.max(1, viewportWidth), .5, aspect) * 12;
          const lift = (swell * 5.5 + crossWave * 2.4) * (.72 + span * .28);
          const flex = swell * .036 + crossWave * .014 + ripple * .01;
          const stripHeight = height * (1 + flex);
          const offset = drift(screenX);
          brush.drawImage(texture, i * sourceStep, 0, sourceStep, texture.height,
            wordPadding + i * step + offset, canvasHeight / 2 - stripHeight / 2 + lift + ripple * .5,
            step + drift(screenX + step) - offset + .45, stripHeight);
        }
        brush.globalCompositeOperation = 'source-in';
        brush.fillStyle = getComputedStyle(label).color;
        brush.fillRect(0, 0, canvasWidth, canvasHeight);
        brush.globalCompositeOperation = 'source-over';
        label.classList.add('has-word-canvas');
      });
    }

    function drawPhotos(width, height, viewportWidth, viewportHeight, seconds) {
      const clip = gallery.getBoundingClientRect();
      const clipBottom = Math.max(0, Math.floor((viewportHeight - clip.bottom) / viewportHeight * height));
      const clipTop = Math.min(height, Math.ceil((viewportHeight - clip.top) / viewportHeight * height));
      const current = new Set();
      let uploaded = false;
      gl.useProgram(photoProgram);
      gl.uniform2f(photoSize, width, height);
      gl.uniform1f(photoTime, seconds);
      gl.uniform3fv(photoRipples, points);
      gl.activeTexture(gl.TEXTURE2);
      gl.enable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const photo of visiblePhotos) {
        const rect = photo.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.bottom <= Math.max(0, clip.top) || rect.top >= Math.min(viewportHeight, clip.bottom)) continue;
        const x = Math.max(0, Math.floor((rect.left - 14) / viewportWidth * width));
        const right = Math.min(width, Math.ceil((rect.right + 14) / viewportWidth * width));
        const y = Math.max(clipBottom, Math.floor((viewportHeight - rect.bottom - 14) / viewportHeight * height));
        const top = Math.min(clipTop, Math.ceil((viewportHeight - rect.top + 14) / viewportHeight * height));
        if (right <= x || top <= y) continue;
        let texture = photoTextures.get(photo);
        if (!texture) {
          if (uploaded || !uploadContext || !photo.complete || !photo.naturalWidth) continue;
          uploaded = true;
          const ratio = Math.min(1, 1024 / Math.max(photo.naturalWidth, photo.naturalHeight));
          upload.width = Math.max(1, Math.round(photo.naturalWidth * ratio));
          upload.height = Math.max(1, Math.round(photo.naturalHeight * ratio));
          uploadContext.drawImage(photo, 0, 0, upload.width, upload.height);
          texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);
          } catch {
            gl.deleteTexture(texture);
            continue;
          }
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          photoTextures.set(photo, texture);
        }
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.scissor(x, y, right - x, top - y);
        gl.uniform4f(photoRect, rect.left / viewportWidth, (viewportHeight - rect.bottom) / viewportHeight,
          rect.width / viewportWidth, rect.height / viewportHeight);
        const targetZoom = canHover.matches && photo.matches(':hover') ? 1.045 : 1;
        const currentZoom = zoomByPhoto.get(photo) ?? 1;
        const zoom = currentZoom + (targetZoom - currentZoom) * 0.16;
        zoomByPhoto.set(photo, zoom);
        gl.uniform1f(photoZoom, zoom);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        current.add(photo);
        if (!drawnPhotos.has(photo)) photo.classList.add('is-water-photo');
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      for (const photo of drawnPhotos) {
        if (!current.has(photo)) photo.classList.remove('is-water-photo');
      }
      drawnPhotos.clear();
      current.forEach(photo => drawnPhotos.add(photo));
      for (const [photo, texture] of photoTextures) {
        if (visiblePhotos.has(photo)) continue;
        gl.deleteTexture(texture);
        photoTextures.delete(photo);
      }
    }

    function addRipple(event) {
      if (event.pointerType !== 'mouse' || motion.matches || lost) return;
      const now = performance.now();
      if (now - lastRipple < 95 || Math.hypot(event.clientX - lastX, event.clientY - lastY) < 34) return;
      lastRipple = now;
      lastX = event.clientX;
      lastY = event.clientY;
      points[slot * 3] = lastX / canvas.clientWidth;
      points[slot * 3 + 1] = 1 - lastY / canvas.clientHeight;
      born[slot] = now;
      slot = (slot + 1) % born.length;
    }

    function render(now) {
      const seconds = (now - started) / 1000;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      for (let i = 0; i < born.length; i++) points[i * 3 + 2] = Math.min(2, (now - born[i]) / 1000);

      if (now - lastDraw >= 24) {
        lastDraw = now;
        bendWords(seconds, viewportWidth, viewportHeight);
        const width = Math.max(1, Math.round(viewportWidth * 0.70));
        const height = Math.max(1, Math.round(viewportHeight * 0.70));
        if (width !== canvas.width || height !== canvas.height) {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
        }
        gl.useProgram(program);
        gl.uniform2f(size, width, height);
        gl.uniform1f(time, seconds);
        gl.uniform3fv(ripples, points);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        drawPhotos(width, height, viewportWidth, viewportHeight, seconds);
      }
      frame = requestAnimationFrame(render);
    }

    function sync() {
      cancelAnimationFrame(frame);
      const active = !motion.matches && !lost;
      home.classList.toggle('has-homepage-water', active);
      if (active && !document.hidden) frame = requestAnimationFrame(render);
      if (!active) {
        drawnPhotos.forEach(photo => photo.classList.remove('is-water-photo'));
        drawnPhotos.clear();
      }
    }

    home.prepend(canvas);
    window.addEventListener('pointermove', addRipple, { passive: true });
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    canvas.addEventListener('webglcontextlost', () => {
      lost = true;
      sync();
    });
    sync();
  }

  start().catch(() => {
    // Keep the CSS background if the shader or textures are unavailable.
  });
})();
