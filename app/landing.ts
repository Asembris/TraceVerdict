import {
  BufferAttribute, BufferGeometry, CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, NoColorSpace,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import { rasterize } from "./rasterize";
import { bezier, threadPath, type Box, type Point } from "./thread-path";

export type LandingTargets = { answer: Element; claim: Element; record: Element; line: Element };

const fov = 30;
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const easeOut = (x: number) => 1 - (1 - x) ** 4;
const easeInOut = (x: number) => x < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2;
const settle = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; // a small overshoot, then rest

function box(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

function texture(canvas: HTMLCanvasElement, raw = false) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = raw ? NoColorSpace : SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  map.anisotropy = 4;
  return map;
}

// A plane whose landed position is the element's own box, in a world measured in CSS pixels.
function plane(map: CanvasTexture, rect: Box, pivot: Vector3, material?: ShaderMaterial) {
  const width = rect.right - rect.left, height = rect.bottom - rect.top;
  const mesh = new Mesh(
    new PlaneGeometry(width, height),
    material ?? new MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false }),
  );
  mesh.position.set(rect.left + width / 2 - pivot.x, -(rect.top + height / 2) - pivot.y, 0);
  return mesh;
}

function shadow(rect: Box, pivot: Vector3) {
  const pad = 60;
  const canvas = document.createElement("canvas");
  const width = rect.right - rect.left, height = rect.bottom - rect.top;
  canvas.width = Math.round((width + pad * 2) / 2);
  canvas.height = Math.round((height + pad * 2) / 2);
  const context = canvas.getContext("2d")!;
  context.scale(.5, .5);
  context.shadowColor = "rgba(3, 6, 14, .55)";
  context.shadowBlur = 36;
  context.shadowOffsetY = 18;
  context.fillStyle = "rgba(3, 6, 14, .55)";
  context.fillRect(pad + 8, pad, width - 16, height - 6);
  const mesh = plane(texture(canvas), { left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad }, pivot);
  mesh.position.z = -1;
  return mesh;
}

