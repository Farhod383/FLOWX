import { useEffect, useRef } from "react";
import { PILE_MAX, PILE_STEP, growPile, landFlake, pickSnowBoxes, pileCaps, type Box } from "@/lib/snow";

/**
 * Qor yog'adi (kontent ORQASIDA, matnni to'smaydi) va kartalarning ustki qirrasida yig'iladi.
 * Ota element `relative` bo'lishi kerak. Uyumlar kontent bilan birga siljiydi, bosishga xalaqit bermaydi.
 */
const OVERLAP = 10; // uyum karta ustiga shuncha kiradi
const PILE_H = PILE_MAX + 3 + OVERLAP;
const FRAME_MS = 36; // kadrlar oralig'idagi tanaffus: ~20–25 kadr/s yetarli, protsessor bo'sh qoladi
const TICK_MS = 500;
const MAX_PILES = 60;

interface Pile { el: Element; canvas: HTMLCanvasElement; box: Box; heights: number[]; caps: number[]; dirty: boolean }
interface Flake { x: number; y: number; r: number; v: number; phase: number; sprite: HTMLCanvasElement; pass: boolean }

const isCard = (el: Element) => {
  const c = el.classList;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return false;
  return c.contains("kassa-card") || (c.contains("border") && ["rounded-md", "rounded-lg", "rounded-xl", "rounded-2xl"].some((r) => c.contains(r)));
};
const SCROLLER = /(^|\s)overflow-(x-|y-)?(auto|scroll)/;

/** Eng tashqi kartalar; jadval, SVG va ichki scroll ichiga kirilmaydi. */
function findCards(root: Element, skip: Element): Element[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      const el = n as Element;
      if (el === skip || el.tagName === "TABLE" || el instanceof SVGElement) return NodeFilter.FILTER_REJECT;
      if (el.parentElement && isInsideCard(el, root)) return NodeFilter.FILTER_REJECT;
      if (isCard(el)) return NodeFilter.FILTER_ACCEPT;
      return SCROLLER.test(el.getAttribute("class") ?? "") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    },
  });
  const out: Element[] = [];
  while (walker.nextNode()) out.push(walker.currentNode as Element);
  return out;
}
/** Karta ichiga kirmaslik uchun ota yetarli: chuqurroqlari allaqachon rad etilgan. */
const isInsideCard = (el: Element, root: Element) => el.parentElement !== root && isCard(el.parentElement!);

