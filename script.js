// --- 1. Global Config & Helper Functions ---
const GRID_SIZE = 20;
const TILE_SIZE = 10;
const TICK_RATE = 2000;

function getCoordinates(index) {
    const row = Math.floor(index / GRID_SIZE);
    const col = index % GRID_SIZE;
    return { row, col };
}

function getIndex(row, col) {
    if(row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return -1;
    return row * GRID_SIZE + col;
}

function getWorldPosition(index) {
    const offset = (GRID_SIZE * TILE_SIZE) / 2 - (TILE_SIZE / 2);
    const x = (index % GRID_SIZE) * TILE_SIZE - offset;
    const z = Math.floor(index / GRID_SIZE) * TILE_SIZE - offset;
    return { x, z };
}

function getRoadConnections(index) {
    const { row, col } = getCoordinates(index);
    const neighbors = { n: false, s: false, e: false, w: false };
    const nIdx = getIndex(row - 1, col);
    const sIdx = getIndex(row + 1, col);
    const wIdx = getIndex(row, col - 1);
    const eIdx = getIndex(row, col + 1);

    if (nIdx !== -1 && state.grid[nIdx]?.type === 'road') neighbors.n = true;
    if (sIdx !== -1 && state.grid[sIdx]?.type === 'road') neighbors.s = true;
    if (wIdx !== -1 && state.grid[wIdx]?.type === 'road') neighbors.w = true;
    if (eIdx !== -1 && state.grid[eIdx]?.type === 'road') neighbors.e = true;
    return neighbors;
}

// --- 공평한 맵 생성 로직 (항상 물 타일 정확히 75개 생성) ---
function generateTerrain(type) {
    const terrain = Array(GRID_SIZE * GRID_SIZE).fill(0);
    const WATER_TILE_COUNT = 75; // 모든 맵에서 공평하게 75개 고정
    const scores = [];

    for (let row = 0; row < GRID_SIZE; row++) {
        for (let col = 0; col < GRID_SIZE; col++) {
            const idx = row * GRID_SIZE + col;
            let score = 0;

            if (type === 1) { 
                // 1. S자 강
                const centerCol = 9.5 + Math.sin(row * 0.4) * 3;
                score = -Math.abs(col - centerCol);
            } else if (type === 2) { 
                // 2. 두 갈래 강 (Y자 형태)
                const branchOffset = Math.max(0, 11 - row) * 0.6;
                const dist1 = Math.abs(col - (9.5 - branchOffset));
                const dist2 = Math.abs(col - (9.5 + branchOffset));
                score = -Math.min(dist1, dist2);
            } else if (type === 3) { 
                // 3. 대각선 강 (살짝 굽이치는 형태)
                const targetCol = row + Math.sin(row * 0.4) * 2;
                score = -Math.abs(col - targetCol);
            } else if (type === 4) { 
                // 4. 불규칙한 중앙 호수
                const dx = col - 9.5;
                const dy = row - 9.5;
                const angle = Math.atan2(dy, dx);
                const shape = 1 + Math.sin(angle * 5) * 0.3; // 5개의 완만한 굴곡
                score = -(dx * dx + dy * dy) / shape; 
            }

            scores.push({ idx, score });
        }
    }

    // 점수 내림차순 정렬 후 상위 75개만 1(물)로 세팅
    scores.sort((a, b) => b.score - a.score);
    for (let i = 0; i < WATER_TILE_COUNT; i++) {
        terrain[scores[i].idx] = 1;
    }

    return terrain;
}

// --- 2. Game State ---
let state = {
    money: 1000,
    day: 1,
    pollution: 0,
    grid: Array(GRID_SIZE * GRID_SIZE).fill(null),
    terrain: Array(GRID_SIZE * GRID_SIZE).fill(0)
};

// --- 3. Building Definitions ---
const BUILDINGS = {
    road: { id: 'road', name: '도로', icon: '🛣️', cost: 10, color: 0x333333, type: 'infrastructure', desc: '건물을 연결합니다. 이어지게 지어야 합니다.' },
    residential: { id: 'residential', name: '주거지', icon: '🏠', cost: 100, pop: 4, energy: -1, water: -1, type: 'building', desc: '인구 +4. (전기 -1 / 물 -1)' },
    commercial: { id: 'commercial', name: '회사', icon: '🏢', cost: 200, jobs: 10, energy: -2, water: -2, type: 'building', desc: '10명 고용 (1인당 5원 수익). (전기 -2 / 물 -2)' },
    industrial: { id: 'industrial', name: '공장', icon: '🏭', cost: 400, jobs: 50, energy: -5, water: -5, type: 'building', desc: '50명 고용 (1인당 7원 수익). (전기 -5 / 물 -5 / 오염 +1)' },
    supermarket: { id: 'supermarket', name: '슈퍼마켓', icon: '🛒', cost: 300, energy: -1, water: -1, type: 'building', desc: '주거지 1개당 3원 수익. (전기 -1 / 물 -1)' },
    bank: { id: 'bank', name: '은행', icon: '🏦', cost: 600, energy: -2, water: -2, type: 'building', desc: '회사당 8원, 공장당 12원 수익.' },
    gas_station: { id: 'gas_station', name: '주유소', icon: '⛽', cost: 200, energy: -1, water: -1, type: 'building', desc: '차량 1대당 2원 수익.' },
    power: { id: 'power', name: '발전소', icon: '⚡', cost: 300, energy: 10, water: 0, type: 'utility', desc: '전력 +10 공급.' },
    water: { id: 'water', name: '급수탑', icon: '💧', cost: 300, energy: -2, water: 10, type: 'utility', desc: '물 +10 공급.' },
    park: { id: 'park', name: '공원', icon: '🌳', cost: 150, energy: 0, water: -1, type: 'decoration', desc: '매일 오염 정화 -2.' },
    bulldozer: { id: 'bulldozer', name: '철거', icon: '🚜', cost: 0, type: 'tool', desc: '건물을 제거합니다. (환불 없음)' }
};

const CATEGORIES = {
    'infrastructure': { name: '기반 시설', items: ['road', 'bulldozer'] },
    'population': { name: '인구', items: ['residential'] },
    'economy': { name: '경제', items: ['commercial', 'industrial', 'bank', 'gas_station', 'supermarket'] },
    'resources': { name: '자원/환경', items: ['power', 'water', 'park'] }
};

// --- 4. Three.js Components ---
let scene, camera, renderer, controls, raycaster, mouse;
let gridMeshes = [];
let buildingMeshes = new Map();
let hoverMesh;
let cars = []; 
let selectedTool = 'road';
let startX = 0, startY = 0;

let gameLoopId = null;
let carSpawnId = null;
let isTutorialActive = false;

const landMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.8 });
const waterMat = new THREE.MeshStandardMaterial({ color: 0x3182ce, roughness: 0.1, metalness: 0.6 });

