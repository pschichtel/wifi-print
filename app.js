const $ = id => document.getElementById(id);
const utf8 = s => Array.from(new TextEncoder().encode(s));
const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
qrcode.stringToBytes = utf8;

function buildPayload() {
  const t = $('type').value, v = id => $(id).value;
  const fields = [['T', t], ['S', v('ssid')]];
  if (t !== 'nopass') fields.push(['P', v('password')]);
  if (t === 'WPA2-EAP') fields.push(['E', v('eap')], ['PH2', v('phase2')], ['I', v('identity')], ['A', v('anonymous')]);
  if (t === 'WPA' || t === 'SAE') fields.push(['R', v('transition').trim()], ['I', v('passwordId')], ['K', v('publicKey').trim()]);
  if ($('hidden').checked) fields.push(['H', 'true']);
  return 'WIFI:' + fields.filter(f => f[1] !== '').map(([k, x]) => `${k}:${esc(x)};`).join('') + ';';
}

function warnings() {
  const t = $('type').value, ssid = $('ssid').value, p = $('password').value, out = [];
  if (utf8(ssid).length > 32) out.push('The network name is longer than the 32 bytes WiFi allows.');
  if (ssid !== ssid.trim()) out.push('The network name starts or ends with a space.');
  if (t === 'WPA' && !(p.length >= 8 && p.length <= 63) && !/^[0-9a-f]{64}$/i.test(p)) out.push('WPA passwords have 8 to 63 characters.');
  if (t === 'SAE' && !p) out.push('Enter the password.');
  if (t === 'WEP' && !/^(.{5}|.{13}|[0-9a-f]{10}|[0-9a-f]{26})$/i.test(p)) out.push('WEP keys have 5 or 13 characters, or 10 or 26 hex digits.');
  if (t === 'WPA2-EAP' && !$('identity').value) out.push('Enter the identity (username).');
  if ((t === 'WPA' || t === 'SAE') && !/^[0-9a-f]*$/i.test($('transition').value.trim())) out.push('Transition disable must be a hex number.');
  return out;
}

function makeQr(text) {
  // Strongest error correction that keeps the modules reasonably large.
  for (const level of ['Q', 'M', 'L']) {
    try { const q = qrcode(0, level); q.addData(text); q.make(); return q; } catch (e) { /* too long */ }
  }
  return null;
}

function qrSvg(q) {
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!q.isDark(y, x)) continue;
    let w = 1;
    while (x + w < n && q.isDark(y, x + w)) w++;
    d += `M${x} ${y}h${w}v1h-${w}z`;
    x += w;
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="WiFi QR code"><path d="${d}"/></svg>`;
}

// The name is drawn as SVG text: sharp at any size, and independent of HTML text layout,
// which clipped the last letter of each line in some browsers. The canvas only measures.
function drawSsid(ssid) {
  const svg = $('ssidOut'), ctx = document.createElement('canvas').getContext('2d');
  const W = 3360, H = 1008, pad = 40;
  const setFont = size => { ctx.font = `bold ${size}px Arial, sans-serif`; };
  const width = line => ctx.measureText(line.trim()).width;
  svg.replaceChildren();
  svg.setAttribute('aria-label', ssid);
  if (!ssid.trim()) return;

  // Break after spaces and separators, e.g. My_Network-5G
  const words = ssid.split(/(?<=[-_.\/\s])/), chars = Array.from(ssid);
  const wrap = (parts, max) => {
    const lines = [''];
    for (const part of parts) {
      if (lines.at(-1).trim() && width(lines.at(-1) + part) > max) lines.push('');
      lines[lines.length - 1] += part;
    }
    return lines;
  };
  // Largest size that fits; words are only split if they would otherwise get too small.
  const max = W - 2 * pad;
  const fit = (parts, min) => {
    for (let size = 520; size >= min; size -= 10) {
      setFont(size);
      const lines = wrap(parts, max);
      if (lines.length * size * 1.15 > H || lines.some(l => width(l) > max)) continue;
      // Even out the line lengths without adding lines
      let best = lines;
      for (let m = max - 40; m > 0; m -= 40) {
        const next = wrap(parts, m);
        if (next.length > lines.length) break;
        if (next.every(l => width(l) <= max)) best = next;
      }
      return { size, lines: best };
    }
    return null;
  };
  const { size, lines } = fit(words, 240) || fit(chars, 10);
  const spare = '\u00a0'.repeat(4); // blank margin, so clipping could never reach a letter
  lines.forEach((line, i) => {
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', W / 2);
    text.setAttribute('y', H / 2 + (i - (lines.length - 1) / 2) * size * 1.15 + size * 0.35);
    text.setAttribute('font-size', size);
    text.setAttribute('text-anchor', 'middle');
    text.textContent = spare + line.trim() + spare;
    svg.append(text);
  });
}

function update() {
  const t = $('type').value, ssid = $('ssid').value;
  document.querySelectorAll('[data-for]').forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(t); });
  const text = ssid ? buildPayload() : '';
  const q = text ? makeQr(text) : null;
  const msgs = ssid ? warnings() : [];
  if (text && !q) msgs.push('This is too much data for a QR code.');
  $('messages').replaceChildren(...msgs.map(m => Object.assign(document.createElement('li'), { textContent: m })));
  $('payload').textContent = text;
  drawSsid(ssid);
  $('qr').innerHTML = q ? qrSvg(q) : '';
  $('print').disabled = !q;
}

$('form').addEventListener('input', update);
$('form').addEventListener('submit', e => { e.preventDefault(); if (!$('print').disabled) window.print(); });
update();