function makeSprite(r: number, crystal: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const s = Math.ceil(r * 2 + 4);
  c.width = c.height = s * 2;
  const g = c.getContext("2d");
  if (!g) return c;
  g.scale(2, 2);
  g.translate(s / 2, s / 2);
  if (crystal) {
    g.strokeStyle = "rgba(122,152,205,0.85)";
    g.lineWidth = 0.9;
    g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, -r);
      g.moveTo(0, -r * 0.55); g.lineTo(r * 0.28, -r * 0.85);
      g.moveTo(0, -r * 0.55); g.lineTo(-r * 0.28, -r * 0.85);
      g.stroke();
    }
  } else {
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
    fill.addColorStop(0, "rgba(150,176,222,0.9)");
    fill.addColorStop(0.6, "rgba(165,188,228,0.6)");
    fill.addColorStop(1, "rgba(175,196,232,0)");
    g.fillStyle = fill;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function drawPile(p: Pile) {
  const g = p.canvas.getContext("2d");
  if (!g) return;
  const scale = p.canvas.height / PILE_H;
  const base = PILE_H - OVERLAP;
  const w = p.box.width;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w + 2, PILE_H); // +2: kasr enli oxirgi ustun ham tozalansin
  const at = (x: number) => p.heights[Math.min(p.heights.length - 1, Math.round(x / PILE_STEP))];
  const crest = (path: Path2D) => {
    for (let i = 1; i < p.heights.length - 1; i++) {
      const x = i * PILE_STEP;
      path.quadraticCurveTo(x, base - p.heights[i], Math.min(x + PILE_STEP / 2, w), base - (p.heights[i] + p.heights[i + 1]) / 2);
    }
  };
  // Karta ustini o'rab, pastga notekis osilib turadigan qor
  const body = new Path2D();
  body.moveTo(0, base + at(12) * 0.35);
  body.quadraticCurveTo(0, base - at(6) * 0.6, PILE_STEP / 2, base - at(6) * 0.8);
  crest(body);
  body.quadraticCurveTo(w, base - at(w - 6) * 0.6, w, base + at(w - 12) * 0.35);
  for (let x = w, i = 0; x > 0; i++) {
    const next = Math.max(0, x - 13 - 9 * Math.abs(Math.sin(i * 1.7 + p.caps[3])));
    const drop = at((x + next) / 2) * (0.45 + 0.45 * Math.abs(Math.sin(i * 2.3 + p.caps[5])));
    body.bezierCurveTo(x - 2, base + drop, next + 2, base + drop, next, base + at(next) * 0.2);
    x = next;
  }
  body.closePath();
  const fill = g.createLinearGradient(0, base - PILE_MAX, 0, base + OVERLAP);
  fill.addColorStop(0, "#ffffff");
  fill.addColorStop(0.45, "#eaf2fd");
  fill.addColorStop(1, "#b9d0f0");
  g.fillStyle = fill;
  g.shadowColor = "rgba(84,120,180,0.45)";
  g.shadowBlur = 2.5 * scale;
  g.shadowOffsetY = 0.5 * scale;
  g.fill(body);
  g.shadowColor = "transparent";
}

