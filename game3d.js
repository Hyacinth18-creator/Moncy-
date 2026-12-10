import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const canvas = document.getElementById("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#a8c0bb");
scene.fog = new THREE.Fog("#a8c0bb", 115, 620);
const skyGeometry = new THREE.SphereGeometry(750, 32, 24);
const skyPositions = skyGeometry.attributes.position;
const skyColors = new Float32Array(skyPositions.count * 3);
const skyTop = new THREE.Color("#72999b");
const skyHorizon = new THREE.Color("#f2c9a2");
const skyLow = new THREE.Color("#d9a58c");
for (let i = 0; i < skyPositions.count; i++) {
  const amount = THREE.MathUtils.clamp(skyPositions.getY(i) / 750, -1, 1);
  const color = amount >= 0
    ? skyHorizon.clone().lerp(skyTop, Math.pow(amount, 0.7))
    : skyHorizon.clone().lerp(skyLow, Math.pow(-amount, 0.6));
  color.toArray(skyColors, i * 3);
}
skyGeometry.setAttribute("color", new THREE.BufferAttribute(skyColors, 3));
const sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({
  vertexColors: true,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false
}));
sky.renderOrder = -10;
scene.add(sky);
const sunDisc = new THREE.Mesh(
  new THREE.SphereGeometry(19, 24, 16),
  new THREE.MeshBasicMaterial({ color: "#ffe0a6", fog: false })
);
sunDisc.position.set(-210, 135, -425);
scene.add(sunDisc);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 900);
const clock = new THREE.Clock();
const world = new THREE.Group();
const interior = new THREE.Group();
scene.add(world, interior);
interior.visible = false;

scene.add(new THREE.HemisphereLight("#d9f0e2", "#354039", 2.0));
const sun = new THREE.DirectionalLight("#ffe0b0", 3.2);
sun.position.set(-100, 150, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -180;
sun.shadow.camera.right = 180;
sun.shadow.camera.top = 180;
sun.shadow.camera.bottom = -180;
sun.shadow.bias = -0.0002;
scene.add(sun);

const mat = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const materials = {
  grass: mat("#536f52"),
  asphalt: mat("#353b3b", 0.94),
  sidewalk: mat("#9a9b88"),
  curb: mat("#c5c0a5"),
  glass: mat("#79aaa6", 0.22, { metalness: 0.15 }),
  windowLight: mat("#ffda9c", 0.35, { emissive: "#c27b3d", emissiveIntensity: 0.35 }),
  white: mat("#f0e9d8"),
  dark: mat("#252c2a"),
  lime: mat("#c5f277"),
  pink: mat("#ed8e87")
};

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const sphereGeometry = new THREE.SphereGeometry(1, 16, 12);
const roadX = [-560, -360, -120, 145, 390, 560];
const roadZ = [-560, -320, -70, 195, 520];
const startPosition = new THREE.Vector3(145, 0, -70);
const buildings = [];
const cars = [];
const pedestrians = [];
const crowdAgents = [];
const residentRoster = [];
const animals = [];
const places = [];
const playerBusinesses = [];
const summonedVehicles = new Map();
const clouds = [];
const windowPanes = new Map();
const keys = Object.create(null);
const player = {
  position: startPosition.clone(),
  yaw: Math.PI,
  health: 100,
  cash: 1200,
  bank: 8200,
  hunger: 78,
  car: null,
  inside: false,
  parachuting: false,
  savedPosition: new THREE.Vector3(),
  shirtColor: 0x426b5c
};
const race = {
  start: startPosition.clone(),
  checkpoints: [
    new THREE.Vector3(390, 0, -70),
    new THREE.Vector3(560, 0, -70),
    new THREE.Vector3(560, 0, 195),
    new THREE.Vector3(145, 0, 195),
    new THREE.Vector3(145, 0, 520),
    new THREE.Vector3(-360, 0, 520),
    new THREE.Vector3(-360, 0, -70),
    startPosition.clone()
  ],
  active: false,
  checkpoint: 0,
  elapsed: 0,
  gates: []
};
const heist = { active: false, timer: 0, reward: 0, origin: new THREE.Vector3(), police: null };
const policeShots = [];
const playerShots = [];
const policeResponse = { active: false, car: null, shotCooldown: 0 };
const prison = { active: false, timer: 0, scene: new THREE.Group() };
const formulaRace = {
  start: new THREE.Vector3(-360, 0, -320),
  checkpoints: [
    new THREE.Vector3(-120, 0, -320),
    new THREE.Vector3(145, 0, -320),
    new THREE.Vector3(390, 0, -320),
    new THREE.Vector3(390, 0, -70),
    new THREE.Vector3(145, 0, -70),
    new THREE.Vector3(-120, 0, -70),
    new THREE.Vector3(-360, 0, -70),
    new THREE.Vector3(-360, 0, -320)
  ],
  active: false,
  checkpoint: 0,
  elapsed: 0,
  startGate: null,
  gates: []
};
windowPanes.set(materials.glass, []);
windowPanes.set(materials.windowLight, []);

let started = false;
let panelOpen = false;
let activePlace = null;
let partner = null;
let cameraYaw = Math.PI;
let cameraMode = 0;
let toastTimeout = 0;
function startExploring() {
  if (started) return;
  started = true;
  const startScreen = document.getElementById("startScreen");
  startScreen.classList.add("hidden");
  startScreen.style.pointerEvents = "none";
  startScreen.setAttribute("aria-hidden", "true");
  showToast("Welcome to Neon Coast · walk to a business or find a car");
}
startExploring();

let playerVelocity = 0;
let wanted = 0;
let wantedTimer = 0;
let crowdMeshes = [];
let treesAdded = false;
let cachedNearbyPerson = null;
let nearbyPersonCheckedAt = 0;

const playerRoot = new THREE.Group();
scene.add(playerRoot);
const character = makeCharacter();
playerRoot.add(character.root);
const parachuteRig = new THREE.Group();
const parachuteCanopy = mesh(
  new THREE.SphereGeometry(2.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  mat("#d7a747", 0.62, { side: THREE.DoubleSide }),
  parachuteRig,
  0,
  4.7,
  0,
  false
);
parachuteCanopy.scale.set(1, 0.72, 1.15);
for (const side of [-1, 1]) {
  const cord = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(side * 0.22, 1.35, 0),
    new THREE.Vector3(side * 1.5, 4.45, 0)
  ]);
  parachuteRig.add(new THREE.Line(cord, new THREE.LineBasicMaterial({ color: "#e8dfc7" })));
}
parachuteRig.visible = false;
playerRoot.add(parachuteRig);

function mesh(geometry, material, parent, x = 0, y = 0, z = 0, cast = true) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = cast;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function makeSign(text, background, foreground = "#fff8e6") {
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 512;
  signCanvas.height = 128;
  const signContext = signCanvas.getContext("2d");
  signContext.fillStyle = background;
  signContext.fillRect(0, 0, 512, 128);
  signContext.fillStyle = foreground;
  signContext.font = "bold 42px Arial";
  signContext.textAlign = "center";
  signContext.textBaseline = "middle";
  signContext.fillText(text, 256, 64, 470);
  const texture = new THREE.CanvasTexture(signCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture });
}

function makeCharacter() {
  const root = new THREE.Group();
  const skin = mat("#bd896c");
  const shirt = mat(player.shirtColor);
  const pants = mat("#253b39");
  const shoes = mat("#e8e2d2");
  const hair = mat("#282523");
  const head = mesh(new THREE.SphereGeometry(0.19, 18, 14), skin, root, 0, 1.53, 0);
  head.scale.set(0.82, 1, 0.85);
  const hairCap = mesh(new THREE.SphereGeometry(0.19, 16, 10), hair, root, 0, 1.66, 0.025, false);
  hairCap.scale.set(0.86, 0.52, 0.92);
  mesh(new THREE.SphereGeometry(0.045, 10, 8), skin, root, 0, 1.49, -0.17, false);
  for (const eyeX of [-0.052, 0.052]) {
    mesh(new THREE.SphereGeometry(0.02, 8, 6), mat("#f0e5d7"), root, eyeX, 1.55, -0.148, false);
    mesh(new THREE.SphereGeometry(0.009, 6, 5), mat("#302a27"), root, eyeX, 1.55, -0.166, false);
    const brow = mesh(new THREE.BoxGeometry(0.05, 0.012, 0.018), hair, root, eyeX, 1.586, -0.149, false);
    brow.rotation.z = eyeX > 0 ? -0.08 : 0.08;
  }
  mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.13, 16), mat("#d18b53"), root, 0, 1.72, 0);
  mesh(new THREE.CapsuleGeometry(0.27, 0.19, 4, 12), shirt, root, 0, 1.08, 0);
  mesh(new THREE.BoxGeometry(0.035, 0.4, 0.018), mat("#d6c59e"), root, 0, 1.08, -0.29, false);
  mesh(new THREE.BoxGeometry(0.29, 0.09, 0.12), mat("#d7c6a5"), root, 0, 1.36, -0.06, false);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.27, 1.28, 0);
  root.add(leftArm);
  mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 8), shirt, leftArm, 0, -0.18, 0);
  mesh(new THREE.SphereGeometry(0.075, 12, 8), skin, leftArm, 0, -0.43, 0);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.27, 1.28, 0);
  root.add(rightArm);
  mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 8), shirt, rightArm, 0, -0.18, 0);
  mesh(new THREE.SphereGeometry(0.075, 12, 8), skin, rightArm, 0, -0.43, 0);

  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.79, 0);
    root.add(leg);
    mesh(new THREE.CapsuleGeometry(0.09, 0.37, 4, 8), pants, leg, 0, -0.27, 0);
    mesh(new THREE.BoxGeometry(0.19, 0.1, 0.31), shoes, leg, 0, -0.55, -0.055);
    legs.push(leg);
  }
  const pistol = new THREE.Group();
  mesh(new THREE.BoxGeometry(0.09, 0.12, 0.34), mat("#343a38", 0.4, { metalness: 0.55 }), pistol, 0.31, 0.94, -0.31);
  mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), mat("#343a38", 0.4, { metalness: 0.55 }), pistol, 0.31, 0.82, -0.22);
  root.add(pistol);
  return { root, legs, leftArm, rightArm, shirt, pistol };
}

function addRoads() {
  const groundCanvas = document.createElement("canvas");
  groundCanvas.width = 256;
  groundCanvas.height = 256;
  const groundContext = groundCanvas.getContext("2d");
  groundContext.fillStyle = "#647b57";
  groundContext.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const shade = Math.random() > 0.5 ? "rgba(201,205,143,.11)" : "rgba(35,58,43,.13)";
    groundContext.fillStyle = shade;
    groundContext.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  const groundTexture = new THREE.CanvasTexture(groundCanvas);
  groundTexture.colorSpace = THREE.SRGBColorSpace;
  groundTexture.wrapS = THREE.RepeatWrapping;
  groundTexture.wrapT = THREE.RepeatWrapping;
  groundTexture.repeat.set(18, 18);
  const ground = mesh(new THREE.PlaneGeometry(1280, 1280), mat("#b6c09a", 1, { map: groundTexture }), world, 0, -0.12, 0, false);
  ground.rotation.x = -Math.PI / 2;
  const markings = [];
  for (const lane of roadZ) {
    mesh(new THREE.BoxGeometry(1200, 0.06, 28), materials.asphalt, world, 0, -0.035, lane, false);
    for (let dash = -560; dash < 560; dash += 25) {
      markings.push({ x: dash, z: lane, rotation: 0 });
    }
  }
  for (const lane of roadX) {
    mesh(new THREE.BoxGeometry(28, 0.06, 1200), materials.asphalt, world, lane, -0.035, 0, false);
    for (let dash = -560; dash < 560; dash += 25) {
      markings.push({ x: lane, z: dash, rotation: Math.PI / 2 });
    }
  }
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(9, 0.025, 0.35), materials.curb, markings.length);
  const dummy = new THREE.Object3D();
  markings.forEach((marking, index) => {
    dummy.position.set(marking.x, 0.005, marking.z);
    dummy.rotation.y = marking.rotation;
    dummy.updateMatrix();
    dashes.setMatrixAt(index, dummy.matrix);
  });
  dashes.instanceMatrix.needsUpdate = true;
  dashes.receiveShadow = false;
  world.add(dashes);
  const ocean = mesh(new THREE.BoxGeometry(520, 0.08, 1400), mat("#477f81", 0.35, { metalness: 0.24 }), world, 880, -0.1, 0, false);
  ocean.receiveShadow = false;
  mesh(new THREE.BoxGeometry(220, 0.5, 1200), mat("#b2ad8c"), world, 625, -0.14, 0, false);
}

function addPalm(x, z, scale = 1) {
  const trunk = mesh(new THREE.CylinderGeometry(0.18 * scale, 0.42 * scale, 7.5 * scale, 8), mat("#80694c"), world, x, 3.75 * scale, z);
  trunk.rotation.z = (x % 2 ? 0.06 : -0.06);
  const crownY = 7.2 * scale;
  for (let leaf = 0; leaf < 7; leaf++) {
    const frond = mesh(new THREE.ConeGeometry(0.34 * scale, 4.3 * scale, 6), mat(leaf % 2 ? "#496d49" : "#5c8050"), world, x, crownY, z, false);
    frond.rotation.z = Math.PI / 2.7;
    frond.rotation.y = (leaf / 7) * Math.PI * 2;
  }
  mesh(new THREE.SphereGeometry(0.55 * scale, 10, 8), mat("#bd8b51"), world, x, crownY - 0.2 * scale, z);
}

function addStreetLamp(x, z) {
  const pole = mat("#404946", 0.5, { metalness: 0.5 });
  mesh(new THREE.CylinderGeometry(0.09, 0.14, 7, 8), pole, world, x, 3.5, z);
  mesh(new THREE.BoxGeometry(1.7, 0.1, 0.1), pole, world, x + 0.7, 6.8, z);
  const bulb = mesh(new THREE.SphereGeometry(0.22, 10, 8), mat("#ffe4aa", 0.3, { emissive: "#ffd48a", emissiveIntensity: 1.2 }), world, x + 1.45, 6.65, z, false);
  bulb.castShadow = false;
  const glow = new THREE.PointLight("#ffe0a2", 0.7, 18);
  glow.position.copy(bulb.position);
  world.add(glow);
}

function addBench(x, z, rotation = 0) {
  const bench = new THREE.Group();
  bench.position.set(x, 0, z);
  bench.rotation.y = rotation;
  const wood = mat("#937450");
  const metal = mat("#424a43", 0.55, { metalness: 0.4 });
  for (let plank = 0; plank < 3; plank++) {
    mesh(new THREE.BoxGeometry(2.5, 0.12, 0.22), wood, bench, 0, 0.65 + plank * 0.18, 0.34, false);
  }
  mesh(new THREE.BoxGeometry(2.5, 0.12, 0.2), wood, bench, 0, 0.52, -0.2, false);
  for (const xOffset of [-0.95, 0.95]) {
    mesh(new THREE.BoxGeometry(0.12, 0.68, 0.12), metal, bench, xOffset, 0.34, 0.02, false);
  }
  world.add(bench);
  return bench;
}

function addStreetProps() {
  for (const z of [-470, -300, -130, 40, 210, 380, 510]) addPalm(585, z, 0.8 + (Math.abs(z) % 3) * 0.07);
  for (const z of [-420, -180, 60, 300, 480]) addPalm(-570, z, 0.72);
  for (const [x, z] of [[565, -340], [565, -30], [565, 280], [-560, -280], [-560, 120], [20, 565], [380, 565]]) {
    addStreetLamp(x, z);
  }
  addBench(535, -80, Math.PI / 2);
  addBench(535, 205, Math.PI / 2);
  addBench(-328, 18, 0);

  const stall = new THREE.Group();
  mesh(new THREE.BoxGeometry(3.2, 0.2, 1.6), mat("#b58c5a"), stall, 0, 1.1, 0);
  for (const x of [-1.35, 1.35]) {
    for (const z of [-0.6, 0.6]) mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6), mat("#70563d"), stall, x, 0.55, z);
  }
  mesh(new THREE.BoxGeometry(3.8, 0.14, 2.2), mat("#d5a35b"), stall, 0, 2.35, 0, false);
  for (let i = 0; i < 7; i++) {
    mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(["#e17d54", "#e7c24c", "#a9be70"][i % 3]), stall, -1.2 + (i % 4) * 0.8, 1.32, i < 4 ? -0.35 : 0.35);
  }
  stall.position.set(568, 0, 145);
  world.add(stall);

  const guitarStand = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.1, 7), mat("#333a37"), guitarStand, 0, 1.05, 0);
  mesh(new THREE.ConeGeometry(0.22, 0.34, 10), mat("#e0c58b"), guitarStand, 0, 2.12, 0);
  guitarStand.position.set(535, 0, -248);
  world.add(guitarStand);

  const cloudMaterial = new THREE.MeshBasicMaterial({ color: "#fff2dc", transparent: true, opacity: 0.28, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const cloud = new THREE.Group();
    const count = 3 + (i % 3);
    for (let puff = 0; puff < count; puff++) {
      const shape = mesh(new THREE.SphereGeometry(1, 12, 8), cloudMaterial, cloud, puff * 2.2, (puff % 2) * 0.6, 0, false);
      shape.scale.set(2.2 + (puff % 2), 0.65 + (puff % 3) * 0.12, 1.2);
    }
    cloud.position.set(-500 + i * 190, 96 + (i % 3) * 12, -360 + (i % 2) * 420);
    cloud.userData.speed = 1.2 + (i % 3) * 0.45;
    clouds.push(cloud);
    scene.add(cloud);
  }
}

