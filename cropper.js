// cropper.js — Tighter Coin Edge Detection, Pinch-to-Zoom Cropper & Inspector (Part 1 of 3)

function computeTargetDimensions(w, h, resolutionTier = 'coin') {
  if (resolutionTier === 'packaging') {
    const maxW = 585;
    const scale = Math.min(1, maxW / w);
    return { width: Math.round(w * scale), height: Math.round(h * scale) };
  }
  if (resolutionTier === 'banknote_or_set') {
    const maxW = 1170;
    const maxH = 1688;
    const scale = Math.min(1, maxW / w, maxH / h);
    return { width: Math.round(w * scale), height: Math.round(h * scale) };
  }
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function rotateImageDataUrl(dataUrl, degrees, shape = 'coin', resolutionTier = 'coin') {
  return new Promise((resolve) => {
    if (!degrees || Math.abs(degrees % 360) < 0.5) return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      const rad = (degrees * Math.PI) / 180;
      const sin = Math.abs(Math.sin(rad));
      const cos = Math.abs(Math.cos(rad));
      const newW = shape === 'coin' ? img.width : Math.round(img.width * cos + img.height * sin);
      const newH = shape === 'coin' ? img.height : Math.round(img.width * sin + img.height * cos);
      const dim = computeTargetDimensions(newW, newH, resolutionTier);

      const canvas = document.createElement('canvas');
      canvas.width = dim.width;
      canvas.height = dim.height;
      const ctx = canvas.getContext('2d');

      if (shape === 'coin') {
        ctx.fillStyle = '#2C313A';
        ctx.fillRect(0, 0, dim.width, dim.height);
        ctx.beginPath();
        ctx.arc(dim.width / 2, dim.height / 2, dim.width / 2, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.translate(dim.width / 2, dim.height / 2);
      ctx.rotate(rad);
      const drawScale = dim.width / newW;
      ctx.drawImage(img, (-img.width * drawScale) / 2, (-img.height * drawScale) / 2, img.width * drawScale, img.height * drawScale);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.src = dataUrl;
  });
}

function detectSubjectBounds(img, shape) {
  const size = 180;
  const scale = size / Math.max(img.width, img.height);
  const w = Math.max(24, Math.round(img.width * scale));
  const h = Math.max(24, Math.round(img.height * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample outer border ring to ignore wood grain/textured backgrounds
  let bgR = 0, bgG = 0, bgB = 0, count = 0;
  const ring = Math.max(3, Math.round(Math.min(w, h) * 0.06));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < ring || x >= w - ring || y < ring || y >= h - ring) {
        const i = (y * w + x) * 4;
        bgR += data[i];
        bgG += data[i + 1];
        bgB += data[i + 2];
        count++;
      }
    }
  }
  bgR /= count;
  bgG /= count;
  bgB /= count;

  // Higher contrast threshold + central ROI weighting prevents wood-grain false positives
  const cx0 = w * 0.5;
  const cy0 = h * 0.5;
  const maxDistFromCenter = Math.min(w, h) * 0.46;
  let sumX = 0, sumY = 0, hits = 0;
  let minX = w, minY = h, maxX = 0, maxY = 0;

  for (let y = ring; y < h - ring; y++) {
    for (let x = ring; x < w - ring; x++) {
      if (shape === 'coin' && Math.hypot(x - cx0, y - cy0) > maxDistFromCenter) continue;
      const i = (y * w + x) * 4;
      const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
      if (dist > 48) {
        sumX += x;
        sumY += y;
        hits++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (hits < w * h * 0.035 || maxX <= minX || maxY <= minY) {
    if (shape === 'coin') {
      const r = Math.min(img.width, img.height) * 0.36;
      return { cx: img.width / 2, cy: img.height / 2, r };
    }
    return { x: img.width * 0.06, y: img.height * 0.12, w: img.width * 0.88, h: img.height * 0.76 };
  }

  const inv = 1 / scale;
  const bx = minX * inv;
  const by = minY * inv;
  const bw = (maxX - minX) * inv;
  const bh = (maxY - minY) * inv;

  if (shape === 'coin') {
    const centroidX = (sumX / hits) * inv;
    const centroidY = (sumY / hits) * inv;
    const r = Math.min(Math.max(bw, bh) * 0.505, Math.min(img.width, img.height) * 0.48);
    const cx = Math.min(Math.max(centroidX * 0.65 + (bx + bw / 2) * 0.35, r), img.width - r);
    const cy = Math.min(Math.max(centroidY * 0.65 + (by + bh / 2) * 0.35, r), img.height - r);
    return { cx, cy, r };
  } else {
    const padX = bw * 0.02;
    const padY = bh * 0.02;
    const x = Math.max(0, bx - padX);
    const y = Math.max(0, by - padY);
    return { x, y, w: Math.min(img.width - x, bw + padX * 2), h: Math.min(img.height - y, bh + padY * 2) };
  }
}
// ============================================================================
// cropper.js — Part 2 of 3: Auto-Crop & Interactive Cropper Controls (+15/+45)
// ============================================================================

function autoCropDataUrl(dataUrl, shape = 'coin', resolutionTier = 'coin') {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const bounds = detectSubjectBounds(img, shape);
      const out = document.createElement('canvas');

      if (shape === 'coin') {
        const dim = computeTargetDimensions(bounds.r * 2, bounds.r * 2, resolutionTier);
        out.width = dim.width;
        out.height = dim.width;
        const octx = out.getContext('2d');
        octx.fillStyle = '#2C313A';
        octx.fillRect(0, 0, out.width, out.height);
        octx.beginPath();
        octx.arc(out.width / 2, out.height / 2, out.width / 2, 0, Math.PI * 2);
        octx.clip();
        octx.drawImage(img, bounds.cx - bounds.r, bounds.cy - bounds.r, bounds.r * 2, bounds.r * 2, 0, 0, out.width, out.height);
      } else {
        const dim = computeTargetDimensions(bounds.w, bounds.h, resolutionTier);
        out.width = dim.width;
        out.height = dim.height;
        const octx = out.getContext('2d');
        octx.drawImage(img, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, out.width, out.height);
      }
      resolve(out.toDataURL('image/jpeg', 0.9));
    };
    img.src = dataUrl;
  });
}

function openInteractiveCropper(dataUrl, initialMode = 'coin', resolutionTier = 'coin') {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let mode = initialMode === 'coin' ? 'coin' : 'rect';
      let bounds = detectSubjectBounds(img, mode);
      let rotation = 0;

      const modal = document.getElementById('cropper-modal');
      modal.classList.remove('hidden');

      const closeCropper = (val) => {
        modal.classList.add('hidden');
        modal.replaceChildren();
        resolve(val);
      };

      const modeCoinBtn = el('button', {
        className: 'px-3 py-1 rounded-md font-semibold ' + (mode === 'coin' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'),
        text: '⭕ Coin'
      });
      const modeRectBtn = el('button', {
        className: 'px-3 py-1 rounded-md font-semibold ' + (mode === 'rect' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'),
        text: '▭ Note / Set'
      });

      const topBar = el('div', {
        className: 'flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 text-white',
        style: 'padding-top: calc(env(safe-area-inset-top) + 8px);'
      }, [
        el('button', { className: 'text-slate-300 text-sm font-medium', text: 'Cancel', onclick: () => closeCropper(null) }),
        el('div', { className: 'flex bg-slate-800 rounded-lg p-0.5 text-xs' }, [modeCoinBtn, modeRectBtn]),
        el('button', { id: 'crop-save-btn', className: 'bg-amber-400 text-slate-950 text-sm font-bold px-3.5 py-1.5 rounded-lg', text: 'Apply' })
      ]);

      const canvas = el('canvas', { className: 'max-w-full max-h-full' });
      const stage = el('div', { className: 'flex-1 relative flex items-center justify-center overflow-hidden bg-[#1E2229] touch-none' }, [canvas]);

      const scaleSlider = el('input', { type: 'range', min: '15', max: '98', value: '75', className: 'flex-1 accent-amber-400' });
      const heightSlider = el('input', { type: 'range', min: '15', max: '98', value: '70', className: 'flex-1 accent-amber-400' });
      const rotSlider = el('input', { type: 'range', min: '-180', max: '180', step: '1', value: '0', className: 'flex-1 accent-amber-400' });
      const rotVal = el('b', { className: 'text-amber-300', text: '0°' });

      const stepRotate = (deg) => {
        rotation = ((rotation + deg + 180) % 360) - 180;
        rotSlider.value = String(rotation);
        rotVal.textContent = rotation + '°';
        draw();
      };

      const rectHeightRow = el('div', {
        className: (mode === 'rect' ? 'flex' : 'hidden') + ' items-center gap-2.5'
      }, [
        el('span', { className: 'text-xs text-slate-400 w-14', text: 'Height' }),
        heightSlider,
        el('button', {
          className: 'text-xs bg-slate-800 border border-slate-600 px-2.5 py-1 rounded-lg text-slate-300',
          text: 'Full',
          onclick: () => { bounds = { x: 0, y: 0, w: img.width, h: img.height }; syncSliders(); draw(); }
        })
      ]);

      const bottomControls = el('div', {
        className: 'bg-slate-900 border-t border-slate-800 px-4 py-3 space-y-2 text-white',
        style: 'padding-bottom: calc(env(safe-area-inset-bottom) + 12px);'
      }, [
        el('div', { className: 'flex items-center gap-2.5' }, [
          el('span', { className: 'text-xs text-slate-400 w-14', text: 'Size' }),
          scaleSlider,
          el('button', {
            className: 'text-xs bg-slate-800 border border-slate-600 px-2.5 py-1 rounded-lg text-amber-300',
            text: 'Auto-Fit',
            onclick: () => { bounds = detectSubjectBounds(img, mode); rotation = 0; rotSlider.value = '0'; rotVal.textContent = '0°'; syncSliders(); draw(); }
          })
        ]),
        rectHeightRow,
        el('div', { className: 'flex items-center gap-2' }, [
          el('span', { className: 'text-xs text-slate-400 w-14' }, ['Rot ', rotVal]),
          rotSlider,
          el('button', { className: 'text-xs bg-slate-800 border border-slate-600 px-2 py-1 rounded-lg text-slate-200 font-semibold', text: '+15°', onclick: () => stepRotate(15) }),
          el('button', { className: 'text-xs bg-slate-800 border border-slate-600 px-2 py-1 rounded-lg text-slate-200 font-semibold', text: '+45°', onclick: () => stepRotate(45) })
        ])
      ]);

      modal.replaceChildren(topBar, stage, bottomControls);
// ============================================================================
// cropper.js — Part 3A: Two-Finger Pinch-to-Zoom, Drag & Sliders
// ============================================================================

      const ctx = canvas.getContext('2d');

      const syncSliders = () => {
        if (mode === 'coin') {
          const maxR = Math.min(img.width, img.height) * 0.5;
          scaleSlider.value = String(Math.round((bounds.r / maxR) * 100));
        } else {
          scaleSlider.value = String(Math.round((bounds.w / img.width) * 100));
          heightSlider.value = String(Math.round((bounds.h / img.height) * 100));
        }
      };
      syncSliders();

      const draw = () => {
        const rect = stage.getBoundingClientRect();
        const ratio = Math.min((rect.width - 16) / img.width, (rect.height - 16) / img.height);
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
        ctx.restore();

        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        if (mode === 'coin') {
          ctx.arc(bounds.cx * ratio, bounds.cy * ratio, bounds.r * ratio, 0, Math.PI * 2);
        } else {
          ctx.rect(bounds.x * ratio, bounds.y * ratio, bounds.w * ratio, bounds.h * ratio);
        }
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (mode === 'coin') {
          ctx.arc(bounds.cx * ratio, bounds.cy * ratio, bounds.r * ratio, 0, Math.PI * 2);
        } else {
          ctx.rect(bounds.x * ratio, bounds.y * ratio, bounds.w * ratio, bounds.h * ratio);
        }
        ctx.stroke();
      };

      setTimeout(draw, 30);

      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let pinchStartDist = 0;
      let pinchStartR = 0;
      let pinchStartW = 0;
      let pinchStartH = 0;

      canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          dragging = false;
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (mode === 'coin') pinchStartR = bounds.r;
          else { pinchStartW = bounds.w; pinchStartH = bounds.h; }
        }
      }, { passive: true });

      canvas.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && pinchStartDist > 0) {
          e.preventDefault();
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          // Pinch outward enlarges subject (smaller crop ring), pinch inward shrinks subject
          const factor = pinchStartDist / Math.max(10, dist);
          if (mode === 'coin') {
            const maxR = Math.min(img.width, img.height) * 0.49;
            bounds.r = Math.min(maxR, Math.max(maxR * 0.15, pinchStartR * factor));
            bounds.cx = Math.min(Math.max(bounds.cx, bounds.r), img.width - bounds.r);
            bounds.cy = Math.min(Math.max(bounds.cy, bounds.r), img.height - bounds.r);
          } else {
            const cx = bounds.x + bounds.w / 2;
            const cy = bounds.y + bounds.h / 2;
            bounds.w = Math.min(img.width * 0.98, Math.max(img.width * 0.15, pinchStartW * factor));
            bounds.h = Math.min(img.height * 0.98, Math.max(img.height * 0.15, pinchStartH * factor));
            bounds.x = Math.min(Math.max(cx - bounds.w / 2, 0), img.width - bounds.w);
            bounds.y = Math.min(Math.max(cy - bounds.h / 2, 0), img.height - bounds.h);
          }
          syncSliders();
          draw();
        }
      }, { passive: false });

      canvas.addEventListener('touchend', () => { pinchStartDist = 0; });

      canvas.addEventListener('pointerdown', (e) => {
        if (pinchStartDist > 0) return;
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      });
// ============================================================================
// cropper.js — Final Part 3B: Pointer Move, Sliders, Save & Photo Inspector
// ============================================================================

      window.addEventListener('pointermove', (e) => {
        if (!dragging || pinchStartDist > 0) return;
        const ratio = canvas.width / img.width;
        const dx = (e.clientX - lastX) / ratio;
        const dy = (e.clientY - lastY) / ratio;
        lastX = e.clientX;
        lastY = e.clientY;
        if (mode === 'coin') {
          bounds.cx = Math.min(Math.max(bounds.cx + dx, bounds.r), img.width - bounds.r);
          bounds.cy = Math.min(Math.max(bounds.cy + dy, bounds.r), img.height - bounds.r);
        } else {
          bounds.x = Math.min(Math.max(bounds.x + dx, 0), img.width - bounds.w);
          bounds.y = Math.min(Math.max(bounds.y + dy, 0), img.height - bounds.h);
        }
        draw();
      });
      window.addEventListener('pointerup', () => { dragging = false; });

      scaleSlider.oninput = () => {
        const pct = Number(scaleSlider.value) / 100;
        if (mode === 'coin') {
          bounds.r = Math.min(img.width, img.height) * 0.5 * pct;
          bounds.cx = Math.min(Math.max(bounds.cx, bounds.r), img.width - bounds.r);
          bounds.cy = Math.min(Math.max(bounds.cy, bounds.r), img.height - bounds.r);
        } else {
          const cx = bounds.x + bounds.w / 2;
          bounds.w = img.width * pct;
          bounds.x = Math.min(Math.max(cx - bounds.w / 2, 0), img.width - bounds.w);
        }
        draw();
      };

      heightSlider.oninput = () => {
        if (mode !== 'rect') return;
        const pct = Number(heightSlider.value) / 100;
        const cy = bounds.y + bounds.h / 2;
        bounds.h = img.height * pct;
        bounds.y = Math.min(Math.max(cy - bounds.h / 2, 0), img.height - bounds.h);
        draw();
      };

      rotSlider.oninput = () => { rotation = Number(rotSlider.value); rotVal.textContent = rotation + '°'; draw(); };

      modeCoinBtn.onclick = () => {
        mode = 'coin'; bounds = detectSubjectBounds(img, 'coin');
        modeCoinBtn.className = 'px-3 py-1 rounded-md font-semibold bg-amber-400 text-slate-950';
        modeRectBtn.className = 'px-3 py-1 rounded-md font-semibold text-slate-300';
        rectHeightRow.classList.add('hidden'); rectHeightRow.classList.remove('flex');
        syncSliders(); draw();
      };

      modeRectBtn.onclick = () => {
        mode = 'rect'; bounds = detectSubjectBounds(img, 'rect');
        modeRectBtn.className = 'px-3 py-1 rounded-md font-semibold bg-amber-400 text-slate-950';
        modeCoinBtn.className = 'px-3 py-1 rounded-md font-semibold text-slate-300';
        rectHeightRow.classList.remove('hidden'); rectHeightRow.classList.add('flex');
        syncSliders(); draw();
      };

      document.getElementById('crop-save-btn').onclick = () => {
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = img.width; rotCanvas.height = img.height;
        const rctx = rotCanvas.getContext('2d');
        rctx.translate(img.width / 2, img.height / 2);
        rctx.rotate((rotation * Math.PI) / 180);
        rctx.drawImage(img, -img.width / 2, -img.height / 2);

        const out = document.createElement('canvas');
        if (mode === 'coin') {
          const dim = computeTargetDimensions(bounds.r * 2, bounds.r * 2, 'coin');
          out.width = dim.width; out.height = dim.width;
          const octx = out.getContext('2d');
          octx.fillStyle = '#2C313A'; octx.fillRect(0, 0, out.width, out.height);
          octx.beginPath(); octx.arc(out.width / 2, out.height / 2, out.width / 2, 0, Math.PI * 2); octx.clip();
          octx.drawImage(rotCanvas, bounds.cx - bounds.r, bounds.cy - bounds.r, bounds.r * 2, bounds.r * 2, 0, 0, out.width, out.height);
        } else {
          const tier = resolutionTier === 'coin' ? 'banknote_or_set' : resolutionTier;
          const dim = computeTargetDimensions(bounds.w, bounds.h, tier);
          out.width = dim.width; out.height = dim.height;
          const octx = out.getContext('2d');
          octx.drawImage(rotCanvas, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, out.width, out.height);
        }
        closeCropper(out.toDataURL('image/jpeg', 0.9));
      };
    };
    img.src = dataUrl;
  });
}

