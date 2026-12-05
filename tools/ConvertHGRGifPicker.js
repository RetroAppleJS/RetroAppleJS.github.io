/* Animated GIF frame picker for ConvertHGR. No external dependencies. */
(function (global) {
  'use strict';
  let activeWindow = null, generation = 0;

  function isGif(file) {
    return !!file && (/\.gif$/i.test(file.name || '') || /^image\/gif$/i.test(file.type || ''));
  }
  function close() {
    generation++;
    if (activeWindow && !activeWindow.closed) activeWindow.close();
    activeWindow = null;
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
    // Open synchronously from the file-input/drop event, before await, to avoid popup blockers.
    const popup = global.open('', 'ConvertHGRGifFramePicker', 'popup=yes,width=980,height=720,resizable=yes,scrollbars=yes');
    if (!popup) throw new Error('Frame-picker window was blocked. Please allow pop-ups for this page.');
    activeWindow = popup;
    const doc = popup.document;
    doc.title = 'ConvertHGR — GIF frame picker';
    const style = create(doc, 'style');
    style.textContent = '*,*::before,*::after{box-sizing:border-box}body{margin:0;padding:20px;background:#111418;color:#e7edf4;font:14px/1.45 system-ui,sans-serif}' +
      'header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font-size:21px;margin:0}p{color:#aeb8c5}' +
      'button{background:#1a1f25;color:inherit;border:1px solid #39424e;border-radius:8px;padding:8px;cursor:pointer}' +
      'button:hover,button:focus-visible{border-color:#79d2ff;outline:1px solid #79d2ff}button:focus-visible{outline-offset:2px}' +
      '.frames{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin:18px 0}' +
      '.frame{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:7px;min-height:145px}' +
      '.frame canvas{max-width:100%;height:auto;image-rendering:pixelated;background:#000}.frame span{font-variant-numeric:tabular-nums}' +
      '.frame small{color:#aeb8c5}';
    doc.head.replaceChildren(style);
    const header = create(doc, 'header');
    header.append(create(doc, 'h1', '', 'Select an animated GIF frame'));
    const cancel = create(doc, 'button', '', 'Cancel');
    cancel.type = 'button';
    cancel.onclick = () => close();
    header.append(cancel);
    const subtitle = create(doc, 'p', '', file.name + ' — decoding frames…');
    const gallery = create(doc, 'div', 'frames');
    doc.body.replaceChildren(header, subtitle, gallery);
    popup.focus();

    let gif;
    try {
      gif = decodeGif(await file.arrayBuffer());
    } catch (error) {
      if (token === generation && !popup.closed) subtitle.textContent = 'Unable to decode GIF: ' + error.message;
      throw error;
    }
    if (token !== generation || popup.closed) return true;
    if (gif.frames.length === 1) {
      close();
      return false; // Preserve ordinary still-image loading for single-frame GIFs.
    }

    subtitle.textContent = file.name + ' — ' + gif.frames.length + ' frames (' + gif.width + ' × ' + gif.height + '). Click one to convert it.';
    const full = doc.createElement('canvas');
    full.width = gif.width; full.height = gif.height;
    const fullContext = full.getContext('2d', { willReadFrequently: true });
    const pixels = fullContext.createImageData(gif.width, gif.height);
    const scale = Math.min(1, 188 / gif.width, 138 / gif.height);
    for (let index = 0; index < gif.frames.length; index++) {
      if (token !== generation || popup.closed) return true;
      const frame = gif.frames[index];
      pixels.data.set(frame.rgba);
      fullContext.putImageData(pixels, 0, 0);
      const item = create(doc, 'button', 'frame');
      item.type = 'button';
      item.setAttribute('aria-label', 'Use frame ' + (index + 1) + ' of ' + gif.frames.length);
      const thumbnail = create(doc, 'canvas');
      thumbnail.width = Math.max(1, Math.round(gif.width * scale));
      thumbnail.height = Math.max(1, Math.round(gif.height * scale));
      const ctx = thumbnail.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, thumbnail.width, thumbnail.height);
      ctx.drawImage(full, 0, 0, thumbnail.width, thumbnail.height);
      item.append(thumbnail);
      item.append(create(doc, 'span', '', 'Frame ' + (index + 1) + ' / ' + gif.frames.length));
      item.append(create(doc, 'small', '', frame.delayMs + ' ms delay'));
      item.onclick = () => {
        if (token !== generation) return;
        try {
          onSelect({ width: gif.width, height: gif.height, rgba: frame.rgba, index, count: gif.frames.length });
          close();
        } catch (error) {
          subtitle.textContent = 'Unable to use frame: ' + error.message;
        }
      };
      gallery.append(item);
      if (index && index % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return true;
  }
  global.ConvertHGRGifPicker = { isGif, pick, close };
})(window);