function addBuilding(x, z, seed, place = null, lot = null) {
  const width = place ? 48 : lot.width;
  const depth = place ? 42 : lot.depth;
  const height = place ? 12 : 14 + (seed % 6) * 5;
  const rotation = place ? 0 : lot.rotation;
  const palette = ["#d4c3a2", "#c5d0bc", "#d0b4a1", "#abbcb0", "#ddd0b5", "#b8c5c1"];
  const facade = mat(place?.type === "bank" ? "#d1c9ad" : place ? "#d8c29b" : palette[seed % palette.length]);

  const sidewalk = mesh(new THREE.BoxGeometry(width + 4, 0.7, depth + 4), materials.sidewalk, world, x, 0.15, z, false);
  sidewalk.rotation.y = rotation;
  const mainBuilding = mesh(new RoundedBoxGeometry(width - 2, height, depth - 2, 3, 0.65), facade, world, x, height / 2 + 0.5, z);
  mainBuilding.rotation.y = rotation;
  buildings.push({ x, z, width: width - 2, depth: depth - 2, rotation });
  const roof = mesh(new RoundedBoxGeometry(width + 2, 0.55, depth + 2, 2, 0.18), mat(seed % 3 ? "#6b6654" : "#7f7663"), world, x, height + 0.76, z);
  roof.rotation.y = rotation;

  const windowMat = seed % 2 ? materials.glass : materials.windowLight;
  const frontWindowMat = place ? materials.glass : windowMat;
  for (let y = 1.8; y < height - 1; y += 2.3) {
    for (let col = -1; col <= 1; col++) {
      const localX = col * 7;
      const localZ = depth / 2 - 0.95;
      windowPanes.get(frontWindowMat).push({
        x: x + Math.cos(rotation) * localX + Math.sin(rotation) * localZ,
        y,
        z: z - Math.sin(rotation) * localX + Math.cos(rotation) * localZ,
        rotation
      });
    }
    if (!place) {
      const localX = width / 2 - 1;
      windowPanes.get(windowMat).push({
        x: x + Math.cos(rotation) * localX,
        y,
        z: z - Math.sin(rotation) * localX,
        rotation: rotation + Math.PI / 2
      });
    }
  }

  if (place) {
    const signMaterial = makeSign(place.name, place.type === "bank" ? "#31514a" : "#516c48");
    mesh(new THREE.BoxGeometry(18, 3.3, 0.35), signMaterial, world, x, height - 1.5, z + depth / 2 + 0.05, false);
    mesh(new THREE.BoxGeometry(3.2, 5.2, 0.16), mat("#46524b"), world, x, 2.9, z + depth / 2 + 0.08);
    mesh(new THREE.BoxGeometry(2.3, 4.5, 0.2), mat("#476866", 0.25), world, x, 2.9, z + depth / 2 + 0.18, false);
    const lamp = new THREE.PointLight(place.type === "bank" ? "#e4d59c" : "#c5f277", 8, 13);
    lamp.position.set(x, 6, z + depth / 2 + 3);
    world.add(lamp);
    place.door = new THREE.Vector3(x, 0, z + depth / 2 + 2);
  }
}

function addCity() {
  addRoads();
  addStreetProps();
  const special = [
    { name: "BAY MARKET", type: "shop", column: 1, row: 2, description: "Cold drinks, car care, and a fresh coastal look." },
    { name: "COASTLINE BANK", type: "bank", column: 3, row: 2, description: "Move money between your wallet and your account." },
    { name: "PALM GROVE GROCER", type: "shop", column: 2, row: 1, description: "Your neighborhood stop for the essentials." },
    { name: "HARBOR OUTFITTERS", type: "shop", column: 3, row: 3, description: "Easygoing gear for long days on the coast." },
    { name: "SUNSET AUTO", type: "shop", column: 0, row: 3, description: "Quick fixes and a little extra shine for your ride." },
    { name: "SUNRISE DINER", type: "food", column: 4, row: 1, description: "A hot plate and a quiet booth to get your energy back." }
  ];
  places.push(...special);

  let seed = 1;
  for (let column = 0; column < roadX.length - 1; column++) {
    for (let row = 0; row < roadZ.length - 1; row++) {
      const centerX = (roadX[column] + roadX[column + 1]) / 2;
      const centerZ = (roadZ[row] + roadZ[row + 1]) / 2;
      const landmark = special.find((place) => place.column === column && place.row === row);
      if (landmark) {
        landmark.x = centerX;
        landmark.z = centerZ;
      }
      const lotWidth = roadX[column + 1] - roadX[column];
      const lotDepth = roadZ[row + 1] - roadZ[row];
      const jitterX = landmark ? 0 : (seed * 47) % 31 - 15;
      const jitterZ = landmark ? 0 : (seed * 29) % 35 - 17;
      const lot = {
        width: Math.min(78 + (seed * 31) % 48, lotWidth - 48),
        depth: Math.min(74 + (seed * 19) % 66, lotDepth - 48),
        rotation: seed % 4 === 0 ? (seed % 2 ? -0.07 : 0.07) : 0
      };
      addBuilding(centerX + jitterX, centerZ + jitterZ, seed++, landmark, lot);
    }
  }
  addBusinessDirectory();
  for (const [material, panes] of windowPanes) {
    const instances = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.05, 0.12), material, panes.length);
    panes.forEach((pane, index) => {
      const transform = new THREE.Object3D();
      transform.position.set(pane.x, pane.y, pane.z);
      transform.rotation.y = pane.rotation;
      transform.updateMatrix();
      instances.setMatrixAt(index, transform.matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.castShadow = false;
    world.add(instances);
  }

  function addBusinessDirectory() {
    const categories = [
      ["MARKET", "Groceries and everyday essentials"],
      ["BARBER", "Neighborhood barber shop"],
      ["FACTORY", "Local manufacturing and craft works"],
      ["HOTEL", "Coastal hotel and guest rooms"],
      ["CAFE", "Coffee, tea, and bakery counter"],
      ["RESTAURANT", "Neighborhood dining"],
      ["CLOTHING", "Coastal clothing and accessories"],
      ["AUTO", "Vehicle service and parts"],
      ["HARDWARE", "Tools and home supplies"],
      ["STUDIO", "Arts, design, and community studios"]
    ];
    const signs = new Map(categories.map(([category]) => [category, makeSign(category, "#31514a")]));
    const facades = ["#9b7955", "#6f7e69", "#a16c5d", "#61777a", "#92875d"].map((color) => mat(color));
    const candidates = [];
    for (let x = -570; x <= 570; x += 19) {
      for (let z = -570; z <= 570; z += 19) {
        if (roadX.some((lane) => Math.abs(x - lane) < 15) ||
            roadZ.some((lane) => Math.abs(z - lane) < 15)) continue;
        if (!canWalkTo(x, z, false) || !canWalkTo(x, z - 6, false)) continue;
        if (![-5, 5].every((offsetX) =>
          [-4, 4].every((offsetZ) => canWalkTo(x + offsetX, z + offsetZ, false)))) continue;
        candidates.push({ x, z });
      }
    }

    let created = 0;
    for (const point of candidates) {
      if (created >= 100) break;
      if (places.some((place) => distanceTo(place.door, { x: point.x, z: point.z - 6 }) < 18)) continue;
      const [category, description] = categories[Math.floor(created / 10)];
      const name = `${category} ${String((created % 10) + 1).padStart(2, "0")}`;
      const root = new THREE.Group();
      mesh(new RoundedBoxGeometry(9, 3.7, 7, 3, 0.25), facades[created % facades.length], root, 0, 1.85, 0);
      mesh(new THREE.BoxGeometry(9.4, 0.35, 7.4), mat("#514b3d"), root, 0, 3.85, 0);
      mesh(new THREE.BoxGeometry(7.5, 1.4, 0.18), signs.get(category), root, 0, 3.05, -3.58, false);
      mesh(new THREE.BoxGeometry(2.2, 2.5, 0.12), mat("#476866", 0.25), root, 0, 1.35, -3.56, false);
      root.position.set(point.x, 0, point.z);
      world.add(root);
      buildings.push({ x: point.x, z: point.z, width: 8.5, depth: 6.5, rotation: 0 });
      const place = {
        name,
        type: "shop",
        category,
        description,
        x: point.x,
        z: point.z,
        door: new THREE.Vector3(point.x, 0, point.z - 5.2),
        root,
        customers: 0,
        earnings: 0,
        directoryBusiness: true
      };
      places.push(place);
      created++;
    }
    if (created !== 100) {
      throw new Error(`Expected 100 directory businesses, created ${created}.`);
    }
  }

  for (let i = 0; i < 17; i++) {
    const pos = -480 + ((i * 137) % 960);
    const car = i % 2
      ? makeCar(roadX[(i + 1) % (roadX.length - 2) + 1], pos, 0, i)
      : makeCar(pos, roadZ[(i + 1) % (roadZ.length - 2) + 1], Math.PI / 2, i);
    cars.push(car);
    world.add(car.root);
  }

  const showcaseCar = makeCar(player.position.x + 4.8, player.position.z, Math.PI, 18);
  showcaseCar.traffic = false;
  cars.push(showcaseCar);
  world.add(showcaseCar.root);
  const parkedVehicles = [
    ["sports", 139, -107, Math.PI, 31],
    ["formula", 151, -108, Math.PI, 32],
    ["bicycle", 166, -48, Math.PI / 2, 33],
    ["bicycle", -120, 195, Math.PI / 2, 39],
    ["tank", 188, -108, Math.PI, 34],
    ["helicopter", 188, -36, Math.PI, 35],
    ["helicopter", 535, 280, Math.PI / 2, 40],
    ["bus", 390, -44, Math.PI, 36],
    ["bus", -120, 520, Math.PI, 41],
    ["boat", 586, -70, -Math.PI / 2, 37],
    ["boat", 586, 280, -Math.PI / 2, 42],
    ["sports", 560, -240, Math.PI, 43],
    ["train", -120, -320, Math.PI / 2, 38],
    ["train", 430, -320, Math.PI / 2, 44]
  ];
  for (const [type, x, z, yaw, seed] of parkedVehicles) {
    const vehicle = makeCar(x, z, yaw, seed, false, type);
    vehicle.traffic = false;
    cars.push(vehicle);
    world.add(vehicle.root);
  }

  const fixedActors = [
    { type: "chat", x: player.position.x - 4, z: player.position.z - 13, partner: 1 },
    { type: "chat", x: player.position.x - 1.8, z: player.position.z - 12.5, partner: 0 },
    { type: "chat", x: -248, z: 112, partner: 3 },
    { type: "chat", x: -245.8, z: 112.8, partner: 2 },
    { type: "jogger", x: player.position.x + 11, z: player.position.z - 19, yaw: 0 },
    { type: "shopper", x: player.position.x - 11, z: player.position.z - 19, yaw: Math.PI },
    { type: "sitter", x: player.position.x - 18, z: player.position.z - 6.66, yaw: 0 },
    { type: "sitter", x: 535.34, z: -80, yaw: Math.PI / 2 },
    { type: "sitter", x: 535.34, z: 205, yaw: Math.PI / 2 },
    { type: "sitter", x: -328, z: 18.34, yaw: 0 },
    { type: "vendor", x: 568, z: 141.5, yaw: Math.PI },
    { type: "musician", x: 531, z: -248, yaw: Math.PI / 2 },
    { type: "phone", x: -335, z: 130, yaw: Math.PI / 2 },
    { type: "photographer", x: 560, z: -215, yaw: -Math.PI / 2 },
    { type: "sweeper", x: -335, z: -240, yaw: 0 }
  ];

  fixedActors.forEach((activity, index) => {
    const npc = makePedestrian(index, activity.type);
    npc.root.position.set(activity.x, 0, activity.z);
    npc.direction = activity.yaw ?? 0;
    npc.partner = activity.partner;
    pedestrians.push(npc);
    world.add(npc.root);
  });

  const roamingTypes = ["walker", "jogger", "shopper", "walker", "dogWalker", "jogger", "shopper", "walker"];
  for (let i = 0; i < 22; i++) {
    const npc = makePedestrian(i + fixedActors.length, roamingTypes[i % roamingTypes.length]);
    const spawn = findSidewalkSpawn(i);
    npc.root.position.set(spawn.x, 0, spawn.z);
    npc.direction = spawn.direction;
    npc.speed = npc.type === "jogger" ? 3.1 : npc.type === "shopper" ? 0.9 : 1.35;
    pedestrians.push(npc);
    world.add(npc.root);
  }
}

function addRaceMarkers() {
  const startMaterial = mat("#e8c66c", 0.35, { emissive: "#c9923f", emissiveIntensity: 1.6 });
  const checkpointMaterial = mat("#7ce7dd", 0.3, { emissive: "#2b9d9a", emissiveIntensity: 1.2 });
  const startGate = new THREE.Group();
  mesh(new THREE.TorusGeometry(4.8, 0.28, 8, 28), startMaterial, startGate, 0, 2.7, 0, false);
  startGate.position.copy(race.start);
  startGate.position.y = 0;
  startGate.add(new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 1.2),
    makeSign("COAST SPRINT", "#31514a")
  ));
  startGate.children[startGate.children.length - 1].position.set(0, 5.2, 0);
  world.add(startGate);
  race.startGate = startGate;

  race.gates = race.checkpoints.map((checkpoint, index) => {
    const next = race.checkpoints[(index + 1) % race.checkpoints.length];
    const gate = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(4.2, 0.22, 8, 24), checkpointMaterial, gate, 0, 2.6, 0, false);
    ring.rotation.y = Math.abs(next.x - checkpoint.x) > Math.abs(next.z - checkpoint.z) ? Math.PI / 2 : 0;
    gate.position.copy(checkpoint);
    gate.visible = false;
    world.add(gate);
    return gate;
  });
}

function addFormulaCircuit() {
  const runway = new THREE.Group();
  mesh(new THREE.BoxGeometry(230, 0.05, 22), mat("#343b3a", 0.95), runway, -355, 0.006, -320, false);
  mesh(new THREE.BoxGeometry(230, 0.035, 0.35), mat("#f0eee3"), runway, -355, 0.05, -330.5, false);
  mesh(new THREE.BoxGeometry(230, 0.035, 0.35), mat("#f0eee3"), runway, -355, 0.05, -309.5, false);
  for (let x = -465; x <= -255; x += 15) {
    mesh(new THREE.BoxGeometry(0.45, 0.025, 0.3), mat("#e8e5d9"), runway, x, 0.05, -320, false);
  }
  for (let grid = 0; grid < 6; grid++) {
    for (const zOffset of [-4, 4]) {
      mesh(new THREE.BoxGeometry(4.5, 0.025, 0.28), mat(grid % 2 ? "#f5f2e8" : "#c84c43"), runway,
        -380 - grid * 13, 0.052, -320 + zOffset, false);
    }
  }
  mesh(new THREE.BoxGeometry(0.6, 0.06, 22), mat("#f6d46b"), runway, -360, 0.07, -320, false);
  for (const z of [-10.5, 10.5]) {
    mesh(new THREE.CylinderGeometry(0.22, 0.25, 8, 8), mat("#39433e"), runway, -360, 4, -320 + z, false);
  }
  mesh(new THREE.BoxGeometry(0.5, 0.35, 21), mat("#4e5e50"), runway, -360, 7.4, -320, false);
  const startSign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.5), makeSign("FORMULA START / FINISH", "#31514a"));
  startSign.position.set(-360, 7.4, -320);
  startSign.rotation.y = Math.PI / 2;
  runway.add(startSign);
  world.add(runway);

  const start = new THREE.Group();
  mesh(new THREE.TorusGeometry(5.2, 0.3, 8, 28), mat("#ffd86b", 0.3, {
    emissive: "#c9923f",
    emissiveIntensity: 1.5
  }), start, 0, 2.8, 0, false);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.25), makeSign("FORMULA GRAND PRIX", "#31514a"));
  banner.position.set(0, 5.4, 0);
  start.add(banner);
  start.position.copy(formulaRace.start);
  world.add(start);
  formulaRace.startGate = start;

  formulaRace.gates = formulaRace.checkpoints.map((point, index) => {
    const gate = new THREE.Group();
    const ring = mesh(new THREE.TorusGeometry(4.6, 0.2, 8, 24), mat("#7ce7dd", 0.3, {
      emissive: "#2b9d9a",
      emissiveIntensity: 1.2
    }), gate, 0, 2.6, 0, false);
    const next = formulaRace.checkpoints[(index + 1) % formulaRace.checkpoints.length];
    ring.rotation.y = Math.abs(next.x - point.x) > Math.abs(next.z - point.z) ? Math.PI / 2 : 0;
    gate.position.copy(point);
    gate.visible = false;
    world.add(gate);
    return gate;
  });

  const curbPoints = [];
  for (let segment = 0; segment < formulaRace.checkpoints.length - 1; segment++) {
    const from = formulaRace.checkpoints[segment];
    const to = formulaRace.checkpoints[segment + 1];
    const length = distanceTo(from, to);
    const steps = Math.floor(length / 11);
    for (let index = 0; index < steps; index++) {
      const t = index / steps;
      curbPoints.push({
        x: THREE.MathUtils.lerp(from.x, to.x, t),
        z: THREE.MathUtils.lerp(from.z, to.z, t),
        yaw: Math.abs(to.x - from.x) > Math.abs(to.z - from.z) ? Math.PI / 2 : 0,
        color: (index + segment) % 2 ? "#f2eee1" : "#c84c43"
      });
    }
  }
  for (const point of curbPoints) {
    const strip = mesh(new THREE.BoxGeometry(0.42, 0.035, 7), mat(point.color), world, point.x, 0.012, point.z, false);
    strip.rotation.y = point.yaw;
  }
}

function createPrison() {
  const room = prison.scene;
  const floor = mesh(new THREE.BoxGeometry(18, 0.3, 18), mat("#69726b"), room, 0, -0.2, 0, false);
  floor.receiveShadow = true;
  const wall = mat("#9a9c8b");
  mesh(new THREE.BoxGeometry(18, 5.8, 0.35), wall, room, 0, 2.6, -8.8, false);
  mesh(new THREE.BoxGeometry(0.35, 5.8, 18), wall, room, -8.8, 2.6, 0, false);
  mesh(new THREE.BoxGeometry(0.35, 5.8, 18), wall, room, 8.8, 2.6, 0, false);
  mesh(new THREE.BoxGeometry(18, 5.8, 0.35), wall, room, 0, 2.6, 8.8, false);
  mesh(new THREE.BoxGeometry(18, 0.35, 18), mat("#555f58"), room, 0, 5.5, 0, false);
  mesh(new THREE.BoxGeometry(4.6, 0.5, 1.8), mat("#826b53"), room, -3.2, 0.9, -4.5, false);
  mesh(new THREE.BoxGeometry(4.6, 0.16, 1.8), mat("#c1b394"), room, -3.2, 1.25, -4.5, false);
  mesh(new THREE.BoxGeometry(0.45, 1.6, 1.1), mat("#59645c"), room, 4.7, 0.8, -5.8, false);
  const bars = mat("#343a38", 0.35, { metalness: 0.42 });
  for (let index = 0; index < 17; index++) {
    mesh(new THREE.CylinderGeometry(0.065, 0.065, 4.8, 8), bars, room, -4.8 + index * 0.6, 2.3, 2.6, false);
  }
  mesh(new THREE.BoxGeometry(10.2, 0.14, 0.14), bars, room, 0, 4.65, 2.6, false);
  mesh(new THREE.BoxGeometry(10.2, 0.14, 0.14), bars, room, 0, 0.18, 2.6, false);
  const lamp = new THREE.PointLight("#ffe4b1", 20, 32);
  lamp.position.set(0, 4.9, -1.5);
  room.add(lamp, new THREE.HemisphereLight("#d9e3ce", "#394139", 1.5));
  room.visible = false;
  scene.add(room);
}

