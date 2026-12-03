"use strict";

const subjects = {
  rač: "#e9afaf", ele: "#e9afaf", slo: "#ffe680", nem: "#ffb380",
  ang: "#faca70", mat: "#afdde9", kem: "#ccaaff", špo: "#ffb3e8",
  fiz: "#80b3ff", geo: "#afe9af", zgo: "#c8beb7", bio: "#aaffaa",
};

const examples = {
  zver: {
    quote: "Kva ga bom enkrat\npretepla, ej!", initials: "S. Z.", subject: "nem",
    x: 98.891541, baselines: [65.600548, 106.87555, 148.15056],
    size: 31.75, spacing: 1.3, initialsSize: 26.4583,
  },
  orehek: {
    quote: "V življenju je treba\numret pa it na WC.", initials: "A. O.", subject: "ele",
    x: 100.10852, baselines: [66.856285, 108.13129, 149.40628],
    size: 31.75, spacing: 1.3, initialsSize: 26.4583,
  },
  omahna: {
    quote: "2 je zanemarljivo\nproti 27, če grem\nta 2 zapisat bom še\n3 minute zgubu.",
    initials: "T. O.", subject: "fiz",
    x: 99.616302, baselines: [42.166771, 74.181389, 106.19601, 138.21063, 170.22525],
    size: 29.1042, spacing: 1.1, initialsSize: 23.8125,
  },
};

const artboard = 200;
const outputSize = 1080;
const bounds = { left: 8, right: 192, top: 16, bottom: 181 };
const logoBox = { x: 55.961803, y: 53.750694, width: 95.25, height: 88.19445 };
const logoClip = { cx: 103.58681, cy: 97.847923, r: 39.29504 };
const logoTransform = { scale: 0.38172757, x: -19.25027, y: 142.35705 };
const iconBox = { x: 164.7084, y: 3.1750002, width: 30, height: 30 };
const logoRadius = logoClip.r * logoTransform.scale;
const logoCenterX = logoClip.cx * logoTransform.scale + logoTransform.x;
const logoCenterY = logoClip.cy * logoTransform.scale + logoTransform.y;
const corners = [
  { left: iconBox.x, right: iconBox.x + iconBox.width, top: iconBox.y, bottom: iconBox.y + iconBox.height },
  { left: logoCenterX - logoRadius, right: logoCenterX + logoRadius,
    top: logoCenterY - logoRadius, bottom: logoCenterY + logoRadius },
];

const byId = (id) => document.getElementById(id);
const quoteInput = byId("quote");
const initialsInput = byId("initials");
const subjectInput = byId("subject");
const exampleInput = byId("example");
const autoInput = byId("auto");
const sizeInput = byId("size");
const spacingInput = byId("spacing");
const fontInput = byId("font");
const canvas = byId("graphic");
const context = canvas.getContext("2d", { alpha: false });
const fontFallback = "Georgia, serif";
const formatNumber = new Intl.NumberFormat("sl", { maximumFractionDigits: 2 });
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("sl") : null;
let fontFamily = fontFallback;
let installedFont;
let selectedFont;
let fontRequest = 0;
let images;
let layout;
let renderFrame;

function setFont(size) {
  context.font = `${size}px ${fontFamily}`;
}

function wrapQuote(quote, size, maxWidth) {
  setFont(size);
  const fits = (value) => {
    const metrics = context.measureText(value);
    return 2 * Math.max(metrics.width / 2 + metrics.actualBoundingBoxLeft,
      metrics.actualBoundingBoxRight - metrics.width / 2) <= maxWidth;
  };
  return quote.split("\n").flatMap((paragraph) => {
    if (!paragraph.trim()) return [""];
    const lines = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/u)) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      if (fits(word)) continue;

      line = "";
      const characters = segmenter
        ? [...segmenter.segment(word)].map(({ segment }) => segment)
        : Array.from(word);
      for (const character of characters) {
        if (line && !fits(line + character)) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
    return lines;
  });
}

