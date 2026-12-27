import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import markCream from "@/assets/jc-line-cream.png";

// The About / Contact seam seal as real oxblood wax (lazy-loaded by BrandStamp).
//
// The wax body is modelled in Blender: design/3d/seal.py builds it and exports
// public/models/seal.glb (radius ~1, flat pressed face of radius 0.8, planar
// UVs over a 2.2-unit square). The JC mark and the ring words are pressed into
// that face here, as bump and colour maps drawn from the real font and mark,
// so the lettering always matches the flat stamp (BrandStamp's StampSVG).
//
// A blob of soft wax waits on the seam. Once it is well in view, a hand stamp
// comes down, presses, holds and lifts away to reveal the seal; after that the
// seal tilts gently with scroll so light moves across the lettering. Scrolling
// right away from the seam and back plays it again.

const MODEL = "/models/seal.glb";
useGLTF.preload(MODEL);

const UV_HALF = 1.1; // must match seal.py
const DESIGN_R = 0.73; // stamp design's outer radius on the face, in model units
const SVG_DESIGN_R = 88; // ...and in StampSVG's 200-unit viewBox
// Slightly larger letters, set tighter, than StampSVG's 14 / 3.9: same arcs, but
// readable at the seal's small size.
const LETTER = 15.5;
const TRACK = 2.8;

// Canvas around the seal: room for the hand stamp to swing in and out, but never
// wider than the page.
const CANVAS_W = Math.min(480, document.documentElement.clientWidth);
const CANVAS_H = 500;
const FOV = 30;
const WAX = "#6c101e";

// The stamp design (ring words + JC mark) as white on transparent, laid out
// in the seal's UV square. A stamp's cut design comes out raised in the wax.
async function drawDesign(N: number): Promise<HTMLCanvasElement> {
  const pxPerUnit = N / (2 * UV_HALF);
  const k = (DESIGN_R / SVG_DESIGN_R) * pxPerUnit; // px per StampSVG unit
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  const cx = N / 2;
  const cy = N / 2;
  // StampSVG centres its design at (100, 100).
  const at = (v: number) => (v - 100) * k;

  await document.fonts.load(`800 ${LETTER * k}px "Plus Jakarta Sans"`).catch(() => {});
  g.font = `800 ${LETTER * k}px "Plus Jakarta Sans", system-ui, sans-serif`;
  g.fillStyle = g.strokeStyle = "#fff";
  g.lineWidth = 0.5 * k; // a touch bolder than the print stamp, for the wax
  g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";

  const arcText = (text: string, radius: number, top: boolean) => {
    const r = radius * k;
    const chars = [...text];
    const widths = chars.map((ch, i) => g.measureText(ch).width + (i < chars.length - 1 ? TRACK * k : 0));
    const total = widths.reduce((a, b) => a + b, 0);
    let run = 0;
    chars.forEach((ch, i) => {
      const mid = (run + (widths[i] - (i < chars.length - 1 ? TRACK * k : 0)) / 2) / r;
      run += widths[i];
      // Top line runs clockwise over the top, letters pointing outward;
      // bottom line runs left to right under the bottom, letters pointing in.
      const a = top ? -Math.PI / 2 - total / (2 * r) + mid : Math.PI / 2 + total / (2 * r) - mid;
      g.save();
      g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a));
      g.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
      g.fillText(ch, 0, 0);
      g.strokeText(ch, 0, 0);
      g.restore();
    });
  };
  arcText("CONTENT THAT CONNECTS", 72, true);
  arcText("CREATED BY JESS", 86, false);

  const mark = new Image();
  mark.src = markCream;
  await mark.decode();
  const s = 86 * k;
  // Drawn in a small ring of offsets to thicken the fine line-art.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.drawImage(mark, cx + at(57) + 2.2 * Math.cos(a), cy + at(54) + 2.2 * Math.sin(a), s, s);
  }
  // A thin raised rim just inside the face edge frames the lettering.
  g.lineWidth = 1.6 * k;
  g.beginPath();
  g.arc(cx, cy, 95 * k, 0, Math.PI * 2);
  g.stroke();
  return c;
}