function makeCar(x, z, yaw, seed, police = false, type = "sedan") {
  const specs = {
    sedan: { width: 2.1, length: 4.5, height: 1.05, bodyY: 0.76, topSpeed: 62, boostSpeed: 82, acceleration: 42, mode: "road" },
    sports: { width: 2.05, length: 4.8, height: 0.86, bodyY: 0.68, topSpeed: 80, boostSpeed: 104, acceleration: 52, mode: "road" },
    formula: { width: 2.25, length: 5.2, height: 0.58, bodyY: 0.52, topSpeed: 94, boostSpeed: 120, acceleration: 58, mode: "road" },
    bus: { width: 2.65, length: 8.2, height: 2.9, bodyY: 1.65, topSpeed: 34, boostSpeed: 42, acceleration: 20, mode: "road" },
    bicycle: { width: 0.8, length: 2.0, height: 1.45, bodyY: 0.6, topSpeed: 18, boostSpeed: 25, acceleration: 15, mode: "road" },
    tank: { width: 3.2, length: 6.4, height: 1.75, bodyY: 0.94, topSpeed: 22, boostSpeed: 28, acceleration: 17, mode: "road" },
    boat: { width: 2.8, length: 6.4, height: 1.35, bodyY: 0.74, topSpeed: 36, boostSpeed: 48, acceleration: 25, mode: "water" },
    helicopter: { width: 2.3, length: 5.4, height: 2.0, bodyY: 1.45, topSpeed: 52, boostSpeed: 68, acceleration: 28, mode: "air" },
    train: { width: 3.0, length: 12, height: 3.2, bodyY: 1.8, topSpeed: 46, boostSpeed: 54, acceleration: 25, mode: "rail" }
  };
  const spec = specs[type] ?? specs.sedan;
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = yaw;
  const color = police ? "#e4e6dc" : type === "formula" ? "#d44838" : ["#b84f47", "#427f80", "#d6a64f", "#d8d2bb", "#6a7892", "#739165"][seed % 6];
  const paint = mat(color, 0.42, { metalness: 0.12 });
  const glass = mat("#9bc4bc", 0.2, { metalness: 0.22 });
  const wheels = [];
  const sirens = [];

  if (type === "bicycle") {
    const frame = mat("#e6bc51", 0.4, { metalness: 0.35 });
    const addBeam = (a, b, radius = 0.045) => {
      const start = new THREE.Vector3(...a);
      const end = new THREE.Vector3(...b);
      const delta = end.clone().sub(start);
      const center = start.clone().add(end).multiplyScalar(0.5);
      const beam = mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 7), frame, root, center.x, center.y, center.z, false);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    };
    for (const wheelZ of [-0.66, 0.66]) {
      const wheel = mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 18), mat("#272b2a", 0.8), root, 0, 0.5, wheelZ, false);
      wheel.rotation.y = Math.PI / 2;
      wheels.push(wheel);
    }
    addBeam([0, 0.5, -0.66], [0, 0.5, 0.66]);
    addBeam([0, 0.5, -0.66], [0, 0.98, 0.12]);
    addBeam([0, 0.5, 0.66], [0, 0.98, 0.12]);
    addBeam([0, 0.98, 0.12], [0, 0.96, -0.5]);
    addBeam([0, 0.98, 0.12], [0, 1.27, 0.72]);
    mesh(new THREE.BoxGeometry(0.42, 0.08, 0.18), mat("#282a28"), root, 0, 1.0, -0.5, false);
  } else if (type === "helicopter") {
    mesh(new THREE.SphereGeometry(0.82, 16, 12), paint, root, 0, 1.4, 0.25);
    mesh(new THREE.SphereGeometry(0.58, 16, 12), glass, root, 0, 1.72, -0.56, false);
    const tail = mesh(new THREE.CylinderGeometry(0.11, 0.18, 3.0, 8), paint, root, 0, 1.5, 2.0);
    tail.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const skid = mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 7), mat("#343a38"), root, side * 0.75, 0.36, 0.2, false);
      skid.rotation.z = Math.PI / 2;
    }
    const rotor = new THREE.Group();
    mesh(new THREE.BoxGeometry(0.22, 0.035, 8), mat("#252927"), rotor, 0, 0, 0, false);
    mesh(new THREE.BoxGeometry(7.5, 0.035, 0.22), mat("#252927"), rotor, 0, 0.02, 0, false);
    rotor.position.set(0, 2.5, 0.25);
    root.add(rotor);
    root.userData.rotor = rotor;
    root.userData.tailRotor = mesh(new THREE.BoxGeometry(0.1, 1.1, 0.08), mat("#252927"), root, 0, 1.5, 3.3, false);
  } else if (type === "boat") {
    mesh(new RoundedBoxGeometry(2.8, 0.75, 6.4, 4, 0.3), paint, root, 0, 0.45, 0);
    mesh(new THREE.ConeGeometry(1.4, 2.4, 4), paint, root, 0, 0.35, -2.0).rotation.x = -Math.PI / 2;
    mesh(new RoundedBoxGeometry(1.7, 0.9, 2.4, 3, 0.18), glass, root, 0, 1.2, -0.1, false);
    mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), mat("#f3eee0"), root, 0, 1.85, 1.35);
  } else {
    mesh(new RoundedBoxGeometry(spec.width, spec.height, spec.length, 4, Math.min(0.28, spec.height * 0.22)), paint, root, 0, spec.bodyY, 0);
    const isLarge = type === "bus" || type === "train";
    const cabinWidth = isLarge ? spec.width * 0.82 : type === "tank" ? 1.8 : type === "formula" ? 0.85 : spec.width * 0.82;
    const cabinLength = isLarge ? spec.length * 0.72 : type === "tank" ? 2.1 : type === "formula" ? 1.35 : spec.length * 0.52;
    const cabinHeight = isLarge ? 2.35 : type === "tank" ? 0.9 : type === "formula" ? 0.38 : spec.height * 0.78;
    const cabinY = isLarge ? 2.65 : type === "tank" ? 1.95 : type === "formula" ? 0.93 : spec.bodyY + spec.height * 0.55;
    mesh(new RoundedBoxGeometry(cabinWidth, cabinHeight, cabinLength, 3, 0.2), type === "tank" ? mat("#68705a") : glass, root, 0, cabinY, 0.05, false);
    if (isLarge) {
      const windowCount = type === "bus" ? 5 : 8;
      for (let index = 0; index < windowCount; index++) {
        const windowZ = -spec.length * 0.38 + index * (spec.length * 0.76 / (windowCount - 1));
        mesh(new THREE.BoxGeometry(spec.width * 0.82, 0.76, 0.035), glass, root, 0, 2.65, windowZ, false);
      }
    }
    if (type === "tank") {
      for (const side of [-1, 1]) {
        mesh(new RoundedBoxGeometry(0.42, 0.76, spec.length * 0.88, 3, 0.15), mat("#343b34"), root, side * 1.55, 0.62, 0);
      }
      mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.55, 12), mat("#727b62"), root, 0, 2.1, 0.25);
      const barrel = mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.7, 8), mat("#535a4a"), root, 0, 2.25, -1.55);
      barrel.rotation.x = Math.PI / 2;
    }
    if (type === "formula") {
      mesh(new THREE.BoxGeometry(2.8, 0.12, 0.55), mat("#262a2b"), root, 0, 0.6, -2.6);
      mesh(new THREE.BoxGeometry(2.4, 0.12, 0.45), mat("#262a2b"), root, 0, 0.75, 2.55);
    }
    const axlePositions = isLarge
      ? [-spec.length * 0.34, -spec.length * 0.12, spec.length * 0.12, spec.length * 0.34]
      : [-spec.length * 0.34, spec.length * 0.34];
    for (const wheelX of [-spec.width * 0.42, spec.width * 0.42]) {
      for (const wheelZ of axlePositions) {
        const radius = type === "tank" ? 0.42 : type === "formula" ? 0.46 : 0.38;
        const wheel = mesh(new THREE.CylinderGeometry(radius, radius, 0.28, 14), mat("#202322"), root, wheelX, type === "tank" ? 0.58 : 0.48, wheelZ);
        wheel.rotation.z = Math.PI / 2;
        wheels.push(wheel);
      }
    }
  }

  const headlightMat = mat("#fff0bd", 0.3, { emissive: "#ffda89", emissiveIntensity: 0.35 });
  if (type !== "bicycle" && type !== "helicopter" && type !== "boat") {
    for (const wheelX of [-spec.width * 0.32, spec.width * 0.32]) {
      mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), headlightMat, root, wheelX, spec.bodyY, -spec.length * 0.49, false);
      mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), mat("#b8433d"), root, wheelX, spec.bodyY, spec.length * 0.49, false);
    }
  }
  if (police) {
    sirens.push(mesh(new THREE.BoxGeometry(0.55, 0.18, 0.3), mat("#ff3d50", 0.25, { emissive: "#ff2439", emissiveIntensity: 1.6 }), root, -0.35, 2.08, 0, false));
    sirens.push(mesh(new THREE.BoxGeometry(0.55, 0.18, 0.3), mat("#4b8dff", 0.25, { emissive: "#286bff", emissiveIntensity: 1.6 }), root, 0.35, 2.08, 0, false));
  }
  return {
    root, wheels, sirens, police, type, spec, speed: 0, yaw, occupied: false,
    condition: 100,
    railZ: type === "train" ? z : null,
    railMinX: type === "train" ? -570 : null,
    railMaxX: type === "train" ? 570 : null,
    traffic: !police && type === "sedan" && seed % 3 !== 0,
    cruiseSpeed: 8 + (seed % 6)
  };
}

function makePedestrian(seed, type = "walker") {
  const root = new THREE.Group();
  const shirts = ["#d9aa67", "#81956e", "#c77f70", "#67918c", "#e0d6bb", "#9d81a9", "#6687a0", "#bc8e65"];
  const pantsPalette = ["#344340", "#4b4d43", "#41485b", "#675345", "#3b5549"];
  const skinTone = ["#c18c6b", "#9a684e", "#d1a17f", "#81543f"][seed % 4];
  const shirtColor = type === "vendor" ? "#d6c69d" : shirts[seed % shirts.length];
  const shirt = mat(shirtColor);
  const skin = mat(skinTone);
  const pants = mat(pantsPalette[(seed * 3) % pantsPalette.length]);
  const hair = mat(["#302820", "#6a4934", "#262b2c", "#9a7652"][seed % 4]);
  const shoes = mat(seed % 2 ? "#e4d7ba" : "#343735");
  const torsoY = type === "sitter" ? 0.94 : 1.04;
  const headY = type === "sitter" ? 1.39 : 1.55;

  mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 10), skin, root, 0, torsoY + 0.38, 0);
  mesh(new THREE.CapsuleGeometry(0.21, 0.3, 4, 10), shirt, root, 0, torsoY, 0);
  const head = mesh(new THREE.SphereGeometry(0.17, 16, 12), skin, root, 0, headY, -0.015);
  head.scale.set(0.9, 1.08, 0.92);
  const hairCap = mesh(new THREE.SphereGeometry(0.17, 12, 8), hair, root, 0, headY + 0.1, 0.015, false);
  hairCap.scale.set(1, 0.55, 0.95);
  const eyes = mat("#332d29", 0.6);
  for (const eyeX of [-0.055, 0.055]) mesh(new THREE.SphereGeometry(0.018, 8, 6), eyes, root, eyeX, headY + 0.005, -0.165, false);
  mesh(new THREE.SphereGeometry(0.035, 8, 6), skin, root, 0, headY - 0.045, -0.17, false);

  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.23, torsoY + 0.25, 0);
    root.add(arm);
    mesh(new THREE.CapsuleGeometry(0.07, 0.27, 4, 8), shirt, arm, 0, -0.18, 0);
    mesh(new THREE.SphereGeometry(0.065, 9, 7), skin, arm, 0, -0.4, -0.01);
    arms.push(arm);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12, type === "sitter" ? 0.58 : 0.72, 0);
    root.add(leg);
    mesh(new THREE.CapsuleGeometry(0.08, 0.34, 4, 8), pants, leg, 0, -0.25, 0);
    mesh(new THREE.BoxGeometry(0.17, 0.09, 0.27), shoes, leg, 0, -0.5, -0.045);
    if (type === "sitter") leg.rotation.x = Math.PI / 2;
    legs.push(leg);
  }

  if (type === "vendor") {
    mesh(new THREE.BoxGeometry(0.31, 0.35, 0.035), mat("#f0e2c6"), root, 0, torsoY - 0.06, -0.22, false);
  } else if (type === "jogger") {
    mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), mat("#ef906f"), root, 0, headY + 0.07, 0, false);
    mesh(new THREE.BoxGeometry(0.32, 0.38, 0.22), mat("#554d3c"), root, 0, 1.02, 0.22);
  } else if (type === "phone") {
    mesh(new THREE.BoxGeometry(0.08, 0.14, 0.035), mat("#293a43"), arms[1], 0, -0.34, -0.1, false);
  } else if (type === "photographer") {
    mesh(new THREE.BoxGeometry(0.22, 0.15, 0.16), mat("#343a36"), arms[1], 0, -0.34, -0.12, false);
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), mat("#a8b8b2", 0.25), arms[1], 0, -0.34, -0.205, false);
  } else if (type === "musician") {
    const guitar = new THREE.Group();
    const body = mesh(new THREE.SphereGeometry(0.24, 12, 10), mat("#bd7549"), guitar, 0, 0, 0);
    body.scale.set(0.76, 1.15, 0.34);
    mesh(new THREE.BoxGeometry(0.1, 0.67, 0.07), mat("#775238"), guitar, 0.01, 0.4, 0);
    guitar.position.set(0.28, 0.95, -0.17);
    guitar.rotation.z = -0.22;
    root.add(guitar);
    root.userData.guitar = guitar;
  } else if (type === "sweeper") {
    const broom = new THREE.Group();
    const handle = mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.25, 6), mat("#795a3a"), broom, 0, 0.55, 0);
    handle.rotation.z = -0.28;
    mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.22, 8), mat("#ba9d67"), broom, -0.18, -0.05, 0);
    broom.position.set(-0.45, 0.05, -0.12);
    root.add(broom);
    root.userData.broom = broom;
  } else if (type === "dogWalker") {
    const dog = new THREE.Group();
    mesh(new THREE.SphereGeometry(0.27, 12, 8), mat("#b77c50"), dog, 0, 0.38, 0);
    mesh(new THREE.SphereGeometry(0.18, 10, 8), mat("#c18a5d"), dog, 0.18, 0.52, -0.18);
    for (const x of [-0.15, 0.15]) {
      for (const z of [-0.12, 0.12]) mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.27, 6), mat("#8e6043"), dog, x, 0.14, z);
    }
    dog.position.set(0.8, 0, 0.28);
    root.add(dog);
    root.userData.dog = dog;
  }

  return {
    root,
    name: ["Nova", "Mia", "Leo", "Kai", "Ari", "Noah", "Zoe", "Ivy", "Luca", "Rae"][Math.abs(seed) % 10],
    type,
    shirt,
    head,
    legs,
    arms,
    direction: 0,
    speed: 1.2,
    phase: seed * 0.71,
    actionTimer: 1 + (seed % 4) * 0.4,
    pause: 0,
    panic: 0,
    stumble: 0,
    stumbleSide: 1,
    partner: null
  };
}

function findSidewalkSpawn(seed) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const laneX = roadX[1 + (seed + attempt) % (roadX.length - 2)];
    const laneZ = roadZ[1 + (seed + attempt) % (roadZ.length - 2)];
    const along = -500 + ((seed * 173 + attempt * 97) % 1000);
    const side = (seed + attempt) % 2 ? 24 : -24;
    const verticalPath = (seed + attempt) % 3 !== 0;
    const candidate = verticalPath
      ? { x: laneX + side, z: along }
      : { x: along, z: laneZ + side };
    const occupied = pedestrians.some((npc) =>
      Math.hypot(npc.root.position.x - candidate.x, npc.root.position.z - candidate.z) < 7
    ) || crowdAgents.some((npc) =>
      Math.hypot(npc.root.position.x - candidate.x, npc.root.position.z - candidate.z) < 7
    );
    if (canWalkTo(candidate.x, candidate.z) && !occupied) {
      return { ...candidate, direction: verticalPath ? 0 : Math.PI / 2 };
    }
  }
  return { x: 24 + seed * 0.3, z: 24, direction: 0 };
}

function addMoreTrees(count = 120) {
  if (treesAdded) return;
  treesAdded = true;
  let state = 74291;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const positions = [];
  for (let attempt = 0; attempt < count * 90 && positions.length < count; attempt++) {
    const x = -545 + random() * 1090;
    const z = -545 + random() * 1090;
    if (roadX.some((lane) => Math.abs(x - lane) < 24) || roadZ.some((lane) => Math.abs(z - lane) < 24)) continue;
    if (!canWalkTo(x, z) || positions.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 13)) continue;
    positions.push({ x, z, scale: 0.72 + random() * 0.58 });
  }
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.34, 4.2, 7),
    mat("#745b42"),
    positions.length
  );
  const canopy = new THREE.InstancedMesh(
    new THREE.SphereGeometry(2.2, 9, 7),
    mat("#54774b"),
    positions.length
  );
  const canopyLight = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.35, 8, 6),
    mat("#6a8955"),
    positions.length
  );
  const transform = new THREE.Object3D();
  positions.forEach((tree, index) => {
    transform.position.set(tree.x, 2.1 * tree.scale, tree.z);
    transform.scale.setScalar(tree.scale);
    transform.rotation.set(0, random() * Math.PI * 2, 0);
    transform.updateMatrix();
    trunk.setMatrixAt(index, transform.matrix);
    transform.position.y = 5 * tree.scale;
    transform.scale.set(tree.scale * (0.85 + random() * 0.25), tree.scale, tree.scale * (0.85 + random() * 0.25));
    transform.updateMatrix();
    canopy.setMatrixAt(index, transform.matrix);
    transform.position.y = 5.7 * tree.scale;
    transform.position.x += 0.8 * tree.scale;
    transform.scale.setScalar(tree.scale * 0.72);
    transform.updateMatrix();
    canopyLight.setMatrixAt(index, transform.matrix);
  });
  for (const treeMesh of [trunk, canopy, canopyLight]) {
    treeMesh.instanceMatrix.needsUpdate = true;
    treeMesh.castShadow = false;
    treeMesh.receiveShadow = false;
    world.add(treeMesh);
  }
}

