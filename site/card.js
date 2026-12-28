// The result card: pick a rating, get a picture. Drawn on a canvas on the visitor's device.
// Nothing here counts, stores or sends anything.

// Same names and bands as the app (HEAT_LABELS and heatLabel in src/tools/cooked.ts):
// 0-1 raw, 2-3 warming up, 4-5 toasty, 6-7 cooked, 8-10 well done.
const LEVELS = [
  { label: "Raw", color: "#8FBFA6" },
  { label: "Warming up", color: "#E3A93B" },
  { label: "Toasty", color: "#E57A35" },
  { label: "Cooked", color: "#F0705A" },
  { label: "Well done", color: "#DFA3C8" },
];
const levelOf = (rating) => Math.min(Math.floor(rating / 2), LEVELS.length - 1);

// One list per rating, 0 to 10. The first one is what people see first.
const JOKES = [
  ["Nothing is due. I don’t trust it.", "I’m bread. Just bread.", "Someone check that I’m actually enrolled."],
  ["Everything is fine. That’s how it starts.", "I opened the slides before class. Who am I?", "One thing due. I’ve already named the file."],
  ["It’s due Thursday. Today is a different day.", "I started early. I opened the doc and closed it.", "I feel a slight warmth."],
  ["I have a plan. The plan is tonight.", "The doc has a title. That’s momentum.", "I’ll start at 7:00. It’s 7:01, so 8:00."],
  ["Not cooked. But something smells.", "Twelve tabs open. None of them are the assignment.", "I made a study playlist instead."],
  ["Exactly half cooked. Flip me over.", "The group chat asked if I started. I sent a thumbs up.", "Golden brown and slightly behind."],
  ["I just met my syllabus. It had a lot to say.", "I’m rewatching lecture 2. We’re on lecture 9.", "Still fixable. Nobody touch the dial."],
  ["The prof said “as you know.” I did not know.", "My calendar is one solid block of colour.", "I’m learning the course from the exam review."],
  ["I emailed the prof. I signed it “warmly.”", "That smell is me.", "The late penalty and I are on a first-name basis."],
  ["Scrape the burnt part off and I’m fine.", "The smoke alarm is in my study group now.", "I stopped checking. The smell tells me."],
  ["Serve me with butter. It’s over.", "I’m not a student anymore. I’m a crouton.", "10 out of 10. Finally, a perfect score."],
];

// ---- Drawing ----

const W = 1080, H = 1350, CX = W / 2;
const INK = "#F4F1EC", BG = "#0E0C0B", DARK = "#1B1412", CREAM = "#EDE6DB";
const DISPLAY = '"Archivo", "Arial Black", sans-serif';
const SANS = '"Bricolage Grotesque", system-ui, sans-serif';

const BREAD = [[0, "#F7E6C4"], [2, "#F3D7A2"], [4, "#E6B066"], [5, "#D99A4C"], [6, "#CC8E45"], [7, "#BC7E3A"], [8, "#4C4845"], [9, "#3D3A38"], [10, "#302E2D"]];
const CRUST = [[0, "#D09A58"], [4, "#B4742F"], [6, "#8A5626"], [7, "#5E3D22"], [8, "#2B2826"], [10, "#1B1918"]];

