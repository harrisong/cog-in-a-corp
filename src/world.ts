import * as THREE from 'three';
import { COLLEAGUES, HOME_STATIONS, MISSIONS, STATIONS, stationsFor, type MissionId, type Station } from './data';
import type { GameState } from './simulation';
import type { Workplace } from './work-life';

/** Which marker stops glowing once a story is finished. */
const MISSION_STATIONS: Record<MissionId, string> = Object.fromEntries(
  MISSIONS.map(mission => [mission.id, mission.station]),
) as Record<MissionId, string>;

type Collider = { x: number; z: number; w: number; d: number };
type Person = { group: THREE.Group; legs: THREE.Group[]; arms: THREE.Group[]; head: THREE.Group; face: THREE.Mesh; shirt: THREE.MeshStandardMaterial; skin: THREE.MeshStandardMaterial };
type NPC = Person & { id: string; home: THREE.Vector3; phase: number; manager: boolean; cone?: THREE.Mesh };
const UP = new THREE.Vector3(0, 1, 0);

export class OfficeWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(43, 1, 0.1, 200);
  readonly renderer: THREE.WebGLRenderer;
  readonly player: Person;
  readonly npcs: NPC[] = [];
  private readonly coworkers = new Map<string, Person & { badge: THREE.Sprite }>();
  private readonly officeDoors = new Map<string, { x: number; sign: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>; door: THREE.Mesh }>();
  private readonly office = new THREE.Group();
  private readonly home = new THREE.Group();
  private readonly officeColliders: Collider[] = [];
  private readonly homeColliders: Collider[] = [];
  private root = this.office;
  private workplace: Workplace = 'office';
  get colliders(): Collider[] { return this.workplace === 'home' ? this.homeColliders : this.officeColliders; }
  readonly keys = new Set<string>();
  readonly position = new THREE.Vector3(0, 0, 12);
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 16);
  private readonly cameraTarget = new THREE.Vector3(0, 0, 0);
  private readonly markers: { object: THREE.Group; id: string }[] = [];
  private readonly lights: THREE.Mesh[] = [];
  private readonly faceUrls = new Map<string, string>();
  private cameraAngle = new URLSearchParams(location.search).has('playbot') ? 0 : Math.PI / 4;
  private cameraDistance = 52;
  private desiredDistance = 29;
  private drag = false;
  private walkingTime = 0;
  private incidentLight: THREE.PointLight;
  private mapCtx: CanvasRenderingContext2D | null = null;
  readonly onlinePositions = new Map<string, number[][]>();
  private mapCanvas: HTMLCanvasElement | null = null;
  private ambientTime = 0;
  private resizeObserver: ResizeObserver;

  constructor(private container: HTMLElement) {
    const lowGraphics = new URLSearchParams(location.search).get('graphics') === 'low';
    document.body.classList.toggle('low-graphics', lowGraphics);
    this.renderer = new THREE.WebGLRenderer({ antialias: !lowGraphics, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(lowGraphics ? 0.45 : Math.min(window.devicePixelRatio, 1.7));
    this.renderer.shadowMap.enabled = !lowGraphics;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.setClearColor('#a7bcc3');
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D office. Use WASD to move, E to interact, and right-drag to orbit.');
    this.container.appendChild(this.renderer.domElement);
    this.scene.fog = new THREE.Fog('#a7bcc3', 70, 155);
    this.scene.add(new THREE.HemisphereLight('#eff7ff', '#819181', 2.6));
    const sun = new THREE.DirectionalLight('#ffe2b6', 4.2);
    sun.position.set(-18, 40, 15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 36, bottom: -36, near: 1, far: 90 });
    sun.shadow.normalBias = 0.035;
    sun.shadow.bias = -0.0002;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#c0e5ff', 1.4);
    fill.position.set(20, 18, -20);
    this.scene.add(fill);
    this.scene.add(this.office, this.home);
    this.buildOffice();
    this.root = this.home;
    this.buildHome();
    if (lowGraphics) {
      this.batchStaticBoxes(this.office);
      this.batchStaticBoxes(this.home);
    }
    this.root = this.office;
    this.home.visible = false;
    this.player = this.person('#b7f4d0', '#c58f6b');
    this.player.group.position.copy(this.position);
    this.scene.add(this.player.group);
    const playerRing = new THREE.Mesh(new THREE.RingGeometry(0.53, 0.62, 40), new THREE.MeshBasicMaterial({ color: '#c2ffe0', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    playerRing.rotation.x = -Math.PI / 2; playerRing.position.y = 0.025;
    this.player.group.add(playerRing);
    COLLEAGUES.forEach((c, i) => {
      const p = this.person(c.color, c.skin);
      p.group.position.set(c.x, 0, c.z);
      const npc: NPC = { ...p, id: c.id, home: new THREE.Vector3(c.x, 0, c.z), phase: i * 1.4, manager: !!c.manager };
      if (c.manager) {
        const cone = new THREE.Mesh(new THREE.CircleGeometry(5.5, 32, -Math.PI / 3, Math.PI * 2 / 3), new THREE.MeshBasicMaterial({ color: '#ff9b6d', transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
        cone.rotation.x = -Math.PI / 2;
        cone.rotation.z = -Math.PI / 2;
        cone.position.y = 0.04;
        p.group.add(cone); npc.cone = cone;
      }
      this.scene.add(p.group); this.npcs.push(npc);
    });
    this.incidentLight = new THREE.PointLight('#ff553b', 0, 20);
    this.incidentLight.position.set(19, 4, -12);
    this.scene.add(this.incidentLight);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
    this.renderer.domElement.addEventListener('pointerdown', e => {
      if (e.button === 2) { this.drag = true; this.renderer.domElement.setPointerCapture(e.pointerId); }
    });
    this.renderer.domElement.addEventListener('pointermove', e => { if (this.drag) this.cameraAngle -= e.movementX * 0.005; });
    this.renderer.domElement.addEventListener('pointerup', () => { this.drag = false; });
    this.renderer.domElement.addEventListener('lostpointercapture', () => { this.drag = false; });
    this.renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); this.desiredDistance = THREE.MathUtils.clamp(this.desiredDistance + e.deltaY * 0.025, 18, 48); }, { passive: false });
  }

  private material(color: string, roughness = 0.75, metalness = 0) {
    const key = color + roughness + metalness;
    if (!this.materials.has(key)) this.materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    return this.materials.get(key)!;
  }
  private box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, parent: THREE.Object3D = this.root) {
    const mesh = new THREE.Mesh<THREE.BoxGeometry, THREE.Material>(this.boxGeometry, this.material(color));
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
    mesh.castShadow = h > 0.15; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  private cylinder(x: number, y: number, z: number, radius: number, h: number, color: string, parent: THREE.Object3D = this.root) {
    const mesh = new THREE.Mesh(this.cylinderGeometry, this.material(color));
    mesh.position.set(x, y, z); mesh.scale.set(radius, h, radius);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  private solid(x: number, z: number, w: number, d: number) { (this.root === this.home ? this.homeColliders : this.officeColliders).push({ x, z, w, d }); }
  private text(text: string, x: number, y: number, z: number, width: number, color = '#f1f5e9', background = '#263e42', floor = false) {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = background; ctx.fillRect(0, 0, 1024, 160);
    ctx.fillStyle = color; ctx.font = 'bold 58px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 512, 82, 970);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 160 / 1024), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z); if (floor) mesh.rotation.x = -Math.PI / 2;
    this.root.add(mesh); return mesh;
  }

  private plant(x: number, z: number, scale = 1) {
    const group = new THREE.Group(); group.position.set(x, 0, z); group.scale.setScalar(scale);
    this.cylinder(0, 0.38, 0, 0.44, 0.76, '#d9caba', group);
    this.cylinder(0, 0.8, 0, 0.07, 1, '#6b5944', group);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.399;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), this.material(i % 2 ? '#598875' : '#7da085'));
      leaf.position.set(Math.cos(angle) * 0.33, 1.2 + i * 0.14, Math.sin(angle) * 0.33);
      leaf.scale.set(0.42, 0.65, 0.24); leaf.rotation.set(0.3, angle, 0.45); leaf.castShadow = true;
      group.add(leaf);
    }
    this.root.add(group); this.solid(x, z, 0.75 * scale, 0.75 * scale);
  }
  private chair(x: number, z: number, angle = 0, color = '#667f7d') {
    const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = angle;
    this.box(0, 0.55, 0, 0.72, 0.16, 0.72, color, group);
    this.box(0, 1.01, -0.3, 0.72, 0.85, 0.13, color, group);
    this.cylinder(0, 0.29, 0, 0.07, 0.5, '#394a4a', group);
    this.box(0, 0.09, 0, 0.78, 0.08, 0.09, '#394a4a', group);
    this.box(0, 0.09, 0, 0.09, 0.08, 0.78, '#394a4a', group);
    this.root.add(group);
    if (this.root === this.office) this.solid(x, z, 0.82, 0.82);
  }
  private monitor(x: number, z: number, facing = 0) {
    const g = new THREE.Group(); g.position.set(x, 1.15, z); g.rotation.y = facing;
    this.box(0, 0.4, 0, 0.94, 0.64, 0.08, '#2e4046', g);
    const screen = this.box(0, 0.4, 0.05, 0.83, 0.52, 0.02, '#244d56', g);
    const mat = new THREE.MeshStandardMaterial({ color: '#315461', emissive: '#315461', emissiveIntensity: 0.3 });
    screen.material = mat;
    for (let i = 0; i < 5; i++) this.box(-0.1 + (i % 2) * 0.07, 0.54 - i * 0.075, 0.07, 0.3 + i % 3 * 0.1, 0.02, 0.01, i % 2 ? '#e6bd86' : '#8ad5bb', g);
    this.box(0, 0.04, 0, 0.07, 0.23, 0.07, '#2e4046', g);
    this.box(0, -0.06, 0, 0.4, 0.04, 0.25, '#2e4046', g);
    this.box(0, -0.035, 0.48, 0.65, 0.035, 0.23, '#667a7d', g);
    this.root.add(g);
  }
  private desk(x: number, z: number) {
    this.box(x, 1.08, z, 4.8, 0.15, 2.2, '#d5b991');
    for (const side of [-1, 1]) {
      this.box(x + side * 2.1, 0.53, z, 0.11, 1.1, 1.9, '#e1e4dd');
      this.monitor(x + side * 1.18, z - 0.35);
      this.chair(x + side * 1.18, z + 1.7, Math.PI);
      this.cylinder(x + side * 1.18 + 0.58, 1.3, z + 0.3, 0.11, 0.3, side > 0 ? '#cf865e' : '#9ebcb4');
      this.box(x + side * 1.18 - 0.6, 1.2, z + 0.3, 0.35, 0.04, 0.5, '#d9d7bb');
    }
    this.box(x, 1.35, z - 0.7, 4.6, 0.43, 0.08, '#9cae9e');
    this.solid(x, z, 4.8, 2.2);
  }
  private glass(x: number, z: number, w: number, d: number, h = 3.5) {
    const mesh = new THREE.Mesh(this.boxGeometry, new THREE.MeshPhysicalMaterial({ color: '#b6d6d5', roughness: 0.15, transparent: true, opacity: 0.15, depthWrite: false }));
    mesh.position.set(x, h / 2, z); mesh.scale.set(w, h, d); this.root.add(mesh);
    this.box(x, 0.12, z, w + 0.02, 0.12, d + 0.02, '#5e7778');
    this.box(x, h, z, w + 0.02, 0.08, d + 0.02, '#5e7778');
    for (const side of [-1, 1]) this.box(x + (w > d ? side * w / 2 : 0), h / 2, z + (d > w ? side * d / 2 : 0), 0.08, h, 0.08, '#5e7778');
    this.solid(x, z, w, d);
  }

  private buildOffice() {
    // A roofless, explorable office diorama. All geometry and artwork are original.
    this.box(0, -0.75, 0, 57, 1.4, 43, '#617d80');
    this.box(0, -0.08, 0, 56, 0.15, 42, '#c9cfc7');
    // Carpet tiles and broad circulation routes.
    for (let x = -27; x < 28; x += 3) for (let z = -19.5; z < 21; z += 3) {
      this.box(x, 0.008, z, 2.97, 0.015, 2.97, (Math.round(x + z) % 2) ? '#c4ccc3' : '#c8cfc7');
    }
    this.box(0, 0.024, -6.2, 55, 0.02, 3.3, '#e1dccd');
    this.box(12, 0.026, 0, 3.2, 0.02, 41, '#e1dccd');
    this.box(-15.4, 0.027, 0, 2.9, 0.02, 41, '#e1dccd');
    this.box(0, 0.027, 13.9, 55, 0.02, 3.1, '#ded6c5');
    for (let x = -25; x < 27; x += 3) this.box(x, 0.044, -5.8, 1, 0.012, 0.045, '#a8b7a8');
    // Structural back walls and skyline glazing.
    this.box(0, 2.15, -21, 56, 4.3, 0.3, '#d9ddd1');
    this.box(-28, 0.65, 0, 0.25, 1.3, 42, '#e2ddcf');
    this.box(28, 0.65, 0, 0.25, 1.3, 42, '#e2ddcf');
    for (let x = -25; x < 28; x += 5) {
      this.box(x, 3, -20.8, 4.7, 4.9, 0.08, '#afc9cc');
      this.box(x, 3, -20.68, 0.08, 4.9, 0.1, '#eff0e3');
      this.box(x, 3.2, -20.68, 4.7, 0.08, 0.1, '#eff0e3');
      this.box(x - 2.4, 2.9, -20.6, 0.17, 5.7, 0.3, '#e7e7d9');
    }
    for (let i = 0; i < 19; i++) {
      const x = (i % 10) * 10 - 46, z = -38 - Math.floor(i / 10) * 16;
      const h = 7 + ((i * 7) % 19);
      this.box(x, h / 2 - 8, z, 5 + i % 4, h, 6, i % 2 ? '#8aa3af' : '#98afb8');
      for (let y = -5; y < h - 8; y += 2) this.box(x, y, z + 3.05, 4, 0.4, 0.02, '#c0d2d0');
    }
    // Open-plan engineering neighborhood.
    this.box(-2, 0.04, 4, 24, 0.04, 15.5, '#a9bab1');
    for (const x of [-10, -2, 6]) for (const z of [0, 7]) this.desk(x, z);
    this.text('BUILD SOMETHING THAT MATTERS.', -2, 0.075, 10.9, 12, '#526c65', '#a9bab1', true);
    this.plant(-12, -3.2); this.plant(8.5, -3.2); this.plant(8.5, 10.5);
    // The standup huddle: a rug, a board nobody updates, and fifteen minutes of everyone's morning.
    this.cylinder(2, 0.032, 11, 2.6, 0.02, '#c8a3ab');
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      this.cylinder(2 + Math.cos(angle) * 1.95, 0.046, 11 + Math.sin(angle) * 1.95, 0.3, 0.012, '#e0bcc1');
    }
    this.box(2, 1.25, 9.3, 2.6, 1.7, 0.14, '#eef0e4');
    this.box(2, 0.32, 9.3, 0.5, 0.64, 0.1, '#7f8f86');
    for (const [dx, dy, w] of [[-0.6, 1.42, 0.8], [-0.25, 1.24, 1.4], [0.6, 1.0, 0.6], [-0.45, 0.78, 1.0]]) {
      this.box(2 + dx, dy, 9.2, w, 0.05, 0.02, '#5d7a89');
    }
    this.box(2.9, 0.62, 9.2, 0.4, 0.4, 0.02, '#cf8f6d');
    this.text('STANDUP / 15 MIN / NO CHAIRS', 2, 1.82, 9.21, 2.35, '#4c6a63', '#eef0e4');
    this.solid(2, 9.3, 2.6, 0.14);
    // Conference suite. Door opening toward the center aisle.
    this.box(-20.3, 0.045, -14.3, 13, 0.05, 11, '#aeb6ca');
    this.glass(-13.7, -15.4, 0.09, 9.8);
    this.glass(-23.4, -8.8, 6.7, 0.09);
    this.glass(-14.8, -8.8, 2.1, 0.09);
    this.box(-20, 1.05, -14.5, 7.5, 0.2, 2.8, '#e5c9a5');
    this.box(-20, 0.5, -14.5, 5.8, 0.9, 1.3, '#6b7a83');
    this.solid(-20, -14.5, 7.5, 2.8);
    for (let x = -22.5; x <= -17; x += 1.8) { this.chair(x, -17, 0, '#7f8caa'); this.chair(x, -12, Math.PI, '#7f8caa'); }
    this.box(-20, 2.5, -20.45, 7, 2.2, 0.15, '#283c49');
    this.text('ALIGNMENT IS A JOURNEY', -20, 2.65, -20.34, 6, '#c1ddd3', '#283c49');
    this.text('THIS MEETING COULD BE AN EMAIL', -20, 1.95, -20.32, 5, '#97acb9', '#283c49');
    this.plant(-25, -10);
    // Executive corner.
    this.box(-5, 0.04, -15.5, 14, 0.04, 10, '#d4bf9f');
    this.box(-5, 1.12, -17.8, 6.4, 0.2, 2, '#a97b54'); this.solid(-5, -17.8, 6.4, 2);
    this.box(-5, 0.55, -18.3, 5.7, 1.1, 0.4, '#866349');
    this.monitor(-5, -18); this.chair(-5, -19.2, 0, '#405650');
    this.text('MONOLITH', -5, 3.7, -20.35, 8, '#f5e6c6', '#49635c');
    this.text('THINK BIG. SPEND SMALL.', -5, 0.07, -12.4, 9, '#887956', '#d4bf9f', true);
    this.plant(-10.8, -18.8, 1.3); this.plant(0.8, -18.8);
    // People team and server room.
    this.box(7.1, 0.045, -15, 7, 0.045, 10, '#c6bed0');
    this.box(7.4, 1.06, -17, 4.1, 0.16, 1.8, '#dfd2c1'); this.solid(7.4, -17, 4.1, 1.8);
    this.monitor(7.4, -17.3); this.chair(7.5, -18.7, 0, '#9b8aa8');
    this.text('PEOPLE EXPERIENCE', 7, 3.35, -20.4, 6.4, '#5b5268', '#e0d8e5');
    this.plant(4.1, -19);
    this.box(20, 0.05, -14.2, 13, 0.05, 12, '#667a81');
    this.glass(13.5, -15.5, 0.1, 9);
    for (let x = 16; x < 27; x += 3) {
      this.box(x, 1.7, -17, 2, 3.4, 2, '#293f4a'); this.solid(x, -17, 2, 2);
      for (let y = 0.5; y < 3.2; y += 0.42) {
        this.box(x, y, -15.97, 1.72, 0.32, 0.04, '#405660');
        const light = this.box(x + 0.62, y, -15.93, 0.09, 0.09, 0.02, '#a2ebcc');
        light.material = new THREE.MeshBasicMaterial({ color: '#a2ebcc' }); this.lights.push(light);
      }
    }
    this.text('99.99% IS A FEELING', 20, 0.09, -10.2, 10, '#b8d5cf', '#667a81', true);
    // Focus booths on the west wall.
    for (const z of [8.7, 14.7]) {
      this.box(-24.6, 1.5, z, 3.9, 3, 4.5, '#6d9183');
      this.box(-22.6, 1.5, z, 0.04, 2.5, 3.65, '#263f3e');
      this.box(-22.55, 0.55, z, 0.08, 0.3, 2.6, '#b5ba9a');
      this.text('FOCUS / DO NOT SYNC', -24.5, 3.25, z + 2.3, 3.6, '#deedd6', '#45665c');
      this.solid(-24.6, z, 3.9, 4.5);
    }
    this.plant(-21.5, 18.6); this.plant(-21.5, 5.5);
    // Lounge with a conversation pit.
    this.box(-21, 0.045, -1.5, 9.8, 0.04, 9.5, '#c6aeb0');
    this.box(-25, 0.53, -2, 1.5, 0.9, 5.7, '#b97e78');
    this.box(-25.6, 1, -2, 0.3, 0.9, 5.7, '#b97e78'); this.solid(-25, -2, 1.5, 5.7);
    this.box(-20.7, 0.53, 2.1, 5.4, 0.9, 1.4, '#d4a088');
    this.box(-20.7, 1, 2.65, 5.4, 0.9, 0.3, '#d4a088'); this.solid(-20.7, 2.1, 5.4, 1.4);
    this.cylinder(-21.5, 0.6, -1.5, 1.15, 0.15, '#ecd7b7'); this.solid(-21.5, -1.5, 2.3, 2.3);
    this.plant(-25, -5.2, 1.2);
    this.text('OFF THE RECORD', -20.9, 0.08, 0.1, 6, '#845f66', '#c6aeb0', true);
    // Café: warm tiled floor, espresso bar, lunch tables.
    this.box(20, 0.048, 12, 13, 0.05, 15.4, '#d9c4a1');
    for (let z = 5; z < 20; z += 1.4) this.box(20, 0.078, z, 13, 0.008, 0.035, '#bdab8d');
    this.box(25, 0.68, 12, 2.1, 1.35, 10.8, '#a4734e');
    this.box(25, 1.4, 12, 2.4, 0.12, 11.1, '#f0dfc2'); this.solid(25, 12, 2.4, 11.1);
    this.box(25, 1.95, 8.8, 1.35, 1, 1.3, '#465959');
    for (let z = 11; z < 16; z += 1.2) {
      this.cylinder(25, 1.55, z, 0.45, 0.12, '#ede9d5');
      this.cylinder(25, 1.65, z, 0.31, 0.15, z > 13 ? '#b8b479' : '#cb8d56');
    }
    for (const [x, z] of [[17, 8], [19, 14], [16, 18]]) {
      this.cylinder(x, 1, z, 1.15, 0.15, '#eed8b5'); this.cylinder(x, 0.5, z, 0.14, 1, '#737d68'); this.solid(x, z, 2.3, 2.3);
      this.chair(x - 1.7, z, -Math.PI / 2, '#b99d68'); this.chair(x + 1.7, z, Math.PI / 2, '#b99d68');
    }
    this.text('THE GOLDEN HANDCUFFS CAFÉ', 20, 0.09, 5.4, 11, '#7d654c', '#d9c4a1', true);
    this.plant(26, 19.2, 1.1);
    // Upright arcade cabinet: lit marquee, CRT, joystick and two buttons.
    this.box(22, 1.45, 17.5, 1.9, 2.9, 1.25, '#344258');
    this.solid(22, 17.7, 2, 1.7);
    this.box(22, 2, 18.14, 1.5, 0.94, 0.06, '#246372');
    this.text('PRESS E TO PLAY', 22, 2, 18.18, 1.4, '#a9fff1', '#246372');
    this.text('PLAYGROUND', 22, 2.7, 18.14, 1.8, '#223445', '#8fe8ed');
    this.box(22, 1.35, 18.2, 2, 0.18, 0.6, '#647889');
    this.cylinder(21.5, 1.58, 18.25, 0.075, 0.3, '#ff937d');
    for (const x of [22.35, 22.65]) this.cylinder(x, 1.47, 18.25, 0.1, 0.07, '#f6c76e');
    // Bathroom cubicles and a deliberately obvious entrance.
    this.box(24, 0.055, -1, 6, 0.06, 8, '#abc7cd');
    for (const z of [-3, 1]) {
      this.box(26, 1.35, z, 1.8, 2.7, 0.12, '#d4e0dd');
      this.box(25.1, 1.35, z + 1, 0.12, 2.7, 2, '#d4e0dd'); this.solid(25.6, z + 0.8, 2.4, 2);
    }
    this.text('BIO BREAK →', 22, 0.1, -1, 4, '#466e7a', '#abc7cd', true);
    // Lobby, elevator, central sculptural planter and branded welcome wall.
    this.box(0, 0.06, 18, 23, 0.08, 5, '#d9d6c9');
    this.box(0, 1.7, 20.6, 8, 3.4, 0.38, '#879b98');
    for (const x of [-1.6, 1.6]) this.box(x, 1.4, 20.36, 2.9, 2.8, 0.06, '#b6c6c2');
    this.text('↑ THERE IS AN OUTSIDE ↓', 0, 3, 20.1, 7, '#263f3d', '#d5e0d2');
    this.plant(-6, 18.4, 1.3); this.plant(6, 18.4, 1.3);
    this.text('MONOLITH / WORK IS A PLACE', 0, 0.115, 16.7, 13, '#657970', '#d9d6c9', true);
    for (const [x, z] of [[-12, 18], [9, 17], [2, -9], [-11, -9]]) this.plant(x, z, 1.2);
    this.createMarkers(STATIONS);
  }

  private createMarkers(stations: Station[]) {
    stations.forEach(station => {
      const marker = new THREE.Group(); marker.position.set(station.x, 0, station.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.78, 40), new THREE.MeshBasicMaterial({ color: station.color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.11; marker.add(ring);
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshStandardMaterial({ color: station.color, emissive: station.color, emissiveIntensity: 0.3, metalness: 0.1, roughness: 0.4 }));
      diamond.position.y = 2.8; marker.add(diamond);
      this.root.add(marker); this.markers.push({ object: marker, id: station.id });
    });
  }

  private buildHome() {
    this.box(0, -0.6, 0, 28, 1.1, 26, '#8b9b90');
    this.box(0, -0.04, 0, 28, 0.12, 26, '#cfb18e');
    for (let z = -12.5; z < 13; z += 0.8) {
      this.box(0, 0.025, z, 27.8, 0.015, 0.028, '#b79773');
      for (let x = -12; x < 14; x += 5) this.box(x + (Math.round(z * 10) % 3), 0.026, z, 0.028, 0.015, 0.8, '#b79773');
    }
    this.box(0, 2.2, -13, 28, 4.4, 0.24, '#e4d6c4');
    this.box(-14, 0.65, 0, 0.25, 1.3, 26, '#e4d6c4');
    this.box(14, 0.65, 0, 0.25, 1.3, 26, '#e4d6c4');
    for (const x of [-8, 0, 8]) {
      this.box(x, 3, -12.8, 5.8, 3.2, 0.05, '#b6d5da');
      this.box(x, 3, -12.7, 0.09, 3.2, 0.1, '#fcf3e2');
      this.box(x, 3, -12.68, 5.8, 0.08, 0.1, '#fcf3e2');
      for (const side of [-1, 1]) this.box(x + side * 3, 3, -12.6, 0.45, 3.4, 0.25, '#b4c5ad');
    }
    // Bedroom / workstation. No commute, but the desk is uncomfortably close to bed.
    this.box(-8, 0.04, -7, 10.5, 0.035, 10, '#b6bfb1');
    this.box(-11.2, 0.45, -9.5, 2.8, 0.7, 4.2, '#e4d9bf');
    this.box(-11.2, 0.85, -9, 2.75, 0.18, 3.1, '#8aa5a0');
    this.box(-11.2, 0.9, -11, 2.2, 0.2, 0.8, '#f4eee1'); this.solid(-11.2, -9.5, 2.8, 4.2);
    this.box(-7, 1.08, -7.5, 4.8, 0.15, 1.8, '#e1c39a');
    this.box(-8.9, 0.52, -7.5, 0.13, 1.05, 1.65, '#f1e6d6');
    this.box(-5.1, 0.52, -7.5, 0.13, 1.05, 1.65, '#f1e6d6'); this.solid(-7, -7.5, 4.8, 1.8);
    this.monitor(-7, -7.8); this.chair(-7, -6, Math.PI, '#9eb6a6');
    this.cylinder(-5.8, 1.3, -7.3, 0.14, 0.3, '#c77f5c');
    this.text('SIX STEPS TO WORK', -7, 0.07, -3.7, 6, '#547060', '#b6bfb1', true);
    // Video-call wall, with a deliberately ordinary domestic backdrop.
    this.box(0, 1.05, -9.8, 4.7, 0.16, 1.3, '#ae825e'); this.solid(0, -9.8, 4.7, 1.3);
    this.box(0, 2.2, -10, 4, 2.05, 0.15, '#30474d');
    for (let i = 0; i < 4; i++) {
      const x = -1.45 + i * 0.97;
      this.box(x, 2.2, -9.9, 0.84, 1.32, 0.04, ['#9aaed0', '#d0aa76', '#91b5a1', '#b7a1ca'][i]);
      this.box(x, 2.4, -9.85, 0.32, 0.38, 0.03, ['#d7a482', '#79533f', '#ba8266', '#efc7a0'][i]);
      this.box(x, 1.99, -9.85, 0.5, 0.4, 0.03, '#47656a');
    }
    this.text('YOU ARE ON MUTE', 0, 3.6, -12.5, 6, '#6b6253', '#e4d6c4');
    this.plant(-3.1, -10.5); this.plant(3, -11);
    // Kitchen with stove, sink, fridge, and a breakfast island.
    this.box(8.3, 0.04, -7.3, 9.4, 0.04, 10.4, '#e1d6be');
    this.box(8, 0.67, -9.1, 8, 1.3, 2.2, '#a9b9a2');
    this.box(8, 1.36, -9.1, 8.3, 0.13, 2.35, '#f4e9d7'); this.solid(8, -9.1, 8.3, 2.35);
    this.box(5.8, 1.45, -9.1, 1.5, 0.06, 1.3, '#52676c');
    for (const x of [5.4, 6.1]) for (const z of [-9.5, -8.8]) this.cylinder(x, 1.5, z, 0.2, 0.035, '#293f45');
    this.box(9, 1.46, -9.1, 1.35, 0.05, 1.1, '#8fabb0');
    this.box(9, 1.7, -9.6, 0.08, 0.5, 0.08, '#b4c2bc');
    this.box(12, 1.6, -11.3, 1.7, 3.2, 1.65, '#eef0e4'); this.solid(12, -11.3, 1.7, 1.65);
    this.box(11.5, 1.8, -10.45, 0.08, 0.9, 0.1, '#7f9488');
    this.cylinder(7.2, 0.95, -1.5, 1.35, 0.14, '#e6c49b');
    this.cylinder(7.2, 0.46, -1.5, 0.15, 0.9, '#82917d'); this.solid(7.2, -1.5, 2.7, 2.7);
    this.chair(9.1, -1.5, Math.PI / 2, '#bcb27d');
    this.cylinder(7.2, 1.1, -1.5, 0.35, 0.17, '#d09b66');
    // Living room and separate work-related portals around the common space.
    this.box(-6.5, 0.055, 3, 11.8, 0.05, 7.4, '#c6a8a0');
    this.box(-11.3, 0.65, 3, 2.2, 1, 6, '#728f82');
    this.box(-12.25, 1.1, 3, 0.35, 1.2, 6, '#728f82'); this.solid(-11.3, 3, 2.2, 6);
    for (const z of [0.4, 5.6]) this.box(-11.2, 1.05, z, 2.4, 0.75, 0.6, '#728f82');
    this.box(-10.5, 1.2, 1.4, 0.7, 0.4, 0.7, '#e4bd80');
    this.box(-5.5, 0.53, 3, 2.5, 0.15, 2, '#e6c6a2'); this.solid(-5.5, 3, 2.5, 2);
    this.box(-5.7, 0.65, 3, 0.6, 0.08, 0.8, '#96a0bd');
    this.box(-2, 0.92, -3, 2.2, 0.15, 1.5, '#d2ab7f'); this.solid(-2, -3, 2.2, 1.5);
    this.box(-2, 1.05, -3, 0.8, 0.08, 0.9, '#f0eadd');
    this.text('IMPACT PACKET', -2, 1.1, -3, 1.2, '#51695b', '#f0eadd', true);
    this.box(3, 1.08, -3.2, 2.2, 0.15, 1.4, '#d2ab7f'); this.solid(3, -3.2, 2.2, 1.4);
    this.monitor(3, -3.3);
    const remoteLight = this.box(3.8, 1.27, -3, 0.1, 0.1, 0.1, '#a2ebcc');
    remoteLight.material = new THREE.MeshBasicMaterial({ color: '#a2ebcc' }); this.lights.push(remoteLight);
    this.box(11.4, 0.86, 2.8, 1.5, 0.14, 1.7, '#d2ab7f'); this.solid(11.4, 2.8, 1.5, 1.7);
    this.box(11.4, 1.15, 2.8, 0.55, 0.55, 0.1, '#5f7485');
    this.plant(12.3, 0); this.plant(-12.4, 7.8, 1.2);
    // The strip of floor you pace along for fifteen minutes every morning, on mute.
    this.cylinder(4, 0.038, 5, 2.1, 0.02, '#c8a3ab');
    this.cylinder(4, 0.05, 5, 1.5, 0.014, '#dcb7bd');
    for (const [dx, dz] of [[-1.1, -0.7], [0.9, -0.95], [1.15, 0.6], [-0.75, 1.1]]) {
      this.box(4 + dx, 0.062, 5 + dz, 0.28, 0.012, 0.42, '#b1848e');
    }
    this.text('STANDUP / CAMERA OPTIONAL', 4, 0.075, 7.4, 4, '#7d5962', '#cfb18e', true);
    // Private bathroom and the small balcony beyond the laptop's reach.
    this.box(10.2, 0.06, 8.3, 6, 0.06, 7.3, '#bed4cf');
    this.box(7.1, 0.95, 9.5, 0.13, 1.9, 5.6, '#e2e7d9'); this.solid(7.1, 9.5, 0.13, 5.6);
    this.cylinder(12, 0.55, 9.5, 0.5, 0.65, '#f4f2e6'); this.solid(12, 9.5, 1, 1);
    this.box(12, 1, 10, 1, 1.1, 0.45, '#f4f2e6');
    this.box(11.8, 0.95, 5.5, 1.4, 0.3, 0.8, '#e5e9dc'); this.solid(11.8, 5.5, 1.4, 0.8);
    this.box(-6, 0.07, 10, 12, 0.06, 5.6, '#acb9a5');
    this.box(-6, 0.8, 12.6, 12, 0.09, 0.1, '#637c71');
    for (let x = -11.5; x < 0; x += 1.5) this.box(x, 0.4, 12.6, 0.06, 0.8, 0.06, '#637c71');
    this.chair(-4, 10.2, -Math.PI / 3, '#d0b984'); this.plant(-10.5, 11.1); this.plant(-1, 11.6);
    this.box(1, 0.09, 10, 3, 0.06, 2.5, '#bb926d');
    this.text('CLOSE THE LAPTOP', 1, 0.13, 10, 2.8, '#fff2db', '#bb926d', true);
    this.text('HOME / ALSO A PLACE TO LIVE', -6, 0.11, 7, 9, '#646f61', '#cfb18e', true);
    this.createMarkers(HOME_STATIONS);
  }

  addOfficeCrowd(mesh: THREE.InstancedMesh) { this.office.add(mesh); }

  private person(color: string, skinColor: string): Person {
    const group = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.85 });
    const torso = this.box(0, 1.12, 0, 0.6, 0.67, 0.35, color, group); torso.material = shirt;
    const head = new THREE.Group(); head.position.set(0, 1.67, 0); group.add(head);
    const skull = this.box(0, 0, 0, 0.44, 0.47, 0.43, skinColor, head); skull.material = skin;
    this.box(0, 0.22, -0.04, 0.46, 0.13, 0.42, '#3c3635', head);
    this.box(0, 0.04, -0.22, 0.46, 0.37, 0.1, '#3c3635', head);
    for (const x of [-0.11, 0.11]) this.box(x, 0.01, 0.22, 0.04, 0.04, 0.02, '#303337', head);
    this.box(0, -0.11, 0.22, 0.1, 0.022, 0.015, '#845d4b', head);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.45), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
    face.position.set(0, 0, 0.238); head.add(face);
    this.box(0.04, 1.35, 0.188, 0.027, 0.28, 0.015, '#304e50', group);
    this.box(0.04, 1.16, 0.195, 0.13, 0.16, 0.02, '#f2e9d3', group);
    const legs: THREE.Group[] = [], arms: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * 0.17, 0.85, 0); group.add(leg);
      this.box(0, -0.36, 0, 0.24, 0.72, 0.27, '#354654', leg);
      this.box(0, -0.76, 0.05, 0.27, 0.13, 0.42, '#eee7d7', leg); legs.push(leg);
      const arm = new THREE.Group(); arm.position.set(side * 0.4, 1.35, 0); group.add(arm);
      const sleeve = this.box(0, -0.16, 0, 0.2, 0.38, 0.29, color, arm); sleeve.material = shirt;
      const hand = this.box(0, -0.43, 0, 0.16, 0.24, 0.23, skinColor, arm); hand.material = skin; arms.push(arm);
    }
    return { group, legs, arms, head, face, shirt, skin };
  }

  syncCharacter(state: GameState) {
    this.player.shirt.color.set(state.playerColor); this.player.skin.color.set(state.playerSkin);
    for (const [id, person] of [['player', this.player], ...this.npcs.map(n => [n.id, n])] as [string, Person][]) {
      const url = state.faces[id] || '';
      if (this.faceUrls.get(id) === url) continue;
      this.faceUrls.set(id, url);
      const mat = person.face.material as THREE.MeshBasicMaterial;
      mat.map?.dispose(); mat.map = null;
      mat.opacity = url ? 1 : 0; mat.needsUpdate = true;
      if (url) new THREE.TextureLoader().load(url, texture => {
        if (this.faceUrls.get(id) !== url) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace; mat.map = texture; mat.needsUpdate = true;
      });
    }
  }

  setCoworker(id: string, pose: { name: string; x: number; z: number; office: boolean } | null) {
    let person = this.coworkers.get(id);
    if (!pose) {
      if (!person) return;
      person.group.removeFromParent();
      person.shirt.dispose(); person.skin.dispose(); person.face.geometry.dispose();
      (person.face.material as THREE.Material).dispose();
      person.badge.material.map?.dispose(); person.badge.material.dispose();
      this.coworkers.delete(id);
      return;
    }
    if (!person) {
      const badge = new THREE.Sprite(new THREE.SpriteMaterial());
      badge.position.y = 2.5; badge.scale.set(2.4, 0.55, 1);
      person = { ...this.person('#42d4e8', '#cc9e7e'), badge }; person.group.add(badge);
      this.coworkers.set(id, person); this.office.add(person.group);
    }
    if (person.badge.name !== pose.name) {
      const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 56;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#18343a'; ctx.fillRect(0, 0, 256, 56); ctx.fillStyle = '#b7f4d0';
      ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(pose.name, 128, 36, 240);
      person.badge.material.map?.dispose(); person.badge.material.map = new THREE.CanvasTexture(canvas);
      person.badge.material.needsUpdate = true; person.badge.name = pose.name;
    }
    const dx = pose.x - person.group.position.x, dz = pose.z - person.group.position.z;
    if (Math.hypot(dx, dz) > 0.02) person.group.rotation.y = Math.atan2(dx, dz);
    person.group.position.set(pose.x, 0, pose.z); person.group.visible = pose.office;
  }
  private batchStaticBoxes(room: THREE.Group) {
    const groups = new Map<THREE.Material, THREE.Mesh[]>();
    for (const mesh of room.children) {
      if (!(mesh instanceof THREE.Mesh) || mesh.geometry !== this.boxGeometry || mesh.children.length ||
          Array.isArray(mesh.material) || mesh.material.transparent || this.lights.includes(mesh)) continue;
      const group = groups.get(mesh.material) ?? [];
      group.push(mesh);
      groups.set(mesh.material, group);
    }
    for (const [material, meshes] of groups) {
      if (meshes.length < 2) continue;
      const batch = new THREE.InstancedMesh(this.boxGeometry, material, meshes.length);
      meshes.forEach((mesh, index) => {
        mesh.updateMatrix();
        batch.setMatrixAt(index, mesh.matrix);
        room.remove(mesh);
      });
      room.add(batch);
    }
  }
  blocked(x: number, z: number, radius = 0.35) {
    if (Math.abs(x) > (this.workplace === 'home' ? 13.4 : 27.2) || Math.abs(z) > (this.workplace === 'home' ? 12.3 : 19.9)) return true;
    return this.colliders.some(c => Math.abs(x - c.x) < c.w / 2 + radius && Math.abs(z - c.z) < c.d / 2 + radius);
  }
  private lineBlocked(a: THREE.Vector3, b: THREE.Vector3) {
    const length = a.distanceTo(b), steps = Math.ceil(length / 0.3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.03)) return true;
    }
    return false;
  }

  setOfficeDoors(ids: string[]) {
    // The lobby has four physical inter-office lifts. The directory serves all floors.
    const slots = [-9, -3, 3, 9];
    const visible = ids.slice().sort().slice(0, slots.length);
    for (const [id, lift] of this.officeDoors) {
      if (visible.includes(id)) continue;
      lift.door.removeFromParent(); lift.sign.removeFromParent(); lift.sign.geometry.dispose();
      lift.sign.material.map?.dispose(); lift.sign.material.dispose(); this.officeDoors.delete(id);
    }
    visible.forEach((id, index) => {
      const x = slots[index];
      let lift = this.officeDoors.get(id);
      if (!lift) {
        const door = this.box(x, 1.45, 20.1, 2.4, 2.9, 0.18, '#43767c', this.office);
        const sign = this.text(`OFFICE ${id.slice(0, 8).toUpperCase()}`, x, 2.6, 19.96, 2.3, '#b7f4d0', '#213c42');
        lift = { x, door, sign }; this.officeDoors.set(id, lift);
      }
      lift.x = x; lift.door.position.x = x; lift.sign.position.x = x;
    });
  }
  nearest(): string | null {
    let distance = 3.1, target: string | null = null;
    for (const s of stationsFor(this.workplace)) {
      const d = Math.hypot(this.position.x - s.x, this.position.z - s.z);
      if (d < distance && !this.lineBlocked(this.position, new THREE.Vector3(s.x, 0, s.z))) { distance = d; target = s.id; }
    }
    if (this.workplace === 'office') for (const [id, lift] of this.officeDoors) {
      const d = Math.hypot(this.position.x - lift.x, this.position.z - 19);
      if (d < Math.min(distance, 2.2)) { distance = d; target = `office:${id}`; }
    }
    for (const npc of this.npcs) {
      const d = this.position.distanceTo(npc.group.position);
      if (npc.group.visible && d < Math.min(distance, 2.3) && !this.lineBlocked(this.position, npc.group.position)) { distance = d; target = npc.id; }
    }
    return target;
  }
  setWorkplace(workplace: Workplace) {
    if (this.workplace === workplace) return;
    this.workplace = workplace;
    this.office.visible = workplace === 'office'; this.home.visible = workplace === 'home';
    this.npcs.forEach(npc => { npc.group.visible = workplace === 'office'; });
    this.desiredDistance = workplace === 'home' ? 21 : 29;
    this.incidentLight.position.set(workplace === 'home' ? 3 : 19, 4, workplace === 'home' ? -1 : -12);
    this.renderer.domElement.setAttribute('aria-label', `Interactive 3D ${workplace === 'home' ? 'home apartment' : 'office'}. Use WASD to move and E to interact.`);
    this.resetPosition();
  }
  resetPosition() { this.position.set(0, 0, this.workplace === 'home' ? 5.5 : 12); this.keys.clear(); }
  faceNorth() { this.cameraAngle = 0; }
  setMap(canvas: HTMLCanvasElement) { this.mapCanvas = canvas; this.mapCtx = canvas.getContext('2d'); }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.camera.aspect = w / Math.max(h, 1); this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h);
  }
  update(dt: number, state: GameState | null, active: boolean) {
    this.ambientTime += dt;
    let moving = false, sprinting = false, watched = false;
    if (active && state) {
      const forward = new THREE.Vector3(-Math.sin(this.cameraAngle), 0, -Math.cos(this.cameraAngle));
      const right = new THREE.Vector3(Math.cos(this.cameraAngle), 0, -Math.sin(this.cameraAngle));
      const direction = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) direction.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) direction.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) direction.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) direction.sub(right);
      moving = direction.lengthSq() > 0;
      sprinting = moving && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && state.energy > 8;
      if (moving) {
        direction.normalize();
        const speed = (sprinting ? 7.5 : 4.3) * (state.energy < 15 ? 0.65 : 1) * (state.bladder > 90 ? 0.7 : 1);
        const x = this.position.x + direction.x * speed * dt, z = this.position.z + direction.z * speed * dt;
        if (!this.blocked(x, this.position.z)) this.position.x = x;
        if (!this.blocked(this.position.x, z)) this.position.z = z;
        const targetRotation = Math.atan2(direction.x, direction.z);
        this.player.group.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(UP, targetRotation), Math.min(1, dt * 14));
      }
    }
    this.walkingTime += dt * (sprinting ? 15 : 10);
    this.player.group.position.copy(this.position);
    this.player.group.position.y = moving ? Math.abs(Math.sin(this.walkingTime)) * 0.07 : 0;
    this.player.group.scale.y = state?.hidden ? 0.63 : 1;
    this.player.legs.forEach((leg, i) => { leg.rotation.x = moving ? Math.sin(this.walkingTime + i * Math.PI) * 0.5 : 0; });
    this.player.arms.forEach((arm, i) => { arm.rotation.x = moving ? -Math.sin(this.walkingTime + i * Math.PI) * 0.45 : Math.sin(this.ambientTime * 1.5 + i) * 0.035; });
    for (const npc of this.npcs) {
      npc.group.visible = this.workplace === 'office' && state?.reports[npc.id] !== 'laid-off' && !state?.departed.includes(npc.id);
      if (npc.manager && active && this.workplace === 'office') {
        // Patrol in the wide east-west corridor; line-of-sight is occluded by furniture and partitions.
        const old = npc.group.position.clone();
        const t = this.ambientTime * (npc.id === 'morgan' ? 0.13 : 0.09) + npc.phase;
        const nx = npc.id === 'morgan' ? Math.sin(t) * 10 : -9 + Math.sin(t) * 3;
        const nz = npc.id === 'morgan' ? -5.7 + Math.cos(t * 0.8) * 0.5 : -10.2;
        npc.group.position.set(nx, 0, nz);
        const direction = npc.group.position.clone().sub(old);
        if (direction.lengthSq() > 0.000001) npc.group.rotation.y = Math.atan2(direction.x, direction.z);
        npc.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(this.ambientTime * 5 + i * Math.PI) * 0.35; });
        const toPlayer = this.position.clone().sub(npc.group.position);
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(npc.group.quaternion);
        const spotted = toPlayer.length() < 5.5 && toPlayer.normalize().dot(forward) > 0.4 && !state?.hidden && !this.lineBlocked(npc.group.position, this.position);
        watched ||= spotted;
        if (npc.cone) (npc.cone.material as THREE.MeshBasicMaterial).opacity = spotted ? 0.21 : 0.065;
      } else {
        npc.head.rotation.y = Math.sin(this.ambientTime * 0.7 + npc.phase) * 0.25;
        npc.arms[0].rotation.x = Math.sin(this.ambientTime * 1.1 + npc.phase) * 0.15;
      }
    }
    this.markers.forEach(({ object, id }, i) => {
      object.children[1].position.y = 2.7 + Math.sin(this.ambientTime * 2 + i) * 0.13;
      object.children[1].rotation.y += dt * 0.8;
      const completed = state?.completed.some(m => MISSION_STATIONS[m] === id);
      object.children[1].visible = !completed;
    });
    const incident = state && ['active', 'diagnosed'].includes(state.incident);
    this.incidentLight.intensity = incident ? 20 + Math.sin(this.ambientTime * 6) * 15 : 0;
    this.lights.forEach((light, i) => { (light.material as THREE.MeshBasicMaterial).color.set(incident ? (Math.sin(this.ambientTime * 5 + i) > 0 ? '#ff765b' : '#784c46') : '#a2ebcc'); });
    const desiredTarget = state ? this.position.clone().multiplyScalar(0.83) : new THREE.Vector3(0, 0, -1);
    desiredTarget.y = 0.3;
    this.cameraTarget.lerp(desiredTarget, 1 - Math.exp(-dt * 3));
    this.cameraDistance = THREE.MathUtils.lerp(this.cameraDistance, state ? this.desiredDistance : 52, 1 - Math.exp(-dt * 2.5));
    const elevation = 0.94;
    this.camera.position.set(
      this.cameraTarget.x + Math.sin(this.cameraAngle) * this.cameraDistance,
      this.cameraDistance * elevation,
      this.cameraTarget.z + Math.cos(this.cameraAngle) * this.cameraDistance,
    );
    this.camera.lookAt(this.cameraTarget);
    this.renderer.render(this.scene, this.camera);
    return { moving, sprinting, watched };
  }
  drawMap(target: string | null, expanded = false) {
    const ctx = this.mapCtx, canvas = this.mapCanvas;
    if (!ctx || !canvas) return;
    const home = this.workplace === 'home', width = home ? 28 : 56, depth = home ? 26 : 42;
    const w = canvas.width, h = canvas.height, scale = Math.min((w - 24) / width, (h - 24) / depth);
    const px = (x: number) => w / 2 + x * scale, pz = (z: number) => h / 2 + z * scale;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#19292d'; ctx.fillRect(0, 0, w, h);
    const areas: [number, number, number, number, string][] = home
      ? [[-8, -7, 10.5, 10, '#43594b'], [0, -8, 7, 8, '#41465c'], [8.3, -7.3, 9.4, 10.4, '#605039'], [-6.5, 3, 11.8, 7.4, '#57434a'], [10.2, 8.3, 6, 7.3, '#38535b'], [-6, 10, 12, 5.6, '#43594b'], [4, 5, 4.4, 4.4, '#5d3f4c']]
      : [[-20, -14, 13, 11, '#41465c'], [-5, -15, 14, 10, '#554d3c'], [7, -15, 7, 10, '#514456'], [20, -14, 13, 12, '#3b5057'], [-2, 4, 24, 15, '#344d44'], [20, 12, 13, 15, '#605039'], [-21, -1.5, 10, 10, '#57434a'], [-24, 12, 6, 15, '#36594b'], [24, 0, 6, 8, '#38535b'], [2, 11, 5.4, 5.4, '#5d3f4c']];
    areas.forEach(([x, z, width, depth, color]) => { ctx.fillStyle = color; ctx.fillRect(px(x - width / 2), pz(z - depth / 2), width * scale, depth * scale); });
    ctx.strokeStyle = '#789087'; ctx.lineWidth = 1; ctx.strokeRect(px(-width / 2), pz(-depth / 2), width * scale, depth * scale);
    if (!home) {
      ctx.fillStyle = '#75caff';
      const radius = expanded ? 3 : 1.7;
      ctx.beginPath();
      for (const positions of this.onlinePositions.values()) for (const [x, z] of positions) {
        ctx.moveTo(px(x) + radius, pz(z));
        ctx.arc(px(x), pz(z), radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for (const s of stationsFor(this.workplace)) {
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(px(s.x), pz(s.z), s.id === target ? 5 : 3, 0, Math.PI * 2); ctx.fill();
      if (expanded) { ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(s.marker, px(s.x), pz(s.z) - 8); }
    }
    this.npcs.filter(n => n.manager && n.group.visible).forEach(npc => {
      ctx.fillStyle = '#ff946b'; ctx.beginPath(); ctx.arc(px(npc.group.position.x), pz(npc.group.position.z), 3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.save(); ctx.translate(px(this.position.x), pz(this.position.z)); ctx.rotate(-this.player.group.rotation.y + Math.PI);
    ctx.shadowColor = '#b7f4d0'; ctx.shadowBlur = 8; ctx.fillStyle = '#d3ffe6'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}