function addRailLine() {
  const railMaterial = mat("#4b504c", 0.4, { metalness: 0.65 });
  const sleeperMaterial = mat("#765e42");
  for (const offset of [-1.25, 1.25]) {
    mesh(new THREE.BoxGeometry(1160, 0.14, 0.14), railMaterial, world, 0, 0.16, -320 + offset, false);
  }
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.12, 4), sleeperMaterial, 145);
  const transform = new THREE.Object3D();
  for (let index = 0; index < 145; index++) {
    transform.position.set(-568 + index * 7.9, 0.06, -320);
    transform.updateMatrix();
    ties.setMatrixAt(index, transform.matrix);
  }
  ties.instanceMatrix.needsUpdate = true;
  ties.castShadow = false;
  world.add(ties);
}

function createCrowdGeometry(shirtColor) {
  const parts = [
    { geometry: new THREE.CapsuleGeometry(0.21, 0.34, 3, 7), color: shirtColor, position: [0, 1.08, 0] },
    { geometry: new THREE.SphereGeometry(0.15, 9, 7), color: "#c18c6b", position: [0, 1.58, 0] },
    { geometry: new THREE.CapsuleGeometry(0.075, 0.38, 2, 6), color: "#394440", position: [-0.12, 0.42, 0] },
    { geometry: new THREE.CapsuleGeometry(0.075, 0.38, 2, 6), color: "#394440", position: [0.12, 0.42, 0] },
    { geometry: new THREE.CapsuleGeometry(0.06, 0.34, 2, 6), color: shirtColor, position: [-0.28, 1.03, 0] },
    { geometry: new THREE.CapsuleGeometry(0.06, 0.34, 2, 6), color: shirtColor, position: [0.28, 1.03, 0] }
  ];
  const geometries = parts.map((part) => {
    const transform = new THREE.Object3D();
    transform.position.set(...part.position);
    if (part.position[0] < -0.2) transform.rotation.z = -0.2;
    if (part.position[0] > 0.2) transform.rotation.z = 0.2;
    transform.updateMatrix();
    part.geometry.applyMatrix4(transform.matrix);
    const color = new THREE.Color(part.color);
    const colors = new Float32Array(part.geometry.attributes.position.count * 3);
    for (let vertex = 0; vertex < part.geometry.attributes.position.count; vertex++) {
      color.toArray(colors, vertex * 3);
    }
    part.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return part.geometry;
  });
  const geometry = mergeGeometries(geometries);
  geometries.forEach((part) => part.dispose());
  if (!geometry) throw new Error("Unable to create the crowd character geometry.");
  geometry.computeVertexNormals();
  return geometry;
}

function createPopulation() {
  const targetCount = Math.max(0, 1000 - pedestrians.length - 1);
  const activities = ["walker", "jogger", "shopper", "phone", "chat", "dancer", "worker", "sitter"];
  const shirts = ["#d9aa67", "#81956e", "#c77f70", "#67918c", "#e0d6bb", "#9d81a9", "#6687a0", "#bc8e65"];
  const names = ["Alex", "Riley", "Morgan", "Sam", "Jordan", "Casey", "Taylor", "Avery", "Jamie", "Cameron", "Robin", "Drew"];
  const crowdSpots = [];
  const seenSpots = new Set();
  const addCrowdSpot = (x, z, direction) => {
    const key = `${Math.round(x)},${Math.round(z)}`;
    if (seenSpots.has(key) || !canWalkTo(x, z, false)) return;
    seenSpots.add(key);
    crowdSpots.push({ x, z, direction });
  };
  for (const laneX of roadX) {
    for (const side of [-1, 1]) {
      for (let z = -540; z <= 540; z += 20) addCrowdSpot(laneX + side * 21, z, 0);
    }
  }
  for (const laneZ of roadZ) {
    for (const side of [-1, 1]) {
      for (let x = -540; x <= 540; x += 20) addCrowdSpot(x, laneZ + side * 21, Math.PI / 2);
    }
  }
  for (let index = 0; index < targetCount; index++) {
    const spawn = crowdSpots[index] ?? {
      x: -540 + (index % 55) * 20,
      z: -520 + Math.floor(index / 55) * 20,
      direction: 0
    };
    const type = activities[index % activities.length];
    crowdAgents.push({
      root: { position: new THREE.Vector3(spawn.x, 0, spawn.z) },
      name: `${names[index % names.length]} ${Math.floor(index / names.length) + 1}`,
      type,
      shirtIndex: index % shirts.length,
      direction: spawn.direction + ((index % 7) - 3) * 0.12,
      speed: type === "jogger" ? 3.2 : type === "shopper" ? 0.85 : 1.25,
      phase: index * 0.53,
      actionTimer: 1 + (index % 8) * 0.31,
      pause: type === "sitter" || type === "phone" ? 2 : 0,
      panic: 0,
      stumble: 0,
      stumbleSide: 1,
      destination: null,
      visitTimer: 0
    });
  }

  const groups = shirts.map((_, shirtIndex) => crowdAgents
    .map((agent, index) => ({ agent, index }))
    .filter(({ agent }) => agent.shirtIndex === shirtIndex));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  for (let shirtIndex = 0; shirtIndex < groups.length; shirtIndex++) {
    const group = groups[shirtIndex];
    if (!group.length) continue;
    const crowd = new THREE.InstancedMesh(createCrowdGeometry(shirts[shirtIndex]), material, group.length);
    crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    crowd.frustumCulled = false;
    crowd.castShadow = false;
    crowd.receiveShadow = false;
    const pose = new THREE.Object3D();
    group.forEach(({ agent }, instanceIndex) => {
      agent.mesh = crowd;
      agent.instanceIndex = instanceIndex;
      pose.position.copy(agent.root.position);
      pose.rotation.y = Math.PI - agent.direction;
      pose.updateMatrix();
      crowd.setMatrixAt(instanceIndex, pose.matrix);
    });
    crowd.instanceMatrix.needsUpdate = true;
    crowdMeshes.push(crowd);
    world.add(crowd);
  }
  document.getElementById("populationCount").textContent =
    `CITY POPULATION · ${pedestrians.length + crowdAgents.length + 1}`;
}

function addWildlife() {
  const species = ["dog", "cat", "dog", "cat", "dog", "cat", "dog", "cat", "dog", "cat", "dog", "cat"];
  for (let index = 0; index < species.length; index++) {
    const spawn = findSidewalkSpawn(index + 430);
    const root = new THREE.Group();
    const fur = mat(species[index] === "dog" ? "#b77c50" : "#6f7372");
    const head = mesh(new THREE.SphereGeometry(0.2, 10, 8), fur, root, 0, 0.48, -0.25);
    mesh(new THREE.SphereGeometry(0.32, 12, 9), fur, root, 0, 0.35, 0.08);
    mesh(new THREE.ConeGeometry(0.08, 0.23, 6), fur, root, -0.12, 0.67, -0.35);
    mesh(new THREE.ConeGeometry(0.08, 0.23, 6), fur, root, 0.12, 0.67, -0.35);
    const legs = [];
    for (const x of [-0.18, 0.18]) {
      for (const z of [-0.12, 0.28]) {
        legs.push(mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.3, 6), fur, root, x, 0.15, z));
      }
    }
    const tail = mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.4, 6), fur, root, 0, 0.5, 0.48);
    root.position.set(spawn.x, 0, spawn.z);
    world.add(root);
    animals.push({ root, head, legs, tail, type: species[index], direction: spawn.direction, phase: index * 0.7, pause: index % 3 });
  }
}

function updateCrowdPopulation(dt, time) {
  if (player.inside || !crowdAgents.length) return;
  const updatedMeshes = new Set();
  const pose = new THREE.Object3D();
  for (const agent of crowdAgents) {
    const position = agent.root.position;
    const distance = Math.hypot(position.x - player.position.x, position.z - player.position.z);
    if (agent.knockedOut) {
      pose.position.copy(position);
      pose.scale.setScalar(0);
      pose.updateMatrix();
      agent.mesh.setMatrixAt(agent.instanceIndex, pose.matrix);
      updatedMeshes.add(agent.mesh);
      continue;
    }
    if (distance > 135) continue;
    agent.phase += dt * (agent.type === "jogger" ? 12 : 6);
    agent.stumble = Math.max(0, agent.stumble - dt);
    agent.panic = Math.max(0, agent.panic - dt);
    agent.actionTimer -= dt;
    agent.visitTimer = Math.max(0, agent.visitTimer - dt);
    agent.serviceTimer = Math.max(0, (agent.serviceTimer ?? 0) - dt);

    if (!agent.brawlTarget && !agent.destination && agent.type === "shopper" && playerBusinesses.length && agent.actionTimer <= 0) {
      const business = getNearest(playerBusinesses, 110, position, (item) => item.door)?.item;
      if (business) {
        agent.destination = business;
        joinBusinessQueue(agent, business);
      }
      agent.actionTimer = 4 + (agent.shirtIndex % 6);
    }
    if (agent.brawlTarget && !agent.brawlTarget.knockedOut) {
      leaveBusinessQueue(agent);
      agent.destination = null;
      const opponent = agent.brawlTarget.root.position;
      agent.direction = Math.atan2(opponent.x - position.x, opponent.z - position.z);
    } else if (agent.destination) {
      const queuePoint = queuePosition(agent.destination, agent);
      const dx = queuePoint.x - position.x;
      const dz = queuePoint.z - position.z;
      if (Math.hypot(dx, dz) < 1.3) {
        if (!agent.servedBusiness) {
          agent.destination.customers++;
          agent.destination.earnings += 18 + (agent.shirtIndex % 5) * 4;
          agent.servedBusiness = true;
          agent.serviceTimer = 2.4;
        }
        agent.pause = Math.max(agent.pause, 0.25);
        if (agent.servedBusiness && agent.serviceTimer <= 0) {
          leaveBusinessQueue(agent);
          agent.destination = null;
          agent.actionTimer = 7 + (agent.shirtIndex % 5);
        }
      } else {
        agent.direction = Math.atan2(dx, dz);
      }
    } else if (agent.panic > 0) {
      agent.direction = Math.atan2(position.x - player.position.x, position.z - player.position.z);
    } else if (agent.pause > 0) {
      agent.pause = Math.max(0, agent.pause - dt);
    } else if (agent.actionTimer <= 0) {
      agent.direction += ((agent.shirtIndex % 3) - 1) * 0.55;
      agent.actionTimer = 2.5 + (agent.shirtIndex % 7) * 0.65;
      if (["shopper", "phone", "sitter", "worker", "chat"].includes(agent.type)) {
        agent.pause = 1.2 + (agent.shirtIndex % 4) * 0.4;
      }
    }
    if (!agent.brawlTarget && agent.stumble <= 0 && (agent.pause <= 0 || agent.destination || agent.panic > 0)) {
      const pace = agent.panic > 0 ? 4 : agent.speed;
      const nextX = position.x + Math.sin(agent.direction) * pace * dt;
      const nextZ = position.z + Math.cos(agent.direction) * pace * dt;
      if (canWalkTo(nextX, nextZ, false)) position.set(nextX, 0, nextZ);
      else agent.direction += Math.PI * 0.63;
    }

    const bounce = agent.stumble > 0 ? 0.02 : Math.abs(Math.sin(agent.phase)) * (agent.type === "sitter" ? 0.005 : 0.035);
    const lean = agent.type === "phone"
      ? 0.14
      : agent.type === "worker" && agent.pause > 0
        ? 0.22
        : agent.type === "dancer"
          ? Math.sin(time * 2 + agent.phase) * 0.16
          : 0;
    pose.position.set(position.x, bounce, position.z);
    pose.rotation.set(
      agent.brawlTarget ? Math.sin(agent.phase * 2) * 0.14 : agent.stumble > 0 ? agent.stumbleSide * 0.2 : lean,
      Math.PI - agent.direction,
      0
    );
    pose.scale.set(1, agent.type === "sitter" ? 0.68 : agent.type === "worker" && agent.pause > 0 ? 0.82 : 1, 1);
    pose.updateMatrix();
    agent.mesh.setMatrixAt(agent.instanceIndex, pose.matrix);
    updatedMeshes.add(agent.mesh);
  }
  updatedMeshes.forEach((crowd) => { crowd.instanceMatrix.needsUpdate = true; });
}

function updateAnimals(dt, time) {
  for (const animal of animals) {
    animal.phase += dt * (animal.type === "cat" ? 5 : 8);
    animal.pause = Math.max(0, animal.pause - dt);
    if (animal.pause <= 0 && Math.random() < dt * 0.14) {
      animal.direction += (Math.random() - 0.5) * 1.8;
      animal.pause = 0.5 + Math.random() * 2;
    }
    const step = (animal.type === "cat" ? 1.5 : 2.1) * dt;
    if (animal.pause <= 0) {
      const nextX = animal.root.position.x + Math.sin(animal.direction) * step;
      const nextZ = animal.root.position.z + Math.cos(animal.direction) * step;
      if (canWalkTo(nextX, nextZ, false)) animal.root.position.set(nextX, 0, nextZ);
      else animal.direction += Math.PI * 0.6;
    }
    animal.root.rotation.y = Math.PI - animal.direction;
    animal.root.position.y = Math.abs(Math.sin(animal.phase)) * 0.025;
    animal.head.rotation.x = animal.type === "cat" ? Math.sin(time * 1.5 + animal.phase) * 0.08 : 0;
    animal.tail.rotation.x = Math.sin(time * 2 + animal.phase) * 0.25;
    animal.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(animal.phase + index * Math.PI / 2) * 0.35; });
  }
}

function addInterior() {
  const floor = mesh(new THREE.BoxGeometry(15, 0.3, 14), mat("#d6ccb1"), interior, 0, -0.2, 0, false);
  floor.receiveShadow = true;
  const wall = mat("#e5dec9");
  mesh(new THREE.BoxGeometry(15, 5.6, 0.35), wall, interior, 0, 2.6, -7, false);
  mesh(new THREE.BoxGeometry(0.35, 5.6, 14), wall, interior, -7.4, 2.6, 0, false);
  mesh(new THREE.BoxGeometry(0.35, 5.6, 14), wall, interior, 7.4, 2.6, 0, false);
  mesh(new THREE.BoxGeometry(5, 5.6, 0.35), wall, interior, -5, 2.6, 7, false);
  mesh(new THREE.BoxGeometry(5, 5.6, 0.35), wall, interior, 5, 2.6, 7, false);
  mesh(new THREE.BoxGeometry(15, 0.35, 14), mat("#4d574b"), interior, 0, 5.35, 0, false);
  mesh(new THREE.BoxGeometry(15.1, 0.12, 14.1), mat("#b8aa89"), interior, 0, 5.02, 0, false);

  const marketFixtures = new THREE.Group();
  const bankFixtures = new THREE.Group();
  const foodFixtures = new THREE.Group();
  interior.add(marketFixtures, bankFixtures, foodFixtures);

  const counter = mesh(new THREE.BoxGeometry(7.5, 1.2, 1.35), mat("#665746"), marketFixtures, 0, 0.6, -2.35);
  counter.castShadow = true;
  mesh(new THREE.BoxGeometry(7.8, 0.12, 1.55), mat("#c6ae7d"), marketFixtures, 0, 1.25, -2.35);
  for (const x of [-5.3, 5.3]) {
    mesh(new THREE.BoxGeometry(1.7, 3.1, 1.8), mat("#768263"), marketFixtures, x, 1.55, -3.1);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        mesh(new THREE.BoxGeometry(0.45, 0.55, 0.5), mat(["#d5a060", "#799d87", "#d18b76"][(row + col) % 3]), marketFixtures, x - 0.38 + col * 0.7, 0.72 + row * 0.75, -2.14);
      }
    }
  }
  mesh(new THREE.BoxGeometry(7.5, 1.2, 1.35), mat("#77715e"), bankFixtures, 0, 0.6, -2.35);
  mesh(new THREE.BoxGeometry(7.8, 0.12, 1.55), mat("#d2c49f"), bankFixtures, 0, 1.25, -2.35);
  mesh(new THREE.BoxGeometry(6.6, 1.05, 0.12), mat("#87aaa0", 0.22, { transparent: true, opacity: 0.74 }), bankFixtures, 0, 2.0, -2.65, false);
  mesh(new THREE.BoxGeometry(1.2, 1.7, 0.7), mat("#42534d"), bankFixtures, 5.4, 0.85, 0.4);
  mesh(new THREE.BoxGeometry(0.8, 0.65, 0.08), mat("#c5f277", 0.3, { emissive: "#c5f277", emissiveIntensity: 0.3 }), bankFixtures, 5.4, 1.15, 0.02, false);
  for (const x of [-3.6, 3.6]) {
    mesh(new THREE.BoxGeometry(1.1, 0.6, 0.9), mat("#718378"), bankFixtures, x, 0.35, 1.1);
    mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), mat("#343a35"), bankFixtures, x - 0.35, 0.85, 1.42);
    mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), mat("#343a35"), bankFixtures, x + 0.35, 0.85, 1.42);
  }
  for (const [x, z] of [[-3.4, -0.5], [3.4, -0.5], [-3.4, 3.2], [3.4, 3.2]]) {
    mesh(new THREE.BoxGeometry(2.2, 0.14, 1.5), mat("#8e6046"), foodFixtures, x, 0.82, z);
    for (const side of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 7), mat("#454a40"), foodFixtures, x + side * 0.7, 0.36, z + 0.35);
    }
    mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.24, 8), mat("#d8c8a9"), foodFixtures, x, 1.0, z);
  }
  mesh(new THREE.BoxGeometry(2.6, 1.1, 0.12), makeSign("DAILY MENU", "#516c48"), foodFixtures, -4.8, 3.55, -6.73, false);
  const interiorSign = mesh(new THREE.BoxGeometry(4.8, 0.9, 0.12), makeSign("NEON COAST", "#31514a"), interior, 0, 3.75, -6.73, false);
  interior.userData.marketFixtures = marketFixtures;
  interior.userData.bankFixtures = bankFixtures;
  interior.userData.foodFixtures = foodFixtures;
  interior.userData.interiorSign = interiorSign;
  const lamp = new THREE.PointLight("#ffe4b1", 32, 24);
  lamp.position.set(0, 4.2, 1);
  interior.add(lamp);
  interior.add(new THREE.HemisphereLight("#fff5db", "#766c53", 1.5));
}