function measureLine(runs) {
  let width = 0;
  let left = Infinity;
  let right = -Infinity;
  let ascent = 0;
  let descent = 0;
  for (const run of runs) {
    setFont(run.size);
    const metrics = context.measureText(run.text);
    run.width = metrics.width;
    if (run.text.trim()) {
      left = Math.min(left, width - metrics.actualBoundingBoxLeft);
      right = Math.max(right, width + metrics.actualBoundingBoxRight);
      ascent = Math.max(ascent, metrics.actualBoundingBoxAscent);
      descent = Math.max(descent, metrics.actualBoundingBoxDescent);
    }
    width += run.width;
  }
  return { runs, width, left: left - width / 2, right: right - width / 2, ascent, descent };
}

function makeLayout(quoteLines, initials, subject, size, spacing, template) {
  const x = template?.x ?? artboard / 2;
  const lines = quoteLines.map((text) => measureLine([{ text, size }]));
  if (initials) {
    lines.push(measureLine([
      { text: "- ", size },
      { text: initials, size: template?.initialsSize ?? size * 5 / 6 },
      { text: `, ${subject}.`, size },
    ]));
  }
  lines.forEach((line, index) => {
    line.baseline = template?.baselines[index] ?? index * size * spacing;
    line.x = x;
  });
  const ink = lines.filter((line) => Number.isFinite(line.left));
  if (!template && ink.length) {
    const top = Math.min(...ink.map((line) => line.baseline - line.ascent));
    const bottom = Math.max(...ink.map((line) => line.baseline + line.descent));
    const offset = (bounds.top + bounds.bottom - top - bottom) / 2;
    lines.forEach((line) => { line.baseline += offset; });
  }

  const fits = ink.every((line) => {
    const left = x + line.left;
    const right = x + line.right;
    const top = line.baseline - line.ascent;
    const bottom = line.baseline + line.descent;
    return left >= bounds.left && right <= bounds.right && top >= bounds.top && bottom <= bounds.bottom
      && corners.every((corner) => right <= corner.left || left >= corner.right
        || bottom <= corner.top || top >= corner.bottom);
  });
  return { lines, size, spacing, fits };
}

function quoteWithMarks(text) {
  const pairs = [['"', '"'], ["»", "«"], ["«", "»"], ["„", "“"], ["“", "”"], ["‘", "’"]];
  return pairs.some(([first, last]) => text.startsWith(first) && text.endsWith(last))
    ? text : `"${text}"`;
}

function chooseLayout(quote, initials, subject) {
  const marked = quote ? quoteWithMarks(quote) : "";
  const fullWidth = bounds.right - bounds.left;
  const template = examples[exampleInput.value];
  if (autoInput.checked && template && quote === template.quote) {
    const original = makeLayout(marked.split("\n"), initials, subject, template.size, template.spacing, template);
    if (original.fits || (initials === template.initials && subject === template.subject)) return original;
  }
  if (!autoInput.checked) {
    const size = sizeInput.valueAsNumber;
    const spacing = spacingInput.valueAsNumber;
    return makeLayout(marked ? wrapQuote(marked, size, fullWidth) : [], initials, subject, size, spacing);
  }

  let result;
  for (let size = 38; size >= 6; size -= 0.5) {
    const spacing = size >= 30 ? 1.3 : 1.1;
    const lines = marked ? wrapQuote(marked, size, fullWidth) : [];
    result = makeLayout(lines, initials, subject, size, spacing);
    if (result.fits) return result;
    // A narrower column can keep the upper and lower lines clear of the artwork.
    const insetLines = marked ? wrapQuote(marked, size, 127) : [];
    const inset = makeLayout(insetLines, initials, subject, size, spacing);
    if (inset.fits) return inset;
  }
  return result;
}