/** `src` re-coloured to `colour`, keeping its alpha. */
function tint(src: HTMLCanvasElement, colour: string) {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext("2d")!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/**
 * Height (bump) map and colour map for the seal face. Relief alone is too
 * subtle at this size, so the colour map does what light does on a real
 * seal: the raised design is a lighter, warmer wax, with a soft shadow down
 * and to the right (the key light is top left).
 */
async function drawMaps() {
  const N = 1024;
  const design = await drawDesign(N);

  const height = document.createElement("canvas");
  height.width = height.height = N;
  const h = height.getContext("2d")!;
  h.fillStyle = "#000";
  h.fillRect(0, 0, N, N);
  h.filter = "blur(1.5px)"; // softened, like a stamp lifted from warm wax
  h.drawImage(design, 0, 0);

  const colour = document.createElement("canvas");
  colour.width = colour.height = N;
  const c = colour.getContext("2d")!;
  c.fillStyle = WAX;
  c.fillRect(0, 0, N, N);
  c.filter = "blur(4px)";
  c.globalAlpha = 0.85;
  c.drawImage(tint(design, "#2a0309"), 5, 6);
  c.filter = "blur(1px)";
  c.globalAlpha = 1;
  c.drawImage(tint(design, "#b8505b"), 0, 0);
  // Highlight along the raised design's top-left edges: the design minus
  // itself nudged down and right.
  const hc = document.createElement("canvas");
  hc.width = hc.height = N;
  const hg = hc.getContext("2d")!;
  hg.drawImage(tint(design, "#f0b1b1"), 0, 0);
  hg.globalCompositeOperation = "destination-out";
  hg.drawImage(design, 2.5, 3);
  c.filter = "blur(1px)";
  c.globalAlpha = 0.7;
  c.drawImage(hc, 0, 0);
  return { height, colour };
}

// Soft contact shadow on the page behind the seal.
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  grad.addColorStop(0, "rgba(20,3,8,0.75)");
  grad.addColorStop(0.55, "rgba(20,3,8,0.35)");
  grad.addColorStop(1, "rgba(20,3,8,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** Progress 0-1 through the stretch from a to b. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);

// The stamping, in seconds.
const HOVER = 0.75; // stamp has swung in above the wax
const TOUCH = 1.05; // it meets the wax
const PRESSED = 1.2; // fully down
const LIFT = 1.65; // starts to lift away
const GONE = 2.5; // out of sight
const VIEW_TILT = -0.62; // leans the scene back so the stamp is seen side-on
const FACE_H = 0.085; // seal.py: height of the pressed face...
const BLOB_H = 0.2; // ...and of the wax before stamping

type Maps = { height: THREE.Texture; colour: THREE.Texture };

type Props = {
  /** Seal diameter on the page, in px. */
  diameter: number;
  /** The element marking the seam (the seal's slot), watched for scroll. */
  anchor: React.RefObject<HTMLElement>;
  onReady: () => void;
  /** Called once if the 3D runs too slowly here (the flat stamp comes back). */
  onSlow: () => void;
};

function Seal({ anchor, onReady, onSlow, maps }: Props & { maps: Maps }) {
  const { nodes } = useGLTF(MODEL);
  const geo = (name: string) => (nodes[name] as THREE.Mesh).geometry;
  const { gl, scene, camera } = useThree();
  const view = useRef<THREE.Group>(null);
  const wax = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const stamper = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const stampShadow = useRef<THREE.Mesh>(null);
  const shadowTex = useMemo(shadowTexture, []);
  const mats = useMemo(() => {
    const waxLook = { roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.18 };
    return {
      stamped: new THREE.MeshPhysicalMaterial({
        ...waxLook,
        color: "#ffffff", // the colour map carries the wax colours
        map: maps.colour,
        bumpMap: maps.height,
        bumpScale: 4,
      }),
      // Still soft: the same wax, a little glossier.
      soft: new THREE.MeshPhysicalMaterial({ ...waxLook, color: WAX, roughness: 0.24 }),
      metal: new THREE.MeshStandardMaterial({ color: "#d9b79c", metalness: 1, roughness: 0.28, transparent: true }),
      wood: new THREE.MeshPhysicalMaterial({
        color: "#54101c",
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        transparent: true,
      }),
      depthOnly: new THREE.MeshBasicMaterial({ colorWrite: false }),
    };
  }, [maps]);

  // Build every shader up front, so the stamp doesn't stutter as it appears.
  useEffect(() => {
    gl.compile(scene, camera);
  }, [gl, scene, camera, mats]);

  const time = useRef(-1); // seconds into the stamping; -1 while waiting
  const play = useRef(false);
  const tilt = useRef(0);

  useEffect(() => {
    onReady();
    const el = anchor.current;
    if (!el) return;
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      const vh = window.innerHeight;
      // -1 when the seam is at the bottom of the screen, +1 at the top.
      tilt.current = THREE.MathUtils.clamp(1 - (2 * mid) / vh, -1, 1);
      // Wait until the seam is comfortably in view (or the page can't scroll
      // any further), so the stamping isn't missed at the screen's edge.
      const atEnd = window.scrollY + vh >= document.documentElement.scrollHeight - 4;
      if (mid > 0 && (mid < vh * 0.65 || (atEnd && mid < vh))) play.current = true;
      else if (mid < -150 || mid > vh + 150) {
        play.current = false;
        time.current = -1;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [anchor, onReady]);

  // Frame-rate check for the first few seconds: under ~24 fps, hand back to
  // the flat stamp (some software renderers slip past the GPU check).
  const probe = useRef({ start: -1, frames: 0, done: false, last: 0 });

  useFrame((_, delta) => {
    const pr = probe.current;
    if (!pr.done && document.visibilityState === "visible") {
      const ms = performance.now();
      // Rendering pauses while the seam is off screen: start the count again
      // after a pause rather than reading it as a slow device.
      if (pr.start >= 0 && ms - pr.last > 1000) {
        pr.start = -1;
        pr.frames = 0;
      }
      pr.last = ms;
      if (pr.start < 0) pr.start = ms + 600;
      else if (ms > pr.start) {
        pr.frames++;
        if (ms - pr.start > 2500) {
          pr.done = true;
          if ((pr.frames * 1000) / (ms - pr.start) < 24) onSlow();
        }
      }
    }
    if (!view.current || !wax.current || !blob.current || !stamper.current) return;

    // Steps are capped, so a hitch slows the stamping rather than skipping it.
    if (time.current >= 0) time.current += Math.min(delta, 0.07);
    else if (play.current) time.current = 0;
    const t = time.current;

    // Lean back to watch the stamp come down, then settle flat on the page.
    const lean = smooth(span(t, 0, HOVER)) * (1 - smooth(span(t, LIFT + 0.1, GONE + 0.3)));
    // The page gives a little under the press.
    const thud = t > TOUCH && t < LIFT ? Math.sin(span(t, TOUCH, TOUCH + 0.3) * Math.PI) : 0;
    view.current.rotation.x = lean * VIEW_TILT + (1 - lean) * tilt.current * 0.28;
    view.current.rotation.y = lean * 0.22 + (1 - lean) * tilt.current * -0.16;
    view.current.position.y = -0.05 * thud;

    // The stamp: swings in, hangs a beat, comes down hard, holds, lifts away.
    const swing = 1 - (1 - span(t, 0, HOVER)) ** 3;
    const drop = span(t, HOVER, TOUCH) ** 2;
    const press = 1 - (1 - span(t, TOUCH, PRESSED)) ** 2;
    const away = smooth(span(t, LIFT, GONE));
    const lift = 1.9 - 1.0 * swing - 0.9 * drop + 2.0 * away;
    const s = stamper.current;
    s.visible = t >= 0 && t < GONE;
    s.position.set(
      0.9 * (1 - swing) + 0.7 * away,
      0.5 * (1 - swing) + 0.3 * away,
      THREE.MathUtils.lerp(BLOB_H, FACE_H, press) + lift,
    );
    s.rotation.set(-0.25 * (1 - swing) - 0.15 * away, 0.45 * (1 - swing) + 0.3 * away, 0);
    mats.metal.opacity = mats.wood.opacity = span(t, 0, 0.2) * (1 - span(t, GONE - 0.35, GONE));

    // The wax spreads under the stamp; the stamped seal takes over while the
    // stamp's head hides the join.
    const stamped = t >= (TOUCH + PRESSED) / 2;
    wax.current.visible = stamped;
    blob.current.visible = !stamped;
    const spread = 0.86 + 0.18 * press - 0.04 * smooth(span(t, PRESSED, LIFT));
    wax.current.scale.set(spread, spread, 1);
    blob.current.scale.set(spread, spread, 1 - 0.5 * press);

    if (shadow.current) shadow.current.scale.setScalar(2.4 * spread);
    const ss = stampShadow.current;
    if (ss) {
      const h = clamp01(lift / 1.9);
      (ss.material as THREE.MeshBasicMaterial).opacity = s.visible ? mats.metal.opacity * (0.6 - 0.45 * h) : 0;
      ss.scale.setScalar(2.2 + 1.2 * h);
      ss.position.set(0.1 + 0.6 * h, -0.12 - 0.35 * h, -0.04);
    }
  });

  return (
    <group ref={view}>
      <mesh ref={shadow} position={[0.06, -0.1, -0.05]} renderOrder={-2}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <mesh ref={stampShadow} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0} depthWrite={false} />
      </mesh>
      <group rotation-z={-0.12}>
        <mesh ref={wax} geometry={geo("Wax")} material={mats.stamped} visible={false} />
        <mesh ref={blob} geometry={geo("Blob")} material={mats.soft} />
      </group>
      <group ref={stamper} visible={false}>
        {/* Depth first, so fading shows the stamp's outside only, not its insides. */}
        <mesh geometry={geo("StamperMetal")} material={mats.depthOnly} renderOrder={1} />
        <mesh geometry={geo("StamperWood")} material={mats.depthOnly} renderOrder={1} />
        <mesh geometry={geo("StamperMetal")} material={mats.metal} renderOrder={2} />
        <mesh geometry={geo("StamperWood")} material={mats.wood} renderOrder={2} />
      </group>
    </group>
  );
}

const WaxSeal3D = (props: Props) => {
  const { diameter, anchor } = props;
  const [maps, setMaps] = useState<Maps | null>(null);
  useEffect(() => {
    let live = true;
    drawMaps().then(({ height, colour }) => {
      if (!live) return;
      const tex = (c: HTMLCanvasElement, srgb: boolean) => {
        const t = new THREE.CanvasTexture(c);
        // glTF UVs have v = 0 at the top, so the canvas goes up unflipped.
        t.flipY = false;
        t.anisotropy = 8;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      setMaps({ height: tex(height, false), colour: tex(colour, true) });
    });
    return () => {
      live = false;
    };
  }, []);

  // Stop rendering while the seam is well off screen.
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = anchor.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [anchor]);

  // Camera distance that makes the seal (radius ~1) `diameter` px across.
  const cameraZ = (CANVAS_H / diameter) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));

  return (
    <Canvas
      aria-hidden="true"
      frameloop={visible ? "always" : "never"}
      resize={{ offsetSize: true, scroll: false }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: FOV, position: [0, 0, cameraZ], near: 0.1, far: 50 }}
      style={{ position: "absolute",
        // Centred on the slot, whatever the slot's or the seal's size.
        left: "50%",
        top: "50%",
        marginLeft: -CANVAS_W / 2,
        marginTop: -CANVAS_H / 2,
        width: CANVAS_W,
        height: CANVAS_H,
        pointerEvents: "none",
      }}
    >
      <ambientLight intensity={0.3} />
      <directionalLight position={[-3, 3.2, 2.2]} intensity={2.6} color="#fff1e6" />
      <directionalLight position={[3, -1, 2]} intensity={0.6} color="#F2B8B5" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={3} color="#FFF3E6" position={[-3, 3, 3]} scale={[3, 3, 1]} />
        <Lightformer form="rect" intensity={2.5} color="#F2B8B5" position={[3.5, 0, 2]} scale={[1.5, 5, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#FFFAF0" position={[0, -3, 2]} scale={2} />
      </Environment>
      <Suspense fallback={null}>{maps && <Seal {...props} maps={maps} />}</Suspense>
    </Canvas>
  );
};

export default WaxSeal3D;