addBench(player.position.x - 18, player.position.z - 7, 0);
addCity();
addMoreTrees();
addRailLine();
addRaceMarkers();
addFormulaCircuit();
addWildlife();
partner = makePedestrian(100, "partner");
partner.shirt.color.set("#55749b");
partner.root.position.set(player.position.x - 5, 0, player.position.z - 3);
partner.root.rotation.y = player.yaw;
world.add(partner.root);
createPopulation();
residentRoster.push(...pedestrians, ...crowdAgents, partner);
addInterior();
createPrison();
interior.visible = false;
playerRoot.position.copy(player.position);
playerRoot.rotation.y = player.yaw;
camera.position.set(player.position.x - 8, 8.5, player.position.z + 19);
camera.lookAt(player.position.x - 8, 1.1, player.position.z);

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  const targetIsInput = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  if (targetIsInput) {
    if (key === "escape") closePanel();
    return;
  }
  if (event.key === "F2" || event.key === "`" || event.key === "~" || event.key === "/") {
    event.preventDefault();
    toggleAdminConsole();
    return;
  }
  if (key.length === 1 && vehicleHotkeys[key] && !event.repeat && !panelOpen && !prison.active) {
    summonVehicle(vehicleHotkeys[key]);
    return;
  }
  keys[key] = true;
  if (key === " ") keys.space = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  if (key === "e" && !event.repeat) interact();
  if (key === "b" && !event.repeat && !panelOpen) startBusinessAtPlayer();
  if (key === "g" && !event.repeat && !panelOpen) firePlayerGun();
  if (key === "escape") closePanel();
});
window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  keys[key] = false;
  if (key === " ") keys.space = false;
});

function toggleAdminConsole() {
  if (!started) {
    showToast("Start exploring before opening the admin console");
    return;
  }
  const consolePanel = document.getElementById("adminConsole");
  if (consolePanel.classList.contains("open")) {
    closePanel();
    return;
  }
  if (panelOpen) closePanel();
  panelOpen = true;
  consolePanel.classList.add("open");
  document.getElementById("adminCommand").focus();
}

function writeAdminOutput(message) {
  const output = document.getElementById("adminOutput");
  output.textContent = `${output.textContent}\n${message}`.slice(-2400);
  output.scrollTop = output.scrollHeight;
}

function runAdminCommand(rawCommand) {
  const [command = "", ...args] = rawCommand.trim().toLowerCase().split(/\s+/);
  if (!command) return;
  switch (command) {
    case "help":
      writeAdminOutput("help | cash add <amount> | heal | wanted <0-3> | spawn <sedan|sports|formula|bus|bicycle|tank|boat|helicopter|train> | tp <start|harbor|grandprix> | jail | release | clear");
      break;
    case "cash": {
      const amount = Number(args[1]);
      if (args[0] !== "add" || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
        writeAdminOutput("Usage: cash add <amount up to 1000000>");
        break;
      }
      player.cash += Math.floor(amount);
      updateMoney();
      writeAdminOutput(`Added ${formatMoney(amount)} to wallet.`);
      break;
    }
    case "heal":
      player.health = 100;
      updateVitals(0);
      writeAdminOutput("Health restored.");
      break;
    case "wanted": {
      const level = Number(args[0]);
      if (!Number.isInteger(level) || level < 0 || level > 3) {
        writeAdminOutput("Usage: wanted <0-3>");
        break;
      }
      wanted = level;
      wantedTimer = level ? 18 : 0;
      document.getElementById("wanted").textContent = level ? `HEAT ${"★".repeat(level)}` : "HEAT 0";
      if (!level) clearPoliceResponse();
      writeAdminOutput(`Heat set to ${level}.`);
      break;
    }
    case "spawn": {
      const aliases = { car: "sedan", heli: "helicopter", f1: "formula" };
      const type = aliases[args[0]] ?? args[0];
      if (!Object.values(vehicleHotkeys).includes(type)) {
        writeAdminOutput("Unknown vehicle. Use spawn with a type listed by help.");
        break;
      }
      summonVehicle(type);
      writeAdminOutput(`${type} delivery requested.`);
      break;
    }
    case "tp": {
      const destinations = {
        start: new THREE.Vector3(145, 0, -70),
        harbor: new THREE.Vector3(560, 0, -70),
        grandprix: formulaRace.start.clone().add(new THREE.Vector3(0, 0, -12))
      };
      const destination = destinations[args[0]];
      if (!destination) {
        writeAdminOutput("Usage: tp <start|harbor|grandprix>");
        break;
      }
      if (prison.active) updatePrison(prison.timer);
      if (player.inside && activePlace) exitBusiness();
      if (player.car) player.car.root.position.copy(destination);
      player.position.copy(destination);
      playerRoot.position.copy(destination);
      playerRoot.rotation.y = player.yaw;
      writeAdminOutput(`Moved to ${args[0]}.`);
      break;
    }
    case "jail":
      if (prison.active) {
        writeAdminOutput("Already in custody.");
      } else {
        if (heist.active) finishHeist(false);
        else beginImprisonment();
        writeAdminOutput("Sent to the local jail.");
      }
      break;
    case "release":
      if (!prison.active) {
        writeAdminOutput("Not in custody.");
      } else {
        updatePrison(prison.timer);
        writeAdminOutput("Released from custody.");
      }
      break;
    case "clear":
      document.getElementById("adminOutput").textContent = "Admin output cleared.";
      break;
    default:
      writeAdminOutput(`Unknown command: ${command}. Type help.`);
  }
}

document.getElementById("adminForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("adminCommand");
  const command = input.value;
  input.value = "";
  writeAdminOutput(`> ${command}`);
  runAdminCommand(command);
});
document.getElementById("adminClose").addEventListener("click", closePanel);

const cameraLabels = ["CAM 01 · FOLLOW", "CAM 02 · CLOSE", "CAM 03 · FIRST"];
document.getElementById("cameraToggle").addEventListener("click", () => {
  cameraMode = (cameraMode + 1) % cameraLabels.length;
  document.getElementById("cameraToggle").textContent = cameraLabels[cameraMode];
  showToast(`Camera view · ${cameraLabels[cameraMode].split(" · ")[1].toLowerCase()}`);
});

function getNearest(items, distanceMax, position = player.position, pointFn = (item) => item.root.position) {
  let found = null;
  let best = distanceMax;
  for (const item of items) {
    const point = pointFn(item);
    const distance = Math.hypot(point.x - position.x, point.z - position.z);
    if (distance < best) {
      best = distance;
      found = item;
    }
  }
  return found ? { item: found, distance: best } : null;
}

const vehicleHotkeys = {
  c: "sedan",
  p: "sports",
  m: "formula",
  u: "bus",
  y: "bicycle",
  k: "tank",
  o: "boat",
  h: "helicopter",
  t: "train"
};

function findVehicleCallSpot(distance) {
  const forwardX = -Math.sin(player.yaw);
  const forwardZ = -Math.cos(player.yaw);
  const sideX = Math.cos(player.yaw);
  const sideZ = -Math.sin(player.yaw);
  const candidates = [
    [forwardX, forwardZ, distance],
    [sideX, sideZ, distance],
    [-sideX, -sideZ, distance],
    [-forwardX, -forwardZ, distance],
    [forwardX + sideX, forwardZ + sideZ, distance + 2],
    [forwardX - sideX, forwardZ - sideZ, distance + 2]
  ];
  for (const [directionX, directionZ, radius] of candidates) {
    const length = Math.hypot(directionX, directionZ) || 1;
    const x = player.position.x + (directionX / length) * radius;
    const z = player.position.z + (directionZ / length) * radius;
    if (canWalkTo(x, z, false) && cars.every((car) => Math.hypot(car.root.position.x - x, car.root.position.z - z) > 5)) {
      return { x, z, yaw: player.yaw };
    }
  }
  return null;
}

function addLocalRail(car) {
  const railGroup = new THREE.Group();
  const railMaterial = mat("#4b504c", 0.4, { metalness: 0.65 });
  const sleeperMaterial = mat("#765e42");
  for (const offset of [-1.25, 1.25]) {
    mesh(new THREE.BoxGeometry(112, 0.14, 0.14), railMaterial, railGroup, 0, 0.16, offset, false);
  }
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.12, 4), sleeperMaterial, 15);
  const transform = new THREE.Object3D();
  for (let index = 0; index < 15; index++) {
    transform.position.set(-52 + index * 7.5, 0.06, 0);
    transform.updateMatrix();
    ties.setMatrixAt(index, transform.matrix);
  }
  ties.instanceMatrix.needsUpdate = true;
  ties.castShadow = false;
  railGroup.add(ties);
  railGroup.position.set(car.root.position.x, 0, car.railZ);
  world.add(railGroup);
  car.railGroup = railGroup;
}

function summonVehicle(type) {
  if (!started || prison.active || player.inside) {
    showToast("Vehicle calls are available outside and after release");
    return;
  }
  if (player.car) exitCar();
  let spawn;
  if (type === "boat") {
    spawn = { x: 581.5, z: THREE.MathUtils.clamp(player.position.z, -540, 500), yaw: -Math.PI / 2 };
  } else if (type === "train") {
    const spot = findVehicleCallSpot(12);
    if (!spot) {
      showToast("No clear space nearby for a train");
      return;
    }
    spawn = { x: spot.x, z: spot.z, yaw: Math.PI / 2 };
  } else {
    spawn = findVehicleCallSpot(type === "bus" || type === "tank" ? 11 : type === "helicopter" ? 10 : 8);
  }
  if (!spawn) {
    showToast("No clear space nearby for that vehicle");
    return;
  }
  let vehicle = summonedVehicles.get(type);
  if (vehicle) {
    vehicle.root.position.set(spawn.x, 0, spawn.z);
    vehicle.root.rotation.y = spawn.yaw;
    vehicle.yaw = spawn.yaw;
    vehicle.speed = 0;
    if (type === "train") {
      vehicle.railZ = spawn.z;
      vehicle.railMinX = Math.max(-570, spawn.x - 56);
      vehicle.railMaxX = Math.min(570, spawn.x + 56);
      vehicle.railGroup.position.set(spawn.x, 0, spawn.z);
    }
    const gap = distanceTo(player.position, vehicle.root.position);
    showToast(gap < 14
      ? `${type.toUpperCase()} delivered nearby · press E to get in`
      : type === "boat"
        ? "Boat dispatched to the harbor · head east to board at the coast"
        : `${type.toUpperCase()} delivery ready nearby · press E to get in`);
    return;
  }
  vehicle = makeCar(spawn.x, spawn.z, spawn.yaw, cars.length + 50, false, type);
  vehicle.traffic = false;
  if (type === "train") {
    vehicle.railZ = spawn.z;
    vehicle.railMinX = Math.max(-570, spawn.x - 56);
    vehicle.railMaxX = Math.min(570, spawn.x + 56);
    addLocalRail(vehicle);
  }
  cars.push(vehicle);
  world.add(vehicle.root);
  const gap = distanceTo(player.position, vehicle.root.position);
  summonedVehicles.set(type, vehicle);
  showToast(gap < 14
    ? `${type.toUpperCase()} delivered nearby · press E to get in`
    : type === "boat"
      ? "Boat dispatched to the harbor · head east to board at the coast"
      : `${type.toUpperCase()} delivery ready nearby · press E to get in`);
}

function interact() {
  if (!started || prison.active) return;
  if (panelOpen) {
    closePanel();
    return;
  }
  if (player.parachuting) return;
  if (player.inside) {
    if (player.position.z > 4.3) {
      exitBusiness();
      return;
    }
    if (Math.hypot(player.position.x, player.position.z + 0.25) < 2.6) {
      openBusiness(activePlace);
      return;
    }
    return;
  }
  if (player.car) {
    if (player.car.type === "formula" && !formulaRace.active && distanceTo(player.position, formulaRace.start) < 18) {
      startFormulaRace();
      return;
    }
    if (!race.active && distanceTo(player.position, race.start) < 14) {
      startRace();
      return;
    }
    exitCar();
    return;
  }

  const nearbyCar = getNearest(cars.filter((car) => !car.occupied), 5.6);
  const nearbyPlace = getNearest(places, 9, player.position, (place) => place.door);
  if (nearbyCar && (!nearbyPlace || nearbyCar.distance < nearbyPlace.distance)) {
    enterCar(nearbyCar.item);
    return;
  }
  if (nearbyPlace) {
    if (nearbyPlace.item.type === "playerBusiness") {
      activePlace = nearbyPlace.item;
      openBusiness(activePlace);
      return;
    }
    enterBusiness(nearbyPlace.item);
    return;
  }
  const nearbyPerson = getNearest(residentRoster.filter((person) => !person.knockedOut), 3.8, player.position, (person) => person.root.position);
  if (nearbyPerson) {
    openConversation(nearbyPerson.item);
    return;
  }
  if (!race.active && distanceTo(player.position, race.start) < 12) {
    showToast("Find a car to enter the Coast Sprint");
  }
}

function enterCar(car) {
  car.occupied = true;
  car.traffic = false;
  car.speed = 0;
  player.car = car;
  player.position.copy(car.root.position);
  if (car.type === "bicycle") {
    scene.remove(playerRoot);
    car.root.add(playerRoot);
    playerRoot.position.set(0, 0.35, 0);
    playerRoot.rotation.y = 0;
    playerRoot.scale.setScalar(0.72);
    playerRoot.visible = true;
  } else {
    playerRoot.visible = false;
  }
  if (partner && !partner.riding && !partner.knockedOut) {
    world.remove(partner.root);
    car.root.add(partner.root);
    partner.root.position.set(0.7, 0.28, 0.15);
    partner.root.rotation.y = 0;
    partner.root.scale.setScalar(0.78);
    partner.riding = true;
  }
  const vehicleNames = {
    sports: "sports car",
    formula: "Formula car",
    bus: "bus",
    bicycle: "bicycle",
    tank: "tank",
    boat: "boat",
    helicopter: "helicopter",
    train: "train"
  };
  const vehicleName = vehicleNames[car.type] ?? "car";
  showToast(car.type === "helicopter"
    ? `${vehicleName} acquired · Q up · Ctrl down · WASD steer / fly`
    : `${vehicleName} acquired · W/S drive · A/D steer`);
}

function exitCar() {
  const car = player.car;
  if (!car) return;
  if (formulaRace.active) {
    formulaRace.active = false;
    formulaRace.gates.forEach((gate) => { gate.visible = false; });
    formulaRace.startGate.visible = true;
    document.getElementById("missionText").textContent = "Free roam · Grand Prix cancelled";
    showToast("Grand Prix cancelled");
  }
  if (race.active) {
    race.active = false;
    race.gates.forEach((gate) => { gate.visible = false; });
    race.startGate.visible = true;
    document.getElementById("missionText").textContent = "Free roam · race cancelled";
    showToast("Race cancelled");
  }
  car.occupied = false;
  const airborneExit = car.type === "helicopter" && car.root.position.y > 1.5;
  player.position.set(
    car.root.position.x + Math.cos(car.yaw) * 2.4,
    airborneExit ? car.root.position.y : 0,
    car.root.position.z + Math.sin(car.yaw) * 2.4
  );
  player.parachuting = airborneExit;
  parachuteRig.visible = airborneExit;
  player.yaw = car.yaw;
  player.car = null;
  if (playerRoot.parent !== scene) {
    playerRoot.parent.remove(playerRoot);
    scene.add(playerRoot);
    playerRoot.scale.setScalar(1);
  }
  playerRoot.visible = true;
  playerRoot.position.copy(player.position);
  playerRoot.rotation.y = player.yaw;
  if (partner?.riding) {
    car.root.remove(partner.root);
    world.add(partner.root);
    partner.root.scale.setScalar(1);
    partner.root.position.set(
      car.root.position.x - Math.cos(car.yaw) * 2.4,
      0,
      car.root.position.z - Math.sin(car.yaw) * 2.4
    );
    partner.riding = false;
  }
  showToast(airborneExit ? "Parachute open · steer with WASD for a safe landing" : "On foot");
}

function enterBusiness(place) {
  if (player.car) return;
  if (place.type === "playerBusiness") {
    activePlace = place;
    openBusiness(place);
    return;
  }
  if (race.active) {
    race.active = false;
    race.gates.forEach((gate) => { gate.visible = false; });
    race.startGate.visible = true;
  }
  if (formulaRace.active) {
    formulaRace.active = false;
    formulaRace.gates.forEach((gate) => { gate.visible = false; });
    formulaRace.startGate.visible = true;
  }
  activePlace = place;
  player.savedPosition.copy(player.position);
  player.inside = true;
  player.position.set(0, 0, 4.4);
  player.yaw = 0;
  playerRoot.position.copy(player.position);
  playerRoot.visible = true;
  world.visible = false;
  interior.visible = true;
  const isBank = place.type === "bank";
  const isFood = place.type === "food";
  interior.userData.marketFixtures.visible = !isBank && !isFood;
  interior.userData.bankFixtures.visible = isBank;
  interior.userData.foodFixtures.visible = isFood;
  const oldSignMaterial = interior.userData.interiorSign.material;
  oldSignMaterial.map?.dispose();
  oldSignMaterial.dispose();
  interior.userData.interiorSign.material = makeSign(place.name, isBank ? "#31514a" : "#516c48");
  showToast(`Welcome to ${place.name}`);
}

function exitBusiness() {
  closePanel();
  player.inside = false;
  player.position.copy(activePlace.door).add(new THREE.Vector3(0, 0, 3));
  playerRoot.position.copy(player.position);
  if (partner && !partner.riding) {
    partner.root.position.set(player.position.x - 2, 0, player.position.z + 1);
  }
  world.visible = true;
  interior.visible = false;
  showToast("Back on the street");
  activePlace = null;
}

function openBusiness(place) {
  if (!place) return;
  panelOpen = true;
  const bank = place.type === "bank";
  const food = place.type === "food";
  const playerBusiness = place.type === "playerBusiness";
  document.getElementById("panelTag").textContent = playerBusiness ? "YOUR BUSINESS" : bank ? "PERSONAL BANKING" : food ? "FRESH FROM THE GRILL" : "COASTAL GOODS";
  document.getElementById("panelTitle").textContent = place.name;
  document.getElementById("panelCopy").textContent = bank
    ? `${place.description} Wallet ${formatMoney(player.cash)} · account ${formatMoney(player.bank)}.`
    : playerBusiness
      ? `${place.description} Customers served: ${place.customers}.`
    : `${place.description} Wallet ${formatMoney(player.cash)}.`;
  document.getElementById("shopOptions").style.display = bank || food || playerBusiness ? "none" : "grid";
  document.getElementById("foodOptions").style.display = food ? "grid" : "none";
  document.getElementById("bankOptions").style.display = bank ? "block" : "none";
  document.getElementById("businessOptions").style.display = playerBusiness ? "block" : "none";
  document.getElementById("businessStats").textContent = playerBusiness
    ? `${place.customers} customers · ${formatMoney(place.earnings)} ready to collect`
    : "";
  document.getElementById("heistButton").style.display = place.type === "shop" && !heist.active ? "block" : "none";
  document.getElementById("businessPanel").classList.add("open");
}

