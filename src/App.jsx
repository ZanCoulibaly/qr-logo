import { useState, useEffect, useRef, useMemo } from "react";
import qrcode from "qrcode-generator";
import "./styles.css";

/* ---------- Logo par défaut (SVG -> data URL) ---------- */
const DEFAULT_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="26" fill="#0b3d2e"/><path d="M30 78 L52 40 L66 62 L76 50 L92 78 Z" fill="#e6f5c8"/><circle cx="84" cy="36" r="9" fill="#ff6f59"/></svg>`
  );

/* ---------- Construction du contenu du QR ---------- */
function buildPayload(mode, f) {
  if (mode === "wifi") {
    const esc = (s) => (s || "").replace(/([\\;,:"])/g, "\\$1");
    const t = f.enc === "nopass" ? "nopass" : f.enc;
    return `WIFI:T:${t};S:${esc(f.ssid)};${t === "nopass" ? "" : `P:${esc(f.pass)};`}${f.hidden ? "H:true;" : ""};`;
  }
  if (mode === "email") return `mailto:${f.email}`;
  if (mode === "tel") return `tel:${f.tel}`;
  return f.text;
}

function makeQR(data) {
  if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs["UTF-8"]) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  }
  const qr = qrcode(0, "H"); // niveau H = 30 % de correction, indispensable avec un logo
  qr.addData(data || " ");
  qr.make();
  return qr;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------- Dessin complet sur un canvas ---------- */
function drawQR(canvas, o, logo) {
  const qr = makeQR(o.payload);
  const n = qr.getModuleCount();
  const S = o.size;
  const quiet = o.frame ? 2 : 4;
  const pad = o.frame ? Math.round(S * 0.05) : 0;
  const capH = o.frame && o.caption ? Math.round(S * 0.17) : 0;
  const W = S + pad * 2;
  const H = S + pad * 2 + (capH ? capH + pad * 0.6 : 0);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = o.bg;
  if (o.frame) {
    ctx.clearRect(0, 0, W, H);
    roundRect(ctx, 0, 0, W, H, S * 0.07);
    ctx.fill();
    ctx.lineWidth = S * 0.02;
    ctx.strokeStyle = o.fg;
    roundRect(ctx, ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth, S * 0.065);
    ctx.stroke();
  } else {
    ctx.fillRect(0, 0, W, H);
  }

  const m = S / (n + quiet * 2);
  const ox = pad + quiet * m;
  const oy = pad + quiet * m;
  const inFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  ctx.fillStyle = o.fg;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c) || inFinder(r, c)) continue;
      const x = ox + c * m, y = oy + r * m;
      if (o.dots === "round") {
        ctx.beginPath();
        ctx.arc(x + m / 2, y + m / 2, m * 0.46, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(x - 0.3, y - 0.3, m + 0.6, m + 0.6);
      }
    }
  }

  // Les trois "yeux"
  const eyeR = o.dots === "round" ? 0.32 : 0;
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => {
    const x = ox + c * m, y = oy + r * m;
    ctx.fillStyle = o.eye;
    roundRect(ctx, x, y, 7 * m, 7 * m, 7 * m * eyeR);
    ctx.fill();
    ctx.fillStyle = o.bg;
    roundRect(ctx, x + m, y + m, 5 * m, 5 * m, 5 * m * eyeR * 0.8);
    ctx.fill();
    ctx.fillStyle = o.eye;
    roundRect(ctx, x + 2 * m, y + 2 * m, 3 * m, 3 * m, 3 * m * eyeR * 0.8);
    ctx.fill();
  });

  // Logo au centre
  if (logo && o.logoOn) {
    const qrSide = n * m;
    const box = qrSide * o.logoSize;
    // Dimensions réelles du logo (proportions conservées)
    const ratio = Math.min(box / logo.width, box / logo.height);
    const lw = logo.width * ratio, lh = logo.height * ratio;
    const lx = ox + (qrSide - lw) / 2;
    const ly = oy + (qrSide - lh) / 2;
    // Le fond épouse exactement la forme du logo, avec une marge fine
    if (o.logoBg) {
      const p = Math.min(lw, lh) * 0.08;
      const bw = lw + 2 * p, bh = lh + 2 * p;
      ctx.fillStyle = o.bg;
      roundRect(ctx, lx - p, ly - p, bw, bh, Math.min(bw, bh) * o.logoRadius);
      ctx.fill();
    }
    ctx.save();
    roundRect(ctx, lx, ly, lw, lh, Math.min(lw, lh) * o.logoRadius * 0.8);
    ctx.clip();
    ctx.drawImage(logo, lx, ly, lw, lh);
    ctx.restore();
  }

  // Étiquette sous le QR
  if (capH) {
    const cy = pad + S + pad * 0.1;
    ctx.fillStyle = o.fg;
    roundRect(ctx, pad, cy, S, capH, capH * 0.28);
    ctx.fill();
    ctx.fillStyle = o.bg;
    let fs = capH * 0.5;
    ctx.font = `600 ${fs}px Figtree, system-ui, sans-serif`;
    while (ctx.measureText(o.caption).width > S * 0.9 && fs > 8) {
      fs -= 1;
      ctx.font = `600 ${fs}px Figtree, system-ui, sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(o.caption, pad + S / 2, cy + capH / 2 + 1);
  }
  return n;
}

