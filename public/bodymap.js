// จุดบนภาพร่างกาย (พิกัดตามภาพขนาด 1600 x 1250)
// ภาพด้านหน้า: ซีกซ้ายของภาพ = ขวาของร่างกาย / ภาพด้านหลัง: ซีกซ้ายของภาพ = ซ้ายของร่างกาย
const BODY_REGIONS = {
  neck:      { th: "คอ", en: "Neck" },
  neckBack:  { th: "คอด้านหลัง-ท้ายทอย", en: "Back of neck" },
  shoulder:  { th: "บ่า-ไหล่", en: "Shoulder" },
  upperArm:  { th: "แขนท่อนบน", en: "Upper arm" },
  elbow:     { th: "ข้อศอก", en: "Elbow" },
  forearm:   { th: "แขนท่อนล่าง", en: "Forearm" },
  wristHand: { th: "ข้อมือ-มือ", en: "Wrist-Hand" },
  chest:     { th: "หน้าอก", en: "Chest" },
  abdomen:   { th: "ท้อง", en: "Abdomen" },
  frontThigh:{ th: "ต้นขาด้านหน้า", en: "Front thigh" },
  knee:      { th: "เข่า", en: "Knee" },
  shin:      { th: "หน้าแข้ง", en: "Shin" },
  ankleFoot: { th: "ข้อเท้า-เท้า", en: "Ankle-Foot" },
  upperBack: { th: "หลังส่วนบน", en: "Upper back" },
  lowerBack: { th: "หลังส่วนล่าง", en: "Lower back" },
  buttock:   { th: "สะโพก-ก้น", en: "Hip-Buttock" },
  backThigh: { th: "ต้นขาด้านหลัง", en: "Back thigh" },
  backKnee:  { th: "ข้อพับเข่า", en: "Back of knee" },
  calf:      { th: "น่อง", en: "Calf" },
  heel:      { th: "ข้อเท้า-ส้นเท้า", en: "Ankle-Heel" },
};

const BODY_POINTS = (() => {
  const OY = 150, pts = [];
  const add = (view, cx, region, x, y, side) =>
    pts.push({ id: `${view}-${region}-${side}`, view, region, side, x: cx + x, y: OY + y });
  // ด้านหน้า
  add("F", 400, "neck", 0, 140, "C");
  // ด้านหลัง
  add("B", 1200, "neckBack", 0, 140, "C");
  for (const sx of [-1, 1]) {
    const fSide = sx < 0 ? "R" : "L"; // front
    const bSide = sx < 0 ? "L" : "R"; // back
    const arms = [["shoulder", 118, 190], ["upperArm", 138, 290], ["elbow", 152, 372], ["forearm", 162, 455], ["wristHand", 174, 570]];
    for (const [r, x, y] of arms) { add("F", 400, r, sx * x, y, fSide); add("B", 1200, r, sx * x, y, bSide); }
    for (const [r, x, y] of [["chest", 55, 260], ["abdomen", 45, 400], ["frontThigh", 55, 650], ["knee", 58, 790], ["shin", 57, 900], ["ankleFoot", 56, 1030]])
      add("F", 400, r, sx * x, y, fSide);
    for (const [r, x, y] of [["upperBack", 55, 260], ["lowerBack", 50, 440], ["buttock", 52, 545], ["backThigh", 55, 670], ["backKnee", 58, 790], ["calf", 57, 900], ["heel", 56, 1030]])
      add("B", 1200, r, sx * x, y, bSide);
  }
  return pts;
})();

const SIDE_LABEL = { R: { th: "ขวา", en: "Right" }, L: { th: "ซ้าย", en: "Left" }, C: { th: "", en: "" } };

function pointLabel(id, lang = "th") {
  const p = BODY_POINTS.find((q) => q.id === id);
  if (!p) return id;
  const side = SIDE_LABEL[p.side][lang];
  return BODY_REGIONS[p.region][lang] + (side ? ` (${side})` : "");
}

// สร้าง SVG ภาพร่างกายแบบแตะเลือกได้
function renderBodyMap(container, selected, { readOnly = false, onChange } = {}) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 1600 1250");
  svg.setAttribute("class", "bodymap");
  const img = document.createElementNS(NS, "image");
  img.setAttribute("href", "body.png");
  img.setAttribute("width", "1600");
  img.setAttribute("height", "1250");
  svg.appendChild(img);
  for (const p of BODY_POINTS) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", p.x);
    c.setAttribute("cy", p.y);
    c.setAttribute("r", 22);
    c.setAttribute("class", "pt" + (selected.has(p.id) ? " on" : ""));
    const t = document.createElementNS(NS, "title");
    t.textContent = pointLabel(p.id, "th") + " / " + pointLabel(p.id, "en");
    c.appendChild(t);
    if (!readOnly) {
      c.addEventListener("click", () => {
        selected.has(p.id) ? selected.delete(p.id) : selected.add(p.id);
        c.classList.toggle("on");
        onChange && onChange();
      });
    }
    svg.appendChild(c);
  }
  container.innerHTML = "";
  container.appendChild(svg);
}