function initThreeJS() {
    const container = document.getElementById('canvas-container');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2d3748);
    scene.fog = new THREE.Fog(0x2d3748, 100, 500);

    const aspect = window.innerWidth / window.innerHeight;
    camera = new THREE.OrthographicCamera(-150 * aspect, 150 * aspect, 150, -150, 1, 1000);
    camera.position.set(200, 200, 200);
    camera.lookAt(scene.position);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dl = new THREE.DirectionalLight(0xffffff, 1.0);
    dl.position.set(100, 200, 50);
    dl.castShadow = true;
    dl.shadow.mapSize.set(2048, 2048);
    scene.add(dl);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxZoom = 4;

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    geo.rotateX(-Math.PI / 2);
    const offset = (GRID_SIZE * TILE_SIZE) / 2 - (TILE_SIZE / 2);
    
    for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
        const tile = new THREE.Mesh(geo, landMat);
        tile.position.set((i % GRID_SIZE) * TILE_SIZE - offset, 0, Math.floor(i / GRID_SIZE) * TILE_SIZE - offset);
        tile.userData = { index: i };
        tile.receiveShadow = true;
        scene.add(tile);
        gridMeshes.push(tile);
    }

    hoverMesh = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 1.2, TILE_SIZE), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthTest: false }));
    hoverMesh.visible = false;
    scene.add(hoverMesh);
}

function updateGridVisuals() {
    gridMeshes.forEach((tile, idx) => {
        if (state.terrain && state.terrain[idx] === 1) {
            tile.material = waterMat;
            tile.position.y = -0.5;
        } else {
            tile.material = landMat;
            tile.position.y = 0;
        }
    });
}

// --- 5. 3D Label & Realistic Symmetric Meshes ---
function createInfoLabel(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'; ctx.roundRect(20, 20, 216, 88, 20); ctx.fill();
    ctx.font = 'bold 56px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 64);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
    sprite.scale.set(8, 4, 1); sprite.renderOrder = 999;
    return sprite;
}

function updateLabel(sprite, text) {
    const canvas = sprite.material.map.image;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'; ctx.beginPath(); ctx.roundRect(20, 20, 216, 88, 20); ctx.fill();
    ctx.font = 'bold 56px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 64);
    sprite.material.map.needsUpdate = true;
}

