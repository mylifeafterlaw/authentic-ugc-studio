import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { easedFloatAt, floatAt } from "@/lib/float";

// The hero's featured videos as a fan of 3D phones (desktop only).
//
// The phone body is modelled in Blender: design/3d/phone.py builds it and
// exports public/models/phone.glb. Its screen is exactly 0.9 x 1.9 units, the
// same 9:19 shape as the 270 x 570 px video card.
//
// One phone per featured client, in today's fan: the selected one in front,
// the next one on the right, the previous one on the left. When the selection
// changes, every phone swings to its new place (the one moving from left to
// right goes round the back).
//
// The front phone's screen is the ordinary HTML video card (video, hook
// buttons, "Watch with sound"), so it works exactly as before. Each frame the
// front phone's pose is written to it as a CSS transform, under a CSS
// perspective that matches the WebGL camera, so the two move as one. While the
// phones swap places the HTML screen hides and every phone shows its poster in
// WebGL instead; it fades back in once the new front phone has settled.
//
// This file (and three.js with it) is lazy-loaded by HeroSection only at 1280px+
// screens with WebGL and motion allowed; everyone else gets the flat cards.

const MODEL = "/models/phone.glb";
useGLTF.preload(MODEL);

// The video card's desktop size, and the screen's size in model units.
const CARD = { w: 270, h: 570 };
const SCREEN = { w: 0.9, h: 1.9, r: (32 / 270) * 0.9 };
// Front glass surface (Blender front face, +Z after glTF export), plus a hair.
const SCREEN_Z = 0.0445;

// How far the canvas spills past the card on each side, so the side phones,
// tilts and shadows aren't clipped.
const BLEED = { x: 230, y: 110 };
const FOV = 30;
const CANVAS_H = CARD.h + BLEED.y * 2;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
// Camera distance that makes the front screen exactly CARD.w px wide.
const CAMERA_Z = SCREEN_Z + ((CANVAS_H / CARD.h) * SCREEN.h) / (2 * TAN);
// Pixels per model unit at z = 0, and the CSS perspective that reproduces the
// WebGL camera for the HTML screen.
const PX_PER_UNIT = CANVAS_H / (2 * CAMERA_Z * TAN);
const PERSPECTIVE = CAMERA_Z * PX_PER_UNIT;
const SCREEN_SCALE = (SCREEN.w * PX_PER_UNIT) / CARD.w;

// Where each role sits. The side phones match the flat layout's back cards
// (185 px wide, tilted 6 degrees, centred 165 px off the middle), but are set
// back in depth and turned in towards the front phone.
type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number };
const SIDE_Z = -1.2;
const SIDE_PERSP = CAMERA_Z / (CAMERA_Z - SIDE_Z);
const SIDE_SCALE = 185 / 270 / SIDE_PERSP;
const SIDE_X = 165 / (PX_PER_UNIT * SIDE_PERSP);
const POSES: Record<"front" | "left" | "right", Pose> = {
  front: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 },
  right: { x: SIDE_X, y: 0, z: SIDE_Z, rx: 0, ry: -0.38, rz: -0.105, s: SIDE_SCALE },
  left: { x: -SIDE_X, y: 0, z: SIDE_Z, rx: 0, ry: 0.38, rz: 0.105, s: SIDE_SCALE },
};
// Where scrolling takes each phone by the time the hero has gone: the front one
// lies back and turns, the side ones swing out and lift away at their own pace.
const AWAY: typeof POSES = {
  front: { x: 0, y: 0.1, z: -0.3, rx: -0.55, ry: 0.5, rz: 0.06, s: 0 },
  right: { x: 0.24, y: -0.16, z: 0.3, rx: -0.35, ry: -0.25, rz: -0.2, s: 0 },
  left: { x: -0.24, y: -0.3, z: 0.1, rx: -0.35, ry: 0.4, rz: 0.24, s: 0 },
};
const roleOf = (i: number, active: number, n: number) => {
  const off = (i - active + n) % n;
  return off === 0 ? "front" : off === 1 ? "right" : "left";
};
// Swing speed (higher is snappier) and how far a phone dips behind when it
// crosses from one side to the other.
const SWING = 4.2;
const BEHIND_DIP = 1.1;
// Poster brightness on the side phones (the flat cards used brightness 0.62).
const DIM = 0.62;
const DIM_HOVER = 0.9;
// The same dimness as the flat cards' brightness(0.62), so the 3D phones can take
// over from them without a flash (WebGL colours are linear, CSS ones are not).
const DIM_FLAT = 0.35;

