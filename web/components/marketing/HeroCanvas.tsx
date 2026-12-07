"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const COUNT = 26;

function rounded(ctx: CanvasRenderingContext2D, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

function makeFace(kind: "YES" | "NO", price: number, font: string): THREE.CanvasTexture {
  const W = 256, H = 336;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, W, H);
  rounded(g, W, H, 34);
  if (kind === "YES") {
    g.fillStyle = "#D4FF3A";
    g.fill();
    g.fillStyle = "#000";
  } else {
    g.fillStyle = "#000";
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = "#fff";
    rounded(g, W - 8, H - 8, 30);
    g.save();
    g.translate(4, 4);
    g.stroke();
    g.restore();
    g.fillStyle = "#fff";
  }
  g.font = `900 92px ${font}`;
  g.textBaseline = "alphabetic";
  g.fillText(kind, 26, H - 74);
  g.font = `600 40px ui-monospace, monospace`;
  g.fillText(`${kind === "YES" ? price : 100 - price}¢`, 28, H - 26);
  g.globalAlpha = 0.55;
  g.font = `500 22px ui-monospace, monospace`;
  g.fillText(kind === "YES" ? "CALL IT" : "FADE IT", 28, 46);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

interface CardSpec { x: number; y: number; z: number; speed: number; spin: number; phase: number; tilt: number; tex: number }

function Field({ onReady }: { onReady: () => void }) {
  const group = useRef<THREE.Group>(null);
  const { viewport, camera, pointer } = useThree();
  const font = useMemo(() => {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
    return v || "system-ui, sans-serif";
  }, []);
  const prices = [62, 41, 73, 28, 55, 84];
  const materials = useMemo(() => {
    return prices.map((p) => ({
      yes: new THREE.MeshBasicMaterial({ map: makeFace("YES", p, font), transparent: true, side: THREE.FrontSide }),
      no: new THREE.MeshBasicMaterial({ map: makeFace("NO", p, font), transparent: true, side: THREE.FrontSide }),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [font]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1.3125), []);
  const specs = useMemo<CardSpec[]>(() => {
    const rnd = mulberry(7);
    return Array.from({ length: COUNT }, (_, i) => ({
      x: (rnd() - 0.25) * 14,
      y: (rnd() - 0.5) * 10,
      z: -rnd() * 9 - 1,
      speed: 0.12 + rnd() * 0.22,
      spin: 0.15 + rnd() * 0.35,
      phase: rnd() * Math.PI * 2,
      tilt: (rnd() - 0.5) * 0.5,
      tex: i % 6,
    }));
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);

  useEffect(() => {
    onReady();
    return () => {
      materials.forEach((m) => {
        m.yes.map?.dispose();
        m.no.map?.dispose();
        m.yes.dispose();
        m.no.dispose();
      });
      geo.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state, dt) => {
    const d = Math.min(dt, 0.05);
    const t = state.clock.elapsedTime;
    const span = 12;
    specs.forEach((s, i) => {
      const o = refs.current[i];
      if (!o) return;
      s.y += s.speed * d;
      if (s.y > span / 2) s.y = -span / 2;
      o.position.set(s.x + Math.sin(t * 0.3 + s.phase) * 0.35, s.y, s.z);
      // slow flip: mostly hold a face, then turn
      const f = t * s.spin * 0.35 + s.phase;
      const eased = Math.floor(f) + smooth(f - Math.floor(f));
      o.rotation.set(s.tilt + Math.sin(t * 0.4 + s.phase) * 0.1, eased * Math.PI, Math.sin(t * 0.2 + s.phase) * 0.15);
    });
    // pointer parallax
    camera.position.x += (pointer.x * 0.6 - camera.position.x) * 0.03;
    camera.position.y += (pointer.y * 0.4 - camera.position.y) * 0.03;
    camera.lookAt(0, 0, -4);
    if (group.current) group.current.position.x = viewport.width > 9 ? 2.2 : 0.8;
  });

  return (
    <group ref={group}>
      {specs.map((s, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }}>
          <mesh geometry={geo} material={materials[s.tex].yes} />
          <mesh geometry={geo} material={materials[s.tex].no} rotation={[0, Math.PI, 0]} />
        </group>
      ))}
    </group>
  );
}

function smooth(x: number) {
  // hold for most of the cycle, flip quickly near the end
  const k = Math.max(0, (x - 0.7) / 0.3);
  return k * k * (3 - 2 * k);
}
function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function HeroCanvas({ onReady }: { onReady: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    const onVis = () => setVisible(!document.hidden && el.getBoundingClientRect().bottom > 0);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return (
    <div ref={wrap} className="absolute inset-0">
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        camera={{ position: [0, 0, 6], fov: 50 }}
        onCreated={({ scene }) => {
          scene.fog = new THREE.Fog("#000000", 9, 20);
        }}
      >
        <Field onReady={onReady} />
      </Canvas>
    </div>
  );
}