const PRESETS = [
  { name: "Encre", fg: "#111418", eye: "#111418", bg: "#ffffff" },
  { name: "Forêt", fg: "#0b3d2e", eye: "#0b3d2e", bg: "#ffffff" },
  { name: "Océan", fg: "#0a3d91", eye: "#0a5cff", bg: "#ffffff" },
  { name: "Corail", fg: "#2b1a17", eye: "#e0432c", bg: "#fff8f3" },
  { name: "Nuit", fg: "#f2f4f7", eye: "#ffb400", bg: "#0e1116" },
];

export default function App() {
  const [mode, setMode] = useState("url");
  const [f, setF] = useState({
    text: "https://github.com",
    ssid: "Flybox-F665DC",
    pass: "",
    enc: "WPA",
    hidden: false,
    email: "",
    tel: "",
  });
  const [fg, setFg] = useState("#111418");
  const [eye, setEye] = useState("#111418");
  const [bg, setBg] = useState("#ffffff");
  const [dots, setDots] = useState("square");
  const [logoSrc, setLogoSrc] = useState(DEFAULT_LOGO);
  const [logoImg, setLogoImg] = useState(null);
  const [logoOn, setLogoOn] = useState(true);
  const [logoSize, setLogoSize] = useState(0.3);
  const [logoBg, setLogoBg] = useState(true);
  const [logoRadius, setLogoRadius] = useState(0.18);
  const [frame, setFrame] = useState(true);
  const [caption, setCaption] = useState("Scannez-moi");
  const [png, setPng] = useState("");
  const [info, setInfo] = useState("");
  const [drag, setDrag] = useState(false);
  const canvasRef = useRef(null);

  const set = (k) => (e) =>
    setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const payload = useMemo(() => buildPayload(mode, f), [mode, f]);

  useEffect(() => {
    if (!logoSrc) { setLogoImg(null); return; }
    const img = new Image();
    img.onload = () => setLogoImg(img);
    img.src = logoSrc;
  }, [logoSrc]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    try {
      const n = drawQR(c, {
        payload, size: 1024, fg, eye, bg, dots,
        logoOn: logoOn && !!logoImg, logoSize, logoBg, logoRadius,
        frame, caption: caption.trim(),
      }, logoImg);
      setPng(c.toDataURL("image/png"));
      setInfo(`${n}×${n} modules · correction H (30 %)`);
    } catch (e) {
      setInfo("Contenu trop long pour un QR code.");
    }
  }, [payload, fg, eye, bg, dots, logoImg, logoOn, logoSize, logoBg, logoRadius, frame, caption]);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const r = new FileReader();
    r.onload = () => { setLogoSrc(r.result); setLogoOn(true); };
    r.readAsDataURL(file);
  };

  const download = () => {
    const a = document.createElement("a");
    a.href = png;
    a.download = "qrcode-logo.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const risky = logoOn && logoSize > 0.32;
  const lowContrast = (() => {
    const lum = (h) => {
      const v = parseInt(h.slice(1), 16);
      const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => {
        x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const a = lum(fg), b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4;
  })();

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand"><span className="mark" />QR Logo</div>
        <p>Générez un QR code avec votre logo au centre, prêt à imprimer.</p>
      </header>

      <main className="grid">
        <section className="panel">
          <h2>1. Contenu</h2>
          <div className="tabs" role="tablist">
            {[["url", "Lien / texte"], ["wifi", "Wi‑Fi"], ["email", "E‑mail"], ["tel", "Téléphone"]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{l}</button>
            ))}
          </div>
          {mode === "url" && (
            <label className="field">Lien ou texte
              <textarea rows="2" value={f.text} onChange={set("text")} placeholder="https://…" />
            </label>
          )}
          {mode === "wifi" && (
            <div className="row2">
              <label className="field">Nom du réseau (SSID)<input value={f.ssid} onChange={set("ssid")} /></label>
              <label className="field">Mot de passe<input value={f.pass} onChange={set("pass")} disabled={f.enc === "nopass"} /></label>
              <label className="field">Sécurité
                <select value={f.enc} onChange={set("enc")}>
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Aucune</option>
                </select>
              </label>
              <label className="check"><input type="checkbox" checked={f.hidden} onChange={set("hidden")} /> Réseau masqué</label>
            </div>
          )}
          {mode === "email" && (
            <label className="field">Adresse e‑mail<input type="email" value={f.email} onChange={set("email")} placeholder="contact@exemple.com" /></label>
          )}
          {mode === "tel" && (
            <label className="field">Numéro<input type="tel" value={f.tel} onChange={set("tel")} placeholder="+33 6 12 34 56 78" /></label>
          )}

          <h2>2. Logo</h2>
          <div
            className={"drop" + (drag ? " drag" : "")}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); loadFile(e.dataTransfer.files[0]); }}
          >
            {logoSrc ? <img src={logoSrc} alt="Logo choisi" /> : <div className="ph" />}
            <div>
              <label className="btn ghost">
                Choisir une image
                <input type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files[0])} />
              </label>
              <small>PNG, JPG ou SVG — ou glissez-la ici. Un PNG transparent rend le mieux.</small>
            </div>
          </div>
          <div className="row2">
            <label className="check"><input type="checkbox" checked={logoOn} onChange={(e) => setLogoOn(e.target.checked)} /> Afficher le logo</label>
            <label className="check"><input type="checkbox" checked={logoBg} onChange={(e) => setLogoBg(e.target.checked)} /> Fond derrière le logo</label>
            <label className="field">Taille du logo · {Math.round(logoSize * 100)} %
              <input type="range" min="0.1" max="0.38" step="0.01" value={logoSize} onChange={(e) => setLogoSize(+e.target.value)} />
            </label>
            <label className="field">Arrondi · {Math.round(logoRadius * 100)} %
              <input type="range" min="0" max="0.5" step="0.01" value={logoRadius} onChange={(e) => setLogoRadius(+e.target.value)} />
            </label>
          </div>

          <h2>3. Style</h2>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.name} className="preset" onClick={() => { setFg(p.fg); setEye(p.eye); setBg(p.bg); }} title={p.name}>
                <span style={{ background: p.bg, borderColor: p.fg }}><i style={{ background: p.eye }} /></span>{p.name}
              </button>
            ))}
          </div>
          <div className="row3">
            <label className="field">Modules<input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <label className="field">Yeux<input type="color" value={eye} onChange={(e) => setEye(e.target.value)} /></label>
            <label className="field">Fond<input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          </div>
          <div className="seg">
            <button className={dots === "square" ? "on" : ""} onClick={() => setDots("square")}>Carrés</button>
            <button className={dots === "round" ? "on" : ""} onClick={() => setDots("round")}>Ronds</button>
          </div>
          <div className="row2">
            <label className="check"><input type="checkbox" checked={frame} onChange={(e) => setFrame(e.target.checked)} /> Cadre et étiquette</label>
            <label className="field">Texte de l'étiquette
              <input value={caption} onChange={(e) => setCaption(e.target.value)} disabled={!frame} placeholder="Laisser vide pour aucune" />
            </label>
          </div>
        </section>

        <section className="preview">
          <div className="stage">
            <canvas ref={canvasRef} hidden />
            {png && <img src={png} alt="Aperçu du QR code" />}
          </div>
          <p className="meta">{info}</p>
          {risky && <p className="warn">Logo grand : testez le scan avant d'imprimer.</p>}
          {lowContrast && <p className="warn">Contraste faible entre modules et fond : certains lecteurs risquent d'échouer.</p>}
          <button className="btn" onClick={download} disabled={!png}>Télécharger le PNG (1024 px)</button>
          <small className="hint">Astuce : clic droit sur l'image → « Enregistrer l'image » fonctionne aussi.</small>
        </section>
      </main>
    </div>
  );
}