function createBuildingMesh(type, x, z, index) {
    const b = BUILDINGS[type];
    const group = new THREE.Group();

    if (type === 'road') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.5, TILE_SIZE), new THREE.MeshStandardMaterial({ color: 0x333333 }));
        base.position.y = 0.25;
        group.add(base);

        const conns = getRoadConnections(index);
        const lineMat = new THREE.MeshStandardMaterial({ color: 0xF6E05E, emissive: 0x333300 });
        const lineY = 0.53;
        
        if (conns.n) { const line = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 5), lineMat); line.position.set(0, lineY, -2.5); group.add(line); }
        if (conns.s) { const line = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 5), lineMat); line.position.set(0, lineY, 2.5); group.add(line); }
        if (conns.e || (!conns.n && !conns.s && !conns.w)) { const line = new THREE.Mesh(new THREE.BoxGeometry(5, 0.1, 1), lineMat); line.position.set(2.5, lineY, 0); group.add(line); }
        if (conns.w || (!conns.n && !conns.s && !conns.e)) { const line = new THREE.Mesh(new THREE.BoxGeometry(5, 0.1, 1), lineMat); line.position.set(-2.5, lineY, 0); group.add(line); }
        
    } else if (type === 'residential') {
        // 대칭형 주거지 (사면 동일한 피라미드 지붕과 십자 창문)
        const matBase = new THREE.MeshStandardMaterial({ color: 0xedf2f7, roughness: 0.9 });
        const matRoof = new THREE.MeshStandardMaterial({ color: 0xc53030, roughness: 0.8 });
        const matWin = new THREE.MeshStandardMaterial({ color: 0x2b6cb0, metalness: 0.8, roughness: 0.2 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), matBase);
        base.position.y = 2;
        group.add(base);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 3, 4), matRoof);
        roof.position.y = 5.5;
        roof.rotation.y = Math.PI / 4; // 사각형에 맞게 45도 회전
        group.add(roof);

        // 십자 형태의 대칭 창문 띠
        const win1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.5, 2), matWin);
        win1.position.y = 2;
        group.add(win1);
        const win2 = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 6.2), matWin);
        win2.position.y = 2;
        group.add(win2);

    } else if (type === 'commercial') {
        // 대칭형 빌딩 (유리 타워)
        const matGlass = new THREE.MeshStandardMaterial({ color: 0x63b3ed, metalness: 0.9, roughness: 0.1 });
        const matFrame = new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.5, roughness: 0.5 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 7), matFrame);
        base.position.y = 2;
        group.add(base);

        const tower = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 6), matGlass);
        tower.position.y = 8;
        group.add(tower);

        // 층수 느낌을 주는 수평 프레임
        for(let i=5; i<=11; i+=2) {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.4, 6.2), matFrame);
            frame.position.y = i;
            group.add(frame);
        }

        const label = createInfoLabel(`0/${b.jobs}`); 
        label.position.set(0, 15, 0); 
        label.name = 'infoLabel'; 
        group.add(label);

    } else if (type === 'industrial') {
        // 대칭형 공장 (4개의 굴뚝)
        const matBase = new THREE.MeshStandardMaterial({ color: 0x718096, roughness: 0.9 });
        const matStack = new THREE.MeshStandardMaterial({ color: 0xa0aec0, roughness: 0.8 });
        const matGlow = new THREE.MeshStandardMaterial({ color: 0xdd6b20, emissive: 0xdd6b20, emissiveIntensity: 0.5 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8), matBase);
        base.position.y = 2.5;
        group.add(base);

        const stackGeo = new THREE.CylinderGeometry(0.8, 1, 6, 8);
        [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]].forEach(pos => {
            const stack = new THREE.Mesh(stackGeo, matStack);
            stack.position.set(pos[0], 6, pos[1]);
            group.add(stack);
        });

        const glow = new THREE.Mesh(new THREE.BoxGeometry(4, 5.2, 4), matGlow);
        glow.position.y = 2.5;
        group.add(glow);

        const label = createInfoLabel(`0/${b.jobs}`); 
        label.position.set(0, 12, 0); 
        label.name = 'infoLabel'; 
        group.add(label);

    } else if (type === 'supermarket') {
        // 대칭형 대형 마트
        const matBase = new THREE.MeshStandardMaterial({ color: 0xf7fafc, roughness: 0.9 });
        const matStripe = new THREE.MeshStandardMaterial({ color: 0xe53e3e, roughness: 0.6 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 8), matBase);
        base.position.y = 2;
        group.add(base);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1, 8.2), matStripe);
        stripe.position.y = 3.5;
        group.add(stripe);

        const sign = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), matStripe);
        sign.position.y = 5;
        group.add(sign);

    } else if (type === 'bank') {
        // 대칭형 고전 은행 (기둥 구조)
        const matStone = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
        const matDark = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.9 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(8, 1, 8), matStone);
        base.position.y = 0.5;
        group.add(base);

        const core = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 5), matDark);
        core.position.y = 3;
        group.add(core);

        const colGeo = new THREE.CylinderGeometry(0.4, 0.4, 4, 8);
        [[-3.5,-3.5], [3.5,-3.5], [-3.5,3.5], [3.5,3.5], [0,-3.5], [0,3.5], [-3.5,0], [3.5,0]].forEach(pos => {
            const col = new THREE.Mesh(colGeo, matStone);
            col.position.set(pos[0], 3, pos[1]);
            group.add(col);
        });

        const roofBase = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1, 8.4), matStone);
        roofBase.position.y = 5.5;
        group.add(roofBase);

        const roofTop = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 6), matStone);
        roofTop.position.y = 6.75;
        group.add(roofTop);

    } else if (type === 'gas_station') {
        // 대칭형 주유소
        const matFloor = new THREE.MeshStandardMaterial({ color: 0x718096, roughness: 0.9 });
        const matCanopy = new THREE.MeshStandardMaterial({ color: 0xed8936, roughness: 0.6 });
        const matPillar = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 });
        const matStore = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

        const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 9), matFloor);
        floor.position.y = 0.1;
        group.add(floor);

        const store = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), matStore);
        store.position.y = 1.5;
        group.add(store);

        const pilGeo = new THREE.CylinderGeometry(0.2, 0.2, 4);
        [[-4,-4], [4,-4], [-4,4], [4,4]].forEach(pos => {
            const pil = new THREE.Mesh(pilGeo, matPillar);
            pil.position.set(pos[0], 2, pos[1]);
            group.add(pil);
        });

        const canopy = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 9), matCanopy);
        canopy.position.y = 4.3;
        group.add(canopy);

    } else if (type === 'power') {
        // 대칭형 원전 타워
        const matBase = new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.9 });
        const matTower = new THREE.MeshStandardMaterial({ color: 0xa0aec0, roughness: 0.8 });
        const matGlow = new THREE.MeshStandardMaterial({ color: 0x38b2ac, emissive: 0x38b2ac, emissiveIntensity: 0.6 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 8), matBase);
        base.position.y = 1;
        group.add(base);

        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.5, 6, 16), matTower);
        tower.position.y = 5;
        group.add(tower);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.3, 8, 16), matGlow);
        ring.position.y = 2.5;
        ring.rotation.x = Math.PI / 2;
        group.add(ring);

    } else if (type === 'water') {
        // 대칭형 급수탑
        const matLegs = new THREE.MeshStandardMaterial({ color: 0xa0aec0, metalness: 0.6, roughness: 0.4 });
        const matTank = new THREE.MeshStandardMaterial({ color: 0x4299e1, roughness: 0.5 });

        const centralPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 8, 8), matLegs);
        centralPillar.position.y = 4;
        group.add(centralPillar);

        for(let y=2; y<=6; y+=2) {
            const cross1 = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 0.2), matLegs);
            cross1.position.y = y;
            group.add(cross1);
            const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 6), matLegs);
            cross2.position.y = y;
            group.add(cross2);
        }

        const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 4, 16), matTank);
        tank.position.y = 10;
        group.add(tank);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(3, 1.5, 16), matTank);
        roof.position.y = 12.75;
        group.add(roof);

    } else if (type === 'park') {
        // 대칭형 공원
        const matGrass = new THREE.MeshStandardMaterial({ color: 0x48bb78, roughness: 1.0 });
        const matTree = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.9 });
        const matTrunk = new THREE.MeshStandardMaterial({ color: 0x744210, roughness: 0.9 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 9), matGrass);
        base.position.y = 0.2;
        group.add(base);

        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 2, 8), matTrunk);
        trunk.position.y = 1;
        group.add(trunk);

        const leaves1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2), matTree);
        leaves1.position.y = 3;
        group.add(leaves1);

        const bushGeo = new THREE.DodecahedronGeometry(1);
        [[-3,-3], [3,-3], [-3,3], [3,3]].forEach(pos => {
            const bush = new THREE.Mesh(bushGeo, matTree);
            bush.position.set(pos[0], 0.8, pos[1]);
            group.add(bush);
        });
    }

    // 그림자 일괄 적용
    group.traverse(child => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });

    group.position.set(x, 0, z);
    group.scale.set(0.1, 0.1, 0.1);
    scene.add(group);
    return group;
}

