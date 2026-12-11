import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Points, Scene, ShaderMaterial, SRGBColorSpace, WebGLRenderer,
} from "three";

const width = 1440;
const height = 480;

// Use one print for both the crisp lettering and the individual grains of ink.
function makePrint(word: string, color: string) {
  const stamp = document.createElement("canvas");
  stamp.width = width;
  stamp.height = height;
  const context = stamp.getContext("2d", { willReadFrequently: true })!;
  context.font = '560 304px "Source Serif 4 Variable", Georgia, serif';
  context.letterSpacing = "-15px";
  context.fillStyle = color;
  context.textAlign = "center";
  const bounds = context.measureText(word);
  context.fillText(word, width / 2, (height + bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2);
  const pixels = context.getImageData(0, 0, width, height).data;
  const samples = [];
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      if (pixels[(y * width + x) * 4 + 3] > 128) samples.push([x - width / 2, height / 2 - y]);
    }
  }
  if (!samples.length) throw new Error("No lettering to animate");
  const map = new CanvasTexture(stamp);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  return { samples, mesh };
}

function inkCloud(start: number[][], end: number[][]) {
  const count = Math.max(start.length, end.length);
  const geometry = new BufferGeometry();
  const from = [];
  const to = [];
  const scatter = [];
  for (let i = 0; i < count; i++) {
    from.push(...start[i % start.length], 0);
    to.push(...end[i % end.length]);
    scatter.push(Math.random() - .5, Math.random() - .5, Math.random() - .5);
  }
  geometry.setAttribute("position", new Float32BufferAttribute(from, 3));
  geometry.setAttribute("target", new Float32BufferAttribute(to, 2));
  geometry.setAttribute("scatter", new Float32BufferAttribute(scatter, 3));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { progress: { value: 0 }, opacity: { value: 0 }, pixelScale: { value: 1 } },
    vertexShader: `
      attribute vec2 target;
      attribute vec3 scatter;
      uniform float progress;
      uniform float pixelScale;
      varying float pigment;
      void main() {
        float delay = (position.x / 1440.0 + 0.5) * 0.23 + scatter.y * 0.08;
        float t = smoothstep(delay, delay + 0.76, progress);
        float burst = sin(t * 3.141593);
        vec3 p = mix(position, vec3(target, 0.0), t);
        float spiral = position.x * 0.005 + 4.0 * t + scatter.x;
        p += burst * (vec3(140.0 * sin(spiral), 235.0 * cos(spiral), 390.0 * sin(spiral))
          + scatter * vec3(640.0, 290.0, 720.0));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = max(1.15, pixelScale * (4.2 + scatter.x * 3.0) * 1400.0 / -view.z);
        pigment = smoothstep(0.2, 0.84, t + burst * scatter.z);
      }
    `,
    fragmentShader: `
      uniform float opacity;
      varying float pigment;
      void main() {
        float radius = length(gl_PointCoord - 0.5);
        vec3 ink = mix(vec3(0.11, 0.12, 0.12), vec3(0.85, 0.19, 0.08), pigment);
        gl_FragColor = vec4(ink, opacity * (1.0 - smoothstep(0.32, 0.5, radius)));
      }
    `,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function createReveal(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, claim: string, source: string) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 1, 3000);
  camera.position.z = 1400;
  const before = makePrint(claim, "#1d2020");
  const after = makePrint(source, "#d73b22");
  const ink = inkCloud(before.samples, after.samples);
  scene.add(before.mesh, after.mesh, ink);

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    const scale = Math.min(clientWidth * .95 / width, clientHeight / 1100, .66);
    camera.aspect = clientWidth / clientHeight;
    camera.fov = 360 / Math.PI * Math.atan(clientHeight / (2 * scale * camera.position.z));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(clientWidth, clientHeight, false);
    ink.material.uniforms.pixelScale.value = scale * renderer.getPixelRatio();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {
    render(elapsed: number) {
      const progress = Math.max(0, Math.min(1, (elapsed - 1280) / 1480));
      const particles = Math.min(1, progress * 9, (1 - progress) * 9);
      before.mesh.material.opacity = progress < .5 ? 1 - particles : 0;
      after.mesh.material.opacity = progress > .5 ? 1 - particles : 0;
      ink.visible = particles > 0;
      ink.material.uniforms.progress.value = progress;
      ink.material.uniforms.opacity.value = particles;
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      for (const { mesh } of [before, after]) {
        mesh.material.map?.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
      }
      ink.geometry.dispose();
      ink.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