function openConversation(person) {
  const conversations = {
    partner: "I'm right here. Want to explore the coast together?",
    jogger: "Great weather for a run. Keep moving and you'll see more of the city.",
    shopper: "I'm checking out the local spots. This neighborhood keeps changing.",
    vendor: "Fresh fruit today. Take a look at the stall when you have a minute.",
    musician: "Every street needs a soundtrack. What do you think of this one?",
    phone: "Sorry, just finishing a quick message. Have a good one!",
    photographer: "The light over the water is perfect right now.",
    sitter: "I'm taking a break and enjoying the view.",
    dogWalker: "The little one loves meeting new people.",
    default: "Nice day out here. Hope you're enjoying the neighborhood."
  };
  document.getElementById("conversationName").textContent = person.name ?? "Resident";
  document.getElementById("conversationText").textContent = conversations[person.type] ?? conversations.default;
  document.getElementById("conversationPanel").classList.add("open");
  panelOpen = true;
}

function startBusinessAtPlayer() {
  if (!started || prison.active || player.inside || player.car || player.parachuting) {
    showToast("Step outside and leave your vehicle to start a business");
    return;
  }
  const front = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const door = player.position.clone().addScaledVector(front, 5);
  if (!canWalkTo(door.x, door.z, false) || places.some((place) => distanceTo(place.door, door) < 14)) {
    showToast("That spot is blocked. Try an open sidewalk or plaza");
    return;
  }
  const number = playerBusinesses.length + 1;
  const name = `COAST KIOSK ${number}`;
  const stall = new THREE.Group();
  mesh(new RoundedBoxGeometry(3.2, 1.0, 1.5, 3, 0.18), mat("#8e6046"), stall, 0, 0.65, 0);
  mesh(new THREE.BoxGeometry(3.5, 0.14, 1.8), mat("#d6bd8b"), stall, 0, 1.2, 0);
  mesh(new THREE.BoxGeometry(3.8, 0.2, 2.2), mat("#66805b"), stall, 0, 2.25, 0);
  for (const x of [-1.6, 1.6]) {
    mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.2, 7), mat("#594733"), stall, x, 1.1, 0);
  }
  mesh(new THREE.BoxGeometry(3.3, 0.62, 0.12), makeSign(name, "#31514a"), stall, 0, 2.75, -0.78, false);
  stall.position.set(door.x, 0, door.z);
  stall.rotation.y = player.yaw;
  world.add(stall);
  const business = {
    name,
    type: "playerBusiness",
    description: "A neighborhood pop-up you built yourself. Local shoppers can stop by and support it.",
    x: door.x,
    z: door.z,
    door: door.clone(),
    root: stall,
    customers: 0,
    earnings: 0,
    queueSlots: []
  };
  places.push(business);
  playerBusinesses.push(business);
  showToast(`${name} is open. Shoppers will stop by as the word gets around.`);
}

function closePanel() {
  if (!panelOpen) return;
  panelOpen = false;
  document.getElementById("businessPanel").classList.remove("open");
  document.getElementById("conversationPanel").classList.remove("open");
  document.getElementById("adminConsole").classList.remove("open");
}

function firePlayerGun() {
  if (!started || prison.active || player.inside || player.car || player.parachuting) return;
  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const target = residentRoster
    .filter((person) => !person.knockedOut)
    .map((person) => {
      const offset = person.root.position.clone().sub(player.position);
      const distance = offset.length();
      return { person, offset, distance, alignment: distance ? offset.normalize().dot(forward) : -1 };
    })
    .filter((candidate) => candidate.distance < 65 && candidate.alignment > 0.97)
    .sort((a, b) => a.distance - b.distance)[0];
  if (!target) {
    showToast("No resident in your sights · aim with your movement direction");
    return;
  }

  const origin = playerRoot.localToWorld(new THREE.Vector3(0.31, 1.03, -0.42));
  const impact = target.person.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
  const geometry = new THREE.BufferGeometry().setFromPoints([origin, impact]);
  const tracer = new THREE.Line(geometry, new THREE.LineBasicMaterial({
    color: "#ffd879",
    transparent: true,
    opacity: 0.9
  }));
  world.add(tracer);
  playerShots.push({ line: tracer, life: 0.11 });
  knockOutResident(target.person);
  setHeat(3);
  startPoliceResponse();
  showToast(`${target.person.name ?? "Resident"} is down · police dispatched`);
}

function knockOutResident(person) {
  leaveBusinessQueue(person);
  person.knockedOut = true;
  person.brawlTarget = null;
  if (person.root) person.root.visible = false;
  if (person.mesh && Number.isInteger(person.instanceIndex)) {
    const pose = new THREE.Object3D();
    pose.position.copy(person.root.position);
    pose.scale.setScalar(0);
    pose.updateMatrix();
    person.mesh.setMatrixAt(person.instanceIndex, pose.matrix);
    person.mesh.instanceMatrix.needsUpdate = true;
  }
}

function updatePlayerShots(dt) {
  for (let index = playerShots.length - 1; index >= 0; index--) {
    const shot = playerShots[index];
    shot.life -= dt;
    if (shot.life > 0) continue;
    world.remove(shot.line);
    shot.line.geometry.dispose();
    shot.line.material.dispose();
    playerShots.splice(index, 1);
  }
}

function queuePosition(business, agent) {
  const slot = business.queueSlots.indexOf(agent);
  return business.root.localToWorld(new THREE.Vector3(0, 0, -3.2 - Math.max(0, slot) * 1.25));
}

function leaveBusinessQueue(agent) {
  const business = agent.queuedBusiness;
  if (!business) return;
  const slot = business.queueSlots.indexOf(agent);
  if (slot !== -1) business.queueSlots.splice(slot, 1);
  agent.queuedBusiness = null;
  agent.servedBusiness = false;
}

function joinBusinessQueue(agent, business) {
  if (agent.queuedBusiness === business) return;
  leaveBusinessQueue(agent);
  business.queueSlots.push(agent);
  agent.queuedBusiness = business;
  agent.servedBusiness = false;
}

function formatMoney(value) {
  return "$" + Math.floor(value).toLocaleString("en-US");
}

function distanceTo(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function startRace() {
  if (!player.car) {
    showToast("Get in a car to race");
    return;
  }
  if (race.active) return;
  formulaRace.active = false;
  formulaRace.startGate.visible = true;
  formulaRace.gates.forEach((gate) => { gate.visible = false; });
  race.active = true;
  race.checkpoint = 0;
  race.elapsed = 0;
  race.startGate.visible = false;
  race.gates.forEach((gate, index) => { gate.visible = index === 0; });
  document.getElementById("missionText").textContent = "COAST SPRINT · checkpoint 1 of 8";
  showToast("Coast Sprint started · hit every glowing gate");
}

function startFormulaRace() {
  if (!player.car || player.car.type !== "formula") {
    showToast("Bring a Formula car to the Grand Prix start line");
    return;
  }
  if (formulaRace.active) return;
  race.active = false;
  race.startGate.visible = true;
  race.gates.forEach((gate) => { gate.visible = false; });
  formulaRace.active = true;
  formulaRace.checkpoint = 0;
  formulaRace.elapsed = 0;
  player.car.root.position.set(-386, 0, -320);
  player.car.yaw = -Math.PI / 2;
  player.car.root.rotation.y = player.car.yaw;
  player.car.speed = 0;
  player.position.copy(player.car.root.position);
  player.yaw = player.car.yaw;
  formulaRace.startGate.visible = false;
  formulaRace.gates.forEach((gate, index) => { gate.visible = index === 0; });
  document.getElementById("missionText").textContent = "FORMULA GRAND PRIX · checkpoint 1 of 8";
  showToast("Formula Grand Prix started · follow the red-and-white curbs");
}

function updateFormulaRace(dt) {
  if (!formulaRace.active) {
    if (formulaRace.startGate) formulaRace.startGate.visible = true;
    return;
  }
  if (!player.car || player.car.type !== "formula") {
    formulaRace.active = false;
    formulaRace.gates.forEach((gate) => { gate.visible = false; });
    formulaRace.startGate.visible = true;
    return;
  }
  formulaRace.elapsed += dt;
  const target = formulaRace.checkpoints[formulaRace.checkpoint];
  if (distanceTo(player.position, target) < 10) {
    formulaRace.checkpoint++;
    if (formulaRace.checkpoint >= formulaRace.checkpoints.length) {
      formulaRace.active = false;
      player.cash += 5000;
      updateMoney();
      formulaRace.startGate.visible = true;
      formulaRace.gates.forEach((gate) => { gate.visible = false; });
      document.getElementById("missionText").textContent = "Free roam · Grand Prix complete";
      showToast(`Grand Prix won in ${formatRaceTime(formulaRace.elapsed)} · +$5,000`);
      return;
    }
    showToast(`Grand Prix checkpoint ${formulaRace.checkpoint} of ${formulaRace.checkpoints.length}`);
  }
  formulaRace.gates.forEach((gate, index) => { gate.visible = index === formulaRace.checkpoint; });
  document.getElementById("missionText").textContent =
    `FORMULA GRAND PRIX · checkpoint ${formulaRace.checkpoint + 1} of ${formulaRace.checkpoints.length} · ${Math.ceil(formulaRace.elapsed)}s`;
}

function updateRace(dt) {
  if (!race.active) {
    if (race.startGate) race.startGate.visible = true;
    return;
  }
  race.elapsed += dt;
  const target = race.checkpoints[race.checkpoint];
  if (distanceTo(player.position, target) < 9) {
    race.checkpoint++;
    if (race.checkpoint >= race.checkpoints.length) {
      race.active = false;
      player.cash += 3000;
      updateMoney();
      document.getElementById("missionText").textContent = "Free roam · race complete";
      race.startGate.visible = true;
      race.gates.forEach((gate) => { gate.visible = false; });
      showToast(`Race won in ${formatRaceTime(race.elapsed)} · +$3,000`);
      return;
    }
    showToast(`Checkpoint ${race.checkpoint} of ${race.checkpoints.length}`);
  }
  race.gates.forEach((gate, index) => { gate.visible = index === race.checkpoint; });
  const minutes = Math.floor(race.elapsed / 60);
  document.getElementById("missionText").textContent =
    `COAST SPRINT · checkpoint ${race.checkpoint + 1} of ${race.checkpoints.length} · ${minutes}:${String(Math.floor(race.elapsed % 60)).padStart(2, "0")}`;
}

function formatRaceTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function updateMoney() {
  document.getElementById("cash").textContent = formatMoney(player.cash);
  document.getElementById("bankBalance").textContent = formatMoney(player.bank);
  if (panelOpen) openBusiness(activePlace);
}

function updateVitals(dt) {
  player.hunger = Math.max(0, player.hunger - dt * 0.08);
  if (player.hunger <= 0) player.health = Math.max(0, player.health - dt * 0.35);
  document.getElementById("healthBar").style.width = `${player.health}%`;
  document.getElementById("hungerBar").style.width = `${player.hunger}%`;
  document.getElementById("hungerText").textContent = `${Math.round(player.hunger)}%`;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("visible"), 2300);
}

document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closePanel));
document.querySelectorAll("[data-buy]").forEach((button) => {
  button.addEventListener("click", () => {
    const item = button.dataset.buy;
    const catalog = {
      drink: { price: 250, message: "Energy drink purchased · health restored", action: () => { player.health = Math.min(100, player.health + 35); } },
      tuneup: {
        price: 400,
        message: "Quick tune-up complete",
        action: () => {
          const nearbyCar = getNearest(cars, 18, activePlace.door);
          if (!nearbyCar) {
            showToast("Bring a car to the shop for a tune-up");
            return false;
          }
          nearbyCar.item.condition = 100;
          return true;
        }
      },
      outfit: { price: 600, message: "Coastline jacket purchased", action: () => { player.shirtColor = player.shirtColor === 0x426b5c ? 0x9c5e4d : 0x426b5c; character.shirt.color.setHex(player.shirtColor); } }
    };
    const purchase = catalog[item];
    if (player.cash < purchase.price) {
      showToast("Not enough cash");
      return;
    }
    if (purchase.action() === false) return;
    player.cash -= purchase.price;
    updateMoney();
    showToast(purchase.message);
  });
});

document.querySelectorAll("[data-transfer]").forEach((button) => {
  button.addEventListener("click", () => {
    const amount = Math.floor(Number(document.getElementById("transferAmount").value));
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid amount");
      return;
    }
    if (button.dataset.transfer === "deposit") {
      if (amount > player.cash) {
        showToast("Not enough in your wallet");
        return;
      }
      player.cash -= amount;
      player.bank += amount;
      showToast(`${formatMoney(amount)} deposited`);
    } else {
      if (amount > player.bank) {
        showToast("Not enough in your account");
        return;
      }
      player.bank -= amount;
      player.cash += amount;
      showToast(`${formatMoney(amount)} withdrawn`);
    }
    updateMoney();
  });
});

document.querySelectorAll("[data-eat]").forEach((button) => {
  button.addEventListener("click", () => {
    const menu = {
      plate: { price: 80, hunger: 40, name: "Coast plate" },
      sandwich: { price: 45, hunger: 24, name: "Market sandwich" },
      coffee: { price: 15, hunger: 10, name: "Iced coffee" }
    };
    const meal = menu[button.dataset.eat];
    if (player.cash < meal.price) {
      showToast("Not enough cash for that");
      return;
    }
    player.cash -= meal.price;
    player.hunger = Math.min(100, player.hunger + meal.hunger);
    updateMoney();
    updateVitals(0);
    showToast(`${meal.name} · feeling better`);
  });
});

document.querySelector("[data-heist]").addEventListener("click", startHeist);

function startHeist() {
  if (!activePlace || activePlace.type !== "shop" || heist.active) return;
  heist.active = true;
  heist.timer = 40;
  heist.shotCooldown = 2.5;
  heist.reward = 650 + Math.floor(Math.random() * 501);
  heist.origin.copy(activePlace.door);
  setHeat(2);
  const policePosition = nearestRoadPosition(heist.origin);
  const yaw = Math.atan2(heist.origin.x - policePosition.x, heist.origin.z - policePosition.z);
  heist.police = makeCar(policePosition.x, policePosition.z, yaw, 101, true);
  world.add(heist.police.root);
  closePanel();
  document.getElementById("missionText").textContent = "GET AWAY · lose the heat";
  showToast("Register emptied. Get out and make your escape.");
}

function nearestRoadPosition(position) {
  const candidates = [
    ...roadX.map((x) => new THREE.Vector3(x, 0, THREE.MathUtils.clamp(position.z, -555, 555))),
    ...roadZ.map((z) => new THREE.Vector3(THREE.MathUtils.clamp(position.x, -555, 555), 0, z))
  ];
  candidates.sort((a, b) => distanceTo(a, position) - distanceTo(b, position));
  return candidates.find((candidate) => canWalkTo(candidate.x, candidate.z, false)) ?? candidates[0];
}

function finishHeist(escaped) {
  heist.active = false;
  wanted = 0;
  wantedTimer = 0;
  document.getElementById("wanted").textContent = "HEAT 0";
  document.getElementById("missionText").textContent = "Free roam · find your next stop";
  if (heist.police) {
    world.remove(heist.police.root);
    heist.police.root.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    heist.police = null;
  }
  clearPoliceShots();
  if (escaped) {
    player.cash += heist.reward;
    updateMoney();
    showToast(`Clean getaway · +${formatMoney(heist.reward)}`);
  } else {
    player.cash = Math.max(0, player.cash - 500);
    updateMoney();
    beginImprisonment();
  }
}

function clearPoliceShots() {
  for (const shot of policeShots) {
    world.remove(shot.mesh);
    shot.mesh.geometry.dispose();
    shot.mesh.material.dispose();
  }
  policeShots.length = 0;
}

function beginImprisonment() {
  if (prison.active) return;
  clearPoliceResponse();
  player.parachuting = false;
  parachuteRig.visible = false;
  closePanel();
  prison.active = true;
  prison.timer = 22;
  wanted = 0;
  wantedTimer = 0;
  document.getElementById("wanted").textContent = "HEAT 0";
  player.health = 65;
  player.inside = false;
  activePlace = null;
  race.active = false;
  formulaRace.active = false;
  race.gates.forEach((gate) => { gate.visible = false; });
  formulaRace.gates.forEach((gate) => { gate.visible = false; });
  race.startGate.visible = true;
  formulaRace.startGate.visible = true;
  if (player.car) {
    const car = player.car;
    car.occupied = false;
    if (playerRoot.parent !== scene) {
      playerRoot.parent.remove(playerRoot);
      scene.add(playerRoot);
      playerRoot.scale.setScalar(1);
    }
    player.car = null;
  }
  if (partner?.riding) {
    const parent = partner.root.parent;
    if (parent) parent.remove(partner.root);
    world.add(partner.root);
    partner.root.scale.setScalar(1);
    partner.riding = false;
    partner.root.position.set(-360, 0, 198);
  }
  player.position.set(0, 0, -0.5);
  player.yaw = 0;
  playerRoot.position.copy(player.position);
  playerRoot.rotation.y = player.yaw;
  playerRoot.visible = true;
  playerVelocity = 0;
  keys.w = keys.a = keys.s = keys.d = false;
  world.visible = false;
  interior.visible = false;
  prison.scene.visible = true;
  document.getElementById("wanted").textContent = "HEAT 0";
  document.getElementById("vehicleInfo").classList.remove("visible");
  document.getElementById("interactionHint").classList.remove("visible");
  document.getElementById("prisonStatus").classList.add("visible");
  document.getElementById("missionText").textContent = "IN CUSTODY · serving time";
  showToast("Captured after the heist · transported to the city jail · $500 fine");
  updateVitals(0);
}

function updatePrison(dt) {
  prison.timer = Math.max(0, prison.timer - dt);
  document.getElementById("missionText").textContent =
    `IN CUSTODY · release in ${Math.ceil(prison.timer)}s`;
  document.getElementById("prisonCountdown").textContent =
    `The getaway ended in capture. Automatic release in ${Math.ceil(prison.timer)} seconds.`;
  if (prison.timer > 0) return;
  prison.active = false;
  document.getElementById("prisonStatus").classList.remove("visible");
  prison.scene.visible = false;
  world.visible = true;
  player.position.set(-360, 0, 195);
  player.yaw = Math.PI;
  playerRoot.position.copy(player.position);
  playerRoot.rotation.y = player.yaw;
  playerRoot.visible = true;
  player.health = Math.max(player.health, 65);
  document.getElementById("missionText").textContent = "Free roam · released from custody";
  showToast("Released from custody · keep the peace");
}

window.addEventListener("neon-coast:start", startExploring);
document.getElementById("startBusinessButton").addEventListener("click", startBusinessAtPlayer);
document.getElementById("collectBusinessButton").addEventListener("click", () => {
  if (activePlace?.type !== "playerBusiness") return;
  if (activePlace.earnings <= 0) {
    showToast("No earnings yet. Let the neighborhood discover your spot.");
    return;
  }
  player.cash += activePlace.earnings;
  showToast(`${formatMoney(activePlace.earnings)} collected from ${activePlace.name}`);
  activePlace.earnings = 0;
  updateMoney();
  openBusiness(activePlace);
});