// --- 6. Car Logic ---
function createRealCarMesh() {
    const group = new THREE.Group();
    const color = new THREE.Color().setHSL(Math.random(), 0.7, 0.5);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 3.5), new THREE.MeshStandardMaterial({ color: color }));
    body.position.y = 0.8; group.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 2), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    cabin.position.set(0, 1.7, -0.2); group.add(cabin);
    const wheelGeo = new THREE.BoxGeometry(0.5, 0.5, 0.8), wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    [[-1, 0.3, 1.2], [1, 0.3, 1.2], [-1, 0.3, -1.2], [1, 0.3, -1.2]].forEach(p => { const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(...p); group.add(w); });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffaa, emissive: 0xffffaa });
    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.2), lightMat); l1.position.set(-0.6, 0.9, 1.75); group.add(l1);
    const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.2), lightMat); l2.position.set(0.6, 0.9, 1.75); group.add(l2);
    return group;
}

function spawnCar() {
    if (cars.length > 200) return; 
    const validRes = []; 
    state.grid.forEach((c, i) => { 
        if (c?.type === 'residential') {
            let activeCars = 0;
            for (let j=0; j<cars.length; j++) if(cars[j].origin === i) activeCars++;
            if (activeCars < 2) validRes.push(i); 
        } 
    });
    if (validRes.length === 0) return;
    const start = validRes[Math.floor(Math.random() * validRes.length)];
    const {row, col} = getCoordinates(start);
    const road = [getIndex(row-1,col), getIndex(row+1,col), getIndex(row,col-1), getIndex(row,col+1)].find(n => n!==-1 && state.grid[n]?.type === 'road');
    if (road === undefined) return;
    const group = createRealCarMesh(); const p = getWorldPosition(start); group.position.set(p.x, 0, p.z); scene.add(group);
    cars.push({ mesh: group, current: start, target: road, progress: 0, origin: start });
}