function paint(color, lines) {
  const scale = outputSize / artboard;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = color;
  context.fillRect(0, 0, artboard, artboard);
  if (!images) return;

  context.save();
  context.translate(logoTransform.x, logoTransform.y);
  context.scale(logoTransform.scale, logoTransform.scale);
  context.beginPath();
  context.arc(logoClip.cx, logoClip.cy, logoClip.r, 0, 2 * Math.PI);
  context.clip();
  context.drawImage(images.logo, logoBox.x, logoBox.y, logoBox.width, logoBox.height);
  context.restore();

  context.fillStyle = "#000";
  for (const line of lines) {
    let x = line.x - line.width / 2;
    for (const run of line.runs) {
      setFont(run.size);
      context.fillText(run.text, x, line.baseline);
      x += run.width;
    }
  }
  context.drawImage(images.icon, iconBox.x, iconBox.y, iconBox.width, iconBox.height);
}

function render() {
  renderFrame = undefined;
  const quote = quoteInput.value.trim();
  const initials = initialsInput.value.trim().replace(/\s+/gu, " ");
  const subject = subjectInput.value;
  const color = subjects[subject];
  layout = chooseLayout(quote, initials, subject);
  if (autoInput.checked) {
    sizeInput.value = layout.size;
    spacingInput.value = layout.spacing;
  }
  sizeInput.disabled = autoInput.checked;
  spacingInput.disabled = autoInput.checked;
  byId("size-value").value = formatNumber.format(layout.size);
  byId("spacing-value").value = `${formatNumber.format(layout.spacing)} ×`;
  byId("swatch").style.backgroundColor = color;
  byId("canvas-frame").style.backgroundColor = color;
  byId("fit-status").hidden = !images || layout.fits;
  byId("fit-status").textContent = "Besedilo sega izven varnega območja. Skrajšaj citat ali zmanjšaj velikost oziroma razmik.";
  const ready = Boolean(images && quote && initials);
  byId("png").disabled = !ready;
  byId("svg").disabled = !ready;
  paint(color, layout.lines);
}

function scheduleRender() {
  if (renderFrame === undefined) renderFrame = requestAnimationFrame(render);
}

