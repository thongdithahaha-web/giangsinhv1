import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  TREE_CONFIG,
  generateGiftBoxes,
  generateOrnaments,
  generatePhotoFrames,
  generateSnowData,
  generateTreeParticles,
  stepSnowPositions,
  type GiftBoxSpec,
} from './treeMath';
import {
  createDefaultMemories,
  createGiftWrapTexture,
  createGoldCardBackTexture,
  createGroundDiscTexture,
  createMidnightAuraTexture,
  type MemoryItem,
} from './proceduralTextures';

export interface GiftSelectionEvent {
  giftId: string;
  letterIndex: number;
  openedCount: number;
  totalGifts: number;
  screenX: number;
  screenY: number;
}

export interface SceneCallbacks {
  onMemoriesReady: (memories: MemoryItem[]) => void;
  onSelectPhoto: (photoIndex: number) => void;
  onSelectGift: (event: GiftSelectionEvent) => void;
  onWebGLContextLost?: () => void;
}

interface PhotoCardEntry {
  index: number;
  group: THREE.Group;
  frontMaterial: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  baseY: number;
  baseScale: number;
  phase: number;
}

interface GiftEntry {
  spec: GiftBoxSpec;
  group: THREE.Group;
  lidGroup: THREE.Group;
  innerGlowMesh: THREE.Mesh;
  innerGlowMat: THREE.MeshStandardMaterial;
  sparkleMesh: THREE.Mesh;
  bodyH: number;
  hitMesh: THREE.Mesh;
  opened: boolean;
  openProgress: number;
  bounceVel: number;
  bounceY: number;
}

// Reusable scratch objects outside render loop to guarantee zero per-frame GC
const _dummy = new THREE.Object3D();
const _pointer = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetControlsPos = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const DEFAULT_CAM_POS = new THREE.Vector3(0, 7.2, 23.6);
const DEFAULT_TARGET = new THREE.Vector3(0, 5.1, 0);