function updateCars() {
    for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i]; c.progress += 0.02;
        if (c.progress >= 1) {
            const targetCoords = getCoordinates(c.target);
            let next = [getIndex(targetCoords.row-1, targetCoords.col), getIndex(targetCoords.row+1, targetCoords.col), getIndex(targetCoords.row, targetCoords.col-1), getIndex(targetCoords.row, targetCoords.col+1)].filter(n => n !== -1 && state.grid[n]?.type === 'road' && n !== c.current);
            if (next.length === 0) { const back = c.current; c.current = c.target; c.target = back; c.progress = 0; }
            else { c.current = c.target; c.target = next[Math.floor(Math.random() * next.length)]; c.progress = 0; }
        } else {
            const p1 = getWorldPosition(c.current), p2 = getWorldPosition(c.target);
            c.mesh.position.set(p1.x + (p2.x - p1.x) * c.progress, 0, p1.z + (p2.z - p1.z) * c.progress);
            c.mesh.lookAt(p2.x, 0, p2.z);
        }
    }
}

// --- 7. Core Game Systems ---
function calculateStats() {
    let totalPop = 0, cCap = 0, iCap = 0;
    let roads = 0, banks = 0, gas = 0, supers = 0, cCount = 0, iCount = 0, resCount = 0;
    let eProd = 1, eCons = 0, wProd = 1, wCons = 0, pDelta = 0;
    state.grid.forEach(cell => {
        if (!cell) return;
        const b = BUILDINGS[cell.type];
        if (b.energy > 0) eProd += b.energy; else if (b.energy < 0) eCons += Math.abs(b.energy);
        if (b.water > 0) wProd += b.water; else if (b.water < 0) wCons += Math.abs(b.water);
        if (b.id === 'industrial') pDelta += 1; else if (b.id === 'park') pDelta -= 2;
        if (b.pop) totalPop += b.pop;
        if (b.id === 'residential') resCount++;
        if (b.id === 'commercial') { cCap += b.jobs; cCount++; }
        else if (b.id === 'industrial') { iCap += b.jobs; iCount++; }
        else if (b.id === 'road') roads++; else if (b.id === 'bank') banks++;
        else if (b.id === 'gas_station') gas++; else if (b.id === 'supermarket') supers++;
    });
    let avail = totalPop;
    const iWorkers = Math.min(avail, iCap); avail -= iWorkers;
    const cWorkers = Math.min(avail, cCap); avail -= cWorkers;
    const income = (iWorkers*7) + (cWorkers*5) + (avail*2) + (banks * (cCount*8 + iCount*12)) + (gas * cars.length * 2) + (supers * resCount * 3);
    return { pop: totalPop, iWorkers, cWorkers, eProd, eCons, wProd, wCons, pDelta, income, supers };
}

function updateBuildingLabels(stats) {
    let remI = stats.iWorkers, remC = stats.cWorkers;
    state.grid.forEach((cell, index) => {
        if (!cell) return;
        const mesh = buildingMeshes.get(index);
        const label = mesh?.getObjectByName('infoLabel');
        if (!label) return;
        if (cell.type === 'industrial') { const c = Math.min(remI, 50); remI -= c; updateLabel(label, `${c}/50`); }
        else if (cell.type === 'commercial') { const c = Math.min(remC, 10); remC -= c; updateLabel(label, `${c}/10`); }
    });
}

function updateStatsUI() {
    const stats = calculateStats(); updateBuildingLabels(stats);
    document.getElementById('money-display').innerText = Math.floor(state.money).toLocaleString();
    let eff = (stats.eProd < stats.eCons ? 0.5 : 1) * (stats.wProd < stats.wCons ? 0.5 : 1);
    const incEl = document.getElementById('income-display'); incEl.innerText = `(+${Math.floor(stats.income * eff)}/일)`;
    incEl.className = eff < 1.0 ? 'text-xs text-red-400 font-bold' : 'text-xs text-green-400 font-normal';
    document.getElementById('pop-employed').innerText = stats.iWorkers + stats.cWorkers;
    document.getElementById('pop-unemployed').innerText = stats.pop - (stats.iWorkers + stats.cWorkers);
    document.getElementById('energy-display').innerText = `${stats.eProd}/${stats.eCons}`;
    document.getElementById('water-display').innerText = `${stats.wProd}/${stats.wCons}`;
    document.getElementById('pollution-display').innerText = state.pollution;
    document.getElementById('day-display').innerText = state.day;
}

function updateRoadNeighbors(index) {
    const { row, col } = getCoordinates(index);
    [index, getIndex(row-1,col), getIndex(row+1,col), getIndex(row,col-1), getIndex(row,col+1)].forEach(tIdx => {
        if (tIdx !== -1 && state.grid[tIdx]?.type === 'road') {
            const old = buildingMeshes.get(tIdx); if(old) scene.remove(old);
            const p = getWorldPosition(tIdx);
            const nMesh = createBuildingMesh('road', p.x, p.z, tIdx);
            nMesh.scale.set(1,1,1); buildingMeshes.set(tIdx, nMesh);
        }
    });
}