// Highlighter (multiplied, like ink on paper) or a pen strike, drawn across part of a texture.
function markMaterial(map: CanvasTexture, mode: 0 | 1, color: [number, number, number], band: [number, number, number, number], thickness = 0) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      map: { value: map }, opacity: { value: 1 }, progress: { value: 0 },
      color: { value: new Vector3(...color) }, band: { value: band }, thickness: { value: thickness },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D map; uniform float opacity, progress, thickness; uniform vec3 color; uniform vec4 band;
      varying vec2 vUv;
      void main() {
        vec4 ink = texture2D(map, vUv);
        float x = vUv.x, y = 1.0 - vUv.y;
        vec3 base = mix(vec3(1.0), ink.rgb, ink.a);
        float reach = mix(band.x, band.z, progress);
        float mask = smoothstep(band.x - .002, band.x + .004, x) * (1.0 - smoothstep(reach - .004, reach + .002, x));
        ${mode === 0 ? `
        float wobble = sin(x * 63.0) * .012 + sin(x * 17.0) * .01;
        mask *= smoothstep(band.y - .02, band.y + .01, y + wobble) * (1.0 - smoothstep(band.w - .01, band.w + .02, y - wobble));
        mask *= step(.001, progress);
        gl_FragColor = vec4(base * mix(vec3(1.0), color, mask), max(ink.a, mask) * opacity);` : `
        mask *= 1.0 - smoothstep(thickness * .55, thickness * .55 + .03, abs(y - .56));
        gl_FragColor = vec4(mix(base, color, mask), max(ink.a, mask) * opacity);`}
      }
    `,
  });
}

// The fetched document as one long sheet, laid out on the record card's own grid.
function scrollSheet(lines: string[], keyLine: number, record: Element, line: Element, sharpness: number, maxTexture: number) {
  const card = record.getBoundingClientRect();
  // One unwrapped line of the record: its line height plus the padding every plain row carries.
  const row = record.querySelector(".record-line:not([data-land])") ?? line;
  const rowStyle = getComputedStyle(row);
  const pitch = parseFloat(getComputedStyle(line.querySelector(".lt")!).lineHeight) + parseFloat(rowStyle.paddingTop) + parseFloat(rowStyle.paddingBottom);
  const keyBox = line.getBoundingClientRect();
  const number = line.querySelector(".ln")!.getBoundingClientRect();
  const body = line.querySelector(".lt")!.getBoundingClientRect();
  const keyIndex = lines.findIndex((text) => Number(text.split(" ", 1)[0]) === keyLine);
  const above = keyIndex * pitch, below = (lines.length - keyIndex - 1) * pitch;
  const height = above + (keyBox.height) + below;
  const top = keyBox.top - above;
  const scale = Math.min(sharpness, (maxTexture - 2) / height, (maxTexture - 2) / card.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(card.width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d")!;
  context.scale(scale, scale);
  const style = getComputedStyle(line.querySelector(".lt")!);
  const paper = getComputedStyle(record).backgroundColor;
  context.fillStyle = paper;
  context.fillRect(0, 0, card.width, height);
  const ruleX = (number.right + body.left) / 2 - card.left;
  context.fillStyle = getComputedStyle(record).getPropertyValue("--rule-color") || "#b9c3d6";
  context.fillRect(ruleX - 2.5, 0, 1, height);
  context.fillRect(ruleX + 1.5, 0, 1, height);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.textBaseline = "middle";
  context.save();
  context.beginPath();
  context.rect(0, 0, card.width - 14, height);
  context.clip();
  lines.forEach((text, index) => {
    if (index === keyIndex) return;
    const y = index < keyIndex ? index * pitch + pitch / 2 : above + keyBox.height + (index - keyIndex - 1) * pitch + pitch / 2;
    const [label, ...rest] = text.split(" ");
    context.fillStyle = "#7d8597";
    context.fillText(label, number.left - card.left, y);
    context.fillStyle = "#172036";
    context.fillText(rest.join(" "), body.left - card.left, y);
  });
  context.restore();
  // Let the top of the sheet dissolve into the desk.
  const fade = context.createLinearGradient(0, 0, 0, Math.min(above, pitch * 14));
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  context.globalCompositeOperation = "destination-out";
  context.fillStyle = fade;
  context.fillRect(0, 0, card.width, Math.min(above, pitch * 14));
  return { canvas, rect: { left: card.left, top, right: card.right, bottom: top + height }, pitch };
}

// The long sheet is lit only around the line being read: a lamp's pool travelling down the page.
function readingMaterial(map: CanvasTexture) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { map: { value: map }, opacity: { value: 1 }, focus: { value: 0 }, radius: { value: 1 } },
    vertexShader: `
      varying vec2 vUv; varying float vY;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vY = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform float opacity, focus, radius;
      varying vec2 vUv; varying float vY;
      void main() {
        vec4 ink = texture2D(map, vUv);
        float pool = 1.0 - smoothstep(radius * .45, radius, abs(vY - focus));
        gl_FragColor = vec4(ink.rgb, ink.a * opacity * pool);
      }`,
  });
}

function hexColor(value: string): [number, number, number] {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.fillStyle = value;
  const hex = probe.fillStyle.startsWith("#") ? probe.fillStyle : "#000000";
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255) as [number, number, number];
}

export function createLanding(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  targets: LandingTargets,
  sheet: { lines: string[]; keyLine: number },
  clearAbove: number,
) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  const maxTexture = renderer.capabilities.maxTextureSize;
  const width = window.innerWidth, height = window.innerHeight;
  const tanHalf = Math.tan(fov * Math.PI / 360);
  const registered = height / 2 / tanHalf;
  const aspect = width / height;
  const camera = new PerspectiveCamera(fov, aspect, 1, registered * 6);
  const scene = new Scene();

  const answer = box(targets.answer), claim = box(targets.claim), record = box(targets.record), line = box(targets.line);
  const center = (rect: Box) => new Vector3((rect.left + rect.right) / 2, -(rect.top + rect.bottom) / 2, 0);
  const answerPivot = center(answer), recordPivot = center(record);
  const ink = getComputedStyle(document.documentElement);
  const pen = hexColor(ink.getPropertyValue("--pen-paper").trim() || "#d92d20");
  const highlighter = hexColor(ink.getPropertyValue("--highlighter").trim() || "#ffe45c");
  const penOnDesk = hexColor(ink.getPropertyValue("--pen-desk").trim() || "#ff5a47");

  const sharp = Math.min(3, ratio * 2);
  const skipLine = (element: Element) => element.matches('[data-land="line"]');
  const skipClaim = (element: Element) => element.matches('[data-land="claim"]');

  const recordGroup = new Group();
  recordGroup.position.copy(recordPivot);
  const recordShadow = shadow(record, recordPivot);
  const recordCard = plane(texture(rasterize(targets.record, ratio * 1.4, skipLine).canvas), record, recordPivot);
  const scroll = scrollSheet(sheet.lines, sheet.keyLine, targets.record, targets.line, sharp, Math.min(maxTexture, 8192));
  const scrollMaterial = readingMaterial(texture(scroll.canvas, true));
  const scrollPlane = plane(scrollMaterial.uniforms.map.value, scroll.rect, recordPivot, scrollMaterial);
  const mark = targets.line.querySelector("mark")?.getBoundingClientRect();
  const lineWidth = line.right - line.left, lineHeight = line.bottom - line.top;
  const lineBand: [number, number, number, number] = mark
    ? [(mark.left - line.left) / lineWidth, (mark.top - line.top) / lineHeight, (mark.right - line.left) / lineWidth, (mark.bottom - line.top) / lineHeight]
    : [0, 0, 1, 1];
  const lineMaterial = markMaterial(texture(rasterize(targets.line, sharp).canvas, true), 0, highlighter, lineBand);
  const lineChip = plane(lineMaterial.uniforms.map.value, line, recordPivot, lineMaterial);
  recordGroup.add(recordShadow, scrollPlane, recordCard, lineChip);

  const answerGroup = new Group();
  answerGroup.position.copy(answerPivot);
  const answerShadow = shadow(answer, answerPivot);
  const answerCard = plane(texture(rasterize(targets.answer, ratio * 1.4, skipClaim).canvas), answer, answerPivot);
  const claimHeight = claim.bottom - claim.top;
  const fontSize = parseFloat(getComputedStyle(targets.claim).fontSize);
  const claimMaterial = markMaterial(texture(rasterize(targets.claim, sharp).canvas, true), 1, pen, [0, 0, 1, 1], fontSize * .1 / claimHeight);
  const claimChip = plane(claimMaterial.uniforms.map.value, claim, answerPivot, claimMaterial);
  answerGroup.add(answerShadow, answerCard, claimChip);

  // The thread: a ribbon along the same curve the page draws, carried by both sheets in flight.
  const segments = 72;
  const ribbon = new BufferGeometry();
  const positions = new Float32Array((segments + 1) * 2 * 3);
  ribbon.setAttribute("position", new BufferAttribute(positions, 3));
  const index: number[] = [];
  for (let i = 0; i < segments; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  ribbon.setIndex(index);
  const threadMaterial = new MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false });
  threadMaterial.color.setRGB(...penOnDesk, SRGBColorSpace);
  const thread = new Mesh(ribbon, threadMaterial);
  thread.frustumCulled = false;
  scene.add(recordGroup, answerGroup, thread);
  [recordShadow, scrollPlane, recordCard, lineChip].forEach((mesh, order) => { mesh.renderOrder = 10 + order; });
  [answerShadow, answerCard, claimChip].forEach((mesh, order) => { mesh.renderOrder = 20 + order; });
  thread.renderOrder = 30;
  const curve = threadPath(answer, claim, record, line, document.documentElement.clientWidth);

  // Camera keys: in the document, on the line, back to see both sheets, then the page itself.
  const anchor = center(line);
  const both = { left: Math.min(answer.left, record.left), top: Math.min(answer.top, record.top), right: Math.max(answer.right, record.right), bottom: Math.max(answer.bottom, record.bottom) };
  const fit = (w: number, h: number) => Math.max(w / (2 * tanHalf * aspect), h / (2 * tanHalf));
  const near = Math.max(fit(lineWidth * 1.3, lineHeight * 6), registered * .22);
  const wide = Math.min(registered, fit((both.right - both.left) * 1.12, (both.bottom - both.top) * 1.25));
  // While reading, hold the line below the headline so the words above stay on the desk.
  const low = clamp(((clearAbove / height) + 1) / 2 + .04, .56, .76);
  // Pulled back, hold both sheets at the height where the page keeps them.
  const settled = clamp((both.top + both.bottom) / 2 / height, .5, .85);
  const keys = [
    { t: 0, focus: anchor.clone().add(new Vector3(0, scroll.pitch * 30, 0)), angle: 1.02, distance: near * .8, low },
    { t: 1150, focus: anchor.clone(), angle: .2, distance: near, low },
    { t: 1600, focus: anchor.clone().add(new Vector3(lineWidth * .03, 0, 0)), angle: .17, distance: near * 1.05, low },
    { t: 2450, focus: center(both), angle: .1, distance: wide, low: settled },
    { t: 2700, focus: center(both), angle: .08, distance: wide * 1.015, low: settled },
    { t: 3350, focus: new Vector3(width / 2, -height / 2, 0), angle: 0, distance: registered, low: .5 },
  ];
  const visible = (distance: number) => 2 * distance * tanHalf;
  // The pool may reach up only to just below the headline's first sentence.
  const poolFor = (distance: number) => Math.min(scroll.pitch * 6.5, (low - clearAbove / height - .03) * height * visible(distance) / height / 1.15);
  const reading = new Vector3();
  const easing = [(x: number) => easeOut(x), (x: number) => x, easeInOut, (x: number) => x, easeInOut];
  const target = new Vector3();

  function frameCamera(t: number): number {
    let k = keys.length - 1;
    for (let i = 0; i < keys.length - 1; i++) if (t < keys[i + 1].t) { k = i; break; }
    const from = keys[Math.min(k, keys.length - 1)], to = keys[Math.min(k + 1, keys.length - 1)];
    const x = from === to ? 1 : easing[k](span(t, from.t, to.t));
    reading.lerpVectors(from.focus, to.focus, x);
    const angle = from.angle + (to.angle - from.angle) * x;
    const distance = from.distance + (to.distance - from.distance) * x;
    const lowered = from.low + (to.low - from.low) * x;
    target.copy(reading).add(new Vector3(0, (lowered - .5) * visible(distance) * Math.cos(angle), 0));
    camera.position.set(target.x, target.y - Math.sin(angle) * distance, Math.cos(angle) * distance);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    return distance;
  }

  const local = new Vector3();
  function carried(group: Group, pivot: Vector3, [x, y]: Point) {
    local.set(x - pivot.x, -y - pivot.y, 0);
    return local.applyMatrix4(group.matrixWorld).clone();
  }

  function render(t: number) {
    const distance = frameCamera(t);

    // The answer sheet swings in over the desk and settles onto its place on the page.
    const arrive = settle(span(t, 1450, 2550));
    const away = 1 - arrive;
    answerGroup.position.set(answerPivot.x - width * .16 * away, answerPivot.y - height * .2 * away, registered * .3 * away + 10 * (1 - span(t, 2550, 3150)));
    answerGroup.rotation.set(.5 * away, .38 * away, -.08 * away);
    const answerIn = span(t, 1450, 1750);
    (answerCard.material as MeshBasicMaterial).opacity = answerIn;
    claimMaterial.uniforms.opacity.value = answerIn;
    (answerShadow.material as MeshBasicMaterial).opacity = answerIn * (.35 + .65 * span(t, 1700, 2600));
    claimMaterial.uniforms.progress.value = easeInOut(span(t, 2150, 2450));

    // The record: a long sheet that gives way to the card around the one line that matters.
    lineMaterial.uniforms.progress.value = easeOut(span(t, 950, 1400));
    lineMaterial.uniforms.opacity.value = span(t, 520, 900);
    scrollMaterial.uniforms.focus.value = reading.y;
    scrollMaterial.uniforms.radius.value = Math.max(1, poolFor(distance) * (1 - easeInOut(span(t, 2300, 2950))));
    scrollMaterial.uniforms.opacity.value = 1 - span(t, 2700, 3000);
    (recordCard.material as MeshBasicMaterial).opacity = easeInOut(span(t, 2350, 2700));
    (recordShadow.material as MeshBasicMaterial).opacity = span(t, 2350, 2900);
    recordGroup.position.z = 0;

    scene.updateMatrixWorld();
    const drawn = easeInOut(span(t, 2350, 2950));
    const lift = Math.sin(Math.PI * (1 - span(t, 2400, 3300))) * 40 * (1 - span(t, 2950, 3300));
    const start = [carried(answerGroup, answerPivot, curve[0]), carried(answerGroup, answerPivot, curve[1])];
    const end = [carried(recordGroup, recordPivot, curve[2]), carried(recordGroup, recordPivot, curve[3])];
    const points = [start[0], start[1], end[0], end[1]];
    const flat = points.map(({ x, y }) => [x, y] as Point);
    const widthPx = 2.1;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments * drawn;
      const [x, y] = bezier(flat, u);
      const [nx, ny] = bezier(flat, Math.min(1, u + .002));
      const [px, py] = bezier(flat, Math.max(0, u - .002));
      let dx = nx - px, dy = ny - py;
      const length = Math.hypot(dx, dy) || 1;
      dx /= length; dy /= length;
      const z = points[0].z * (1 - u) ** 3 + points[3].z * u ** 3 + Math.sin(Math.PI * u) * lift;
      positions.set([x - dy * widthPx / 2, y + dx * widthPx / 2, z, x + dy * widthPx / 2, y - dx * widthPx / 2, z], i * 6);
    }
    ribbon.attributes.position.needsUpdate = true;
    thread.visible = drawn > 0;
    renderer.render(scene, camera);
  }

  return {
    render,
    dispose() {
      scene.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          const material = object.material as MeshBasicMaterial | ShaderMaterial;
          (material as MeshBasicMaterial).map?.dispose();
          (material as ShaderMaterial).uniforms?.map?.value?.dispose();
          material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
