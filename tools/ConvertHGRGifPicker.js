/* Animated GIF frame picker for ConvertHGR. No external dependencies. */
(function (global) {
  'use strict';
  let activePicker = null, generation = 0;

  function isGif(file) {
    return !!file && (/\.gif$/i.test(file.name || '') || /^image\/gif$/i.test(file.type || ''));
  }
  function close() {
    generation++;
    if (!activePicker) return;
    const { overlay, app, previousInert, previousFocus, previousOverflow } = activePicker;
    activePicker = null;
    overlay.remove();
    if (app) app.inert = previousInert;
    global.document.body.style.overflow = previousOverflow;
    if (previousFocus && previousFocus.isConnected) previousFocus.focus();
  }

  function decodeLzw(data, minimumSize, expected) {
    if (minimumSize < 2 || minimumSize > 8) throw new Error('Unsupported GIF LZW code size.');
    const clear = 1 << minimumSize, end = clear + 1;
    const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
    for (let i = 0; i < clear; i++) suffix[i] = i;
    const output = new Uint8Array(expected);
    let bits = 0, codeSize = minimumSize + 1, nextCode = end + 1;
    let previous = -1, first = 0, written = 0;
    function next() {
      if (bits + codeSize > data.length * 8) return -1;
      const at = bits >> 3, shift = bits & 7;
      const word = data[at] | ((data[at + 1] || 0) << 8) | ((data[at + 2] || 0) << 16);
      bits += codeSize;
      return (word >> shift) & ((1 << codeSize) - 1);
    }
    for (;;) {
      let code = next();
      if (code < 0 || code === end) break;
      if (code === clear) {
        codeSize = minimumSize + 1;
        nextCode = end + 1;
        previous = -1;
        continue;
      }
      if (previous < 0) {
        if (code >= clear) throw new Error('Invalid first GIF LZW code.');
        output[written++] = first = code;
        previous = code;
        continue;
      }
      const original = code;
      let top = 0;
      if (code === nextCode) {
        stack[top++] = first;
        code = previous;
      } else if (code > nextCode) {
        throw new Error('Invalid GIF LZW dictionary index.');
      }
      while (code >= end + 1) {
        if (top >= 4096) throw new Error('Invalid GIF LZW dictionary chain.');
        stack[top++] = suffix[code];
        code = prefix[code];
      }
      if (code >= clear) throw new Error('Invalid GIF LZW prefix.');
      first = suffix[code];
      stack[top++] = first;
      while (top > 0) {
        if (written >= expected) throw new Error('GIF image has too many pixels.');
        output[written++] = stack[--top];
      }
      if (nextCode < 4096) {
        prefix[nextCode] = previous;
        suffix[nextCode] = first;
        nextCode++;
        if (nextCode === (1 << codeSize) && codeSize < 12) codeSize++;
      }
      previous = original;
    }
    if (written !== expected) throw new Error('Incomplete GIF image data.');
    return output;
  }

  // Decode full composited frames, respecting local palettes, interlace, transparency and disposal.
  function decodeGif(buffer) {
    const bytes = new Uint8Array(buffer);
    let pos = 0;
    function byte() {
      if (pos >= bytes.length) throw new Error('Truncated GIF.');
      return bytes[pos++];
    }
    function word() { return byte() | (byte() << 8); }
    function table(size) {
      const length = size * 3;
      if (pos + length > bytes.length) throw new Error('Truncated GIF colour table.');
      const colors = bytes.subarray(pos, pos + length);
      pos += length;
      return colors;
    }
    function blocks() {
      const pieces = [];
      let total = 0;
      for (;;) {
        const length = byte();
        if (!length) break;
        if (pos + length > bytes.length) throw new Error('Truncated GIF data block.');
        pieces.push(bytes.subarray(pos, pos + length));
        total += length;
        pos += length;
      }
      const result = new Uint8Array(total);
      let offset = 0;
      for (const piece of pieces) { result.set(piece, offset); offset += piece.length; }
      return result;
    }

    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('Not a GIF file.');
    pos = 6;
    const width = word(), height = word(), packed = byte(), backgroundIndex = byte();
    byte(); // Pixel aspect ratio.
    if (!width || !height || width * height > 4194304) throw new Error('Invalid or excessively large GIF canvas.');
    const globalColors = packed & 128 ? table(1 << ((packed & 7) + 1)) : null;
    const canvas = new Uint8ClampedArray(width * height * 4);
    const background = globalColors && backgroundIndex * 3 + 2 < globalColors.length
      ? Array.from(globalColors.subarray(backgroundIndex * 3, backgroundIndex * 3 + 3)) : null;
    const frames = [];
    let control = { disposal: 0, delayMs: 0, transparent: null };
    let previousDisposal = 0, previousRect = null, previousRestore = null, previousTransparent = null;

    for (;;) {
      const marker = byte();
      if (marker === 0x3b) break;
      if (marker === 0x21) {
        const label = byte();
        if (label === 0xf9) {
          if (byte() !== 4) throw new Error('Invalid GIF graphic control extension.');
          const flags = byte(), centiseconds = word(), transparentIndex = byte();
          if (byte() !== 0) throw new Error('Invalid GIF graphic control terminator.');
          control = {
            disposal: (flags >> 2) & 7,
            delayMs: centiseconds * 10,
            transparent: flags & 1 ? transparentIndex : null
          };
        } else blocks();
        continue;
      }
      if (marker !== 0x2c) throw new Error('Unexpected GIF block type.');
      const left = word(), top = word(), frameWidth = word(), frameHeight = word(), flags = byte();
      if (!frameWidth || !frameHeight || frameWidth * frameHeight > 4194304) {
        throw new Error('Invalid GIF frame dimensions.');
      }
      const localColors = flags & 128 ? table(1 << ((flags & 7) + 1)) : null;
      const colors = localColors || globalColors;
      if (!colors) throw new Error('GIF frame has no colour table.');
      const minimumSize = byte();
      const indices = decodeLzw(blocks(), minimumSize, frameWidth * frameHeight);

      if (previousDisposal === 2 && previousRect) {
        for (let y = previousRect.top; y < Math.min(height, previousRect.top + previousRect.height); y++) {
          for (let x = previousRect.left; x < Math.min(width, previousRect.left + previousRect.width); x++) {
            const offset = (y * width + x) * 4;
            if (previousTransparent !== null || !background) {
              canvas.fill(0, offset, offset + 4);
            } else {
              canvas[offset] = background[0]; canvas[offset + 1] = background[1];
              canvas[offset + 2] = background[2]; canvas[offset + 3] = 255;
            }
          }
        }
      } else if (previousDisposal === 3 && previousRestore) {
        canvas.set(previousRestore);
      }
      const restore = control.disposal === 3 ? canvas.slice() : null;
      const passes = flags & 64 ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]];
      let input = 0;
      for (const [start, step] of passes) {
        for (let row = start; row < frameHeight; row += step) {
          const y = top + row;
          for (let col = 0; col < frameWidth; col++) {
            const index = indices[input++], x = left + col;
            if (index === control.transparent || x >= width || y >= height) continue;
            const colorOffset = index * 3;
            if (colorOffset + 2 >= colors.length) throw new Error('Invalid GIF palette index.');
            const outputOffset = (y * width + x) * 4;
            canvas[outputOffset] = colors[colorOffset];
            canvas[outputOffset + 1] = colors[colorOffset + 1];
            canvas[outputOffset + 2] = colors[colorOffset + 2];
            canvas[outputOffset + 3] = 255;
          }
        }
      }
      if ((frames.length + 1) * canvas.byteLength > 512 * 1024 * 1024) {
        throw new Error('Animated GIF exceeds the 512 MB frame-picker memory limit.');
      }
      frames.push({ rgba: canvas.slice(), delayMs: control.delayMs });
      previousDisposal = control.disposal;
      previousRect = { left, top, width: frameWidth, height: frameHeight };
      previousRestore = restore;
      previousTransparent = control.transparent;
      control = { disposal: 0, delayMs: 0, transparent: null };
    }
    if (!frames.length) throw new Error('GIF contains no image frames.');
    return { width, height, frames };
  }

  function create(doc, tag, className, value) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  async function pick(file, onSelect) {
    close();
    const token = generation;
    const gif = decodeGif(await file.arrayBuffer());
    if (token !== generation) return true;
    if (gif.frames.length === 1) return false;

    const doc = global.document;
    const overlay = create(doc, 'div', 'hgr-gif-overlay');
    const panel = create(doc, 'div', 'hgr-gif-dialog');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'hgr-gif-title');
    panel.setAttribute('aria-describedby', 'hgr-gif-description');
    const style = create(doc, 'style');
    style.textContent =
      '.hgr-gif-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:clamp(8px,2vw,24px);background:rgba(0,0,0,.68)}' +
      '.hgr-gif-dialog{display:flex;flex-direction:column;min-width:0;width:min(980px,100%);height:min(720px,100%);background:var(--panel,#1a1f25);color:var(--text,#e7edf4);border:1px solid var(--border,#39424e);border-radius:10px;box-shadow:0 12px 48px #0009;overflow:hidden}' +
      '.hgr-gif-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0;padding:14px 18px;border-bottom:1px solid var(--border,#39424e)}' +
      '.hgr-gif-header h2{margin:0;font-size:18px}.hgr-gif-description{flex-shrink:0;margin:0;padding:12px 18px 0;color:var(--muted,#aeb8c5);overflow-wrap:anywhere}' +
      '.hgr-gif-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr));align-content:start;gap:12px;min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:14px 18px 18px}' +
      '.hgr-gif-frame{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:7px;min-width:0;min-height:145px;padding:8px}' +
      '.hgr-gif-frame canvas{display:block;max-width:100%;height:auto;image-rendering:pixelated;background:#000}.hgr-gif-frame span{font-variant-numeric:tabular-nums}' +
      '.hgr-gif-frame small{color:var(--muted,#aeb8c5)}' +
      '.hgr-gif-frame[aria-pressed="true"]{border-color:var(--accent,#79d2ff);box-shadow:inset 0 0 0 1px var(--accent,#79d2ff);background:#263443}' +
      '.hgr-gif-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0;padding:12px 18px 0}.hgr-gif-count{font-variant-numeric:tabular-nums;margin-left:auto;color:var(--muted,#aeb8c5)}' +
      '.hgr-gif-footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid var(--border,#39424e);flex-shrink:0}.hgr-gif-footer button{border-color:var(--accent,#79d2ff)}' +
      '.hgr-gif-dialog button:focus-visible{outline:2px solid var(--accent,#79d2ff);outline-offset:2px}';
    const header = create(doc, 'div', 'hgr-gif-header');
    const heading = create(doc, 'h2', '', 'Select animated GIF frames');
    heading.id = 'hgr-gif-title';
    header.append(heading);
    const cancel = create(doc, 'button', '', 'Cancel');
    cancel.type = 'button';
    cancel.onclick = close;
    header.append(cancel);
    const subtitle = create(doc, 'p', 'hgr-gif-description');
    subtitle.id = 'hgr-gif-description';
    const toolbar = create(doc, 'div', 'hgr-gif-toolbar');
    const all = create(doc, 'button', '', 'Select all');
    const none = create(doc, 'button', '', 'Clear selection');
    all.type = none.type = 'button';
    const selectionCount = create(doc, 'span', 'hgr-gif-count');
    selectionCount.setAttribute('aria-live', 'polite');
    toolbar.append(all, none, selectionCount);
    const gallery = create(doc, 'div', 'hgr-gif-gallery');
    const footer = create(doc, 'div', 'hgr-gif-footer');
    const use = create(doc, 'button', '', 'Load selected frames');
    use.type = 'button';
    footer.append(use);
    panel.append(header, subtitle, toolbar, gallery, footer);
    // Keep selection indexes independent of rendering, including during incremental gallery construction.
    const selected = new Set(), items = [];
    let lastIndex = null;
    function updateSelection() {
      for (let i = 0; i < items.length; i++) {
        const pressed = String(selected.has(i));
        if (items[i].getAttribute('aria-pressed') !== pressed) items[i].setAttribute('aria-pressed', pressed);
      }
      selectionCount.textContent = selected.size + ' / ' + gif.frames.length + ' selected';
      use.disabled = selected.size === 0;
      use.textContent = selected.size === 1 ? 'Load selected frame' : 'Load selected frames';
      all.disabled = selected.size === gif.frames.length;
      none.disabled = selected.size === 0;
    }
    function confirmSelection() {
      if (token !== generation || !selected.size) return;
      try {
        const frames = Array.from(selected).sort((a,b)=>a-b).map(index=>({
          index, rgba: gif.frames[index].rgba, delayMs: gif.frames[index].delayMs
        }));
        onSelect({ width: gif.width, height: gif.height, count: gif.frames.length, frames });
        close();
      } catch (error) {
        subtitle.textContent = 'Unable to load frames: ' + error.message;
      }
    }
    all.onclick = () => {
      for (let i = 0; i < gif.frames.length; i++) selected.add(i);
      updateSelection();
    };
    none.onclick = () => { selected.clear(); lastIndex = null; updateSelection(); };
    use.onclick = confirmSelection;
    updateSelection();
    overlay.append(style, panel);

    const app = doc.querySelector('.app');
    activePicker = {
      overlay, app, previousInert: app ? app.inert : false,
      previousFocus: doc.activeElement, previousOverflow: doc.body.style.overflow
    };
    doc.body.append(overlay);
    if (app) app.inert = true;
    doc.body.style.overflow = 'hidden';
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        const buttons = panel.querySelectorAll('button:not(:disabled)');
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && doc.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && doc.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    overlay.addEventListener('click', event => {
      if (event.target === overlay) close();
    });
    cancel.focus();

    subtitle.textContent = file.name + ' — ' + gif.frames.length + ' frames (' + gif.width + ' × ' + gif.height + '). Click to toggle frames; Shift-click to select a range.';
    const full = doc.createElement('canvas');
    full.width = gif.width; full.height = gif.height;
    const fullContext = full.getContext('2d', { willReadFrequently: true });
    const pixels = fullContext.createImageData(gif.width, gif.height);
    const scale = Math.min(1, 188 / gif.width, 138 / gif.height);
    for (let index = 0; index < gif.frames.length; index++) {
      if (token !== generation) return true;
      const frame = gif.frames[index];
      pixels.data.set(frame.rgba);
      fullContext.putImageData(pixels, 0, 0);
      const item = create(doc, 'button', 'hgr-gif-frame');
      item.type = 'button';
      item.setAttribute('aria-label', 'Select frame ' + (index + 1) + ' of ' + gif.frames.length);
      item.setAttribute('aria-pressed', String(selected.has(index)));
      const thumbnail = create(doc, 'canvas');
      thumbnail.width = Math.max(1, Math.round(gif.width * scale));
      thumbnail.height = Math.max(1, Math.round(gif.height * scale));
      const ctx = thumbnail.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, thumbnail.width, thumbnail.height);
      ctx.drawImage(full, 0, 0, thumbnail.width, thumbnail.height);
      item.append(thumbnail);
      item.append(create(doc, 'span', '', 'Frame ' + (index + 1) + ' / ' + gif.frames.length));
      item.append(create(doc, 'small', '', frame.delayMs + ' ms delay'));
      item.onclick = event => {
        if (token !== generation) return;
        if (event.shiftKey && lastIndex !== null) {
          for (let i = Math.min(lastIndex,index); i <= Math.max(lastIndex,index); i++) selected.add(i);
        } else if (selected.has(index)) selected.delete(index);
        else selected.add(index);
        lastIndex = index;
        updateSelection();
      };
      items.push(item);
      gallery.append(item);
      if (index && index % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return true;
  }
  global.ConvertHGRGifPicker = { isGif, pick, close };
})(window);