function gameTick() {
    // 일시정지 조건
    if (!document.getElementById('map-select-modal').classList.contains('hidden') || 
        !document.getElementById('game-over-modal').classList.contains('hidden') || 
        !document.getElementById('event-modal').classList.contains('hidden') || 
        !document.getElementById('tutorial-prompt-modal').classList.contains('hidden') ||
        isTutorialActive ||
        state.grid.every(c => c === null)) return;
        
    state.day++; const stats = calculateStats();
    state.pollution = Math.max(0, state.pollution + stats.pDelta);
    if (state.pollution >= 300) { showGameOverModal(); updateStatsUI(); return; }
    if (state.day % 100 === 0) triggerSpecialEvent();
    let eff = (stats.eProd < stats.eCons ? 0.5 : 1) * (stats.wProd < stats.wCons ? 0.5 : 1);
    const net = Math.floor(stats.income * eff);
    if (net > 0) state.money += net;
    updateStatsUI(); saveGame();
}

function triggerSpecialEvent() {
    const evts = [
        { title: "🏛️ 정부 지원금", desc: "지원금이 도착했습니다.", effText: "자금 +1,000", type: "good", action: () => state.money += 1000 },
        { title: "🧹 대청소의 날", desc: "도시가 깨끗해집니다.", effText: "오염도 -20", type: "good", action: () => state.pollution = Math.max(0, state.pollution - 20) },
        { title: "🏭 공장 폐수 유출", desc: "환경이 오염되었습니다.", effText: "오염도 +30", type: "bad", action: () => state.pollution += 30 }
    ];
    const e = evts[Math.floor(Math.random() * evts.length)]; e.action(); updateStatsUI();
    document.getElementById('event-day-display').innerText = state.day;
    document.getElementById('event-title').innerText = e.title;
    document.getElementById('event-title').className = e.type === 'bad' ? 'text-xl font-bold text-red-500' : 'text-xl font-bold text-white';
    document.getElementById('event-desc').innerHTML = `${e.desc}<br><span class="${e.type==='bad'?'text-red-400':'text-yellow-400'} font-bold text-lg mt-3 block bg-gray-900/50 p-2 rounded">${e.effText}</span>`;
    document.getElementById('event-modal').classList.remove('hidden');
}

// --- 8. UI Handlers & Tutorial ---
function handlePointerUp(e) {
    if (isTutorialActive) {
        showToast("튜토리얼 진행 중에는 건설할 수 없습니다.", "error");
        return;
    }

    if(Math.abs(e.clientX-startX)<5 && Math.abs(e.clientY-startY)<5) {
        if (e.target.closest('#ui-layer button') || e.target.closest('aside')) return;
        
        raycaster.setFromCamera(mouse, camera);
        const inter = raycaster.intersectObjects(gridMeshes);
        if (inter.length > 0) {
            const idx = inter[0].object.userData.index;
            
            if (state.terrain && state.terrain[idx] === 1) {
                if (selectedTool !== 'bulldozer') showToast("물 위에는 건설할 수 없습니다!", "error");
                return;
            }

            if (selectedTool === 'bulldozer') {
                if (state.grid[idx]) {
                    const type = state.grid[idx].type;
                    state.grid[idx] = null;
                    const mesh = buildingMeshes.get(idx); if(mesh) scene.remove(mesh);
                    buildingMeshes.delete(idx); if (type === 'road') updateRoadNeighbors(idx);
                    
                    for (let i = cars.length - 1; i >= 0; i--) {
                        if (cars[i].origin === idx) {
                            scene.remove(cars[i].mesh);
                            cars.splice(i, 1);
                        }
                    }
                    saveGame(); updateStatsUI();
                }
            } else {
                if (state.grid[idx]) { showToast("이미 건물이 있습니다!", "error"); return; }
                const b = BUILDINGS[selectedTool];
                const roadExists = state.grid.some(c => c && c.type === 'road');
                const neighbors = [getIndex(Math.floor(idx/GRID_SIZE)-1, idx%GRID_SIZE), getIndex(Math.floor(idx/GRID_SIZE)+1, idx%GRID_SIZE), getIndex(Math.floor(idx/GRID_SIZE), idx%GRID_SIZE-1), getIndex(Math.floor(idx/GRID_SIZE), idx%GRID_SIZE+1)];
                const isAdj = neighbors.some(n => n!==-1 && state.grid[n]?.type === 'road');
                
                if (selectedTool === 'road') { 
                    if(roadExists && !isAdj){ showToast("도로는 기존 도로와 이어주세요!", "error"); return; } 
                } else { 
                    if(!isAdj){ showToast("건물은 반드시 도로 옆에 지어야 합니다!", "error"); return; } 
                }
                
                const stats = calculateStats();
                const surplusEnergy = stats.eProd - stats.eCons;
                const surplusWater = stats.wProd - stats.wCons;
                if (b.energy < 0 && surplusEnergy < Math.abs(b.energy)) { showToast("전력이 부족합니다!", "error"); return; }
                if (b.water < 0 && surplusWater < Math.abs(b.water)) { showToast("물이 부족합니다!", "error"); return; }

                if (state.money < b.cost) { showToast("자금이 부족합니다!", "error"); return; }
                
                state.money -= b.cost; state.grid[idx] = { type: selectedTool };
                const newMesh = createBuildingMesh(selectedTool, inter[0].object.position.x, inter[0].object.position.z, idx);
                if(newMesh) { buildingMeshes.set(idx, newMesh); }
                if (selectedTool === 'road') updateRoadNeighbors(idx);
                saveGame(); updateStatsUI(); showFloatingText(e.clientX, e.clientY, `-₩${b.cost}`, "text-red-400");
            }
        }
    }
}