function canWalkTo(x, z, indoor = player.inside) {
  if (Math.abs(x) > 592 || Math.abs(z) > 592) return false;
  if (indoor) return Math.abs(x) < 6.1 && z > -5.7 && z < 5.9;
  return !buildings.some((building) => {
    const dx = x - building.x;
    const dz = z - building.z;
    const localX = Math.cos(building.rotation) * dx + Math.sin(building.rotation) * dz;
    const localZ = -Math.sin(building.rotation) * dx + Math.cos(building.rotation) * dz;
    return Math.abs(localX) < building.width / 2 + 0.55 && Math.abs(localZ) < building.depth / 2 + 0.55;
  });
}

function canVehicleMove(vehicle, x, z) {
  if (vehicle.spec.mode === "water") return x > 578 && x < 1080 && Math.abs(z) < 575;
  if (vehicle.spec.mode === "rail") {
    return Math.abs(z - vehicle.railZ) < 2 && x > vehicle.railMinX && x < vehicle.railMaxX;
  }
  if (vehicle.spec.mode === "air") {
    return Math.abs(x) < 590 && Math.abs(z) < 590;
  }
  return canWalkTo(x, z, false);
}

function resolvePedestrianImpacts(car, startX, startZ, endX, endZ) {
  const segmentX = endX - startX;
  const segmentZ = endZ - startZ;
  const segmentLengthSquared = segmentX * segmentX + segmentZ * segmentZ || 1;
  for (const npc of residentRoster) {
    if (npc.knockedOut) continue;
    if (npc === partner && partner.riding) continue;
    if (npc.stumble > 0) continue;
    const fromStartX = npc.root.position.x - startX;
    const fromStartZ = npc.root.position.z - startZ;
    const projection = THREE.MathUtils.clamp(
      (fromStartX * segmentX + fromStartZ * segmentZ) / segmentLengthSquared,
      0,
      1
    );
    const closestX = startX + segmentX * projection;
    const closestZ = startZ + segmentZ * projection;
    if (Math.hypot(npc.root.position.x - closestX, npc.root.position.z - closestZ) > 1.35) continue;

    const awayX = npc.root.position.x - endX;
    const awayZ = npc.root.position.z - endZ;
    const awayLength = Math.hypot(awayX, awayZ) || 1;
    const pushX = npc.root.position.x + (awayX / awayLength) * 1.1;
    const pushZ = npc.root.position.z + (awayZ / awayLength) * 1.1;
    if (canWalkTo(pushX, pushZ, false)) npc.root.position.set(pushX, 0.05, pushZ);
    npc.direction = Math.atan2(awayX, awayZ);
    npc.panic = 3;
    npc.stumble = 0.55;
    npc.stumbleSide = Math.sign(awayX || 1);
    car.condition = Math.max(0, car.condition - 2.5);
    setHeat(1);
    showToast("Impact! The pedestrian stumbles away");
  }
}

function setHeat(level) {
  wanted = Math.min(3, Math.max(wanted, level));
  wantedTimer = 18;
  document.getElementById("wanted").textContent = `HEAT ${"★".repeat(wanted)}`;
}

function updateHeat(dt) {
  if (heist.active || wanted === 0) return;
  wantedTimer -= dt;
  if (wantedTimer <= 0) {
    wanted = Math.max(0, wanted - 1);
    wantedTimer = 18;
    document.getElementById("wanted").textContent = wanted ? `HEAT ${"★".repeat(wanted)}` : "HEAT 0";
    if (!wanted && !heist.active) clearPoliceResponse();
  }
}

function updatePlayer(dt, time) {
  const forwardInput = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
  const sideInput = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);

  if (player.car) {
    const car = player.car;
    const maxSpeed = (keys.f ? car.spec.boostSpeed : car.spec.topSpeed) * (0.45 + car.condition / 180);
    car.speed += forwardInput * car.spec.acceleration * dt;
    car.speed *= Math.pow(0.994, dt * 60);
    car.speed = THREE.MathUtils.clamp(car.speed, -10, maxSpeed);
    if (car.type === "helicopter") {
      const verticalInput = (keys.q || keys.space ? 1 : 0) - (keys.control ? 1 : 0);
      car.root.position.y = THREE.MathUtils.clamp(
        car.root.position.y + verticalInput * 13 * dt - (verticalInput === 0 && car.root.position.y > 0 ? 1.2 * dt : 0),
        0,
        90
      );
      car.root.userData.rotor.rotation.y += dt * (verticalInput || Math.abs(car.speed) > 1 ? 18 : 6);
      car.root.userData.tailRotor.rotation.x += dt * 24;
    }
    if (car.type === "boat") car.root.position.y = Math.sin(time * 2.2) * 0.08;
    if (car.type === "train") {
      if (car.root.position.x < car.railMinX + 6 && car.speed > 0) car.speed = -Math.abs(car.speed);
      if (car.root.position.x > car.railMaxX - 6 && car.speed < 0) car.speed = Math.abs(car.speed);
      car.yaw = Math.PI / 2;
    }
    const helicopter = car.type === "helicopter";
    if (Math.abs(car.speed) > 0.5 || helicopter) {
      if (car.spec.mode === "rail") {
        car.yaw = Math.PI / 2;
      } else {
        const turnDirection = helicopter ? 1 : Math.sign(car.speed);
        car.yaw -= sideInput * (car.type === "bicycle" ? 1.45 : 1.75) * dt * turnDirection;
      }
      const nextX = car.root.position.x - Math.sin(car.yaw) * car.speed * dt;
      const nextZ = car.root.position.z - Math.cos(car.yaw) * car.speed * dt;
      if (Math.abs(car.speed) > 0.5) {
        if (canVehicleMove(car, nextX, nextZ)) {
          if (car.spec.mode === "road" && car.root.position.y < 2) {
            resolvePedestrianImpacts(car, car.root.position.x, car.root.position.z, nextX, nextZ);
          }
          car.root.position.set(nextX, car.root.position.y, nextZ);
          car.root.rotation.y = car.yaw;
        } else {
          car.condition = Math.max(0, car.condition - Math.abs(car.speed) * 0.06);
          car.speed *= -0.22;
        }
      } else if (helicopter) car.root.rotation.y = car.yaw;
      for (const wheel of car.wheels) wheel.rotation.x += car.speed * dt * 0.6;
      if (car.type === "bicycle") {
        const pedal = Math.sin(time * 12) * Math.min(0.75, Math.abs(car.speed) / 8);
        character.legs[0].rotation.x = pedal;
        character.legs[1].rotation.x = -pedal;
      }
    }
    player.position.copy(car.root.position);
    player.yaw = car.yaw;
    document.getElementById("vehicleInfo").classList.add("visible");
    document.getElementById("vehicleType").textContent = car.type.toUpperCase();
    document.getElementById("speed").textContent = String(Math.round(Math.abs(car.speed) * 2.237));
  } else if (player.parachuting) {
    const moveX = -Math.sin(cameraYaw) * forwardInput + Math.cos(cameraYaw) * sideInput;
    const moveZ = -Math.cos(cameraYaw) * forwardInput - Math.sin(cameraYaw) * sideInput;
    const magnitude = Math.hypot(moveX, moveZ);
    if (magnitude > 0) {
      const speed = 4.5;
      const nextX = player.position.x + (moveX / magnitude) * speed * dt;
      const nextZ = player.position.z + (moveZ / magnitude) * speed * dt;
      if (canWalkTo(nextX, player.position.z, false)) player.position.x = nextX;
      if (canWalkTo(player.position.x, nextZ, false)) player.position.z = nextZ;
      player.yaw = Math.atan2(-moveX, -moveZ);
      playerVelocity = speed;
    } else {
      playerVelocity = 0;
    }
    player.position.y = Math.max(0, player.position.y - 5.2 * dt);
    playerRoot.position.copy(player.position);
    playerRoot.rotation.y += angleDelta(playerRoot.rotation.y, player.yaw) * Math.min(1, dt * 8);
    character.leftArm.rotation.x = -0.55;
    character.rightArm.rotation.x = -0.55;
    if (player.position.y === 0) {
      player.position.copy(findSafeLanding(player.position.x, player.position.z));
      playerRoot.position.copy(player.position);
      player.parachuting = false;
      parachuteRig.visible = false;
      showToast("Safe parachute landing");
    }
    document.getElementById("vehicleInfo").classList.remove("visible");
  } else {
    const moveX = -Math.sin(cameraYaw) * forwardInput + Math.cos(cameraYaw) * sideInput;
    const moveZ = -Math.cos(cameraYaw) * forwardInput - Math.sin(cameraYaw) * sideInput;
    const magnitude = Math.hypot(moveX, moveZ);
    if (magnitude > 0) {
      const sprint = keys.shift && !player.inside ? 1.5 : 1;
      const needsPenalty = player.hunger < 15 ? 0.78 : 1;
      const speed = (player.inside ? 3.4 : 7.8) * sprint * needsPenalty;
      const nextX = player.position.x + (moveX / magnitude) * speed * dt;
      const nextZ = player.position.z + (moveZ / magnitude) * speed * dt;
      if (canWalkTo(nextX, player.position.z)) player.position.x = nextX;
      if (canWalkTo(player.position.x, nextZ)) player.position.z = nextZ;
      player.yaw = Math.atan2(-moveX, -moveZ);
      playerVelocity = THREE.MathUtils.damp(playerVelocity, speed, 9, dt);
    } else {
      playerVelocity = THREE.MathUtils.damp(playerVelocity, 0, 8, dt);
    }
    playerRoot.position.copy(player.position);
    playerRoot.rotation.y += angleDelta(playerRoot.rotation.y, player.yaw) * Math.min(1, dt * 12);
    const gait = Math.sin(time * (playerVelocity > 8 ? 18 : 12)) * Math.min(0.8, playerVelocity / 5);
    character.legs[0].rotation.x = gait;
    character.legs[1].rotation.x = -gait;
    character.leftArm.rotation.x = -gait * 0.65;
    character.rightArm.rotation.x = gait * 0.65;
    document.getElementById("vehicleInfo").classList.remove("visible");
  }

  document.getElementById("healthBar").style.width = `${player.health}%`;
  updateDistrict();
  updateHint();
}

function findSafeLanding(x, z) {
  if (canWalkTo(x, z, false)) return new THREE.Vector3(x, 0, z);
  for (let radius = 2; radius <= 24; radius += 2) {
    for (let step = 0; step < 16; step++) {
      const angle = (step / 16) * Math.PI * 2;
      const candidateX = x + Math.cos(angle) * radius;
      const candidateZ = z + Math.sin(angle) * radius;
      if (canWalkTo(candidateX, candidateZ, false)) return new THREE.Vector3(candidateX, 0, candidateZ);
    }
  }
  return startPosition.clone();
}

function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function updateHint() {
  const hint = document.getElementById("interactionHint");
  if (panelOpen) {
    hint.classList.remove("visible");
    return;
  }
  let text = "";
  if (player.parachuting) {
    text = "PARACHUTE · WASD STEER · SAFE LANDING";
  } else if (player.inside) {
    if (player.position.z > 3.3) text = "E  ·  EXIT TO THE STREET";
    else if (Math.hypot(player.position.x, player.position.z + 0.25) < 3.2) text = "E  ·  TALK TO THE CLERK";
  } else if (player.car) {
    if (player.car.type === "formula" && !formulaRace.active && distanceTo(player.position, formulaRace.start) < 18) {
      text = "E  ·  START FORMULA GRAND PRIX";
    } else if (!race.active && distanceTo(player.position, race.start) < 16) {
      text = "E  ·  START COAST SPRINT";
    } else {
      text = `E  ·  LEAVE ${player.car.type.toUpperCase()}`;
    }
  } else {
    const car = getNearest(cars.filter((vehicle) => !vehicle.occupied), 6.5);
    const place = getNearest(places, 10, player.position, (business) => business.door);
    if (car && (!place || car.distance < place.distance)) text = `E  ·  ENTER ${car.item.type.toUpperCase()}`;
    else if (place) text = `E  ·  ENTER ${place.item.name}`;
    else {
      const now = performance.now();
      if (now - nearbyPersonCheckedAt > 140) {
        cachedNearbyPerson = getNearest(residentRoster.filter((resident) => !resident.knockedOut), 4.2, player.position, (resident) => resident.root.position);
        nearbyPersonCheckedAt = now;
      }
      const person = cachedNearbyPerson;
      if (person) text = `E  ·  TALK TO ${person.item.name.toUpperCase()}`;
    }
  }
  hint.textContent = text;
  hint.classList.toggle("visible", Boolean(text));
}

function updateDistrict() {
  let district;
  if (player.inside && activePlace) district = activePlace.name;
  else if (player.position.x > 320) district = "HARBOR DISTRICT";
  else if (player.position.x < -320) district = "PALM GROVE";
  else if (player.position.z > 300) district = "OLD TOWN";
  else if (player.position.z < -300) district = "SUNSET HEIGHTS";
  else district = "OCEAN DISTRICT";
  document.getElementById("district").textContent = district;
}

function updatePedestrians(dt, time) {
  if (player.inside) return;
  for (const npc of pedestrians) {
    if (npc.knockedOut) continue;
    npc.phase += dt * (npc.type === "jogger" ? 11 : 6);
    npc.stumble = Math.max(0, npc.stumble - dt);
    npc.root.position.y = npc.type === "sitter" ? 0 : npc.stumble > 0 ? 0.05 : Math.abs(Math.sin(npc.phase)) * 0.025;
    if (npc.brawlTarget && !npc.brawlTarget.knockedOut) {
      leaveBusinessQueue(npc);
      const opponent = npc.brawlTarget.root.position;
      npc.direction = Math.atan2(opponent.x - npc.root.position.x, opponent.z - npc.root.position.z);
      npc.root.rotation.y = Math.PI - npc.direction;
      npc.arms[0].rotation.x = -0.8 + Math.sin(npc.phase * 2) * 0.2;
      npc.arms[1].rotation.x = -0.8 - Math.sin(npc.phase * 2) * 0.2;
      continue;
    }
    if (npc.stumble > 0) {
      npc.root.rotation.z = npc.stumbleSide * Math.sin((0.55 - npc.stumble) * 11) * 0.38;
      npc.arms[0].rotation.z = -0.5;
      npc.arms[1].rotation.z = 0.5;
      continue;
    }
    npc.root.rotation.z = 0;

    if (npc.type === "chat") {
      const partner = pedestrians[npc.partner];
      if (partner) {
        const dx = partner.root.position.x - npc.root.position.x;
        const dz = partner.root.position.z - npc.root.position.z;
        npc.root.rotation.y = Math.atan2(-dx, -dz);
      }
      npc.arms[0].rotation.z = Math.sin(time * 2.4 + npc.phase) * 0.25;
      npc.arms[1].rotation.z = -Math.max(0, Math.sin(time * 2.1 + npc.phase)) * 0.45;
      npc.head.rotation.y = Math.sin(time * 1.4 + npc.phase) * 0.12;
      continue;
    }

    if (npc.type === "sitter") {
      npc.legs[0].rotation.x = Math.PI / 2 + Math.sin(time + npc.phase) * 0.035;
      npc.legs[1].rotation.x = Math.PI / 2 - Math.sin(time + npc.phase) * 0.035;
      npc.arms[0].rotation.x = Math.sin(time * 0.65 + npc.phase) * 0.06;
      npc.head.rotation.y = Math.sin(time * 0.4 + npc.phase) * 0.18;
      continue;
    }

    if (npc.type === "vendor") {
      const customerNearby = Math.hypot(player.position.x - npc.root.position.x, player.position.z - npc.root.position.z) < 8;
      npc.root.rotation.y = customerNearby
        ? Math.atan2(npc.root.position.x - player.position.x, npc.root.position.z - player.position.z)
        : Math.PI;
      npc.arms[1].rotation.x = -0.75 + Math.sin(time * 2.3) * 0.36;
      npc.arms[0].rotation.x = Math.sin(time * 1.2) * 0.12;
      npc.head.rotation.y = Math.sin(time * 0.7) * 0.2;
      continue;
    }

    if (npc.type === "musician") {
      npc.root.rotation.y = -Math.PI / 2;
      npc.arms[1].rotation.x = Math.sin(time * 7) * 0.38;
      npc.arms[0].rotation.x = -0.25 + Math.sin(time * 3.2) * 0.1;
      npc.root.rotation.z = Math.sin(time * 2.1) * 0.025;
      if (npc.root.userData.guitar) npc.root.userData.guitar.rotation.z = -0.22 + Math.sin(time * 2.1) * 0.04;
      continue;
    }

    if (npc.type === "phone") {
      npc.root.rotation.y = Math.PI / 2;
      npc.head.rotation.x = 0.15 + Math.sin(time * 1.5) * 0.04;
      npc.arms[1].rotation.x = -0.8 + Math.sin(time * 1.7) * 0.08;
      npc.arms[0].rotation.x = -0.35;
      continue;
    }

    if (npc.type === "photographer") {
      npc.root.rotation.y = -Math.PI / 2;
      npc.arms[0].rotation.x = -0.55 + Math.sin(time * 1.8) * 0.06;
      npc.arms[1].rotation.x = -0.62 + Math.sin(time * 1.8 + 0.2) * 0.07;
      npc.head.rotation.x = -0.12;
      continue;
    }

    const threat = player.car?.root.position;
    if (threat && Math.abs(player.car.speed) > 8 &&
      Math.hypot(npc.root.position.x - threat.x, npc.root.position.z - threat.z) < 11) {
      npc.panic = 1.7;
    }
    npc.panic = Math.max(0, npc.panic - dt);
    npc.pause = Math.max(0, npc.pause - dt);
    npc.actionTimer -= dt;

    if (npc.panic > 0) {
      npc.direction = Math.atan2(npc.root.position.x - (threat?.x ?? 0), npc.root.position.z - (threat?.z ?? 0));
    } else if (npc.pause <= 0 && npc.actionTimer <= 0) {
      if (npc.type === "shopper" && Math.random() < 0.42) {
        npc.pause = 1.3 + Math.random() * 2;
        const shop = getNearest(places.filter((place) => place.type === "shop"), 140, npc.root.position, (place) => place.door);
        if (shop) npc.direction = Math.atan2(shop.item.door.x - npc.root.position.x, shop.item.door.z - npc.root.position.z);
      } else {
        npc.direction += (Math.random() - 0.5) * 1.6;
      }
      npc.actionTimer = 1.7 + Math.random() * 3;
    }

    const pace = npc.panic > 0 ? 4.1 : npc.type === "jogger" ? 3.1 : npc.type === "sweeper" ? 0.75 : npc.speed;
    if (npc.pause <= 0 || npc.panic > 0) {
      const step = pace * dt;
      const nextX = npc.root.position.x + Math.sin(npc.direction) * step;
      const nextZ = npc.root.position.z + Math.cos(npc.direction) * step;
      if (canWalkTo(nextX, nextZ)) {
        npc.root.position.x = nextX;
        npc.root.position.z = nextZ;
      } else {
        npc.direction += 1.4 + Math.random() * 1.7;
      }
    }

    npc.root.rotation.y = Math.PI - npc.direction;
    const gait = Math.sin(npc.phase) * (npc.pause > 0 ? 0.03 : npc.type === "jogger" ? 0.75 : 0.48);
    npc.legs[0].rotation.x = gait;
    npc.legs[1].rotation.x = -gait;
    npc.arms[0].rotation.x = -gait * 0.58;
    npc.arms[1].rotation.x = gait * 0.58;
    if (npc.type === "sweeper" && npc.root.userData.broom) {
      npc.root.userData.broom.rotation.z = Math.sin(time * 3) * 0.18;
    }
    if (npc.type === "dogWalker" && npc.root.userData.dog) {
      npc.root.userData.dog.position.y = Math.abs(Math.sin(npc.phase * 1.1)) * 0.07;
    }
  }
}