// Shade at the foot of the side phones, so the client name reads on any poster.
// Drawn in WebGL (not HTML) so the front phone covers it properly.
function footShade() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0, "rgba(46,20,25,0.85)");
  g.addColorStop(0.14, "rgba(46,20,25,0.5)");
  g.addColorStop(0.3, "rgba(46,20,25,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The CSS transform that lays a card-sized HTML element on a phone's glass.
// CSS has y pointing down: y moves and X/Z rotations flip sign.
const glassTransform = (g: THREE.Group) =>
  `translate3d(${(g.position.x * PX_PER_UNIT).toFixed(2)}px, ${(-g.position.y * PX_PER_UNIT).toFixed(2)}px, ${(g.position.z * PX_PER_UNIT).toFixed(2)}px) ` +
  `rotateX(${(-g.rotation.x).toFixed(4)}rad) rotateY(${g.rotation.y.toFixed(4)}rad) rotateZ(${(-g.rotation.z).toFixed(4)}rad) ` +
  `scale(${g.scale.x.toFixed(4)}) translateZ(${(SCREEN_Z * PX_PER_UNIT).toFixed(2)}px) scale(${SCREEN_SCALE.toFixed(4)})`;

function roundedScreen() {
  const { w, h, r } = SCREEN;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ShapeGeometry(s, 10);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  return g;
}

// Crop a poster like CSS object-cover onto the 9:19 screen.
function coverCrop(t: THREE.Texture) {
  const img = t.image as { width: number; height: number };
  const screen = SCREEN.w / SCREEN.h;
  const pic = img.width / img.height;
  t.colorSpace = THREE.SRGBColorSpace;
  if (pic > screen) {
    t.repeat.set(screen / pic, 1);
    t.offset.set((1 - screen / pic) / 2, 0);
  } else {
    t.repeat.set(1, pic / screen);
    t.offset.set(0, (1 - pic / screen) / 2);
  }
  t.needsUpdate = true;
}

type Props = {
  /** Poster for each featured video, in order. */
  posters: string[];
  /** Index of the video in front. */
  active: number;
  /** Which side card the pointer is over, to brighten it. */
  hover: "left" | "right" | null;
  /** Face the visitor squarely (e.g. while a video plays with controls). */
  flat: boolean;
  /** Start in place, without the swing-in (the opening's phone just landed here). */
  settled: boolean;
  /** The card slot: the fan is centred on it, the front phone turns from its centre. */
  anchor: React.RefObject<HTMLElement>;
  /** The HTML screen inside the slot, moved with the front phone. */
  screen: React.RefObject<HTMLElement>;
  /** Name plates, one per video in order, each moved with its phone. */
  labels: React.RefObject<(HTMLElement | null)[]>;
  onReady: () => void;
  /** Called once if the 3D runs too slowly here (the hero then goes flat). */
  onSlow: () => void;
};

function Fan({ posters, active, hover, flat, settled, anchor, screen, labels, onReady, onSlow }: Props) {
  const { scene } = useGLTF(MODEL);
  const textures = useTexture(posters);
  const bodies = useMemo(() => posters.map(() => scene.clone(true)), [scene, posters]);
  const screenGeo = useMemo(roundedScreen, []);
  const n = posters.length;
  const [firstRoles] = useState(() => posters.map((_, i) => roleOf(i, active, n)));
  const materials = useMemo(
    () =>
      textures.map((t, i) => {
        coverCrop(t);
        const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
        if (firstRoles[i] !== "front") m.color.setScalar(DIM_FLAT);
        return m;
      }),
    [textures, firstRoles],
  );
  const shades = useMemo(() => {
    const map = footShade();
    return posters.map((_, i) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: firstRoles[i] === "front" ? 0 : 1, depthWrite: false, toneMapped: false }));
  }, [posters, firstRoles]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  // Load-in poses, fixed at first render (so later renders never reset them):
  // the front phone swings round, the side phones fan out from behind it.
  const [starts] = useState(() =>
    posters.map((_, i) => {
      const role = roleOf(i, active, n);
      if (settled) {
        const p = POSES[role];
        return {
          position: [p.x, p.y, p.z] as [number, number, number],
          rotation: [p.rx, 0, p.rz] as [number, number, number],
          scale: p.s,
        };
      }
      const front = role === "front";
      return {
        position: [0, -0.25, front ? 0 : -0.4] as [number, number, number],
        rotation: [0.1, front ? -0.85 : 0, 0] as [number, number, number],
        scale: front ? 1 : 0.8,
      };
    }),
  );

  // Cursor offset from the fan's centre, as a fraction of the viewport.
  const aim = useRef({ x: 0, y: 0 });
  // Phones crossing from one side to the other, which dip behind on the way.
  const crossing = useRef<boolean[]>(posters.map(() => false));
  const lastRole = useRef(posters.map((_, i) => roleOf(i, active, n)));
  // The HTML screen hides while phones swap and comes back once settled.
  const swapping = useRef(false);
  const shown = useRef(true);

  useEffect(() => {
    posters.forEach((_, i) => {
      const now = roleOf(i, active, n);
      const was = lastRole.current[i];
      if (now !== was) {
        crossing.current[i] = was !== "front" && now !== "front";
        swapping.current = true;
      }
      lastRole.current[i] = now;
    });
  }, [active, n, posters]);

  useEffect(() => {
    const slot = anchor.current;
    const scr = screen.current;
    if (slot) slot.style.perspective = `${PERSPECTIVE}px`;
    const onMove = (e: PointerEvent) => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      aim.current.x = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
      aim.current.y = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (slot) slot.style.perspective = "";
      if (scr) {
        scr.style.transform = "";
        scr.style.opacity = "";
        scr.style.transition = "";
      }
    };
  }, [anchor, screen]);

  // Frame-rate check after load: if the typical frame is slower than ~20 fps
  // twice running, the motion judders and slows the page, so hand back to the
  // flat cards. (Typical, not average: one hiccup while the page is still
  // loading must not cost the visitor the 3D for good.)
  const probe = useRef<{ start: number; last: number; gaps: number[]; bad: number; done: boolean }>({ start: -1, last: 0, gaps: [], bad: 0, done: false });

  // The flat cards stay until the 3D has really been drawn (twice), so the
  // phones never blink while it gets ready.
  const drawn = useRef(0);

  useFrame((_, dt) => {
    if (drawn.current < 3) {
      // Meanwhile they follow the flat cards' float, to take over mid-move.
      if (settled) groups.current.forEach((g, i) => g && (g.position.y = POSES[roleOf(i, active, n)].y + easedFloatAt(i)));
      if (++drawn.current < 3) return;
      onReady();
    }
    const pr = probe.current;
    if (!pr.done && document.visibilityState === "visible") {
      const now = performance.now();
      if (pr.start < 0) pr.start = now + 600; // skip the first frames (shader compile)
      else if (now > pr.start) {
        if (pr.last) pr.gaps.push(now - pr.last);
        pr.last = now;
        if (now - pr.start > 2500 && pr.gaps.length) {
          const typical = pr.gaps.sort((a, b) => a - b)[pr.gaps.length >> 1];
          if (typical <= 50) pr.done = true;
          else if (++pr.bad === 2) {
            pr.done = true;
            onSlow();
          }
          Object.assign(pr, { start: now, last: 0, gaps: [] });
        }
      }
    }
    // Big steps are fine (damping can't overshoot), so slow machines still
    // finish a swing in about the same time.
    const d = Math.min(dt, 0.25);
    const { clamp, damp } = THREE.MathUtils;
    let frontGap = 0;
    // 0 at the top of the page, 1 while a good part of the phones is still in view.
    const far = clamp(window.scrollY / (window.innerHeight * 0.62), 0, 1);
    const away = 0.5 * far + 0.5 * far * far * (3 - 2 * far);

    for (let i = 0; i < n; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const role = roleOf(i, active, n);
      const rest = POSES[role];
      const to = AWAY[role];
      const go = role === "front" && flat ? 0 : away; // a playing video stays square
      const p: Pose = {
        x: rest.x + to.x * go,
        y: rest.y + to.y * go,
        z: rest.z + to.z * go,
        rx: rest.rx + to.rx * go,
        ry: rest.ry + to.ry * go,
        rz: rest.rz + to.rz * go,
        s: rest.s,
      };
      // Front phone looks at the cursor (or straight ahead while playing);
      // everyone floats a little, out of step with each other.
      const look = role === "front" && !flat;
      const ry = p.ry + (look ? clamp(aim.current.x * 0.7, -0.32, 0.32) : 0);
      const rx = p.rx + (look ? clamp(aim.current.y * 0.35, -0.14, 0.14) : 0);
      const bob = role === "front" && flat ? 0 : floatAt(i);

      g.position.x = damp(g.position.x, p.x, SWING, d);
      g.position.y = damp(g.position.y, p.y + bob, SWING * 0.6, d);
      // Crossing phones go round the back: deepest when passing the middle.
      let z = p.z;
      if (crossing.current[i]) {
        const mid = 1 - Math.min(1, Math.abs(g.position.x) / SIDE_X);
        z -= BEHIND_DIP * mid;
        if (Math.abs(g.position.x - p.x) < 0.01) crossing.current[i] = false;
      }
      g.position.z = damp(g.position.z, z, SWING, d);
      g.rotation.x = damp(g.rotation.x, rx, SWING * 0.8, d);
      g.rotation.y = damp(g.rotation.y, ry, SWING * 0.8, d);
      g.rotation.z = damp(g.rotation.z, p.rz, SWING, d);
      g.scale.setScalar(damp(g.scale.x, p.s, SWING, d));

      // Side posters dimmed (brighter under the pointer), front at full.
      const lit = role === "front" ? 1 : hover === role ? DIM_HOVER : DIM;
      const c = materials[i].color;
      c.setScalar(damp(c.r, lit, 8, d));

      // Name and shade: gone while the phone moves, back once it's at the side.
      const gap = Math.abs(g.position.x - p.x) + Math.abs(g.position.z - p.z) + Math.abs(g.scale.x - p.s);
      const named = role !== "front" && gap < 0.12;
      shades[i].opacity = damp(shades[i].opacity, role === "front" ? 0 : 1, 8, d);
      const label = labels.current?.[i];
      if (label) {
        label.style.transform = glassTransform(g);
        // The first time, the name is already there on the flat card.
        const fresh = !label.dataset.seen;
        label.dataset.seen = "1";
        label.style.transition = named && !fresh ? "opacity 0.3s ease-out" : "none";
        label.style.opacity = named ? (hover === role ? "1" : "0.9") : "0";
      }

      if (role === "front") {
        frontGap = gap;
        const el = screen.current;
        if (el) {
          el.style.transform = glassTransform(g);
          // Glare slides across the glass as the phone turns.
          const glare = el.querySelector<HTMLElement>("[data-glare]");
          if (glare) {
            glare.style.backgroundPosition = `${(50 - g.rotation.y * 140).toFixed(1)}% 0`;
            glare.style.opacity = flat ? "0" : "1";
          }
        }
      }
    }

    // Hide the HTML screen the moment a swap starts; bring it back once the
    // new front phone has (nearly) arrived.
    const el = screen.current;
    if (!el) return;
    if (swapping.current && frontGap < 0.06) swapping.current = false;
    const want = !swapping.current;
    if (want !== shown.current) {
      shown.current = want;
      el.style.transition = want ? "opacity 0.3s ease-out" : "none";
      el.style.opacity = want ? "1" : "0";
      el.style.pointerEvents = want ? "" : "none";
    }
  });

  return (
    <>
      {bodies.map((body, i) => {
        const start = starts[i];
        return (
          <group
            key={i}
            ref={(g) => {
              groups.current[i] = g;
            }}
            position={start.position}
            rotation={start.rotation}
            scale={start.scale}
          >
            <primitive object={body} />
            <mesh geometry={screenGeo} material={materials[i]} position={[0, 0, SCREEN_Z - 0.0002]} />
            <mesh geometry={screenGeo} material={shades[i]} position={[0, 0, SCREEN_Z + 0.002]} />
          </group>
        );
      })}
    </>
  );
}

