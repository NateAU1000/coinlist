// cropper.js — Hole-Safe Center-Outward Auto-Crop, Rotation & Pinch Photo Inspector

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

function computeTargetDimensions(w, h, resolutionTier) {
  const maxLongEdge =
    resolutionTier === 'coin' ? 900 :
    resolutionTier === 'packaging' ? 1400 : 1800;
  const longEdge = Math.max(w, h);
  if (longEdge <= maxLongEdge) return { width: w, height: h };
  const scale = maxLongEdge / longEdge;
  return {
    width: Math.round(w * scale),
    height: Math.round(h * scale)
  };
}

function detectSubjectBounds(img, shape = 'coin') {
  const size = 220;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const pxAt = (x, y) => {
    const cx = Math.min(size - 1, Math.max(0, Math.round(x)));
    const cy = Math.min(size - 1, Math.max(0, Math.round(y)));
    const idx = (cy * size + cx) * 4;
    return Array.of(data[idx], data[idx + 1], data[idx + 2]);
  };

  const mid = size / 2;

  if (shape === 'coin') {
    const ringSamples = new Array();
    for (let s = 0; s < 32; s++) {
      const ang = (s * 2 * Math.PI) / 32;
      ringSamples.push(pxAt(mid + Math.cos(ang) * (size * 0.22), mid + Math.sin(ang) * (size * 0.22)));
      ringSamples.push(pxAt(mid + Math.cos(ang) * (size * 0.28), mid + Math.sin(ang) * (size * 0.28)));
    }
    const core = ringSamples.reduce(
      (acc, v) => Array.of(acc[0] + v[0] / ringSamples.length, acc[1] + v[1] / ringSamples.length, acc[2] + v[2] / ringSamples.length),
      Array.of(0, 0, 0)
    );
    const coreLum = (core[0] + core[1] + core[2]) / 3;

    const bgSamples = Array.of(
      pxAt(6, 6), pxAt(size - 7, 6), pxAt(6, size - 7), pxAt(size - 7, size - 7),
      pxAt(mid, 5), pxAt(mid, size - 6), pxAt(5, mid), pxAt(size - 6, mid)
    );
    const bg = bgSamples.reduce(
      (acc, v) => Array.of(acc[0] + v[0] / bgSamples.length, acc[1] + v[1] / bgSamples.length, acc[2] + v[2] / bgSamples.length),
      Array.of(0, 0, 0)
    );

    const maxR = size * 0.48;
    const minR = size * 0.28;
    const spokes = 48;
    const radii = new Array();

    for (let s = 0; s < spokes; s++) {
      const ang = (s * 2 * Math.PI) / spokes;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      let outermostR = 0;

      for (let r = Math.round(minR); r <= Math.round(maxR); r += 2) {
        const [r1, g1, b1] = pxAt(mid + cosA * r, mid + sinA * r);
        const [r2, g2, b2] = pxAt(mid + cosA * (r + 4), mid + sinA * (r + 4));
        const stepJump = Math.hypot(r2 - r1, g2 - g1, b2 - b1);
        const lum2 = (r2 + g2 + b2) / 3;
        const coreDiff = Math.hypot(r2 - core[0], g2 - core[1], b2 - core[2]);
        const bgMatch = Math.hypot(r2 - bg[0], g2 - bg[1], b2 - bg[2]) < 34 && coreDiff > 38;
        const whiteFlip = coreLum < 168 && lum2 > 196 && coreDiff > 50;

        if ((stepJump > 46 && coreDiff > 40) || bgMatch || whiteFlip) {
          outermostR = r + 1;
          if (bgMatch || whiteFlip) break;
        }
      }
      if (outermostR > 0) radii.push(outermostR);
    }

    const sorted = radii.slice().sort((a, b) => a - b);
    const medR = sorted.length >= 12 ? sorted[Math.floor(sorted.length * 0.55)] : size * 0.42;

    let sumX = 0, sumY = 0, used = 0;
    for (let s = 0; s < spokes; s++) {
      const ang = (s * 2 * Math.PI) / spokes;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      let bestR = medR;
      for (let r = Math.max(Math.round(minR), Math.round(medR * 0.85)); r <= Math.min(Math.round(maxR), Math.round(medR * 1.15)); r += 2) {
        const [r1, g1, b1] = pxAt(mid + cosA * r, mid + sinA * r);
        const [r2, g2, b2] = pxAt(mid + cosA * (r + 3), mid + sinA * (r + 3));
        if (Math.hypot(r2 - r1, g2 - g1, b2 - b1) > 40) { bestR = r; break; }
      }
      sumX += cosA * bestR;
      sumY += sinA * bestR;
      used++;
    }

    const scaleX = img.width / size;
    const scaleY = img.height / size;
    const minPxR = Math.min(img.width, img.height) * 0.30;
    const rPx = Math.max(minPxR, Math.min(Math.min(img.width, img.height) * 0.49, medR * scaleX * 1.02));
    const cxPx = (mid + (sumX / Math.max(1, used)) * 0.55) * scaleX;
    const cyPx = (mid + (sumY / Math.max(1, used)) * 0.55) * scaleY;

    return {
      cx: Math.min(Math.max(cxPx, rPx), img.width - rPx),
      cy: Math.min(Math.max(cyPx, rPx), img.height - rPx),
      r: rPx
    };
  }

  const corners = Array.of(pxAt(4, 4), pxAt(size - 5, 4), pxAt(4, size - 5), pxAt(size - 5, size - 5));
  const bg = corners.reduce((acc, v) => Array.of(acc[0] + v[0] / 4, acc[1] + v[1] / 4, acc[2] + v[2] / 4), Array.of(0, 0, 0));
  let minX = size, minY = size, maxX = 0, maxY = 0, count = 0;
  for (let y = 6; y < size - 6; y++) {
    for (let x = 6; x < size - 6; x++) {
      const [r, g, b] = pxAt(x, y);
      if (Math.hypot(r - bg[0], g - bg[1], b - bg[2]) > 36) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }
  const scaleX = img.width / size;
  const scaleY = img.height / size;
  if (count < 90) {
    const isPortrait = img.height > img.width * 1.1;
    return isPortrait
      ? { x: img.width * 0.14, y: img.height * 0.08, w: img.width * 0.72, h: img.height * 0.84 }
      : { x: img.width * 0.08, y: img.height * 0.18, w: img.width * 0.84, h: img.height * 0.64 };
  }
  const w = Math.min(img.width, (maxX - minX) * scaleX * 1.04);
  const h = Math.min(img.height, (maxY - minY) * scaleY * 1.04);
  const cx = ((minX + maxX) / 2) * scaleX;
  const cy = ((minY + maxY) / 2) * scaleY;
  return {
    x: Math.min(Math.max(cx - w / 2, 0), img.width - w),
    y: Math.min(Math.max(cy - h / 2, 0), img.height - h),
    w,
    h
  };
}

  const corners = [pxAt(4, 4), pxAt(size - 5, 4), pxAt(4, size - 5), pxAt(size - 5, size - 5)];
  const bg = corners.reduce((acc, v) => [acc[0] + v[0] / 4, acc[1] + v[1] / 4, acc[2] + v[2] / 4], [0, 0, 0]);
  let minX = size, minY = size, maxX = 0, maxY = 0, count = 0;
  for (let y = 6; y < size - 6; y++) {
    for (let x = 6; x < size - 6; x++) {
      const [r, g, b] = pxAt(x, y);
      if (Math.hypot(r - bg[0], g - bg[1], b - bg[2]) > 38) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }
  const scaleX = img.width / size;
  const scaleY = img.height / size;
  if (count < 80) return { x: img.width * 0.08, y: img.height * 0.18, w: img.width * 0.84, h: img.height * 0.64 };
  const w = Math.min(img.width, (maxX - minX) * scaleX * 1.04);
  const h = Math.min(img.height, (maxY - minY) * scaleY * 1.04);
  const cx = ((minX + maxX) / 2) * scaleX;
  const cy = ((minY + maxY) / 2) * scaleY;
  return {
    x: Math.min(Math.max(cx - w / 2, 0), img.width - w),
    y: Math.min(Math.max(cy - h / 2, 0), img.height - h),
    w,
    h
  };
}
function renderCropFromBounds(img, bounds, shape = 'coin', resolutionTier = 'coin') {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (shape === 'coin') {
    const srcD = Math.max(20, Math.round(bounds.r * 2));
    const dim = computeTargetDimensions(srcD, srcD, resolutionTier);
    canvas.width = dim.width;
    canvas.height = dim.width;
    ctx.fillStyle = '#2C313A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, canvas.width / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, bounds.cx - bounds.r, bounds.cy - bounds.r, srcD, srcD, 0, 0, canvas.width, canvas.height);
  } else {
    const srcW = Math.max(20, Math.round(bounds.w));
    const srcH = Math.max(20, Math.round(bounds.h));
    const dim = computeTargetDimensions(srcW, srcH, resolutionTier);
    canvas.width = dim.width;
    canvas.height = dim.height;
    ctx.drawImage(img, bounds.x, bounds.y, srcW, srcH, 0, 0, canvas.width, canvas.height);
  }

  return canvas.toDataURL('image/jpeg', 0.88);
}

async function autoCropDataUrl(dataUrl, shape = 'coin', resolutionTier = 'coin') {
  const img = await loadImage(dataUrl);
  const bounds = detectSubjectBounds(img, shape);
  return renderCropFromBounds(img, bounds, shape, resolutionTier);
}

function rotateImageDataUrl(dataUrl, degrees, shape = 'coin', resolutionTier = 'coin') {
  return new Promise((resolve) => {
    const deg = Number(degrees) || 0;
    if (!dataUrl || Math.abs(deg) < 2) return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      const rad = (deg * Math.PI) / 180;
      const sin = Math.abs(Math.sin(rad));
      const cos = Math.abs(Math.cos(rad));
      const outW = Math.round(img.width * cos + img.height * sin);
      const outH = Math.round(img.width * sin + img.height * cos);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#2C313A';
      ctx.fillRect(0, 0, outW, outH);
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);

      if (shape === 'coin') {
        const out = document.createElement('canvas');
        const dim = computeTargetDimensions(img.width, img.height, resolutionTier);
        out.width = dim.width;
        out.height = dim.width;
        const octx = out.getContext('2d');
        octx.fillStyle = '#2C313A';
        octx.fillRect(0, 0, out.width, out.height);
        octx.beginPath();
        octx.arc(out.width / 2, out.height / 2, out.width / 2, 0, Math.PI * 2);
        octx.clip();
        const side = Math.min(outW, outH);
        octx.drawImage(canvas, (outW - side) / 2, (outH - side) / 2, side, side, 0, 0, out.width, out.height);
        resolve(out.toDataURL('image/jpeg', 0.92));
      } else {
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      }
    };
    img.src = dataUrl;
  });
}