function renderTools() {
    const container = document.getElementById('tools-container'); container.innerHTML = '';
    Object.keys(CATEGORIES).forEach(key => {
        const div = document.createElement('div'); div.className = 'text-xs font-bold text-gray-500 mt-4 mb-2 px-1 uppercase tracking-wider';
        div.textContent = CATEGORIES[key].name; container.appendChild(div);
        CATEGORIES[key].items.forEach(tid => {
            const b = BUILDINGS[tid]; const btn = document.createElement('button');
            btn.className = `flex items-center gap-3 p-3 rounded-lg text-left transition hover:bg-gray-700/80 border border-transparent w-full mb-1 ${selectedTool === b.id ? 'bg-gray-700/80 border-blue-500 ring-1 ring-blue-500' : ''}`;
            btn.onclick = () => { selectedTool = b.id; renderTools(); updateToolInfo(tid); };
            btn.innerHTML = `<span class="text-2xl">${b.icon}</span><div class="flex flex-col hidden sm:flex"><div class="font-bold text-xs text-gray-200">${b.name}</div><div class="text-xs text-gray-400">${b.id==='bulldozer'?'제거':'₩'+b.cost}</div></div>`;
            container.appendChild(btn);
        });
    });
}

// --- Tutorial Logic ---
const tutorialSteps = [
    { title: "👋 환영합니다!", desc: "3D 미니 시티 빌더에 오신 것을 환영합니다!<br><br><b>마우스를 클릭&드래그</b>하여 화면을 회전하고, <b>마우스 휠</b>을 굴려 화면을 확대/축소할 수 있습니다." },
    { title: "📊 도시 자원 관리", desc: "화면 상단에서 <b>자금, 인구, 전력, 물, 오염도</b>를 확인하세요.<br><br><b>전력(⚡)</b>이나 <b>물(💧)</b>이 부족하면 새로운 건물을 지을 수 없습니다! 부족해지면 발전소와 급수탑을 지어주세요." },
    { title: "🛣️ 핵심 규칙: 도로 연결", desc: "이 게임에서 가장 중요한 규칙입니다!<br><br><span class='text-red-400 font-bold text-base'>모든 건물은 반드시 '도로' 옆에 지어져야 합니다.</span><br>도로가 없거나 이어지지 않은 외딴 곳에는 건물을 건설할 수 없습니다." },
    { title: "🌊 지형 제약: 물줄기", desc: "화면에 보이는 파란색 타일은 <b>물줄기(강/호수)</b>입니다.<br><br>물 위에는 어떠한 건물이나 도로도 설치할 수 없으니, 주어진 땅을 잘 활용하여 도시를 계획하세요." },
    { title: "🏙️ 건설 시작!", desc: "먼저 <b>도로</b>를 깔고, 그 옆에 <b>주거지</b>를 지어 인구를 늘리세요. 그런 다음 <b>회사나 공장</b>을 지으면 사람들이 일을 하고 자금을 벌어옵니다.<br><br>이제 나만의 멋진 도시를 완성해 보세요!" }
];
let curTutorialStep = 0;

function startTutorial() {
    document.getElementById('tutorial-prompt-modal').classList.add('hidden');
    document.getElementById('tutorial-box').classList.remove('hidden');
    isTutorialActive = true;
    curTutorialStep = 0;
    renderTutorialStep();
}

function renderTutorialStep() {
    const step = tutorialSteps[curTutorialStep];
    document.getElementById('tutorial-title').innerHTML = step.title;
    document.getElementById('tutorial-desc').innerHTML = step.desc;
    const nextBtn = document.getElementById('tutorial-next-btn');
    nextBtn.innerText = (curTutorialStep === tutorialSteps.length - 1) ? "시작하기!" : "다음";
}

function nextTutorialStep() {
    if (curTutorialStep < tutorialSteps.length - 1) {
        curTutorialStep++;
        renderTutorialStep();
    } else {
        skipTutorial();
    }
}

function skipTutorial() {
    document.getElementById('tutorial-prompt-modal').classList.add('hidden');
    document.getElementById('tutorial-box').classList.add('hidden');
    isTutorialActive = false;
}