const Phone3D = (props: Props) => {
  // Stop rendering frames while the hero is scrolled out of view.
  const [visible, setVisible] = useState(true);
  const { anchor } = props;
  useEffect(() => {
    const el = anchor.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [anchor]);

  return (
    <Canvas
      aria-hidden="true"
      frameloop={visible ? "always" : "never"}
      // Measure layout size, not the on-screen box: the hero column zooms in
      // (scale 0.9 -> 1) on load, which would otherwise freeze the canvas at 90%.
      resize={{ offsetSize: true, scroll: false }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: FOV, position: [0, 0, CAMERA_Z], near: 0.1, far: 30 }}
      style={{
        position: "absolute",
        left: -BLEED.x,
        right: -BLEED.x,
        top: -BLEED.y,
        bottom: -BLEED.y,
        width: "auto",
        height: "auto",
        pointerEvents: "none",
      }}
    >
      <ambientLight intensity={0.25} />
      {/* Studio reflections made in-scene (no HDR download): warm ivory key,
          blush fill to echo the site's pink, and two strong ivory strips
          behind-left and behind-right that light the frame's edges (rim). */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} color="#FFF3E6" position={[-3, 2, 3]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#F2B8B5" position={[3.5, 0.5, 1]} scale={[2, 6, 1]} />
        <Lightformer form="rect" intensity={1} color="#FFFAF0" position={[0, -3, 2]} scale={[6, 1, 1]} />
        <Lightformer form="rect" intensity={6} color="#FFFAF0" position={[-3, 0, -2]} rotation-y={Math.PI / 3} scale={[1, 8, 1]} />
        <Lightformer form="rect" intensity={6} color="#FFFAF0" position={[3, 0, -2]} rotation-y={-Math.PI / 3} scale={[1, 8, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#FFFAF0" position={[0, 4, -2]} scale={2} />
      </Environment>
      <Suspense fallback={null}>
        <Fan {...props} />
      </Suspense>
      <ContactShadows position={[0, -1.12, 0]} opacity={0.5} scale={5} blur={2.6} far={2.5} color="#1a0408" />
    </Canvas>
  );
};

export default Phone3D;