function openInteractiveCropper(dataUrl, initialShape = 'coin', resolutionTier = 'coin') {
  return new Promise((resolve) => {
    const modal = document.getElementById('cropper-modal');
    modal.classList.remove('hidden');

    let mode = initialShape;
    let rotationDeg = 0;

    const topBar = el('div', {
      className: 'flex items-center justify-between px-4 py-3 bg-slate-900 text-white border-b border-slate-800',
      style: 'padding-top: calc(env(safe-area-inset-top) + 8px);'
    }, [
      el('button', { id: 'crop-cancel', className: 'text-sm text-slate-300 font-medium px-2 py-1', text: 'Cancel' }),
      el('span', { className: 'text-sm font-semibold', text: 'Adjust Crop & Angle' }),
      el('button', { id: 'crop-save', className: 'text-sm text-amber-400 font-bold px-2 py-1', text: 'Done' })
    ]);

    const canvasWrap = el('div', { className: 'flex-1 flex items-center justify-center p-3 overflow-hidden relative select-none' }, [
      el('canvas', { id: 'crop-canvas', className: 'max-w-full max-h-full rounded-xl shadow-lg touch-none' })
    ]);

    const rotVal = el('span', { id: 'crop-rot-val', className: 'text-xs font-mono text-amber-300 w-10 text-right', text: '0°' });
    const rotSlider = el('input', { id: 'crop-rot', type: 'range', min: '-45', max: '45', step: '1', value: '0', className: 'flex-1 accent-amber-400' });

    const controlsBar = el('div', {
      className: 'bg-slate-900 border-t border-slate-800 px-4 py-3 space-y-2.5 text-white',
      style: 'padding-bottom: calc(env(safe-area-inset-bottom) + 12px);'
    }, [
      el('div', { className: 'flex items-center justify-between gap-2' }, [
        el('div', { className: 'flex bg-slate-800 rounded-lg p-0.5 text-xs' }, [
          el('button', { id: 'shape-coin', className: 'px-3 py-1 rounded-md font-semibold ' + (mode === 'coin' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'), text: '⭕ Circle' }),
          el('button', { id: 'shape-rect', className: 'px-3 py-1 rounded-md font-semibold ' + (mode === 'rect' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'), text: '▭ Rectangle' })
        ]),
        el('button', { id: 'crop-rot-90', className: 'px-3 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs font-medium', text: '↻ 90°' })
      ]),
      el('div', { className: 'flex items-center gap-3' }, [
        el('span', { className: 'text-xs text-slate-400 w-14', text: 'Rotate' }),
        rotSlider,
        rotVal
      ])
    ]);

    modal.replaceChildren(topBar, canvasWrap, controlsBar);
    loadImage(dataUrl).then((baseImg) => {
      const canvas = document.getElementById('crop-canvas');
      const ctx = canvas.getContext('2d');
      let bounds = detectSubjectBounds(baseImg, mode);
      let dragging = false;
      let dragType = 'move';
      let startX = 0, startY = 0;

      const buildRotatedSource = () => {
        if (rotationDeg === 0) return baseImg;
        const rad = (rotationDeg * Math.PI) / 180;
        const sin = Math.abs(Math.sin(rad));
        const cos = Math.abs(Math.cos(rad));
        const off = document.createElement('canvas');
        off.width = Math.round(baseImg.width * cos + baseImg.height * sin);
        off.height = Math.round(baseImg.width * sin + baseImg.height * cos);
        const octx = off.getContext('2d');
        octx.fillStyle = '#2C313A';
        octx.fillRect(0, 0, off.width, off.height);
        octx.translate(off.width / 2, off.height / 2);
        octx.rotate(rad);
        octx.drawImage(baseImg, -baseImg.width / 2, -baseImg.height / 2);
        return off;
      };

      const draw = () => {
        const src = buildRotatedSource();
        const maxW = Math.min(360, window.innerWidth - 24);
        const maxH = Math.min(440, window.innerHeight - 210);
        const ratio = Math.min(maxW / src.width, maxH / src.height);
        canvas.width = Math.round(src.width * ratio);
        canvas.height = Math.round(src.height * ratio);

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        if (mode === 'coin') {
          ctx.beginPath();
          ctx.arc(bounds.cx * ratio, bounds.cy * ratio, bounds.r * ratio, 0, Math.PI * 2);
          ctx.clip();
        } else {
          ctx.beginPath();
          ctx.rect(bounds.x * ratio, bounds.y * ratio, bounds.w * ratio, bounds.h * ratio);
          ctx.clip();
        }
        ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
        ctx.restore();

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        let centerX = canvas.width / 2;
        let centerY = canvas.height / 2;
        if (mode === 'coin') {
          centerX = bounds.cx * ratio;
          centerY = bounds.cy * ratio;
          ctx.beginPath();
          ctx.arc(centerX, centerY, bounds.r * ratio, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          centerX = (bounds.x + bounds.w / 2) * ratio;
          centerY = (bounds.y + bounds.h / 2) * ratio;
          ctx.strokeRect(bounds.x * ratio, bounds.y * ratio, bounds.w * ratio, bounds.h * ratio);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(centerX - 18, centerY);
        ctx.lineTo(centerX + 18, centerY);
        ctx.moveTo(centerX, centerY - 18);
        ctx.lineTo(centerX, centerY + 18);
        ctx.stroke();
      };

      const getImgCoords = (clientX, clientY) => {
        const rect = canvas.getBoundingClientRect();
        const src = buildRotatedSource();
        const scale = src.width / rect.width;
        return { x: (clientX - rect.left) * scale, y: (clientY - rect.top) * scale };
      };

      canvas.onpointerdown = (e) => {
        dragging = true;
        const pt = getImgCoords(e.clientX, e.clientY);
        startX = pt.x; startY = pt.y;
        if (mode === 'coin') {
          const dist = Math.hypot(pt.x - bounds.cx, pt.y - bounds.cy);
          dragType = Math.abs(dist - bounds.r) < bounds.r * 0.25 ? 'resize' : 'move';
        } else {
          const nearEdge = Math.abs(pt.x - (bounds.x + bounds.w)) < 45 || Math.abs(pt.y - (bounds.y + bounds.h)) < 45;
          dragType = nearEdge ? 'resize' : 'move';
        }
      };

      canvas.onpointermove = (e) => {
        if (!dragging) return;
        const pt = getImgCoords(e.clientX, e.clientY);
        const dx = pt.x - startX;
        const dy = pt.y - startY;
        startX = pt.x; startY = pt.y;
        const src = buildRotatedSource();
        if (mode === 'coin') {
          if (dragType === 'resize') {
            bounds.r = Math.max(30, Math.min(Math.min(src.width, src.height) / 2, Math.hypot(pt.x - bounds.cx, pt.y - bounds.cy)));
          } else {
            bounds.cx = Math.min(Math.max(bounds.cx + dx, bounds.r), src.width - bounds.r);
            bounds.cy = Math.min(Math.max(bounds.cy + dy, bounds.r), src.height - bounds.r);
          }
        } else if (dragType === 'resize') {
          bounds.w = Math.max(40, Math.min(src.width - bounds.x, bounds.w + dx));
          bounds.h = Math.max(40, Math.min(src.height - bounds.y, bounds.h + dy));
        } else {
          bounds.x = Math.min(Math.max(bounds.x + dx, 0), src.width - bounds.w);
          bounds.y = Math.min(Math.max(bounds.y + dy, 0), src.height - bounds.h);
        }
        draw();
      };

      canvas.onpointerup = () => { dragging = false; };
      document.getElementById('shape-coin').onclick = () => { mode = 'coin'; bounds = detectSubjectBounds(buildRotatedSource(), 'coin'); draw(); };
      document.getElementById('shape-rect').onclick = () => { mode = 'rect'; bounds = detectSubjectBounds(buildRotatedSource(), 'rect'); draw(); };
      document.getElementById('crop-rot-90').onclick = () => { rotationDeg = (rotationDeg + 90) % 360; bounds = detectSubjectBounds(buildRotatedSource(), mode); draw(); };
      rotSlider.oninput = () => { rotationDeg = Number(rotSlider.value); rotVal.textContent = rotationDeg + '°'; draw(); };

      document.getElementById('crop-cancel').onclick = () => { modal.classList.add('hidden'); resolve(null); };
      document.getElementById('crop-save').onclick = () => {
        const result = renderCropFromBounds(buildRotatedSource(), bounds, mode, resolutionTier);
        modal.classList.add('hidden');
        resolve(result);
      };
      draw();
    });
  });
}

function openPhotoInspector(imageSrc, caption = '', onCropDone = null) {
  if (!imageSrc) return;
  const modal = document.getElementById('lightbox-modal');
  modal.classList.remove('hidden');

  const topBar = el('div', {
    className: 'flex items-center justify-between px-4 py-3 bg-slate-900/90 text-white border-b border-slate-800 z-10',
    style: 'padding-top: calc(env(safe-area-inset-top) + 8px);'
  }, Array.of(
    el('span', { className: 'text-xs font-medium text-slate-300 truncate max-w-[175px]', text: caption || 'Photo Inspector' }),
    el('div', { className: 'flex items-center gap-1.5' }, Array.of(
      onCropDone ? el('button', {
        id: 'lb-crop-btn',
        className: 'text-xs bg-blue-600 px-2.5 py-1 rounded-lg text-white font-semibold',
        text: '✂️ Crop',
        onclick: async () => {
          modal.classList.add('hidden');
          modal.replaceChildren();
          await onCropDone();
        }
      }) : null,
      el('button', { id: 'lb-zoom-toggle', className: 'text-xs bg-slate-800 border border-slate-600 px-2.5 py-1 rounded-lg text-amber-300 font-semibold', text: '1.0x → 2.0x' }),
      el('button', { id: 'lb-close', className: 'text-sm font-bold text-white bg-slate-800 px-3 py-1 rounded-lg', text: 'Done' })
    ))
  ));

  const imgEl = el('img', {
    id: 'lb-img',
    src: imageSrc,
    className: 'max-w-full max-h-full object-contain select-none pointer-events-none origin-top-left'
  });
  const stage = el('div', {
    id: 'lb-stage',
    className: 'flex-1 relative overflow-hidden flex items-center justify-center bg-[#2C313A] touch-none'
  }, [imgEl]);

  const slider = el('input', { id: 'lb-slider', type: 'range', min: '100', max: '400', value: '100', className: 'flex-1 accent-amber-400' });
  const pctLabel = el('span', { id: 'lb-pct', className: 'text-xs font-mono text-amber-300 w-10 text-right', text: '1.0x' });

  const bottomBar = el('div', {
    className: 'bg-slate-900/90 border-t border-slate-800 px-4 py-3 flex items-center gap-3 text-white z-10',
    style: 'padding-bottom: calc(env(safe-area-inset-bottom) + 10px);'
  }, [el('span', { className: 'text-xs text-slate-400', text: 'Zoom' }), slider, pctLabel]);

  modal.replaceChildren(topBar, stage, bottomBar);

  let scale = 1;
  let tx = 0;
  let ty = 0;

  const clampPan = () => {
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    const bw = imgEl.offsetWidth;
    const bh = imgEl.offsetHeight;
    const scaledW = bw * scale;
    const scaledH = bh * scale;

    if (scaledW <= sw) {
      tx = (sw - scaledW) / 2;
    } else {
      tx = Math.min(0, Math.max(sw - scaledW, tx));
    }

    if (scaledH <= sh) {
      ty = (sh - scaledH) / 2;
    } else {
      ty = Math.min(0, Math.max(sh - scaledH, ty));
    }
  };

  const applyTransform = () => {
    clampPan();
    imgEl.style.position = 'absolute';
    imgEl.style.left = '0px';
    imgEl.style.top = '0px';
    imgEl.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + scale.toFixed(4) + ')';
    slider.value = String(Math.round(scale * 100));
    pctLabel.textContent = scale.toFixed(1) + 'x';
  };

  const zoomAround = (newScale, focalX, focalY) => {
    const clamped = Math.min(4, Math.max(1, newScale));
    const ratio = clamped / scale;
    tx = focalX - (focalX - tx) * ratio;
    ty = focalY - (focalY - ty) * ratio;
    scale = clamped;
    applyTransform();
  };

  imgEl.onload = () => {
    scale = 1;
    applyTransform();
  };

  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let pinchMidX = 0;
  let pinchMidY = 0;
  let panStartX = 0;
  let panStartY = 0;
  let isPanning = false;
  let lastTapTime = 0;

  stage.addEventListener('touchstart', (e) => {
    const rect = stage.getBoundingClientRect();
    if (e.touches.length === 2) {
      isPanning = false;
      pinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      pinchStartScale = scale;
      pinchMidX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - rect.left;
      pinchMidY = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - rect.top;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTime < 280) {
        const fx = e.touches[0].clientX - rect.left;
        const fy = e.touches[0].clientY - rect.top;
        zoomAround(scale < 1.5 ? 2.2 : 1, fx, fy);
        lastTapTime = 0;
        return;
      }
      lastTapTime = now;
      isPanning = true;
      panStartX = e.touches[0].clientX - tx;
      panStartY = e.touches[0].clientY - ty;
    }
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    if (e.touches.length === 2 && pinchStartDist > 0) {
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const curMidX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - rect.left;
      const curMidY = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - rect.top;
      const targetScale = pinchStartScale * (dist / Math.max(10, pinchStartDist));
      zoomAround(targetScale, pinchMidX, pinchMidY);
      tx += curMidX - pinchMidX;
      ty += curMidY - pinchMidY;
      pinchMidX = curMidX;
      pinchMidY = curMidY;
      applyTransform();
    } else if (e.touches.length === 1 && isPanning && scale > 1.01) {
      tx = e.touches[0].clientX - panStartX;
      ty = e.touches[0].clientY - panStartY;
      applyTransform();
    }
  }, { passive: false });

  stage.addEventListener('touchend', () => {
    pinchStartDist = 0;
    isPanning = false;
  });

  slider.oninput = () => zoomAround(Number(slider.value) / 100, stage.clientWidth / 2, stage.clientHeight / 2);
  document.getElementById('lb-zoom-toggle').onclick = () => zoomAround(scale < 1.5 ? 2.0 : 1.0, stage.clientWidth / 2, stage.clientHeight / 2);
  document.getElementById('lb-close').onclick = () => { modal.classList.add('hidden'); modal.replaceChildren(); };
}