export function SnowEffect() {
  const skyRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sky = skyRef.current, layer = layerRef.current, root = layer?.parentElement;
    const g = sky?.getContext("2d");
    if (!sky || !layer || !root || !g) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dots = [2.2, 3.2, 4.4].map((r) => makeSprite(r, false));
    const crystals = [6, 8.5].map((r) => makeSprite(r, true));
    let w = 0, h = 0, flakes: Flake[] = [];
    let piles: Pile[] = [];
    const saved = new WeakMap<Element, { heights: number[]; caps: number[] }>();

    const spawn = (anywhere: boolean): Flake => {
      const crystal = Math.random() < 0.3;
      const set = crystal ? crystals : dots;
      const sprite = set[Math.floor(Math.random() * set.length)];
      const r = sprite.width / 4;
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -10, r, v: 20 + r * 5 + Math.random() * 14, phase: Math.random() * 6.3, sprite, pass: Math.random() < 0.5 };
    };
    let share = 1; // sekin qurilmada kamayadi
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      sky.width = w; sky.height = h;
      const weak = (navigator.hardwareConcurrency || 4) <= 2 ? 0.6 : 1;
      const count = still ? 0 : Math.round(Math.min(150, (w * h) / 9000) * weak * share);
      flakes = Array.from({ length: count }, (_, i) => flakes[i] ?? spawn(true));
    };

    const measure = () => {
      const origin = root.getBoundingClientRect();
      const byParent = new Map<Element | null, { el: Element; box: Box }[]>();
      for (const el of findCards(root, layer)) {
        const b = el.getBoundingClientRect();
        if (b.width < 90 || b.height < 44) continue;
        const item = { el, box: { left: b.left - origin.left, top: b.top - origin.top, width: b.width, height: b.height } };
        const list = byParent.get(el.parentElement);
        if (list) list.push(item); else byParent.set(el.parentElement, [item]);
      }
      const old = new Map(piles.map((p) => [p.el, p]));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      piles = [...byParent.values()].flatMap(pickSnowBoxes).slice(0, MAX_PILES).map(({ el, box }) => {
        let p = old.get(el);
        old.delete(el);
        if (!p || Math.abs(p.box.width - box.width) > 0.5) {
          const canvas = p?.canvas ?? document.createElement("canvas");
          canvas.width = Math.ceil(box.width * dpr); canvas.height = PILE_H * dpr;
          canvas.style.cssText = `position:absolute;width:${box.width}px;height:${PILE_H}px`;
          let snow = p ?? saved.get(el);
          const caps = snow && snow.caps.length === Math.ceil(box.width / PILE_STEP) + 1 ? snow.caps : pileCaps(box.width, Math.random() * 6);
          if (!snow || snow.caps !== caps) {
            // Eni o'zgarsa, yig'ilgan qor ulushi saqlanadi
            const full = snow ? snow.heights.reduce((a, b) => a + b, 0) / snow.caps.reduce((a, b) => a + b, 0) : still ? 1 : 0.12;
            snow = { heights: caps.map((c) => c * full), caps };
          }
          if (!p) layer.appendChild(canvas);
          p = { el, canvas, box, heights: snow.heights, caps, dirty: true };
          saved.set(el, { heights: p.heights, caps });
        }
        p.box = box;
        p.canvas.style.left = `${box.left}px`;
        p.canvas.style.top = `${box.top - PILE_H + OVERLAP}px`;
        return p;
      });
      old.forEach((p) => p.canvas.remove());
      for (const p of piles) if (p.dirty) { drawPile(p); p.dirty = false; }
    };

    let timer = 0;
    const schedule = () => { if (!timer) timer = window.setTimeout(() => { timer = 0; measure(); }, 200); };

    let raf = 0, wait = 0, last = 0, lastTick = 0, slow = 0;
    const frame = (now: number) => {
      wait = window.setTimeout(() => { raf = requestAnimationFrame(frame); }, FRAME_MS);
      // Qurilma ulgurmasa parchalar kamayadi, oxiri faqat uyumlar qoladi
      const gap = now - last;
      if (gap < 1000) slow = slow * 0.98 + (gap > 100 ? 0.02 : 0);
      if (slow > 0.6 && share > 0) { share = share > 0.5 ? 0.5 : 0; slow = 0; resize(); }
      const dt = Math.min(0.1, gap / 1000);
      last = now;

      if (now - lastTick > TICK_MS) {
        lastTick = now;
        for (const p of piles) if (growPile(p.heights, p.caps, 0.018) || p.dirty) { drawPile(p); p.dirty = false; }
      }
      if (!flakes.length) return;
      const origin = root.getBoundingClientRect();
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const y0 = f.y;
        f.y += f.v * dt;
        f.x += Math.sin(now / 1400 + f.phase) * 12 * dt;
        if (!f.pass) {
          const x = f.x - origin.left, a = y0 - origin.top, b = f.y - origin.top;
          const hit = piles.find((p) => a <= p.box.top && b > p.box.top && x >= p.box.left && x <= p.box.left + p.box.width);
          if (hit) { landFlake(hit.heights, hit.caps, x - hit.box.left, f.r); hit.dirty = true; flakes[i] = spawn(false); continue; }
        }
        if (f.y > h + 10) { flakes[i] = spawn(false); continue; }
        const s = f.sprite.width / 2;
        g.drawImage(f.sprite, f.x - s / 2, f.y - s / 2, s, s);
      }
    };
    const stop = () => { cancelAnimationFrame(raf); clearTimeout(wait); };
    const start = () => { stop(); if (!document.hidden && !still) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    resize();
    measure();
    start();
    const onResize = () => { resize(); schedule(); };
    const mo = new MutationObserver((list) => { if (list.some((m) => m.target !== layer)) schedule(); });
    mo.observe(root, { childList: true, subtree: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", start);
    document.documentElement.classList.add("snow-on");
    return () => {
      stop();
      clearTimeout(timer);
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", start);
      document.documentElement.classList.remove("snow-on");
      layer.replaceChildren();
    };
  }, []);

  return (
    <>
      <canvas ref={skyRef} aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full print:hidden" />
      <div ref={layerRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden print:hidden" />
    </>
  );
}