function mix(stops, at) {
  const next = Math.max(1, stops.findIndex(([x]) => x >= at));
  const [x0, a] = stops[next - 1], [x1, b] = stops[next];
  const t = (at - x0) / (x1 - x0);
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)).join(",")})`;
}

// The same crumbs every time, so the picture doesn't shimmer while the slider moves
function dice(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function wrapText(ctx, text, width) {
  const lines = breakLines(ctx, text, width);
  if (lines.length === 1) return lines;
  // Two sentences read best on a line each
  const sentences = (text.match(/[^.?!]+[.?!”]+/g) || []).map((s) => s.trim());
  if (sentences.length === 2 && sentences.every((s) => ctx.measureText(s).width <= width)) return sentences;
  // Narrow the column until it would need another line, so no word ends up alone
  for (let narrow = width - 20; narrow > 200; narrow -= 20) {
    const tighter = breakLines(ctx, text, narrow);
    if (tighter.length > lines.length) break;
    lines.splice(0, lines.length, ...tighter);
  }
  return lines;
}
function breakLines(ctx, text, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const line = lines[lines.length - 1];
    const longer = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

/** A line or curve with round ends: stroke(ctx, colour, width, [x, y], [cx, cy, x, y], ...) */
function stroke(ctx, color, width, start, ...steps) {
  ctx.beginPath();
  ctx.moveTo(...start);
  for (const s of steps) {
    if (s.length === 2) ctx.lineTo(...s);
    else if (s.length === 4) ctx.quadraticCurveTo(...s);
    else ctx.bezierCurveTo(...s);
  }
  Object.assign(ctx, { strokeStyle: color, lineWidth: width, lineCap: "round", lineJoin: "round" });
  ctx.stroke();
}
function dot(ctx, color, x, y, rx, ry = rx) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function box(ctx, color, x, y, w, h, radii) {
  ctx.beginPath();
  // roundRect is missing in older Safari; square corners there are fine
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radii);
  else ctx.rect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fill();
}

const TOP = 396; // top edge of the bread
function slice(ctx, inset) {
  const x = 188 - inset, wide = 238 - inset, top = TOP + inset, bottom = 900;
  ctx.beginPath();
  ctx.moveTo(CX - x, bottom);
  ctx.lineTo(CX - x, TOP + 205);
  ctx.bezierCurveTo(CX - wide - 22, TOP + 160, CX - wide, top, CX - 118, top);
  ctx.quadraticCurveTo(CX, top - 14, CX + 118, top);
  ctx.bezierCurveTo(CX + wide, top, CX + wide + 22, TOP + 160, CX + x, TOP + 205);
  ctx.lineTo(CX + x, bottom);
  ctx.closePath();
}

function flame(ctx, x, y, size, lean) {
  for (const [color, s] of [["#E5502F", 1], ["#F59A3C", 0.66], ["#FBD779", 0.34]]) {
    const w = 46 * size * s, h = 150 * size * s;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w * 1.3, y - h * 0.45, x - w * 0.2 + lean, y - h * 0.5, x + lean, y - h);
    ctx.bezierCurveTo(x + w * 0.35 + lean, y - h * 0.6, x + w * 1.3, y - h * 0.4, x + w, y);
    ctx.quadraticCurveTo(x, y + 34 * size * s, x - w, y);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function steam(ctx, x, y, color) {
  stroke(ctx, color, 12, [x, y], [x - 30, y - 34, x, y - 66], [x + 30, y - 98, x, y - 132]);
}

function drop(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - 30 * s);
  ctx.bezierCurveTo(x + 6 * s, y - 12 * s, x + 18 * s, y, x, y + 16 * s);
  ctx.bezierCurveTo(x - 18 * s, y, x - 6 * s, y - 12 * s, x, y - 30 * s);
  ctx.fillStyle = "#A9DCEB";
  ctx.fill();
}

function eyes(ctx, y, { white, pupil, look = [0, 0], tall = 1 }) {
  for (const side of [-1, 1]) {
    dot(ctx, INK, CX + side * 74, y, white, white * tall);
    dot(ctx, DARK, CX + side * 74 + look[0], y + look[1], pupil);
  }
}

// One face per level. y is the eye line.
const FACES = [
  function raw(ctx, y) {
    for (const side of [-1, 1]) box(ctx, DARK, CX + side * 76 - 66, y - 38, 132, 84, [16, 16, 48, 48]);
    stroke(ctx, DARK, 16, [CX - 130, y - 30], [CX + 130, y - 30]);
    for (const x of [CX - 112, CX + 40]) stroke(ctx, "#5D534D", 10, [x, y + 14], [x + 26, y - 14]);
    stroke(ctx, DARK, 13, [CX - 46, y + 104], [CX + 10, y + 142, CX + 62, y + 88]);
  },
  function warmingUp(ctx, y) {
    eyes(ctx, y, { white: 42, pupil: 20, look: [18, 4] });
    stroke(ctx, DARK, 13, [CX - 112, y - 62], [CX - 74, y - 78, CX - 38, y - 64]);
    stroke(ctx, DARK, 13, [CX + 38, y - 76], [CX + 78, y - 100, CX + 114, y - 78]);
    stroke(ctx, DARK, 13, [CX - 40, y + 112], [CX + 44, y + 104]);
  },
  function toasty(ctx, y) {
    eyes(ctx, y, { white: 46, pupil: 17, look: [0, -4] });
    stroke(ctx, DARK, 13, [CX - 118, y - 66], [CX - 46, y - 88]);
    stroke(ctx, DARK, 13, [CX + 118, y - 66], [CX + 46, y - 88]);
    stroke(ctx, DARK, 13, [CX - 66, y + 112], [CX - 44, y + 88, CX - 22, y + 112], [CX, y + 136, CX + 22, y + 112], [CX + 44, y + 88, CX + 66, y + 112]);
    drop(ctx, CX + 158, y - 40, 1.35);
    drop(ctx, CX - 156, y + 28, 1);
  },
  function cooked(ctx, y) {
    eyes(ctx, y, { white: 54, pupil: 13, tall: 1.12 });
    dot(ctx, "#1A0E0B", CX, y + 122, 42, 54);
    dot(ctx, "#D8604E", CX, y + 152, 26, 18);
    drop(ctx, CX - 80, y + 98, 1.3);
    drop(ctx, CX + 84, y + 110, 1.3);
  },
  function wellDone(ctx, y, rating) {
    eyes(ctx, y, { white: 50, pupil: 9, look: [0, 0] });
    for (const side of [-1, 1]) stroke(ctx, "#8C7B74", 8, [CX + side * 108, y + 62], [CX + side * 74, y + 80, CX + side * 40, y + 62]);
    // Flat until 10, where there is nothing left to worry about
    if (rating === 10) stroke(ctx, INK, 12, [CX - 54, y + 116], [CX, y + 158, CX + 54, y + 116]);
    else stroke(ctx, INK, 12, [CX - 42, y + 124], [CX + 42, y + 124]);
  },
];

function hand(ctx, color, x, y) { dot(ctx, color, x, y, 30, 26); }

// Drawn after the toaster, so hands can rest on its edge
function arms(ctx, level, rating, skin, edge) {
  const arm = (from, ...steps) => {
    stroke(ctx, edge, 28, from, ...steps);
    stroke(ctx, skin, 18, from, ...steps);
  };
  if (level === 0) {
    // An iced coffee, because nothing is due
    arm([CX + 196, 660], [CX + 290, 720, CX + 296, 640]);
    ctx.save();
    ctx.translate(CX + 302, 590);
    ctx.rotate(0.08);
    stroke(ctx, "#8FBFA6", 10, [6, -70], [26, -136]);
    box(ctx, "#E9DFD2", -44, -74, 88, 18, 8);
    ctx.beginPath();
    ctx.moveTo(-38, -56); ctx.lineTo(38, -56); ctx.lineTo(28, 66); ctx.lineTo(-28, 66); ctx.closePath();
    ctx.fillStyle = "#A8703F";
    ctx.fill();
    box(ctx, "rgba(244,241,236,.55)", -22, -40, 24, 24, 5);
    box(ctx, "rgba(244,241,236,.4)", 2, -8, 22, 22, 5);
    ctx.restore();
    dot(ctx, edge, CX + 298, 622, 33, 28);
    hand(ctx, skin, CX + 298, 622);
  } else if (level === 3) {
    for (const side of [-1, 1]) {
      arm([CX + side * 200, 770], [CX + side * 320, 720, CX + side * 186, 668]);
      dot(ctx, edge, CX + side * 176, 664, 34, 40);
      dot(ctx, skin, CX + side * 176, 664, 27, 33);
    }
  } else if (rating === 10) {
    // Still says it's fine
    arm([CX + 192, 690], [CX + 300, 760, CX + 300, 652]);
    for (const [color, grow] of [[edge, 6], [skin, 0]]) {
      box(ctx, color, CX + 266 - grow, 588 - grow, 68 + grow * 2, 62 + grow * 2, 22);
      box(ctx, color, CX + 272 - grow, 532 - grow, 26 + grow * 2, 80 + grow * 2, 13);
    }
  } else {
    for (const side of [-1, 1]) {
      dot(ctx, edge, CX + side * 246, 826, 42, 34);
      dot(ctx, skin, CX + side * 246, 826, 34, 27);
    }
  }
}

function toaster(ctx, rating) {
  const left = 196, top = 822, width = 688, height = 262;
  stroke(ctx, "#4A413C", 14, [left + 20, 1050], [90, 1080, 60, 1010], [30, 940, -20, 960]);
  box(ctx, "#2A2522", left + 66, top + height - 10, 90, 30, 12);
  box(ctx, "#2A2522", left + width - 156, top + height - 10, 90, 30, 12);
  // The lever sinks as the rating climbs
  const lever = 868 + rating * 12;
  box(ctx, "#3A332F", left + width - 4, 850, 20, 176, 10);
  box(ctx, CREAM, left + width - 2, lever, 62, 32, 14);
  box(ctx, "#C9BFB2", left, top, width, height, [96, 96, 44, 44]);
  box(ctx, CREAM, left, top, width, height - 16, [96, 96, 40, 40]);
  box(ctx, DARK, left + 92, top + 10, width - 184, 16, 8);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = DARK;
  ctx.font = `900 88px ${DISPLAY}`;
  ctx.fillText(`${rating}/10`, CX, top + 134);

  const x0 = left + 104, x1 = left + width - 104, y = top + 188;
  const heat = ctx.createLinearGradient(x0, 0, x1, 0);
  LEVELS.forEach(({ color }, i) => heat.addColorStop([0.08, 0.25, 0.45, 0.66, 0.9][i], color));
  box(ctx, heat, x0, y - 13, x1 - x0, 26, 13);
  const knob = x0 + 12 + (x1 - x0 - 24) * (rating / 10);
  box(ctx, CREAM, knob - 18, y - 36, 36, 72, 18);
  box(ctx, DARK, knob - 11, y - 29, 22, 58, 11);
}

function drawCard(ctx, rating, joke) {
  const level = levelOf(rating);
  const { label, color } = LEVELS[level];
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(CX, 640, 60, CX, 640, 760);
  glow.addColorStop(0, `${color}66`);
  glow.addColorStop(0.55, `${color}1F`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  ctx.font = `700 50px ${SANS}`;
  ctx.fillText("am i cooked?", CX, 104);
  let size = 156;
  do ctx.font = `900 ${size}px ${DISPLAY}`; while (ctx.measureText(label).width > W - 150 && (size -= 4) > 60);
  ctx.fillStyle = color;
  ctx.fillText(label, CX, 104 + 52 + size * 0.78);

  // Behind the bread
  if (level >= 2 && level < 4) for (const x of rating < 5 ? [-290] : rating < 6 ? [-290, 290] : [-350, -262, 262, 350]) steam(ctx, CX + x, 600, `${color}B0`);
  if (level === 4) {
    const fires = [[-206, 110, 1.1, -14], [206, 110, 1.1, 14], [-106, 32, 0.9, -8], [106, 32, 0.9, 10], [0, 22, 1, 4]];
    for (const [x, y, size, lean] of fires.slice(rating === 8 ? 2 : 0)) flame(ctx, CX + x, TOP + y, size * (rating === 8 ? 0.62 : rating === 9 ? 0.74 : 0.86), lean);
  }

  const skin = mix(BREAD, rating), edge = mix(CRUST, rating);
  slice(ctx, 0);
  ctx.fillStyle = edge;
  ctx.fill();
  if (level === 4) { ctx.strokeStyle = "#7D736C"; ctx.lineWidth = 5; ctx.stroke(); }
  slice(ctx, 24);
  ctx.save();
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.clip();
  const roll = dice(11);
  for (let i = 0; i < 70; i++) dot(ctx, level === 4 ? "#F59A3C8C" : "#7A472030", CX - 210 + roll() * 420, TOP + 20 + roll() * 440, 3 + roll() * (level === 4 ? 3 : 6));
  // Burnt patches creep in from the edges
  if (rating >= 5) for (let i = 0; i < (rating - 4) * 5; i++) {
    const a = roll() * Math.PI * 2;
    dot(ctx, `rgba(24,20,18,${level === 3 ? 0.4 : 0.18})`, CX + Math.cos(a) * 222, TOP + 236 + Math.sin(a) * 240, 40 + roll() * 40);
  }
  ctx.restore();

  FACES[level](ctx, TOP + 176, rating);
  toaster(ctx, rating);
  arms(ctx, level, rating, skin, level === 4 ? "#7D736C" : edge);

  ctx.fillStyle = INK;
  ctx.font = `600 54px ${SANS}`;
  const lines = wrapText(ctx, joke, W - 170);
  lines.forEach((line, i) => ctx.fillText(line, CX, (lines.length === 1 ? 1204 : 1172) + i * 62));
  ctx.fillStyle = "#F3A36A";
  ctx.font = `700 40px ${SANS}`;
  ctx.fillText("getamicooked.com", CX, 1312);
}

// ---- The page ----

const slider = document.getElementById("card-rating");
const output = document.getElementById("card-output");
const canvas = document.getElementById("card-canvas");
const image = document.getElementById("card-image");
const statusLine = document.getElementById("card-status");
const shareButton = document.getElementById("card-share");
const saveButton = document.getElementById("card-save");
const context = canvas.getContext("2d");

const jokeAt = JOKES.map(() => 0);
let version = 0; // bumps on every change, so a slow export can't replace a newer card
let settle;
let file = null;

const toBlob = () => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png");
});
const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Turn the drawing into a file to share and a real image to press and hold. */
async function exportCard() {
  clearTimeout(settle);
  const mine = version;
  const blob = await toBlob();
  const made = new File([blob], `am-i-cooked-${slider.value}-out-of-10.png`, { type: "image/png" });
  if (mine !== version) return made;
  file = made;
  const url = await toDataUrl(blob);
  if (mine === version) {
    image.src = url;
    image.hidden = false;
  }
  return made;
}

function render() {
  const rating = Number(slider.value);
  const { label } = LEVELS[levelOf(rating)];
  const joke = JOKES[rating][jokeAt[rating]];
  version++;
  file = null;
  image.hidden = true;
  image.alt = `Card with a slice of bread in a toaster. ${label}, ${rating}/10. ${joke}`;
  output.textContent = `${label}, ${rating}/10`;
  slider.setAttribute("aria-valuetext", `${rating} out of 10, ${label.toLowerCase()}`);
  statusLine.textContent = "";
  drawCard(context, rating, joke);
  clearTimeout(settle);
  settle = setTimeout(() => exportCard().catch(() => {}), 150);
}

slider.addEventListener("input", render);
document.getElementById("card-line").addEventListener("click", () => {
  const rating = Number(slider.value);
  jokeAt[rating] = (jokeAt[rating] + 1) % JOKES[rating].length;
  render();
  document.getElementById("card-joke").textContent = JOKES[rating][jokeAt[rating]];
});

function canShareImages() {
  // A computer's share menu is no help here, so laptops only get Save image
  if (!matchMedia("(pointer: coarse)").matches || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [new File([""], "card.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}
if (canShareImages()) {
  shareButton.hidden = false;
  document.body.classList.add("card-share-ready");
}

const FAILED = "That didn’t work here. Press and hold the picture, or take a screenshot.";
shareButton.addEventListener("click", async () => {
  try {
    // Only the image: some apps drop the picture when text comes with it
    await navigator.share({ files: [file || await exportCard()] });
  } catch (error) {
    if (error?.name !== "AbortError") statusLine.textContent = FAILED;
  }
});
saveButton.addEventListener("click", async () => {
  try {
    const card = file || await exportCard();
    const url = URL.createObjectURL(card);
    const link = Object.assign(document.createElement("a"), { href: url, download: card.name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    statusLine.textContent = "Look in your downloads for it.";
  } catch {
    statusLine.textContent = FAILED;
  }
});

render();
// Draw again once the site's own typefaces are in
Promise.all([`900 100px "Archivo"`, `600 54px "Bricolage Grotesque"`, `700 50px "Bricolage Grotesque"`].map((font) => document.fonts.load(font))).then(render, () => {});