function loadImage(source) {
  const image = new Image();
  image.src = source;
  return image.decode().then(() => image);
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function svgImage(source, attributes) {
  const image = svgElement("image", { ...attributes, preserveAspectRatio: "none" });
  image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", source);
  return image;
}

function makeSvg(color, lines) {
  const svg = svgElement("svg", { viewBox: "0 0 200 200", width: outputSize, height: outputSize });
  const defs = svgElement("defs");
  const clip = svgElement("clipPath", { id: "logo-clip", clipPathUnits: "userSpaceOnUse" });
  clip.append(svgElement("circle", logoClip));
  defs.append(clip);
  const { scale, x, y } = logoTransform;
  svg.append(defs, svgElement("rect", { width: artboard, height: artboard, fill: color }),
    svgImage(artwork.logo, {
      ...logoBox, "clip-path": "url(#logo-clip)",
      transform: `matrix(${scale},0,0,${scale},${x},${y})`,
    }));

  const textLayer = svgElement("g", {
    fill: "#000", "text-anchor": "middle",
    "font-family": fontFamily === fontFallback ? fontFallback : "Party LET, Georgia, serif",
    style: "white-space:pre",
  });
  textLayer.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
  for (const line of lines) {
    if (!Number.isFinite(line.left)) continue;
    const text = svgElement("text", { x: line.x, y: line.baseline, "font-size": line.runs[0].size });
    for (const run of line.runs) {
      if (run.size === line.runs[0].size) {
        text.append(document.createTextNode(run.text));
      } else {
        const span = svgElement("tspan", { "font-size": run.size });
        span.textContent = run.text;
        text.append(span);
      }
    }
    textLayer.append(text);
  }
  svg.append(textLayer, svgImage(artwork.icon, iconBox));
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
}

function announceExport(message) {
  const status = byId("export-status");
  status.textContent = message;
  status.hidden = !message;
}

function download(blob, extension, subject) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `vegova-slisi-${subject}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function exportGraphic(format) {
  if (renderFrame !== undefined) cancelAnimationFrame(renderFrame);
  render();
  if (byId(format).disabled) return;
  const subject = subjectInput.value;
  announceExport("");
  if (format === "svg") {
    download(makeSvg(subjects[subject], layout.lines), format, subject);
    return;
  }
  canvas.toBlob((blob) => {
    if (blob) download(blob, format, subject);
    else announceExport("Izvoz PNG ni uspel. Poskusi znova.");
  }, "image/png");
}

function updateFontStatus(message) {
  if (selectedFont) document.fonts.delete(selectedFont);
  selectedFont = undefined;
  fontFamily = installedFont ? '"Vegova Party LET", Georgia, serif' : fontFallback;
  byId("font-status").textContent = message ?? (installedFont
    ? "Uporabljam nameščeno pisavo Party LET."
    : "Party LET ni na voljo. Uporabljam Georgio. Svojo datoteko lahko odpreš pod »Pisava Party LET«.");
  scheduleRender();
}

async function loadInstalledFont() {
  let source = "local";
  try {
    installedFont = await new FontFace("Vegova Party LET",
      'url("PartyLET-plain.ttf") format("truetype")').load();
    document.fonts.add(installedFont);
    source = "web";
  } catch {
    try {
      installedFont = await new FontFace("Vegova Party LET",
        'local("Party LET Plain"), local("PartyLetPlain"), local("Party LET")').load();
      document.fonts.add(installedFont);
    } catch {
      // Browsers may restrict access to local fonts.
    }
  }
  if (!fontInput.files.length) {
    updateFontStatus(source === "web" ? "Uporabljam Party LET iz spletne datoteke." : undefined);
  }
}

async function loadSelectedFont() {
  const request = ++fontRequest;
  const file = fontInput.files[0];
  if (!file) {
    updateFontStatus();
    return;
  }
  try {
    const face = await new FontFace("Vegova Local Font", await file.arrayBuffer()).load();
    if (request !== fontRequest) return;
    if (selectedFont) document.fonts.delete(selectedFont);
    selectedFont = face;
    document.fonts.add(selectedFont);
    fontFamily = '"Vegova Local Font", Georgia, serif';
    byId("font-status").textContent = "Uporabljam izbrano datoteko pisave.";
    scheduleRender();
  } catch {
    if (request !== fontRequest) return;
    fontInput.value = "";
    updateFontStatus(installedFont
      ? "Datoteke pisave ni mogoče odpreti. Uporabljam nameščeno Party LET."
      : "Datoteke pisave ni mogoče odpreti. Uporabljam Georgio.");
  }
}

byId("editor").addEventListener("submit", (event) => event.preventDefault());
for (const input of [initialsInput, subjectInput, autoInput, sizeInput, spacingInput]) {
  input.addEventListener("input", scheduleRender);
}
quoteInput.addEventListener("input", () => {
  if (quoteInput.value.trim() !== examples[exampleInput.value]?.quote) exampleInput.value = "";
  scheduleRender();
});
exampleInput.addEventListener("change", () => {
  const example = examples[exampleInput.value];
  if (example) {
    quoteInput.value = example.quote;
    initialsInput.value = example.initials;
    subjectInput.value = example.subject;
    autoInput.checked = true;
  }
  scheduleRender();
});
fontInput.addEventListener("change", loadSelectedFont);
byId("png").addEventListener("click", () => exportGraphic("png"));
byId("svg").addEventListener("click", () => exportGraphic("svg"));

Promise.all([loadImage(artwork.logo), loadImage(artwork.icon)]).then(([logo, icon]) => {
  images = { logo, icon };
  scheduleRender();
}).catch(() => announceExport("Grafičnih elementov ni bilo mogoče naložiti. Osveži stran."));
loadInstalledFont();
render();
