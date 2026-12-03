// ImageViewer lightbox page code
// @ts-nocheck
import wixWindow from 'wix-window';

// Safe getter
function safe($w, id) { try { return $w(id); } catch { return null; } }

function isValidMediaSrc(v) {
  if (typeof v !== 'string') return false;
  return (
    v.startsWith('https://') ||
    v.startsWith('http://') ||
    v.startsWith('wix:image://') ||
    v.startsWith('wix:document://')
  );
}

function cleanText(v) {
  if (typeof v !== 'string') return '';
  const trimmed = v.trim();
  return (trimmed && trimmed !== 'null' && trimmed !== 'None') ? trimmed : '';
}

$w.onReady(function () {
  // 1) Read context passed from openLightbox(...)
  const ctx = (wixWindow.lightbox.getContext && wixWindow.lightbox.getContext()) || {};

  const rawImages = Array.isArray(ctx.images) ? ctx.images : [];
  const rawDescriptions = Array.isArray(ctx.descriptions) ? ctx.descriptions : [];

  // Keep images and descriptions index-aligned when filtering
  const images = [];
  const descriptions = [];
  rawImages.forEach((src, i) => {
    if (src) {
      images.push(src);
      descriptions.push(cleanText(rawDescriptions[i]));
    }
  });

  let index = Number(ctx.index);
  if (!Number.isInteger(index)) index = 0;
  index = Math.max(0, Math.min(index, Math.max(0, images.length - 1)));

  // 2) Elements
  const $img   = safe($w, '#viewerImage');
  const $desc  = safe($w, '#viewerDescriptionRenderer');
  const $close = safe($w, '#viewerClose');

  if (!$img || images.length === 0) {
    try { wixWindow.lightbox.close(); } catch {}
    return;
  }

  // 3) Render helper
  function setImage(i) {
    const next = Math.max(0, Math.min(i, images.length - 1));
    const url = images[next];
    const desc = cleanText(descriptions[next] || (next === 0 ? ctx.description : ''));

    try {
      if (isValidMediaSrc(url)) {
        $img.src = url;
        if ('fitMode' in $img) $img.fitMode = 'fit';
      }
    } catch (e) {
      // Silent catch to prevent UI breaking
    }

    if ($desc) {
      try {
        const isCustomEl = typeof $desc.setAttribute === 'function';
        if (desc) {
          if (isCustomEl) {
            $desc.setAttribute('redacted', 'false');
            $desc.setAttribute('text', desc);
          } else {
            $desc.text = desc;
          }
          if (typeof $desc.expand === 'function') $desc.expand();
          if (typeof $desc.show === 'function') $desc.show();
        } else {
          if (isCustomEl) {
            $desc.setAttribute('text', '');
          } else {
            $desc.text = '';
          }
          if (typeof $desc.collapse === 'function') $desc.collapse();
        }
      } catch (e) {
        // Silent catch to prevent UI breaking
      }
    }
  }

  // 4) Close button
  if ($close && typeof $close.onClick === 'function') {
    $close.onClick(() => wixWindow.lightbox.close());
  }

  // 5) Initial paint
  setImage(index);
});