// --- Util Functions ---
function updateToolInfo(id) { document.getElementById('tool-info-title').textContent = `${BUILDINGS[id].icon} ${BUILDINGS[id].name}`; document.getElementById('tool-info-desc').textContent = BUILDINGS[id].desc; }
function showToast(m, t) { const el = document.createElement('div'); el.className = `${t==='error'?'bg-red-600':'bg-blue-600'} text-white px-4 py-2 rounded shadow-lg text-sm animate-bounce z-50`; el.innerText = m; document.getElementById('toast-container').appendChild(el); setTimeout(() => el.remove(), 3000); }
function showFloatingText(x, y, t, c) { const el = document.createElement('div'); el.className = `floating-text ${c}`; el.innerText = t; el.style.left = x + 'px'; el.style.top = y + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 1500); }
function toggleTools(s) { document.getElementById('tools-sidebar').classList.toggle('sidebar-closed', !s); document.getElementById('tools-open-btn').classList.toggle('hidden', s); }
function onWindowResize() { camera.left = -150*(window.innerWidth/window.innerHeight); camera.right = 150*(window.innerWidth/window.innerHeight); camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }
function saveGame() { localStorage.setItem('miniCitySave', JSON.stringify(state)); }

function loadGame() { 
    const s = localStorage.getItem('miniCitySave'); 
    if (s) { 
        try { 
            const p = JSON.parse(s); 
            state = {...state, ...p}; 
            if(!state.terrain || state.terrain.length !== GRID_SIZE*GRID_SIZE) {
                state.terrain = Array(GRID_SIZE*GRID_SIZE).fill(0);
            }
            return true;
        } catch(e){} 
    } 
    return false;
}

function sync3DWorld() { 
    buildingMeshes.forEach(m => scene.remove(m)); buildingMeshes.clear(); 
    state.grid.forEach((c, i) => { 
        if(c){ 
            const p = getWorldPosition(i); 
            const mesh = createBuildingMesh(c.type, p.x, p.z, i); 
            if(mesh) { mesh.scale.set(1,1,1); buildingMeshes.set(i, mesh); } 
        } 
    }); 
}

// --- Map Modal Logic ---
function showMapSelectModal(isNewGame) {
    document.getElementById('map-select-modal').classList.remove('hidden');
    document.getElementById('map-select-warning').classList.toggle('hidden', isNewGame);
    document.getElementById('map-select-cancel').classList.toggle('hidden', isNewGame);
}

function hideMapSelectModal() {
    document.getElementById('map-select-modal').classList.add('hidden');
}

function closeEventModal() { document.getElementById('event-modal').classList.add('hidden'); }
function showGameOverModal() { document.getElementById('game-over-modal').classList.remove('hidden'); }
function showResetModal() { document.getElementById('reset-modal').classList.remove('hidden'); }
function hideResetModal() { document.getElementById('reset-modal').classList.add('hidden'); }

function executeReset(layoutType = null, showTutorialOption = true) { 
    const finalLayout = layoutType || 1;
    state = { 
        money: 1000, 
        day: 1, 
        pollution: 0, 
        grid: Array(GRID_SIZE * GRID_SIZE).fill(null),
        terrain: generateTerrain(finalLayout)
    }; 
    cars.forEach(c => scene.remove(c.mesh)); cars = []; 
    
    hideMapSelectModal(); 
    hideResetModal();
    document.getElementById('game-over-modal').classList.add('hidden'); 
    
    updateGridVisuals();
    sync3DWorld(); 
    updateStatsUI(); 
    saveGame();

    if(showTutorialOption) {
        document.getElementById('tutorial-prompt-modal').classList.remove('hidden');
    }
}

function init() {
    initThreeJS(); 
    const hasSave = loadGame(); 
    renderTools(); 
    updateToolInfo(selectedTool);
    
    setInterval(gameTick, TICK_RATE); 
    setInterval(spawnCar, 3000);

    if (hasSave) {
        updateGridVisuals();
        sync3DWorld(); 
        updateStatsUI();
    } else {
        showMapSelectModal(true);
    }

    window.addEventListener('resize', onWindowResize);
    const c = renderer.domElement;
    c.addEventListener('pointermove', (e) => { 
        if (isTutorialActive) { hoverMesh.visible = false; return; }
        
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1; 
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1; 
        raycaster.setFromCamera(mouse, camera); 
        const inter = raycaster.intersectObjects(gridMeshes); 
        if (inter.length > 0) { 
            const idx = inter[0].object.userData.index;
            hoverMesh.position.set(inter[0].object.position.x, 0.5, inter[0].object.position.z); 
            if (state.terrain && state.terrain[idx] === 1) {
                hoverMesh.material.color.setHex(0xff0000);
            } else {
                hoverMesh.material.color.setHex(selectedTool === 'bulldozer' ? 0xff0000 : 0xffffff); 
            }
            hoverMesh.visible = true; 
        } else hoverMesh.visible = false; 
    });
    c.addEventListener('pointerdown', (e) => { if(e.button===0){ startX=e.clientX; startY=e.clientY; } });
    c.addEventListener('pointerup', handlePointerUp);
    function animate() { requestAnimationFrame(animate); controls.update(); updateCars(); renderer.render(scene, camera); buildingMeshes.forEach(m => { if(m.scale.x < 1) { m.scale.x += 0.1; m.scale.y += 0.1; m.scale.z += 0.1; if(m.scale.x > 1) m.scale.set(1,1,1); } }); }
    animate();
}
init();