function updateNpcBrawls(dt) {
  const nearby = residentRoster.filter((person) =>
    !person.knockedOut && (person !== partner || !partner.riding) &&
      distanceTo(person.root.position, player.position) < 95
  );
  const indices = new Map(nearby.map((person, index) => [person, index]));
  const buckets = new Map();
  for (const person of nearby) {
    person.brawlCooldown = Math.max(0, (person.brawlCooldown ?? 0) - dt);
    const position = person.root.position;
    const key = `${Math.floor(position.x / 24)},${Math.floor(position.z / 24)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(person);
  }

  for (const [key, people] of buckets) {
    const [cellX, cellZ] = key.split(",").map(Number);
    for (let offsetX = -1; offsetX <= 1; offsetX++) {
      for (let offsetZ = -1; offsetZ <= 1; offsetZ++) {
        const neighbors = buckets.get(`${cellX + offsetX},${cellZ + offsetZ}`) ?? [];
        for (const first of people) {
          if (first.brawlTarget) continue;
          for (const second of neighbors) {
            if (indices.get(first) >= indices.get(second) || second.brawlTarget ||
                (second.brawlCooldown ?? 0) > 0) continue;
            if (distanceTo(first.root.position, second.root.position) > 18 || Math.random() > dt * 0.003) continue;
            first.brawlTarget = second;
            second.brawlTarget = first;
            first.brawlHealth ??= 30;
            second.brawlHealth ??= 30;
            first.brawlAttackTimer = 1.1;
            second.brawlAttackTimer = 1.6;
            for (const bystander of nearby) {
              if (bystander === first || bystander === second) continue;
              if (distanceTo(bystander.root.position, first.root.position) < 22) bystander.panic = 2.2;
            }
            showToast("A street fight broke out nearby · residents are scattering");
            break;
          }
        }
      }
    }
  }

  for (const person of nearby) {
    const opponent = person.brawlTarget;
    if (!opponent || opponent.knockedOut) {
      if (opponent?.knockedOut) {
        person.brawlTarget = null;
        person.brawlCooldown = 14;
      }
      continue;
    }
    const distance = distanceTo(person.root.position, opponent.root.position);
    if (distance > 1.35) {
      const step = Math.min(distance - 1.1, 1.8 * dt);
      const dx = (opponent.root.position.x - person.root.position.x) / distance;
      const dz = (opponent.root.position.z - person.root.position.z) / distance;
      const nextX = person.root.position.x + dx * step;
      const nextZ = person.root.position.z + dz * step;
      if (canWalkTo(nextX, nextZ, false)) person.root.position.set(nextX, 0, nextZ);
      continue;
    }
    person.brawlAttackTimer = Math.max(0, person.brawlAttackTimer - dt);
    if (person.brawlAttackTimer > 0) continue;
    opponent.brawlHealth -= 8;
    person.brawlAttackTimer = 1.15;
    if (opponent.brawlHealth <= 0) {
      opponent.brawlTarget = null;
      opponent.brawlCooldown = 18;
      person.brawlTarget = null;
      person.brawlCooldown = 18;
      knockOutResident(opponent);
    }
  }
}

function updateTraffic(dt) {
  for (const car of cars) {
    if (car.occupied || !car.traffic || player.car === car) continue;
    car.speed = car.cruiseSpeed;
    car.root.position.x -= Math.sin(car.yaw) * car.speed * dt;
    car.root.position.z -= Math.cos(car.yaw) * car.speed * dt;
    if (car.root.position.x < -575) car.root.position.x = 575;
    if (car.root.position.x > 575) car.root.position.x = -575;
    if (car.root.position.z < -575) car.root.position.z = 575;
    if (car.root.position.z > 575) car.root.position.z = -575;
    for (const wheel of car.wheels) wheel.rotation.x += car.speed * dt * 0.6;
  }
}

function updatePartner(dt, time) {
  if (!partner || partner.knockedOut) return;
  const status = document.getElementById("partnerStatus");
  if (partner.riding) {
    status.textContent = "PARTNER · NOVA · RIDING";
    return;
  }
  if (player.inside) {
    status.textContent = "PARTNER · NOVA · OUTSIDE";
    return;
  }
  status.textContent = "PARTNER · NOVA · FOLLOWING";

  const behindX = Math.sin(player.yaw);
  const behindZ = Math.cos(player.yaw);
  const sideX = Math.cos(player.yaw);
  const sideZ = -Math.sin(player.yaw);
  const targetX = player.position.x + behindX * 2.4 - sideX * 1.1;
  const targetZ = player.position.z + behindZ * 2.4 - sideZ * 1.1;
  const dx = targetX - partner.root.position.x;
  const dz = targetZ - partner.root.position.z;
  const distance = Math.hypot(dx, dz);

  if (distance > 42) {
    partner.root.position.set(targetX, 0, targetZ);
  } else if (distance > 1.8) {
    const step = Math.min(distance - 1.4, 3.2 * dt);
    const nextX = partner.root.position.x + (dx / distance) * step;
    const nextZ = partner.root.position.z + (dz / distance) * step;
    if (canWalkTo(nextX, partner.root.position.z)) partner.root.position.x = nextX;
    if (canWalkTo(partner.root.position.x, nextZ)) partner.root.position.z = nextZ;
    partner.direction = Math.atan2(dx, dz);
  } else {
    partner.direction = Math.atan2(player.position.x - partner.root.position.x, player.position.z - partner.root.position.z);
  }

  partner.root.rotation.y += angleDelta(partner.root.rotation.y, Math.PI - partner.direction) * Math.min(1, dt * 8);
  partner.phase += dt * (distance > 1.8 ? 9 : 2);
  const gait = distance > 1.8 ? Math.sin(partner.phase) * 0.6 : 0;
  partner.legs[0].rotation.x = gait;
  partner.legs[1].rotation.x = -gait;
  partner.arms[0].rotation.x = -gait * 0.5;
  partner.arms[1].rotation.x = gait * 0.5;
  partner.root.position.y = distance > 1.8 ? Math.abs(Math.sin(partner.phase)) * 0.025 : Math.sin(time) * 0.008;
}

function updatePolice(dt, time) {
  const car = heist.active ? heist.police : policeResponse.active ? policeResponse.car : null;
  if (!car) return;
  const target = player.inside ? player.savedPosition : player.position;
  const dx = target.x - car.root.position.x;
  const dz = target.z - car.root.position.z;
  const desiredYaw = Math.atan2(-dx, -dz);
  car.yaw += angleDelta(car.yaw, desiredYaw) * Math.min(1, dt * 1.5);
  const speed = 15;
  const nextX = car.root.position.x - Math.sin(car.yaw) * speed * dt;
  const nextZ = car.root.position.z - Math.cos(car.yaw) * speed * dt;
  if (canWalkTo(nextX, nextZ, false)) {
    car.root.position.set(nextX, 0, nextZ);
    car.root.rotation.y = car.yaw;
  } else {
    car.yaw += dt * 2.2;
  }
  car.speed = speed;
  for (const wheel of car.wheels) wheel.rotation.x += speed * dt * 0.6;
  car.sirens.forEach((siren, index) => {
    siren.material.emissiveIntensity = Math.sin(time * 17 + index * Math.PI) > 0 ? 2.8 : 0.12;
  });
  const distance = distanceTo(car.root.position, target);
  if (heist.active) {
    heist.shotCooldown = Math.max(0, (heist.shotCooldown ?? 0) - dt);
    if (!player.inside && distance < 72 && heist.shotCooldown === 0 && heist.timer < 36) {
      firePoliceShot(car);
      heist.shotCooldown = 1.15;
    }
  } else {
    policeResponse.shotCooldown = Math.max(0, policeResponse.shotCooldown - dt);
    if (!player.inside && distance < 110 && policeResponse.shotCooldown === 0) {
      firePoliceShot(car);
      policeResponse.shotCooldown = 0.9;
    }
  }
  const captureDistance = player.car?.type === "helicopter"
    ? distanceTo3D(car.root.position, player.position)
    : distance;
  if (!player.inside && captureDistance < 4.5) {
    if (heist.active) finishHeist(false);
    else {
      clearPoliceResponse();
      beginImprisonment();
    }
  }
}

function startPoliceResponse() {
  if (policeResponse.active || heist.active) return;
  const candidates = [
    ...roadX.flatMap((x) => [-38, 38].map((offset) =>
      new THREE.Vector3(x, 0, THREE.MathUtils.clamp(player.position.z + offset, -555, 555))
    )),
    ...roadZ.flatMap((z) => [-38, 38].map((offset) =>
      new THREE.Vector3(THREE.MathUtils.clamp(player.position.x + offset, -555, 555), 0, z)
    ))
  ];
  candidates.sort((a, b) => distanceTo(a, player.position) - distanceTo(b, player.position));
  const position = candidates.find((candidate) =>
    distanceTo(candidate, player.position) > 30 && canWalkTo(candidate.x, candidate.z, false)
  ) ?? nearestRoadPosition(player.position);
  const yaw = Math.atan2(position.x - player.position.x, position.z - player.position.z);
  policeResponse.car = makeCar(position.x, position.z, yaw, 201, true);
  policeResponse.car.traffic = false;
  world.add(policeResponse.car.root);
  policeResponse.active = true;
  policeResponse.shotCooldown = 0.35;
}

function clearPoliceResponse() {
  if (policeResponse.car) {
    world.remove(policeResponse.car.root);
    policeResponse.car.root.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    policeResponse.car = null;
  }
  policeResponse.active = false;
  policeResponse.shotCooldown = 0;
  clearPoliceShots();
}

function firePoliceShot(policeCar) {
  const origin = policeCar.root.localToWorld(new THREE.Vector3(-0.2, 1.55, -2.25));
  const target = player.position.clone();
  target.y = player.car ? player.car.root.position.y + 1 : 1.05;
  const direction = target.sub(origin).normalize();
  const bulletMaterial = new THREE.MeshBasicMaterial({ color: "#ffd879" });
  const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 6), bulletMaterial);
  bullet.position.copy(origin);
  bullet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  bullet.userData.velocity = direction.multiplyScalar(44);
  bullet.userData.life = 2.5;
  world.add(bullet);
  policeShots.push({ mesh: bullet });
}

function updatePoliceShots(dt) {
  if (!policeShots.length) return;
  for (let index = policeShots.length - 1; index >= 0; index--) {
    const shot = policeShots[index];
    shot.mesh.position.addScaledVector(shot.mesh.userData.velocity, dt);
    shot.mesh.userData.life -= dt;
    const target = player.car
      ? player.car.root.position.clone().add(new THREE.Vector3(0, 0.9, 0))
      : player.position.clone().add(new THREE.Vector3(0, 0.9, 0));
    if (!player.inside && distanceTo3D(shot.mesh.position, target) < (player.car ? 1.5 : 1.0)) {
      player.health = Math.max(0, player.health - (player.car ? 8 : 14));
      if (player.car) player.car.condition = Math.max(0, player.car.condition - 3);
      shot.mesh.userData.life = 0;
      showToast("Police fire hit · break line of sight!");
      updateVitals(0);
      if (player.health <= 0) {
        if (heist.active) finishHeist(false);
        else {
          clearPoliceResponse();
          beginImprisonment();
        }
        return;
      }
    }
    if (shot.mesh.userData.life <= 0) {
      world.remove(shot.mesh);
      shot.mesh.geometry.dispose();
      shot.mesh.material.dispose();
      policeShots.splice(index, 1);
    }
  }
}

function distanceTo3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function updateHeist(dt) {
  if (!heist.active) return;
  heist.timer -= dt;
  if (!player.inside && distanceTo(player.position, heist.origin) > 88) {
    finishHeist(true);
    return;
  }
  if (heist.timer <= 0) {
    finishHeist(false);
    return;
  }
  document.getElementById("missionText").textContent =
    `GET AWAY · ${Math.ceil(heist.timer)}s · leave the district`;
}

function updateAtmosphere(dt) {
  for (const cloud of clouds) {
    cloud.position.x += cloud.userData.speed * dt;
    if (cloud.position.x > 650) cloud.position.x = -650;
  }
  sun.target.position.set(player.position.x, 0, player.position.z);
  sun.position.set(player.position.x - 100, 150, player.position.z + 90);
  sun.target.updateMatrixWorld();
}

function updateCamera(dt) {
  const heading = player.car ? player.car.yaw : player.yaw;
  const playerVisible = !player.car || player.car.type === "bicycle";
  if (cameraMode === 2) {
    playerRoot.visible = playerVisible;
    const forward = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const cameraPosition = player.position.clone().add(new THREE.Vector3(0, player.car ? 1.48 : 1.7, 0));
    cameraPosition.addScaledVector(forward, player.car ? 0.15 : 0.25);
    const lookTarget = cameraPosition.clone().addScaledVector(forward, 22);
    camera.position.lerp(cameraPosition, 1 - Math.exp(-dt * 8));
    camera.lookAt(lookTarget);
    return;
  }
  playerRoot.visible = playerVisible;
  cameraYaw += angleDelta(cameraYaw, heading) * Math.min(1, dt * 2.8);
  const distance = cameraMode === 1 ? 4.8 : player.inside ? 9 : player.car ? 12 : 8.5;
  const height = cameraMode === 1 ? 3.2 : player.inside ? 6.2 : player.car ? 6.5 : 5.7;
  const target = player.position.clone().add(new THREE.Vector3(0, player.car ? 1.2 : 1.1, 0));
  const desired = new THREE.Vector3(
    target.x + Math.sin(cameraYaw) * distance,
    target.y + height,
    target.z + Math.cos(cameraYaw) * distance
  );
  if (cameraMode === 1) {
    desired.x += Math.cos(cameraYaw) * 0.95;
    desired.z -= Math.sin(cameraYaw) * 0.95;
  }
  camera.position.lerp(desired, 1 - Math.exp(-dt * 4));
  camera.lookAt(target);
}

function drawMinimap() {
  const map = document.getElementById("minimap");
  const mapContext = map.getContext("2d");
  const size = map.width;
  mapContext.clearRect(0, 0, size, size);
  mapContext.fillStyle = "#26352f";
  mapContext.fillRect(0, 0, size, size);
  mapContext.fillStyle = "#537d7a";
  mapContext.fillRect(size * (1220 / 1700), 0, size * (480 / 1700), size);
  const mapX = (worldX) => ((worldX + 600) / 1700) * size;
  mapContext.fillStyle = "#656b64";
  for (const lane of roadX) {
    const px = mapX(lane);
    mapContext.fillRect(px - 1.5, 0, 3, size);
  }
  for (const lane of roadZ) {
    const pz = ((lane + 600) / 1200) * size;
    mapContext.fillRect(0, pz - 1.5, size * (1220 / 1700), 3);
  }
  for (const place of places) {
    const x = mapX(place.x);
    const z = ((place.z + 600) / 1200) * size;
    mapContext.fillStyle = place.type === "bank" ? "#f5d485" : "#c5f277";
    mapContext.fillRect(x - 2, z - 2, 4, 4);
  }
  const mapPosition = player.inside ? player.savedPosition : player.position;
  const x = mapX(mapPosition.x);
  const z = ((mapPosition.z + 600) / 1200) * size;
  const racePoint = race.active ? race.checkpoints[race.checkpoint] : race.start;
  mapContext.fillStyle = race.active ? "#f5d485" : "rgba(245,212,133,.78)";
  mapContext.beginPath();
  mapContext.arc(mapX(racePoint.x), ((racePoint.z + 600) / 1200) * size, race.active ? 4.5 : 3, 0, Math.PI * 2);
  mapContext.fill();
  mapContext.fillStyle = formulaRace.active ? "#ec544b" : "rgba(236,84,75,.8)";
  const formulaPoint = formulaRace.active ? formulaRace.checkpoints[formulaRace.checkpoint] : formulaRace.start;
  mapContext.beginPath();
  mapContext.arc(mapX(formulaPoint.x), ((formulaPoint.z + 600) / 1200) * size, formulaRace.active ? 4 : 2.5, 0, Math.PI * 2);
  mapContext.fill();
  if (partner && !partner.riding && !partner.knockedOut) {
    mapContext.fillStyle = "#83b8ff";
    mapContext.beginPath();
    mapContext.arc(mapX(partner.root.position.x), ((partner.root.position.z + 600) / 1200) * size, 2.5, 0, Math.PI * 2);
    mapContext.fill();
  }
  mapContext.fillStyle = "#fff";
  mapContext.beginPath();
  mapContext.arc(x, z, 3.5, 0, Math.PI * 2);
  mapContext.fill();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.03);
  const time = clock.elapsedTime;
  updateAtmosphere(dt);
  updatePlayerShots(dt);
  if (started && !panelOpen && !prison.active) {
    updatePlayer(dt, time);
    updatePedestrians(dt, time);
    updateCrowdPopulation(dt, time);
    updateNpcBrawls(dt);
    updateAnimals(dt, time);
    updatePartner(dt, time);
    updateTraffic(dt);
    updateRace(dt);
    updateFormulaRace(dt);
    updatePolice(dt, time);
    updateHeist(dt);
    updatePoliceShots(dt);
    updateHeat(dt);
    updateVitals(dt);
    updateCamera(dt);
  } else if (prison.active) {
    updatePrison(dt);
    updateCamera(dt);
  }
  drawMinimap();
  renderer.render(scene, camera);
}

animate();