function getResponsiveCameraPosition(width: number, height: number, out: THREE.Vector3): THREE.Vector3 {
  const aspect = Math.max(0.4, width / Math.max(1, height));
  // Pull back smoothly on narrow portrait viewports so star, tree, and all gift boxes frame cleanly
  const distanceScale = aspect < 1 ? Math.min(1.68, 1.04 / Math.pow(aspect, 0.56)) : 1;
  out.set(
    DEFAULT_CAM_POS.x,
    DEFAULT_CAM_POS.y * (aspect < 1 ? 1.05 : 1),
    DEFAULT_CAM_POS.z * distanceScale,
  );
  return out;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFivePointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = 0.72;
  const innerR = 0.31;
  const points = 5;

  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export class ChristmasTreeScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private treeGroup: THREE.Group;
  private starGroup: THREE.Group;
  private particleMaterial: THREE.ShaderMaterial;
  private snowGeometry: THREE.BufferGeometry;
  private snowMaterial: THREE.ShaderMaterial;
  private snowSpeeds: Float32Array;
  private snowDrifts: Float32Array;

  private photoCards: PhotoCardEntry[] = [];
  private giftEntries: GiftEntry[] = [];
  private raycastTargets: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();

  // Fairy-tale rising golden beam + spiraling stardust fountain on gift open
  private magicBeamGroup: THREE.Group;
  private magicBeamMat: THREE.ShaderMaterial;
  private magicDustGeo: THREE.BufferGeometry;
  private magicDustMat: THREE.ShaderMaterial;
  private magicDustSeeds: Float32Array;
  private magicBeamAge = -1;
  private readonly magicBeamDuration = 1.95;
  private magicBeamGift: GiftEntry | null = null;

  private autoRotate = true;
  private scattered = false;
  private scatterMix = 0;
  private hoveredPhotoIndex: number | null = null;
  private cameraResetting = false;
  private starApexRevealed = true;
  private starIgniteAge = -1;
  private treeLitProgress = 1;
  private treeLitAnimating = false;
  private envTexture: THREE.Texture | null = null;
  private sceneLights: Array<{ light: THREE.Light; baseIntensity: number }> = [];
  private emissiveMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number }> = [];
  private auraMat: THREE.SpriteMaterial | null = null;
  private groundMat: THREE.MeshBasicMaterial | null = null;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private lastHoverCheck = 0;

  private pointerDownX = 0;
  private pointerDownY = 0;
  private isPointerDown = false;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02040a);
    this.scene.fog = new THREE.FogExp2(0x02040a, 0.0155);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 150);
    getResponsiveCameraPosition(width, height, this.camera.position);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'christmas-tree-canvas');
    container.appendChild(this.renderer.domElement);

    // Studio PBR environment reflections so metallic baubles, star, and golden frames shimmer
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    this.envTexture = envRT.texture;
    this.scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    this.disposables.push(envRT);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(DEFAULT_TARGET);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 9.5;
    this.controls.maxDistance = 32;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.addEventListener('start', this.handleControlStart);
    this.controls.update();

    this.setupLighting();
    this.setupAtmosphereBackdrop();

    this.treeGroup = new THREE.Group();
    this.scene.add(this.treeGroup);

    this.particleMaterial = this.buildParticleTree();
    this.starGroup = this.buildGoldenStarTopper();
    this.buildOrnaments();
    this.buildPhotoFrames();
    this.buildGiftBoxes();

    const fairyMagic = this.buildFairyLightBeam();
    this.magicBeamGroup = fairyMagic.group;
    this.magicBeamMat = fairyMagic.beamMat;
    this.magicDustGeo = fairyMagic.dustGeo;
    this.magicDustMat = fairyMagic.dustMat;
    this.magicDustSeeds = fairyMagic.dustSeeds;

    const snowBuilt = this.buildSnowfall();
    this.snowGeometry = snowBuilt.geometry;
    this.snowMaterial = snowBuilt.material;
    this.snowSpeeds = snowBuilt.speeds;
    this.snowDrifts = snowBuilt.drifts;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private setupLighting() {
    // Warm directional key light with crisp contrast
    const keyLight = new THREE.DirectionalLight(0xffeed0, 1.75);
    keyLight.position.set(8, 18, 12);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 36;
      const d = 10;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d + 5;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Deep midnight sky & dark evergreen ground hemisphere fill
    const hemiLight = new THREE.HemisphereLight(0x5280d6, 0x06120c, 0.56);
    this.scene.add(hemiLight);

    // Subtle cool rim light separating tree & gifts from deep midnight sky
    const rimLight = new THREE.DirectionalLight(0x4b7ef0, 0.72);
    rimLight.position.set(-10, 10, -12);
    this.scene.add(rimLight);

    // Warm golden starlight & inner festive glow
    const starLight = new THREE.PointLight(0xffd60a, 1.8, 16, 1.6);
    starLight.position.set(0, TREE_CONFIG.starY, 0.4);
    this.scene.add(starLight);

    const baseFillLight = new THREE.PointLight(0xffb563, 0.85, 16, 1.7);
    baseFillLight.position.set(0, 2.2, 5.8);
    this.scene.add(baseFillLight);

    this.sceneLights.push(
      { light: keyLight, baseIntensity: 1.75 },
      { light: hemiLight, baseIntensity: 0.56 },
      { light: rimLight, baseIntensity: 0.72 },
      { light: starLight, baseIntensity: 1.8 },
      { light: baseFillLight, baseIntensity: 0.85 },
    );
  }

  private setupAtmosphereBackdrop() {
    // Soft deep midnight-blue radial glow behind the tree matching the reference atmosphere
    const auraTex = createMidnightAuraTexture();
    const auraMat = new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    });
    this.auraMat = auraMat;
    const auraSprite = new THREE.Sprite(auraMat);
    auraSprite.position.set(0, 6.2, -7.5);
    auraSprite.scale.set(24, 24, 1);
    this.scene.add(auraSprite);
    this.disposables.push(auraTex, auraMat);

    // Grounded radial contact disc beneath the tree and gift boxes
    const groundTex = createGroundDiscTexture();
    const groundGeo = new THREE.CircleGeometry(7.2, 48);
    const groundMat = new THREE.MeshBasicMaterial({
      map: groundTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.groundMat = groundMat;
    const groundDisc = new THREE.Mesh(groundGeo, groundMat);
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = -0.02;
    this.scene.add(groundDisc);
    this.disposables.push(groundTex, groundGeo, groundMat);
  }

  private buildParticleTree(): THREE.ShaderMaterial {
    const data = generateTreeParticles(10500);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.treePositions, 3));
    geo.setAttribute('aScatter', new THREE.BufferAttribute(data.scatterPositions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(data.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(data.phases, 1));

    const pixelRatio = this.renderer.getPixelRatio();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uLitProgress: { value: 1 },
      },
      vertexShader: `
        attribute vec3 aScatter;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uScatter;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vTwinkle;
        varying float vNormY;

        void main() {
          vec3 mixedPos = mix(position, aScatter, uScatter);

          // Gentle breathing swirl when scattered or shimmering on branches
          float swirlAngle = uScatter * (0.45 * sin(uTime * 0.7 + aPhase));
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          mixedPos.xz = mat2(cs, -sn, sn, cs) * mixedPos.xz;
          mixedPos.y += sin(uTime * 1.4 + aPhase) * (0.025 + 0.14 * uScatter);

          vec4 mvPosition = modelViewMatrix * vec4(mixedPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float twinkle = 0.74 + 0.26 * sin(uTime * 2.8 + aPhase * 3.0);
          vTwinkle = twinkle;
          vNormY = clamp(position.y / 11.4, 0.0, 1.0);
          vColor = aColor * (0.88 + 0.32 * twinkle);

          float dist = max(1.0, -mvPosition.z);
          gl_PointSize = clamp((aSize * 54.0 * uPixelRatio) / dist, 1.5, 10.5);
        }
      `,
      fragmentShader: `
        uniform float uLitProgress;
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vNormY;

        void main() {
          if (uLitProgress <= 0.001) discard;
          vec2 p = gl_PointCoord - vec2(0.5);
          float d = length(p);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.08, d);

          // Top-to-bottom golden illumination cascade when the apex star ignites
          float waveFront = 1.08 - uLitProgress * 1.32;
          float litMask = smoothstep(waveFront - 0.14, waveFront + 0.18, vNormY);
          float crest = exp(-pow((vNormY - waveFront) * 8.5, 2.0)) * (1.0 - smoothstep(0.84, 1.0, uLitProgress));

          vec3 glowColor = vColor + vec3(0.18, 0.26, 0.14) * pow(core, 2.5) * vTwinkle;
          glowColor += vec3(1.15, 0.88, 0.25) * crest * 1.35;
          float alpha = core * 0.96 * litMask;
          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(glowColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.treeGroup.add(points);
    this.disposables.push(geo, mat);
    return mat;
  }

  private buildGoldenStarTopper(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, TREE_CONFIG.starY, 0);

    // 1. Primary 3D extruded beveled star (rich saturated holiday yellow-gold)
    const starGeo = createFivePointStarGeometry();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffd60a,
      emissive: 0xffa600,
      emissiveIntensity: 0.48,
      metalness: 0.62,
      roughness: 0.24,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    group.add(starMesh);

    // 2. Compact brass spire mount connecting star to tree apex
    const mountGeo = new THREE.CylinderGeometry(0.05, 0.12, 0.28, 12);
    const mountMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      metalness: 0.85,
      roughness: 0.34,
    });
    const mountMesh = new THREE.Mesh(mountGeo, mountMat);
    mountMesh.position.y = -0.48;
    group.add(mountMesh);

    // 3. Soft radial golden glow aura around the star
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gctx = glowCanvas.getContext('2d');
    if (gctx) {
      const grad = gctx.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255, 224, 51, 0.62)');
      grad.addColorStop(0.45, 'rgba(250, 180, 15, 0.24)');
      grad.addColorStop(1, 'rgba(250, 180, 15, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 128, 128);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(2.15, 2.15, 1);
    group.add(glowSprite);

    this.treeGroup.add(group);
    this.disposables.push(starGeo, starMat, mountGeo, mountMat, glowTex, glowMat);
    return group;
  }

  private buildOrnaments() {
    const specs = generateOrnaments(58);
    const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.58,
      emissive: 0x382406,
      emissiveIntensity: 0.35,
    });
    this.emissiveMaterials.push({ mat: sphereMat, baseIntensity: 0.35 });

    const capGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.28, 10);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.88,
      roughness: 0.25,
    });

    const spheres = new THREE.InstancedMesh(sphereGeo, sphereMat, specs.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, specs.length);
    const color = new THREE.Color();

    specs.forEach((orb, idx) => {
      _dummy.position.set(orb.position.x, orb.position.y, orb.position.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(orb.radius);
      _dummy.updateMatrix();
      spheres.setMatrixAt(idx, _dummy.matrix);
      spheres.setColorAt(idx, color.setHex(orb.colorHex));

      _dummy.position.set(orb.position.x, orb.position.y + orb.radius * 0.96, orb.position.z);
      _dummy.scale.setScalar(orb.radius);
      _dummy.updateMatrix();
      caps.setMatrixAt(idx, _dummy.matrix);
    });

    spheres.instanceMatrix.needsUpdate = true;
    if (spheres.instanceColor) spheres.instanceColor.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    spheres.computeBoundingSphere();
    caps.computeBoundingSphere();

    this.treeGroup.add(spheres, caps);
    this.disposables.push(sphereGeo, sphereMat, capGeo, capMat);
  }

  private buildPhotoFrames() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { items, textures } = createDefaultMemories(maxAniso);
    const goldBackTex = createGoldCardBackTexture(maxAniso);

    const frameSpecs = generatePhotoFrames(items.length);
    const backMat = new THREE.MeshStandardMaterial({
      map: goldBackTex,
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.24,
      emissive: 0x6b4d00,
      emissiveIntensity: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.85,
      roughness: 0.22,
      emissive: 0x713f12,
      emissiveIntensity: 0.25,
    });
    this.emissiveMaterials.push(
      { mat: backMat, baseIntensity: 0.32 },
      { mat: trimMat, baseIntensity: 0.25 },
    );

    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const frameBodyGeo = new THREE.BoxGeometry(1.06, 1.06, 0.045);
    const clipGeo = new THREE.TorusGeometry(0.08, 0.022, 8, 16);

    frameSpecs.forEach((spec, idx) => {
      const cardGroup = new THREE.Group();
      cardGroup.position.set(spec.position.x, spec.position.y, spec.position.z);
      cardGroup.rotation.set(spec.tiltX, spec.rotationY, spec.tiltZ);
      cardGroup.scale.setScalar(spec.size);

      // 1. Solid thin metallic golden frame housing
      const bodyMesh = new THREE.Mesh(frameBodyGeo, trimMat);
      cardGroup.add(bodyMesh);

      // 2. Front photograph plane (vivid & illuminated)
      const frontMat = new THREE.MeshStandardMaterial({
        map: textures[idx],
        color: 0xffffff,
        emissiveMap: textures[idx],
        emissive: 0xffffff,
        emissiveIntensity: 0.34,
        roughness: 0.36,
        metalness: 0.05,
      });
      this.emissiveMaterials.push({ mat: frontMat, baseIntensity: 0.34 });
      const frontPlane = new THREE.Mesh(planeGeo, frontMat);
      frontPlane.position.z = 0.026;
      cardGroup.add(frontPlane);

      // 3. Back brushed gold plate (shows golden gleaming rectangles from behind/side like reference)
      const backPlane = new THREE.Mesh(planeGeo, backMat);
      backPlane.rotation.y = Math.PI;
      backPlane.position.z = -0.026;
      cardGroup.add(backPlane);

      // 4. Tiny gold hanging eyelet ring at top center
      const clipMesh = new THREE.Mesh(clipGeo, trimMat);
      clipMesh.position.set(0, 0.56, 0);
      cardGroup.add(clipMesh);

      // Dedicated raycast metadata on the frame body so clicking either front or back opens the photo
      bodyMesh.userData = { kind: 'photo', photoIndex: idx };
      frontPlane.userData = { kind: 'photo', photoIndex: idx };
      backPlane.userData = { kind: 'photo', photoIndex: idx };
      this.raycastTargets.push(bodyMesh, frontPlane, backPlane);

      this.photoCards.push({
        index: idx,
        group: cardGroup,
        frontMaterial: frontMat,
        hitMesh: bodyMesh,
        baseY: spec.position.y,
        baseScale: spec.size,
        phase: idx * 0.9,
      });

      this.treeGroup.add(cardGroup);
      this.disposables.push(textures[idx], frontMat);
    });

    this.disposables.push(goldBackTex, backMat, trimMat, planeGeo, frameBodyGeo, clipGeo);
    this.callbacks.onMemoriesReady(items);
  }

  private buildGiftBoxes() {
    const specs = generateGiftBoxes(42);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const bowLoopGeo = new THREE.TorusGeometry(0.14, 0.038, 8, 16);
    const bowKnotGeo = new THREE.SphereGeometry(0.06, 10, 8);
    const cavityPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const sparkleGeo = new THREE.OctahedronGeometry(0.12, 0);

    const cavityRimMat = new THREE.MeshStandardMaterial({
      color: 0x1a0c04,
      roughness: 0.92,
      metalness: 0.05,
    });
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.4,
    });
    this.disposables.push(cavityRimMat, sparkleMat);

    // Cache procedural wrap textures by (color + pattern) to keep memory minimal
    const wrapCache = new Map<string, THREE.CanvasTexture>();
    const ribbonMatCache = new Map<string, THREE.MeshStandardMaterial>();

    specs.forEach((spec) => {
      const wrapKey = `${spec.boxColor}-${spec.pattern}`;
      let wrapTex = wrapCache.get(wrapKey);
      if (!wrapTex) {
        wrapTex = createGiftWrapTexture(spec.boxColor, spec.ribbonColor, spec.pattern, maxAniso);
        wrapCache.set(wrapKey, wrapTex);
        this.disposables.push(wrapTex);
      }

      let ribbonMat = ribbonMatCache.get(spec.ribbonColor);
      if (!ribbonMat) {
        ribbonMat = new THREE.MeshStandardMaterial({
          color: spec.ribbonColor,
          roughness: 0.28,
          metalness: 0.34,
        });
        ribbonMatCache.set(spec.ribbonColor, ribbonMat);
        this.disposables.push(ribbonMat);
      }

      const boxMat = new THREE.MeshStandardMaterial({
        map: wrapTex,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.06,
      });
      this.disposables.push(boxMat);

      // Composite gift box pivoted cleanly at bottom-center (y = 0)
      const group = new THREE.Group();
      group.position.set(spec.position.x, 0, spec.position.z);
      group.rotation.y = spec.rotationY;

      const bodyH = spec.height * 0.82;
      const lidH = spec.height * 0.22;
      const ribbonW = Math.min(spec.width, spec.depth) * 0.16;

      // 1. Main gift body
      const bodyMesh = new THREE.Mesh(unitBoxGeo, boxMat);
      bodyMesh.scale.set(spec.width, bodyH, spec.depth);
      bodyMesh.position.y = bodyH / 2;
      bodyMesh.castShadow = !this.isSoftwareGl;
      bodyMesh.receiveShadow = !this.isSoftwareGl;
      group.add(bodyMesh);

      // 1b. Lower vertical satin ribbon bands wrapping the gift body
      const bodyBandA = new THREE.Mesh(unitBoxGeo, ribbonMat);
      bodyBandA.scale.set(ribbonW, bodyH + 0.008, spec.depth * 1.03);
      bodyBandA.position.y = bodyH / 2;
      group.add(bodyBandA);

      const bodyBandB = new THREE.Mesh(unitBoxGeo, ribbonMat);
      bodyBandB.scale.set(spec.width * 1.03, bodyH + 0.008, ribbonW);
      bodyBandB.position.y = bodyH / 2;
      group.add(bodyBandB);

      // 1c. Recessed interior cavity + golden magic glow revealed when the lid swings open
      const cavityPlane = new THREE.Mesh(cavityPlaneGeo, cavityRimMat);
      cavityPlane.rotation.x = -Math.PI / 2;
      cavityPlane.scale.set(spec.width * 0.88, spec.depth * 0.88, 1);
      cavityPlane.position.y = bodyH + 0.004;
      group.add(cavityPlane);

      const innerGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0,
        roughness: 0.2,
        metalness: 0.15,
        transparent: true,
        opacity: 0,
      });
      this.disposables.push(innerGlowMat);

      const innerGlowMesh = new THREE.Mesh(unitBoxGeo, innerGlowMat);
      innerGlowMesh.scale.set(spec.width * 0.72, bodyH * 0.24, spec.depth * 0.72);
      innerGlowMesh.position.y = bodyH * 0.92;
      innerGlowMesh.visible = false;
      group.add(innerGlowMesh);

      const sparkleMesh = new THREE.Mesh(sparkleGeo, sparkleMat);
      sparkleMesh.scale.setScalar(Math.min(spec.width, spec.depth) * 0.75);
      sparkleMesh.position.y = bodyH + 0.18;
      sparkleMesh.visible = false;
      group.add(sparkleMesh);

      // 2. Hinged Lid Group pivoted on back edge (-Z) so opening tilts the lid + bow backwards
      const hingeZ = -spec.depth * 0.525;
      const lidGroup = new THREE.Group();
      lidGroup.position.set(0, bodyH, hingeZ);
      group.add(lidGroup);

      const lidCenterZ = -hingeZ;
      const lidMesh = new THREE.Mesh(unitBoxGeo, boxMat);
      lidMesh.scale.set(spec.width * 1.05, lidH, spec.depth * 1.05);
      lidMesh.position.set(0, lidH * 0.42, lidCenterZ);
      lidMesh.castShadow = !this.isSoftwareGl;
      lidGroup.add(lidMesh);

      // 3. Top crossed satin ribbon bands attached to the hinged lid
      const lidBandA = new THREE.Mesh(unitBoxGeo, ribbonMat);
      lidBandA.scale.set(ribbonW, lidH + 0.025, spec.depth * 1.07);
      lidBandA.position.set(0, lidH * 0.44, lidCenterZ);
      lidGroup.add(lidBandA);

      const lidBandB = new THREE.Mesh(unitBoxGeo, ribbonMat);
      lidBandB.scale.set(spec.width * 1.07, lidH + 0.025, ribbonW);
      lidBandB.position.set(0, lidH * 0.44, lidCenterZ);
      lidGroup.add(lidBandB);

      // 4. Sculpted ribbon bow ring loops mounted on the hinged lid
      const bowY = lidH + 0.05;
      const bowScale = Math.min(spec.width, spec.depth) * 0.85;
      const loop1 = new THREE.Mesh(bowLoopGeo, ribbonMat);
      loop1.scale.setScalar(bowScale);
      loop1.position.set(-0.06 * bowScale, bowY, lidCenterZ);
      loop1.rotation.set(Math.PI / 2 - 0.35, 0, 0.2);
      lidGroup.add(loop1);

      const loop2 = new THREE.Mesh(bowLoopGeo, ribbonMat);
      loop2.scale.setScalar(bowScale);
      loop2.position.set(0.06 * bowScale, bowY, lidCenterZ);
      loop2.rotation.set(Math.PI / 2 + 0.35, 0, -0.2);
      lidGroup.add(loop2);

      const knot = new THREE.Mesh(bowKnotGeo, ribbonMat);
      knot.scale.setScalar(bowScale);
      knot.position.set(0, bowY - 0.02, lidCenterZ);
      lidGroup.add(knot);

      bodyMesh.userData = { kind: 'gift', giftId: spec.id };
      bodyBandA.userData = { kind: 'gift', giftId: spec.id };
      bodyBandB.userData = { kind: 'gift', giftId: spec.id };
      lidMesh.userData = { kind: 'gift', giftId: spec.id };
      lidBandA.userData = { kind: 'gift', giftId: spec.id };
      lidBandB.userData = { kind: 'gift', giftId: spec.id };
      this.raycastTargets.push(bodyMesh, bodyBandA, bodyBandB, lidMesh, lidBandA, lidBandB);

      this.giftEntries.push({
        spec,
        group,
        lidGroup,
        innerGlowMesh,
        innerGlowMat,
        sparkleMesh,
        bodyH,
        hitMesh: bodyMesh,
        opened: false,
        openProgress: 0,
        bounceVel: 0,
        bounceY: 0,
      });

      this.treeGroup.add(group);
    });

    this.disposables.push(unitBoxGeo, bowLoopGeo, bowKnotGeo, cavityPlaneGeo, sparkleGeo);
  }

  private buildFairyLightBeam(): {
    group: THREE.Group;
    beamMat: THREE.ShaderMaterial;
    dustGeo: THREE.BufferGeometry;
    dustMat: THREE.ShaderMaterial;
    dustSeeds: Float32Array;
  } {
    const group = new THREE.Group();
    group.visible = false;

    // 1. Tapered upward golden light pillar erupting from the opened gift box
    const beamGeo = new THREE.CylinderGeometry(1.15, 0.24, 5.8, 24, 1, true);
    beamGeo.translate(0, 2.9, 0);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float vertFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
          float ribbon = 0.72 + 0.28 * sin(vUv.x * 18.8495 + uTime * 4.5 - vUv.y * 6.0);
          float shimmer = 0.8 + 0.2 * sin(vUv.y * 16.0 - uTime * 8.0);
          vec3 col = mix(vec3(1.0, 0.94, 0.65), vec3(1.0, 0.68, 0.18), vUv.y * 0.75);
          float alpha = vertFade * ribbon * shimmer * uIntensity * 0.62;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    group.add(beamMesh);

    // 2. Spiraling fairy-dust sparkles rising inside and around the light pillar
    const dustCount = 72;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSizes = new Float32Array(dustCount);
    const dustSeeds = new Float32Array(dustCount * 3); // [angleOffset, radialScale, speedScale]

    for (let i = 0; i < dustCount; i++) {
      const f = (i * 0.6180339887) % 1;
      dustSeeds[i * 3] = i * 2.39996;
      dustSeeds[i * 3 + 1] = 0.16 + f * 0.72;
      dustSeeds[i * 3 + 2] = 0.65 + ((i * 17) % 10) * 0.08;
      dustSizes[i] = 1.6 + ((i * 13) % 5) * 0.55;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));

    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        attribute float aSize;
        uniform float uPixelRatio;
        varying float vHeight;
        void main() {
          vHeight = clamp(position.y / 6.0, 0.0, 1.0);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = max(1.5, -mvPosition.z);
          gl_PointSize = clamp((aSize * 46.0 * uPixelRatio) / dist, 2.0, 12.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vHeight;
        void main() {
          vec2 p = gl_PointCoord - vec2(0.5);
          float d = length(p);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.05, d);
          vec3 col = mix(vec3(1.0, 0.98, 0.85), vec3(1.0, 0.78, 0.28), vHeight);
          gl_FragColor = vec4(col, core * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    group.add(dustPoints);

    this.treeGroup.add(group);
    this.disposables.push(beamGeo, beamMat, dustGeo, dustMat);
    return { group, beamMat, dustGeo, dustMat, dustSeeds };
  }

  private getGiftScreenPosition(gift: GiftEntry): { screenX: number; screenY: number } {
    this.treeGroup.updateMatrixWorld(true);
    _projVec.set(0, gift.bodyH + 0.15, 0);
    gift.group.localToWorld(_projVec);
    _projVec.project(this.camera);

    const rect = this.renderer.domElement.getBoundingClientRect();
    const screenX = rect.left + (_projVec.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-_projVec.y * 0.5 + 0.5) * rect.height;
    return {
      screenX: Math.max(rect.left + 40, Math.min(rect.right - 40, screenX)),
      screenY: Math.max(rect.top + 80, Math.min(rect.bottom - 60, screenY)),
    };
  }

  private triggerGiftOpen(gift: GiftEntry): GiftSelectionEvent {
    gift.opened = true;
    gift.bounceVel = 4.1;

    // Launch 3D fairy-tale vertical light pillar & spiraling stardust out of this exact gift box
    this.magicBeamGift = gift;
    this.magicBeamAge = 0;
    this.magicBeamGroup.visible = true;
    this.magicBeamGroup.position.set(gift.spec.position.x, gift.bodyH, gift.spec.position.z);

    const { screenX, screenY } = this.getGiftScreenPosition(gift);
    const openedCount = this.giftEntries.reduce((acc, g) => acc + (g.opened ? 1 : 0), 0);
    const evt: GiftSelectionEvent = {
      giftId: gift.spec.id,
      letterIndex: gift.spec.letter.id,
      openedCount,
      totalGifts: this.giftEntries.length,
      screenX,
      screenY,
    };
    this.callbacks.onSelectGift(evt);
    return evt;
  }

  private buildSnowfall(): {
    geometry: THREE.BufferGeometry;
    material: THREE.ShaderMaterial;
    speeds: Float32Array;
    drifts: Float32Array;
  } {
    const data = generateSnowData(1550);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(data.drifts, 1));

    const pixelRatio = this.renderer.getPixelRatio();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        uniform float uPixelRatio;
        uniform float uTime;
        varying float vAlpha;
        varying float vPhase;
        varying float vCrystal;
        varying float vDepthBlur;

        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = max(2.2, -mvPosition.z);
          float pointSz = clamp((aSize * 74.0 * uPixelRatio) / dist, 1.8, 17.5);
          gl_PointSize = pointSz;

          // Fade smoothly when very close to lens or far into night fog
          float nearFade = smoothstep(2.4, 7.0, dist);
          float farFade = clamp(1.12 - dist / 46.0, 0.14, 0.92);
          float shimmer = 0.84 + 0.16 * sin(uTime * 1.9 + aPhase * 4.5);
          vAlpha = nearFade * farFade * shimmer;
          vPhase = aPhase;
          // Show delicate 6-branch snow crystals on larger mid/foreground flakes
          vCrystal = smoothstep(5.5, 11.5, pointSz);
          // Soft camera lens bokeh blur on nearest foreground flakes
          vDepthBlur = 1.0 - smoothstep(4.0, 12.0, dist);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying float vAlpha;
        varying float vPhase;
        varying float vCrystal;
        varying float vDepthBlur;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float r = length(uv);
          if (r > 0.5) discard;

          // Gentle tumbling rotation per snowflake
          float rot = vPhase * 2.0 + uTime * (0.32 + 0.25 * sin(vPhase));
          float cs = cos(rot);
          float sn = sin(rot);
          vec2 p = mat2(cs, -sn, sn, cs) * uv;

          // Soft feathery radial snow puff core (zero hard pixel edges)
          float softFlake = exp(-r * r * mix(16.5, 9.5, vDepthBlur));
          float outerMist = smoothstep(0.5, 0.12, r) * 0.42;

          // Delicate 6-fold dendritic snowflake crystal pattern for visible flakes
          float angle = atan(p.y, p.x);
          float spoke = pow(abs(cos(angle * 3.0)), 6.0);
          float branch = pow(abs(cos(angle * 3.0 + r * 11.0)), 10.0) * smoothstep(0.46, 0.12, r);
          float crystalCore = smoothstep(0.22, 0.0, r);
          float crystalMask = (spoke * smoothstep(0.48, 0.08, r) * 0.72 + branch * 0.36 + crystalCore * 0.85);
          crystalMask *= smoothstep(0.5, 0.28, r);

          // Blend between soft powdery speck (far/small) and feathery 6-point crystal (near/large)
          float shape = mix(softFlake + outerMist * 0.55, max(softFlake * 0.72, crystalMask), vCrystal * (1.0 - vDepthBlur * 0.65));
          // Out-of-focus foreground flakes turn into soft dreamy winter bokeh discs
          float bokehDisc = smoothstep(0.5, 0.22, r) * (0.58 + 0.22 * smoothstep(0.18, 0.36, r));
          shape = mix(shape, bokehDisc, vDepthBlur * 0.7);

          // Cool icy frost edge with crisp luminous snow-white core
          vec3 frostTint = vec3(0.83, 0.92, 1.0);
          vec3 pureSnow = vec3(0.99, 0.995, 1.0);
          vec3 col = mix(frostTint, pureSnow, clamp(softFlake * 1.15, 0.0, 1.0));

          float alpha = clamp(shape * vAlpha, 0.0, 0.94);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const snowPoints = new THREE.Points(geo, mat);
    snowPoints.frustumCulled = false;
    this.scene.add(snowPoints);
    this.disposables.push(geo, mat);

    return { geometry: geo, material: mat, speeds: data.speeds, drifts: data.drifts };
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
  }

  public setScattered(enabled: boolean) {
    this.scattered = enabled;
  }

  public resetCamera() {
    this.cameraResetting = true;
  }

  public openNextUnopenedGift(): GiftSelectionEvent | null {
    const nextGift = this.giftEntries.find((g) => !g.opened) ?? this.giftEntries[0];
    if (!nextGift) return null;
    return this.triggerGiftOpen(nextGift);
  }

  public resetOpenedGifts(): void {
    for (let i = 0; i < this.giftEntries.length; i++) {
      this.giftEntries[i].opened = false;
    }
    this.magicBeamAge = -1;
    this.magicBeamGift = null;
    this.magicBeamGroup.visible = false;
  }

  private applyTreeIllumination(progress: number): void {
    const p = Math.max(0, Math.min(1, progress));
    // Smooth power curve so tree lights bloom dramatically after apex ignition
    const lightPower = p <= 0.01 ? 0 : Math.pow(p, 0.72);
    // Brief warm golden overdrive flash right when the star lands on top
    const flashBoost = p > 0.02 && p < 0.65 ? Math.sin(((p - 0.02) / 0.63) * Math.PI) * 0.65 : 0;

    this.particleMaterial.uniforms.uLitProgress.value = p;
    this.scene.environment = p > 0.03 ? this.envTexture : null;
    this.renderer.toneMappingExposure = p <= 0.01 ? 0.05 : 0.05 + 0.99 * lightPower;

    for (let i = 0; i < this.sceneLights.length; i++) {
      const entry = this.sceneLights[i];
      entry.light.intensity = entry.baseIntensity * (lightPower + flashBoost * 0.45);
    }
    for (let i = 0; i < this.emissiveMaterials.length; i++) {
      const entry = this.emissiveMaterials[i];
      entry.mat.emissiveIntensity = entry.baseIntensity * lightPower;
    }
    if (this.auraMat) {
      this.auraMat.opacity = 0.92 * lightPower;
    }
    if (this.groundMat) {
      this.groundMat.opacity = 0.72 * lightPower;
    }
  }

  public setStarApexRevealed(revealed: boolean): void {
    this.starApexRevealed = revealed;
    this.starGroup.visible = revealed;
    if (!revealed) {
      this.treeLitAnimating = false;
      this.treeLitProgress = 0;
      this.applyTreeIllumination(0);
    } else if (!this.treeLitAnimating) {
      this.treeLitProgress = 1;
      this.applyTreeIllumination(1);
      if (this.starIgniteAge < 0) {
        this.starGroup.scale.setScalar(1);
      }
    }
  }

  public triggerStarApexIgnite(): void {
    this.starApexRevealed = true;
    this.starGroup.visible = true;
    this.starIgniteAge = 0;
    this.treeLitAnimating = true;
    if (this.treeLitProgress >= 0.98) {
      this.treeLitProgress = 0.02;
    }
    this.applyTreeIllumination(this.treeLitProgress);
  }

  public getStarApexScreenPosition(): { x: number; y: number } {
    this.treeGroup.updateMatrixWorld(true);
    this.starGroup.getWorldPosition(_projVec);
    _projVec.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (_projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-_projVec.y * 0.5 + 0.5) * rect.height,
    };
  }

  public updatePhotoTexture(photoIndex: number, texture: THREE.CanvasTexture) {
    const card = this.photoCards.find((c) => c.index === photoIndex);
    if (!card) return;
    const oldMap = card.frontMaterial.map;
    card.frontMaterial.map = texture;
    card.frontMaterial.emissiveMap = texture;
    card.frontMaterial.needsUpdate = true;
    if (oldMap && oldMap !== texture) {
      oldMap.dispose();
    }
    this.disposables.push(texture);
  }

  private handleControlStart = () => {
    this.cameraResetting = false;
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.callbacks.onWebGLContextLost?.();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.isPointerDown) {
      getResponsiveCameraPosition(w, h, this.camera.position);
      this.controls.update();
    }
  };

  private updatePointerNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);

    if (hits.length > 0) {
      const data = hits[0].object.userData;
      this.renderer.domElement.style.cursor = 'pointer';
      this.hoveredPhotoIndex = data.kind === 'photo' ? (data.photoIndex as number) : null;
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      this.hoveredPhotoIndex = null;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    const dragDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (dragDist > 7) return; // User was orbiting camera, not tapping an object

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
    if (hits.length === 0) return;

    const data = hits[0].object.userData;
    if (data.kind === 'photo' && typeof data.photoIndex === 'number') {
      this.callbacks.onSelectPhoto(data.photoIndex);
    } else if (data.kind === 'gift' && typeof data.giftId === 'string') {
      const gift = this.giftEntries.find((g) => g.spec.id === data.giftId);
      if (gift) {
        this.triggerGiftOpen(gift);
      }
    }
  };

  private afterDraw(cb: () => void) {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.1);
    this.lastTimestamp = now;
    this.elapsed += dt;

    // 1. Update tree particle shader uniforms (twinkle + scatter damping)
    const targetScatter = this.scattered ? 1 : 0;
    this.scatterMix = THREE.MathUtils.damp(this.scatterMix, targetScatter, 3.6, dt);
    this.particleMaterial.uniforms.uTime.value = this.elapsed;
    this.particleMaterial.uniforms.uScatter.value = this.scatterMix;

    // 2. Smooth rotation of Christmas tree group
    if (this.autoRotate) {
      this.treeGroup.rotation.y += dt * 0.24;
    }

    // 3. Star gentle rotation, levitation, fairy-tale ignition flare & top-to-bottom tree lighting cascade
    this.starGroup.rotation.y = this.elapsed * 0.85;
    this.starGroup.position.y = TREE_CONFIG.starY + Math.sin(this.elapsed * 2.1) * 0.08;
    if (this.treeLitAnimating) {
      this.treeLitProgress = Math.min(1, this.treeLitProgress + dt / 1.35);
      this.applyTreeIllumination(this.treeLitProgress);
      if (this.treeLitProgress >= 1) {
        this.treeLitAnimating = false;
      }
    }
    if (this.starIgniteAge >= 0) {
      this.starIgniteAge += dt;
      const p = Math.min(1, this.starIgniteAge / 1.05);
      // Dramatic burst scale from 0.25 -> 1.58 -> settles smoothly at 1.0
      const burstScale =
        p < 0.26
          ? 0.25 + (p / 0.26) * 1.33
          : 1 + 0.58 * Math.pow(1 - (p - 0.26) / 0.74, 2.1);
      this.starGroup.scale.setScalar(burstScale);
      this.starGroup.rotation.y += (1 - p) * dt * 5.5;
      if (p >= 1) {
        this.starIgniteAge = -1;
        this.starGroup.scale.setScalar(1);
      }
    } else if (this.starApexRevealed) {
      this.starGroup.scale.setScalar(1);
    }

    // 4. Hanging photo frames gentle sway & hover highlight scale
    for (let i = 0; i < this.photoCards.length; i++) {
      const card = this.photoCards[i];
      card.group.position.y = card.baseY + Math.sin(this.elapsed * 1.6 + card.phase) * 0.06;
      const targetScale =
        this.hoveredPhotoIndex === card.index ? card.baseScale * 1.16 : card.baseScale;
      const nextScale = THREE.MathUtils.damp(card.group.scale.x, targetScale, 8, dt);
      card.group.scale.setScalar(nextScale);
    }

    // 5. Gift box playful spring bounce + smooth hinged lid opening & interior golden glow
    for (let i = 0; i < this.giftEntries.length; i++) {
      const g = this.giftEntries[i];
      if (g.bounceY > 0 || g.bounceVel !== 0) {
        g.bounceVel -= 18 * dt;
        g.bounceY += g.bounceVel * dt;
        if (g.bounceY <= 0) {
          g.bounceY = 0;
          g.bounceVel = 0;
        }
        g.group.position.y = g.bounceY;
      }

      const targetOpen = g.opened ? 1 : 0;
      if (Math.abs(g.openProgress - targetOpen) > 0.001 || g.openProgress > 0.001) {
        g.openProgress = THREE.MathUtils.damp(g.openProgress, targetOpen, 6.2, dt);
        if (Math.abs(g.openProgress - targetOpen) < 0.002) {
          g.openProgress = targetOpen;
        }

        // Swing hinged lid backward (-100 deg) so opened boxes stand out unmistakably
        g.lidGroup.rotation.x = -1.78 * g.openProgress;

        const isVisible = g.openProgress > 0.04;
        g.innerGlowMesh.visible = isVisible;
        g.sparkleMesh.visible = isVisible;
        if (isVisible) {
          const pulse = 0.85 + 0.25 * Math.sin(this.elapsed * 3.4 + i);
          g.innerGlowMat.opacity = Math.min(0.92, g.openProgress * 0.92);
          g.innerGlowMat.emissiveIntensity = 1.15 * g.openProgress * pulse;
          g.innerGlowMesh.position.y = g.bodyH * (0.88 + 0.16 * g.openProgress);

          g.sparkleMesh.position.y =
            g.bodyH + 0.14 + 0.28 * g.openProgress + Math.sin(this.elapsed * 2.8 + i) * 0.06;
          g.sparkleMesh.rotation.y = this.elapsed * 1.9 + i;
          g.sparkleMesh.rotation.x = this.elapsed * 1.1;
        }
      }
    }

    // 5b. Animate 3D fairy-tale light pillar & spiraling stardust fountain
    if (this.magicBeamAge >= 0 && this.magicBeamGift) {
      this.magicBeamAge += dt;
      const t = this.magicBeamAge / this.magicBeamDuration;
      if (t >= 1) {
        this.magicBeamAge = -1;
        this.magicBeamGift = null;
        this.magicBeamGroup.visible = false;
      } else {
        this.magicBeamGroup.position.set(
          this.magicBeamGift.spec.position.x,
          this.magicBeamGift.bodyH + this.magicBeamGift.bounceY,
          this.magicBeamGift.spec.position.z,
        );
        const rise = Math.min(1, t / 0.24);
        const fadeOut = 1 - Math.max(0, (t - 0.45) / 0.55);
        const easeRise = 1 - Math.pow(1 - rise, 3);
        const intensity = easeRise * fadeOut;

        this.magicBeamGroup.scale.set(0.65 + 0.55 * easeRise, 0.12 + 1.05 * easeRise, 0.65 + 0.55 * easeRise);
        this.magicBeamMat.uniforms.uTime.value = this.elapsed;
        this.magicBeamMat.uniforms.uIntensity.value = intensity;
        this.magicDustMat.uniforms.uOpacity.value = Math.min(1, intensity * 1.35);

        const dustAttr = this.magicDustGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = dustAttr.array as Float32Array;
        const count = arr.length / 3;
        for (let i = 0; i < count; i++) {
          const angle0 = this.magicDustSeeds[i * 3];
          const radScale = this.magicDustSeeds[i * 3 + 1];
          const speedScale = this.magicDustSeeds[i * 3 + 2];
          const p = Math.min(1.2, t * speedScale * 1.35);
          const angle = angle0 + p * 7.2;
          const r = radScale * (0.28 + p * 0.95);
          arr[i * 3] = Math.cos(angle) * r;
          arr[i * 3 + 1] = p * 5.4;
          arr[i * 3 + 2] = Math.sin(angle) * r;
        }
        dustAttr.needsUpdate = true;
      }
    }

    // 6. Advance snowfall positions & crystal tumble time
    this.snowMaterial.uniforms.uTime.value = this.elapsed;
    const snowPosAttr = this.snowGeometry.getAttribute('position') as THREE.BufferAttribute;
    stepSnowPositions(
      snowPosAttr.array as Float32Array,
      this.snowSpeeds,
      this.snowDrifts,
      dt,
      this.elapsed,
    );
    snowPosAttr.needsUpdate = true;

    // 7. Smooth camera reset damping if requested
    if (this.cameraResetting) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      getResponsiveCameraPosition(w, h, _targetCamPos);
      _targetControlsPos.copy(DEFAULT_TARGET);
      this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-5 * dt));
      this.controls.target.lerp(_targetControlsPos, 1 - Math.exp(-5 * dt));
      if (
        this.camera.position.distanceTo(_targetCamPos) < 0.04 &&
        this.controls.target.distanceTo(_targetControlsPos) < 0.04
      ) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetControlsPos);
        this.cameraResetting = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.dispose();

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