function openPhotoInspector(imageSrc, caption = '') {
  if (!imageSrc) return;
  const modal = document.getElementById('lightbox-modal');
  modal.classList.remove('hidden');

  const topBar = el('div', {
    className: 'flex items-center justify-between px-4 py-3 bg-slate-900/90 text-white border-b border-slate-800',
    style: 'padding-top: calc(env(safe-area-inset-top) + 8px);'
  }, [
    el('span', { className: 'text-xs font-medium text-slate-300 truncate max-w-[220px]', text: caption || 'Photo Inspector' }),
    el('div', { className: 'flex items-center gap-2' }, [
      el('button', { id: 'lb-zoom-toggle', className: 'text-xs bg-slate-800 border border-slate-600 px-2.5 py-1 rounded-lg text-amber-300 font-semibold', text: '1.0x → 2.0x' }),
      el('button', { id: 'lb-close', className: 'text-sm font-bold text-white bg-slate-800 px-3 py-1 rounded-lg', text: 'Done' })
    ])
  ]);

  const imgEl = el('img', { id: 'lb-img', src: imageSrc, style: 'width: 100vw; max-width: none; transition: width 0.15s ease;', className: 'select-none' });
  const scrollArea = el('div', { id: 'lb-scroll', className: 'flex-1 overflow-auto flex items-center justify-center bg-[#2C313A] touch-pan-x touch-pan-y' }, [imgEl]);
  const slider = el('input', { id: 'lb-slider', type: 'range', min: '100', max: '200', value: '100', className: 'flex-1 accent-amber-400' });
  const pctLabel = el('span', { id: 'lb-pct', className: 'text-xs font-mono text-amber-300 w-10 text-right', text: '1.0x' });

  const bottomBar = el('div', {
    className: 'bg-slate-900/90 border-t border-slate-800 px-4 py-3 flex items-center gap-3 text-white',
    style: 'padding-bottom: calc(env(safe-area-inset-bottom) + 10px);'
  }, [el('span', { className: 'text-xs text-slate-400', text: 'Zoom' }), slider, pctLabel]);

  modal.replaceChildren(topBar, scrollArea, bottomBar);

  const setZoom = (pct) => {
    const clamped = Math.min(200, Math.max(100, pct));
    slider.value = String(clamped);
    imgEl.style.width = clamped + 'vw';
    pctLabel.textContent = (clamped / 100).toFixed(1) + 'x';
  };
  slider.oninput = () => setZoom(Number(slider.value));
  document.getElementById('lb-zoom-toggle').onclick = () => setZoom(Number(slider.value) < 150 ? 200 : 100);
  imgEl.ondblclick = () => setZoom(Number(slider.value) < 150 ? 200 : 100);
  document.getElementById('lb-close').onclick = () => { modal.classList.add('hidden'); modal.replaceChildren(); };
}



