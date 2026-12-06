const motion = matchMedia('(prefers-reduced-motion: reduce)');
const rail = document.querySelector('.title-rail');
const title = rail.querySelector('h1');

// Render lit cloth behind a mask of the title lettering.
async function createFlag() {
  const THREE = await import('/three.module.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  canvas.className = 'title-flag';
  canvas.setAttribute('aria-hidden', 'true');

  const mask = document.createElement('canvas');
  const ink = mask.getContext('2d');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 2;

  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, aspect: { value: 1 } },
    vertexShader: `
      uniform float time;
      varying vec2 cloth;
      void main() {
        cloth = uv;
        vec3 point = position;
        float phase = 23.0 * uv.y + 3.0 * uv.x - 1.5 * time;
        point.z += 0.035 * sin(phase);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float aspect;
      varying vec2 cloth;

      void main() {
        float phase = 23.0 * cloth.y + 3.0 * cloth.x - 1.5 * time;
        float fold = cos(phase);
        vec3 normal = normalize(vec3(-0.09 * fold / aspect, -0.70 * fold, 1.0));
        vec3 light = normalize(vec3(-0.24, 0.65, 0.76));
        float illumination = 0.66 + 0.38 * max(dot(normal, light), 0.0);

        vec2 point = (cloth - 0.5) * vec2(aspect, 1.0);
        point.x += 0.038 * sin(time * 0.45) + 0.006 * sin(phase);
        float edge = smoothstep(0.248, 0.252, length(point));
        vec3 pigment = mix(vec3(0.88, 0.21, 0.31), vec3(0.95, 0.95, 0.97), edge);
        gl_FragColor = vec4(pigment * illumination, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 8, 48), material));

  // Draw a sharp text mask at the current rail size.
  function sizeFlag() {
    const { width, height } = title.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height);
    material.uniforms.aspect.value = width / height;

    mask.width = canvas.width;
    mask.height = canvas.height;
    const style = getComputedStyle(title);
    ink.translate(mask.width / 2, mask.height / 2);
    ink.rotate(-Math.PI / 2);
    ink.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    ink.letterSpacing = `${parseFloat(style.letterSpacing) * scale}px`;
    ink.textAlign = 'center';
    ink.textBaseline = 'alphabetic';

    const label = title.textContent;
    const metrics = ink.measureText(label);
    const baseline = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    ink.fillText(label, 0, baseline, mask.height);
    canvas.style.maskImage = `url(${mask.toDataURL()})`;
    renderer.render(scene, camera);
  }

  // Run frames only while motion is enabled.
  function updateMotion() {
    renderer.setAnimationLoop(motion.matches ? null : timestamp => {
      material.uniforms.time.value = timestamp / 1000;
      renderer.render(scene, camera);
    });
  }

  sizeFlag();
  rail.append(canvas);
  rail.classList.add('has-flag');
  const resizeObserver = new ResizeObserver(sizeFlag);
  resizeObserver.observe(title);
  motion.addEventListener('change', updateMotion);
  // Restore the static title if the GPU context is lost.
  canvas.addEventListener('webglcontextlost', () => {
    renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    motion.removeEventListener('change', updateMotion);
    rail.classList.remove('has-flag');
    canvas.remove();
  }, { once: true });
  updateMotion();
}

// Load Three.js only when motion and text masking are available.
function startFlag() {
  if (!CSS.supports('mask-image', 'url(data:,)')) return;
  createFlag().catch(error => console.warn('Using the static flag title:', error.message));
}

if (motion.matches) {
  motion.addEventListener('change', startFlag, { once: true });
} else {
  startFlag();
}
