(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const loading = document.getElementById('loading');
  const statsEl = document.getElementById('stats');
  const legendEl = document.getElementById('legend');
  const detailEl = document.getElementById('detail');
  const relationsEl = document.getElementById('relations');
  const params = new URLSearchParams(location.search);
  if (params.get('embed') === '1') document.body.classList.add('embed');

  const state = {
    nodes: [],
    edges: [],
    byId: new Map(),
    categories: [],
    total: 0,
    shown: 0,
    selectedId: null,
    hoverId: null,
    categoryFilter: params.get('category') || '',
    query: (params.get('q') || '').trim().toLowerCase(),
    yaw: -0.62,
    pitch: 0.34,
    zoom: 1,
    fit: 1,
    panX: 0,
    panY: 0,
    ready: false,
    auto: false,
    labels: false,
    compact: false,
    drag: null,
    width: 0,
    height: 0,
    dpr: 1,
  };

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const hash = (text) => {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  };
  const randomFor = (text, salt) => {
    let value = hash(`${text}:${salt}`) || 1;
    return () => {
      value ^= value << 13; value >>>= 0;
      value ^= value >>> 17;
      value ^= value << 5; value >>>= 0;
      return value / 4294967296;
    };
  };
  const gas = document.getElementById('nebula');
  const dust = document.getElementById('dust');
  const yieldTask = () => window.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));

  // Build a tileable, multi-scale density field once. Subsequent samples can
  // warp it at different scales without resumming the octaves for every pixel.
  async function densityField(random) {
    const field = new Float32Array(512 * 512);
    const lattice = new Float32Array(field.length);
    let start = performance.now();
    for (let size = 4, weight = 1; size <= 512; size *= 2, weight *= 0.63) {
      for (let i = 0; i < size * size; i++) lattice[i] = random() - 0.5;
      const mask = size - 1;
      for (let y = 0; y < 512; y++) {
        const v = y * size / 512;
        const top = Math.floor(v) * size, bottom = ((Math.floor(v) + 1) & mask) * size;
        let fy = v % 1;
        fy *= fy * (3 - 2 * fy);
        for (let x = 0; x < 512; x++) {
          const u = x * size / 512, a = Math.floor(u), b = (a + 1) & mask;
          let fx = u - a;
          fx *= fx * (3 - 2 * fx);
          const lo = lattice[top + a] * (1 - fx) + lattice[top + b] * fx;
          const hi = lattice[bottom + a] * (1 - fx) + lattice[bottom + b] * fx;
          field[y * 512 + x] += (lo + (hi - lo) * fy) * weight;
        }
        if (!(y % 32) && performance.now() - start > 5) {
          await yieldTask();
          start = performance.now();
        }
      }
    }
    return (x, y) => {
      const a = Math.floor(x), b = Math.floor(y);
      const i = a & 511, j = (a + 1) & 511;
      const top = (b & 511) * 512, bottom = ((b + 1) & 511) * 512;
      const u = x - a, v = y - b;
      return (field[top + i] * (1 - u) + field[top + j] * u) * (1 - v)
        + (field[bottom + i] * (1 - u) + field[bottom + j] * u) * v;
    };
  }

  // Sample a bounded set of actual 3D positions for the wisps. Unlike the
  // distant sky, these clouds orbit and separate with their memory clusters.
  const wisps = [];
  async function buildWisps(noise) {
    const groups = new Map();
    for (const node of state.nodes) {
      if (!groups.has(node.category)) groups.set(node.category, []);
      groups.get(node.category).push(node);
    }
    const size = 144;
    const sprites = [];
    for (let k = 0; k < 3; k++) {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = size;
      const brush = sprite.getContext('2d');
      const pixels = brush.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size - 0.5, v = y / size - 0.5;
          const bend = noise(250 * v + k * 120, 320 * u);
          const billow = noise(280 * u + k * 174, 460 * v + 92 * bend);
          const fade = Math.max(0, 1 - 4 * (u * u + v * v));
          pixels.data[(y * size + x) * 4 + 3] = 255 * fade ** 2 * (0.5 + 1.5 * billow);
        }
      }
      brush.putImageData(pixels, 0, 0);
      sprites.push(sprite);
      await yieldTask();
    }
    let index = 0;
    for (const nodes of groups.values()) {
      const brushCanvas = document.createElement('canvas');
      brushCanvas.width = brushCanvas.height = size;
      const brush = brushCanvas.getContext('2d');
      brush.drawImage(sprites[index++ % sprites.length], 0, 0);
      brush.globalCompositeOperation = 'source-in';
      brush.fillStyle = nodes[0].color || '#b7d5ff';
      brush.fillRect(0, 0, size, size);
      const count = state.nodes.length > 180 ? 2 : 3;
      for (const node of nodes.slice(0, count)) wisps.push({ node, sprite: brushCanvas });
    }
  }

  function drawWisps() {
    if (state.selectedId !== null) return;
    const scale = Math.min(state.width, state.height) * Math.sqrt(state.zoom);
    ctx.globalCompositeOperation = 'lighter';
    for (const { node, sprite } of wisps) {
      if (state.categoryFilter && node.category !== state.categoryFilter) continue;
      if (!node.matches) continue;
      const p = node._p;
      const size = Math.min(350, scale * 0.42 * p.perspective);
      ctx.globalAlpha = 0.18 * p.perspective * (node.brightness ?? 1);
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // The two depth planes are baked in small tasks, never inside the draw loop.
  // Their extent is capped even on a 4K display. Both move with the camera.
  async function buildSky() {
    await yieldTask();
    const random = randomFor('dsh-memory', 'orion');
    const noise = await densityField(random);
    await buildWisps(noise);
    requestDraw();
    const size = clamp(Math.ceil(Math.max(state.width, state.height) * 1.28), 640, 1152);
    const clouds = gas.getContext('2d'), foreground = dust.getContext('2d');
    gas.width = gas.height = dust.width = dust.height = size;
    const rows = 32;
    const light = clouds.createImageData(size, rows);
    const veil = foreground.createImageData(size, rows);
    let start = performance.now();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const px = (x / size - 0.5) * 2.5, py = (y / size - 0.5) * 2.5;
        const u = px * 0.86 - py * 0.51, v = py * 0.86 + px * 0.51;
        const a = noise(277 * u + 185, 314 * v + 170);
        const b = noise(320 * v + 37, 284 * u + 81);
        const s = u + a * 0.38, t = v + b * 0.34 + 0.085 * Math.sin(6 * u);
        const fold = noise(s * 440 + 34, t * 550 + 120);
        const plume = noise(t * 640 + 65 * fold, s * 410 + 105 * b);
        const filament = noise(850 * s + 140 * plume, 1080 * t + 60 * fold);
        const density = fold * 0.72 + plume * 0.63 + filament * 0.32;
        const r = u * u * 1.9 + t * t * 8.5;
        const mass = Math.exp(-r * 1.6 - v * v * 0.8);
        const core = Math.exp(-8 * s * s - 22 * t * t);
        const cloud = mass * clamp(0.48 + 1.4 * density, 0, 1.4);
        const rim = mass / (1 + 1200 * (density - 0.12) ** 2);
        const heat = core * (0.45 + 0.8 * plume + 0.42 * a) + rim * 0.12;
        const cyan = clamp(0.56 + s * 1.45 + b * 0.9 + 0.4 * filament, 0, 1);
        const diffuse = Math.exp(-r * 0.6) * (0.65 + a * 0.5 + fold * 0.4);
        const grain = (random() - 0.5) * (3 + 11 * cloud);
        const i = 4 * ((y % rows) * size + x);
        light.data[i] = 3 + 17 * diffuse + cloud * (125 - 102 * cyan) + 167 * heat + grain;
        light.data[i + 1] = 5 + 25 * diffuse + cloud * (36 + 112 * cyan) + 107 * heat + grain;
        light.data[i + 2] = 14 + 68 * diffuse + cloud * (107 + 75 * cyan) + 81 * heat + grain;
        light.data[i + 3] = 255;

        // Cool foreground dust partially occludes the hot emission behind it.
        const lane = v - 0.12 * Math.sin(u * 5 + 0.6) + a * 0.41 + plume * 0.16;
        const smoke = noise(570 * u + 130 * b, 1100 * lane + 115 * filament);
        const opticalDepth = Math.exp(-lane * lane * 28 - u * u * 2.6);
        const ash = clamp((0.58 + 1.8 * smoke) * opticalDepth, 0, 0.94);
        veil.data[i] = 5 + 26 * (1 - ash);
        veil.data[i + 1] = 6 + 12 * (1 - ash);
        veil.data[i + 2] = 18 + 28 * (1 - ash);
        veil.data[i + 3] = 244 * ash;
      }
      if ((y + 1) % rows === 0 || y === size - 1) {
        const top = y - y % rows;
        clouds.putImageData(light, 0, top);
        foreground.putImageData(veil, 0, top);
      }
      if (performance.now() - start > 5) {
        await yieldTask();
        start = performance.now();
      }
    }
    await yieldTask();
    const stars = [nodeSprite('#ffdfbb', false), nodeSprite('#bddaff', false)];
    for (let i = 0; i < size * 8; i++) {
      const brush = i % 4 === 0 ? foreground : clouds;
      const x = random() * size, y = random() * size;
      const brightness = random() ** 6;
      const radius = 0.45 + brightness * 1.25;
      brush.fillStyle = i % 8 === 1 ? '#ffdbbb' : '#c2deff';
      brush.globalAlpha = 0.17 + 0.8 * brightness;
      brush.fillRect(x, y, radius, radius);
      if (i % 159 === 0) {
        brush.globalAlpha = 0.58;
        brush.drawImage(stars[i % 2], x - 8, y - 8, 16, 16);
      }
      if (!(i % 2048)) await yieldTask();
    }
    document.body.dataset.sky = 'ready';
  }

  function moveSky() {
    const yaw = state.yaw + 0.62, pitch = state.pitch - 0.34;
    const scale = Math.max(state.width, state.height);
    const zoom = Math.max(0.94, Math.pow(state.zoom, 0.23));
    for (const layer of [gas, dust]) {
      const depth = layer === gas ? 0.035 : 0.070;
      const dx = Math.sin(yaw) * scale + clamp(state.panX, -scale * 0.45, scale * 0.45);
      const dy = Math.sin(pitch) * scale + clamp(state.panY, -scale * 0.45, scale * 0.45);
      const angle = Math.sin(yaw) * depth * 0.75;
      layer.style.transform = `translate(-50%, -50%) translate3d(${dx * depth}px,${dy * depth}px,0) rotate(${angle}rad) scale(${zoom})`;
    }
  }

  const nodeSprites = new Map();
  function nodeSprite(color, bright) {
    const key = color + (bright ? '*' : '');
    if (nodeSprites.has(key)) return nodeSprites.get(key);
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const brush = sprite.getContext('2d');
    const halo = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, value] of [[0, '#ffffff'], [0.045, '#ffffff'], [0.082, color],
      [0.14, color + 'a0'], [0.27, color + '47'], [0.57, color + '13'], [1, color + '00']]) {
      halo.addColorStop(stop, value);
    }
    brush.fillStyle = halo;
    brush.fillRect(0, 0, 128, 128);
    brush.translate(64, 64);
    if (!bright) brush.globalAlpha = 0.18;
    for (let i = 0; i < 4; i++) {
      const ray = brush.createLinearGradient(0, 0, 55, 0);
      ray.addColorStop(0, '#ffffff');
      ray.addColorStop(0.3, color + '88');
      ray.addColorStop(1, color + '00');
      brush.fillStyle = ray;
      brush.beginPath();
      brush.moveTo(0, -1.6);
      brush.lineTo(60, 0);
      brush.lineTo(0, 1.6);
      brush.fill();
      brush.rotate(Math.PI / 2);
    }
    nodeSprites.set(key, sprite);
    return sprite;
  }

  function categoryCenters(nodes) {
    const keys = [...new Set(nodes.map((node) => node.category || 'uncategorized'))];
    const centers = new Map();
    keys.forEach((key, index) => {
      const angle = (index / Math.max(1, keys.length)) * Math.PI * 2 - Math.PI / 2;
      const radius = keys.length === 1 ? 0 : 0.72;
      centers.set(key, {
        x: Math.cos(angle) * radius,
        y: ((index % 3) - 1) * 0.32,
        z: Math.sin(angle) * radius,
      });
    });
    return centers;
  }

  async function layout(nodes, edges) {
    const centers = categoryCenters(nodes);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    for (const node of nodes) {
      const random = randomFor(node.id, 'position');
      const center = centers.get(node.category || 'uncategorized') || { x: 0, y: 0, z: 0 };
      const radius = 0.13 + random() * 0.25;
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      node.x = center.x + Math.sin(phi) * Math.cos(theta) * radius;
      node.y = center.y + Math.cos(phi) * radius * 0.8;
      node.z = center.z + Math.sin(phi) * Math.sin(theta) * radius;
      node.vx = 0; node.vy = 0; node.vz = 0;
      node.degree = 0;
    }
    for (const edge of edges) {
      const left = byId.get(edge.source);
      const right = byId.get(edge.target);
      if (left !== undefined) left.degree += 1;
      if (right !== undefined) right.degree += 1;
    }
    const steps = nodes.length > 180 ? 64 : nodes.length > 80 ? 90 : 126;
    let start = performance.now();
    for (let step = 0; step < steps; step += 1) {
      if (performance.now() - start > 6) {
        await yieldTask();
        start = performance.now();
      }
      const cooling = 1 - step / steps;
      for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
        const left = nodes[leftIndex];
        for (let rightIndex = leftIndex + 1; rightIndex < nodes.length; rightIndex += 1) {
          const right = nodes[rightIndex];
          let dx = left.x - right.x;
          let dy = left.y - right.y;
          let dz = left.z - right.z;
          let distance2 = dx * dx + dy * dy + dz * dz;
          if (distance2 < 0.0008) {
            const random = randomFor(`${left.id}:${right.id}`, step);
            dx += (random() - 0.5) * 0.02;
            dy += (random() - 0.5) * 0.02;
            dz += (random() - 0.5) * 0.02;
            distance2 = dx * dx + dy * dy + dz * dz + 0.0008;
          }
          const distance = Math.sqrt(distance2);
          const force = Math.min(0.07, 0.0018 / distance2) * cooling;
          const fx = (dx / distance) * force;
          const fy = (dy / distance) * force;
          const fz = (dz / distance) * force;
          left.vx += fx; left.vy += fy; left.vz += fz;
          right.vx -= fx; right.vy -= fy; right.vz -= fz;
        }
        const center = centers.get(left.category || 'uncategorized') || { x: 0, y: 0, z: 0 };
        left.vx += (center.x - left.x) * 0.012;
        left.vy += (center.y - left.y) * 0.012;
        left.vz += (center.z - left.z) * 0.012;
        left.vx -= left.x * 0.004; left.vy -= left.y * 0.004; left.vz -= left.z * 0.004;
      }
      for (const edge of edges) {
        const left = byId.get(edge.source);
        const right = byId.get(edge.target);
        if (left === undefined || right === undefined) continue;
        const dx = right.x - left.x;
        const dy = right.y - left.y;
        const dz = right.z - left.z;
        const distance = Math.max(0.001, Math.sqrt(dx * dx + dy * dy + dz * dz));
        const target = 0.58;
        const force = (distance - target) * 0.055 * Math.max(0.2, edge.weight);
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;
        const fz = (dz / distance) * force;
        left.vx += fx; left.vy += fy; left.vz += fz;
        right.vx -= fx; right.vy -= fy; right.vz -= fz;
      }
      for (const node of nodes) {
        node.x += clamp(node.vx, -0.04, 0.04) * cooling;
        node.y += clamp(node.vy, -0.04, 0.04) * cooling;
        node.z += clamp(node.vz, -0.04, 0.04) * cooling;
        node.vx *= 0.76; node.vy *= 0.76; node.vz *= 0.76;
      }
    }
    let extent = 0;
    for (const node of nodes) extent = Math.max(extent, Math.abs(node.x), Math.abs(node.y), Math.abs(node.z));
    if (extent > 0) {
      const scale = Math.min(1.15, 1.0 / extent);
      for (const node of nodes) { node.x *= scale; node.y *= scale; node.z *= scale; }
    }
  }

  function rotate(x, y, z) {
    const cy = Math.cos(state.yaw);
    const sy = Math.sin(state.yaw);
    const cp = Math.cos(state.pitch);
    const sp = Math.sin(state.pitch);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    return { x: x1, y: y * cp - z1 * sp, z: y * sp + z1 * cp };
  }

  function project(node) {
    const rotated = rotate(node.x, node.y, node.z);
    const depth = 3.2 - rotated.z;
    const focal = Math.min(state.width, state.height) * 1.9 * state.zoom * state.fit;
    return {
      x: state.width / 2 + state.panX + (rotated.x * focal) / depth,
      y: state.height / 2 + state.panY + (rotated.y * focal) / depth,
      depth,
      perspective: 3.0 / depth,
    };
  }

  function nodeRadius(node) {
    const density = clamp(Math.sqrt(42 / state.nodes.length), 0.55, 1);
    const size = 3.6 + Math.min(5.2, Math.log1p(Math.max(0, node.mentions)) * 1.55);
    return Math.max(2, size * density * clamp(Math.pow(node._p.perspective, 1.4), 0.56, 1.55));
  }

  function edgeWidth(weight) {
    return 0.42 + clamp(weight, 0, 1) * 0.95;
  }

  function fitView() {
    const focal = Math.min(state.width, state.height) * 1.9;
    const horizontal = Math.max(1, state.width * 0.43);
    const vertical = Math.max(1, state.height * 0.42 - 12);
    let scale = 1;
    for (const node of state.nodes) {
      const rotated = rotate(node.x, node.y, node.z);
      const perspective = focal / (3.2 - rotated.z);
      scale = Math.max(scale, Math.abs(rotated.x * perspective) / horizontal,
        Math.abs(rotated.y * perspective) / vertical);
    }
    state.fit = 1 / scale;
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(3200000 / (rect.width * rect.height)));
    if (rect.width === state.width && rect.height === state.height && dpr === state.dpr) return;
    state.width = Math.max(120, rect.width);
    state.height = Math.max(120, rect.height);
    const side = Math.max(state.width, state.height) * 1.35;
    gas.style.width = gas.style.height = dust.style.width = dust.style.height = side + 'px';
    state.dpr = dpr;
    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    fitView();
    requestDraw();
  }

  function matchesQuery(node) {
    if (!state.query) return true;
    const hay = `${node.text} ${node.categoryLabel} ${(node.tags ?? []).join(' ')}`.toLowerCase();
    return state.query.split(/\s+/).filter(Boolean).every((term) => hay.includes(term));
  }

  function connectedIds() {
    if (state.selectedId === null) return null;
    const ids = new Set([state.selectedId]);
    for (const edge of state.edges) {
      if (edge.source === state.selectedId) ids.add(edge.target);
      if (edge.target === state.selectedId) ids.add(edge.source);
    }
    return ids;
  }

  function textFor(node, limit) {
    const text = (node.text || '').replace(/\s+/g, ' ').trim();
    return text.length > limit ? `${text.slice(0, limit)}…` : text;
  }

  function drawLabels(connected) {
    if (!state.labels && !state.query && !state.hoverId && !state.selectedId) return;
    const candidates = [];
    for (const node of state.nodes) {
      const isSelected = node.id === state.selectedId;
      const isHover = node.id === state.hoverId;
      if (!state.labels && !isSelected && !isHover && !state.query) continue;
      if (state.categoryFilter.length > 0 && node.category !== state.categoryFilter && !isSelected && !isHover) continue;
      if (!node.matches && !isSelected && !isHover) continue;
      if (!isSelected && !isHover && !state.query && !connected && node.brightness < 0.5) continue;
      if (isSelected || isHover) candidates.push({ node, priority: isSelected ? Infinity : Number.MAX_VALUE, selected: isSelected, hovered: isHover });
      else if (connected !== null && connected.has(node.id)) candidates.push({ node, priority: 30 + node.mentions, selected: false });
      else candidates.push({ node, priority: node.mentions * 0.8 + Math.min(12, node.degree) });
    }
    candidates.sort((left, right) => right.priority - left.priority);
    const occupied = [];
    const visibleLabels = new Set();
    const embedded = document.body.classList.contains('embed');
    const limit = embedded ? 3 : state.width < 540 ? 4 : 7;
    ctx.textBaseline = 'middle';
    for (const candidate of candidates.slice(0, 26)) {
      const projectedNode = candidate.node._p;
      if (projectedNode === undefined) continue;
      if (connected !== null && !connected.has(candidate.node.id) && !candidate.hovered) continue;
      const emphasis = candidate.selected || candidate.hovered;
      ctx.font = `${emphasis ? 600 : 400} ${emphasis ? 12 : 11}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      const maxWidth = Math.min(state.width - 32, emphasis ? 250 : 126);
      let characters = emphasis ? 30 : 12;
      let label = textFor(candidate.node, characters);
      while (characters > 1 && ctx.measureText(label).width > maxWidth) {
        label = textFor(candidate.node, --characters);
      }
      if (visibleLabels.has(label)) continue;
      const width = ctx.measureText(label).width;
      const radius = nodeRadius(candidate.node);
      let x = projectedNode.x + radius + 10;
      const top = embedded ? 44 : 13;
      const y = emphasis ? clamp(projectedNode.y, top, state.height - 38) : projectedNode.y;
      if (x + width > state.width - 12) x = projectedNode.x - radius - width - 10;
      x = clamp(x, 12, state.width - width - 12);
      if (y < top || y > state.height - 38 || projectedNode.x < 0 || projectedNode.x > state.width || projectedNode.y < 0 || projectedNode.y > state.height) continue;
      const rect = { left: x - 7, top: y - 10, right: x + width + 7, bottom: y + 10 };
      if (occupied.some((used) => !(rect.right < used.left || rect.left > used.right || rect.bottom < used.top || rect.top > used.bottom))) continue;
      if (occupied.length >= limit) break;
      occupied.push(rect);
      visibleLabels.add(label);
      ctx.beginPath();
      ctx.roundRect(rect.left, rect.top, width + 14, 20, 6);
      ctx.fillStyle = emphasis ? '#203454' : '#0e192ee8';
      ctx.fill();
      ctx.strokeStyle = emphasis ? candidate.node.color || '#b7d5ff' : '#91a9d34d';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = emphasis ? '#f6f8fd' : '#c7d1e2';
      ctx.fillText(label, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!state.ready || state.nodes.length === 0) return;
    const width = state.width;
    const height = state.height;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    moveSky();

    for (const node of state.nodes) node._p = project(node);
    drawWisps();
    const connected = connectedIds();
    ctx.lineCap = 'round';
    // The host returns strongest links first. Only thin out the overview
    // during motion, never a focused node's links or the settled graph.
    const overview = state.selectedId === null && !state.categoryFilter && !state.query;
    const budget = state.compact ? 480 : state.auto || state.drag?.moved ? 1100 : Infinity;
    const edgeLimit = overview ? Math.min(budget, state.edges.length) : state.edges.length;
    const density = Math.min(1, Math.sqrt(100 / Math.max(1, state.edges.length)));
    for (let index = 0; index < edgeLimit; index++) {
      const edge = state.edges[index];
      const left = state.byId.get(edge.source);
      const right = state.byId.get(edge.target);
      if (left?._p === undefined || right?._p === undefined) continue;
      const active = state.selectedId === null || edge.source === state.selectedId || edge.target === state.selectedId;
      if (!active) continue;
      const inCategory = state.categoryFilter.length === 0
        || left.category === state.categoryFilter
        || right.category === state.categoryFilter;
      const inQuery = !state.query || left.matches || right.matches;
      if (!inCategory || !inQuery) continue;
      const depth = (left._p.depth + right._p.depth) / 2;
      const widthPx = edgeWidth(edge.weight) * clamp(1.35 - depth * 0.08, 0.55, 1.3);
      const focused = state.selectedId !== null;
      const alpha = (focused ? 0.44 + edge.weight * 0.55 : (0.095 + edge.weight * 0.34) * density)
        * clamp(1.75 - depth * 0.26, 0.26, 1);
      ctx.strokeStyle = focused ? state.byId.get(state.selectedId)?.color || '#b7d5ff'
        : left.category === right.category ? left.color || '#9cb7e3' : '#9cb7e3';
      ctx.globalAlpha = focused ? alpha : alpha * Math.min(left.brightness ?? 1, right.brightness ?? 1);
      ctx.lineWidth = focused ? widthPx + 0.65 : widthPx;
      ctx.beginPath();
      ctx.moveTo(left._p.x, left._p.y);
      ctx.lineTo(right._p.x, right._p.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const ordered = [...state.nodes].sort((left, right) => right._p.depth - left._p.depth);
    for (const node of ordered) {
      const p = node._p;
      if (p.x < -130 || p.y < -130 || p.x > width + 130 || p.y > height + 130) continue;
      const radius = nodeRadius(node);
      const dimmed = connected !== null && !connected.has(node.id);
      const filtered = state.categoryFilter.length > 0 && node.category !== state.categoryFilter;
      const unmatched = !node.matches;
      const hovered = node.id === state.hoverId;
      const selected = node.id === state.selectedId;
      const color = /^#[0-9a-f]{6}$/i.test(node.color) ? node.color : '#b7d5ff';
      const depthAlpha = clamp(1.58 - p.depth * 0.20, 0.56, 1);
      const light = state.query && !unmatched ? 1 : (node.brightness ?? 1);
      const alpha = selected || hovered ? 1 : (dimmed || filtered || unmatched ? 0.17 : 1) * depthAlpha * light;
      ctx.globalAlpha = alpha;
      const spriteSize = radius * (selected || hovered ? 19 : 14);
      const bright = selected || hovered || node.pinned || node.mentions >= 5 || (state.nodes.length < 100 && radius > 5);
      ctx.drawImage(nodeSprite(color, bright), p.x - spriteSize / 2, p.y - spriteSize / 2, spriteSize, spriteSize);
      if (selected || hovered) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius + (selected ? 7 : 4), 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = selected ? 1.5 : 1;
        ctx.stroke();
        if (selected) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius + 12, 0, Math.PI * 2);
          ctx.strokeStyle = color + '50';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      if (node.pinned) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd68a';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    drawLabels(connected);
  }

  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = null;
    for (const node of state.nodes) {
      const p = node._p;
      if (p === undefined) continue;
      const distance = Math.hypot(p.x - x, p.y - y);
      const hit = Math.max(6, nodeRadius(node) + 5);
      if (distance <= hit && (best === null || p.depth < best.p.depth)) best = { node, p };
    }
    return best?.node ?? null;
  }

  function select(id) {
    state.selectedId = id;
    renderLegend();
    renderDetail(id);
    requestDraw();
  }

  function metaPill(text, color) {
    const span = document.createElement('span');
    span.className = 'pill';
    span.textContent = text;
    if (color) span.style.color = color;
    return span;
  }

  function renderDetail(id) {
    if (id === null) {
      detailEl.className = 'detail muted';
      detailEl.textContent = '星光随记忆淡去，唤醒后重新点亮。点击星点查看详情。';
      relationsEl.replaceChildren();
      return;
    }
    const node = state.byId.get(id);
    if (node === undefined) return;
    detailEl.className = 'detail';
    detailEl.replaceChildren();
    const meta = document.createElement('div');
    meta.className = 'detail-meta';
    meta.append(
      metaPill(node.categoryLabel || '未分类', node.color),
      metaPill(node.kind === 'episode' ? '回合' : node.kind === 'note' ? '笔记' : '对话', '#aebbd8'),
      metaPill(node.stageLabel || '活跃', '#b8deed'),
      metaPill(`提及 ${node.mentions}`, '#9fb6d8'),
      metaPill(`关系 ${node.degree}`, '#9fb6d8'),
    );
    detailEl.append(meta);
    const text = document.createElement('div');
    text.textContent = node.text || '(无文本)';
    detailEl.append(text);
    const relations = [];
    for (const edge of state.edges) {
      const otherId = edge.source === id ? edge.target : edge.target === id ? edge.source : null;
      if (otherId !== null) relations.push({ id: otherId, weight: edge.weight });
    }
    relations.sort((left, right) => right.weight - left.weight);
    relationsEl.replaceChildren();
    for (const relation of relations.slice(0, 8)) {
      const other = state.byId.get(relation.id);
      if (other === undefined) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'relation';
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = dot.style.color = other.color;
      const label = document.createElement('span');
      label.className = 'relation-text';
      label.textContent = textFor(other, 24);
      const weight = document.createElement('span');
      weight.className = 'relation-weight';
      weight.textContent = relation.weight.toFixed(2);
      button.append(dot, label, weight);
      button.addEventListener('click', () => select(other.id));
      relationsEl.append(button);
    }
  }

  function renderLegend() {
    legendEl.replaceChildren();
    for (const category of state.categories) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'legend-item';
      button.dataset.active = state.categoryFilter === category.key ? 'true' : 'false';
      button.setAttribute('aria-pressed', button.dataset.active);
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = dot.style.color = category.color;
      const label = document.createElement('span');
      label.textContent = category.label;
      const count = document.createElement('span');
      count.className = 'legend-count';
      count.textContent = category.count;
      button.append(dot, label, count);
      button.addEventListener('click', () => {
        state.categoryFilter = state.categoryFilter === category.key ? '' : category.key;
        renderLegend();
        requestDraw();
      });
      legendEl.append(button);
    }
  }

  function refreshStats() {
    const count = state.shown === state.total ? state.shown : `${state.shown}/${state.total}`;
    statsEl.textContent = `${count} 节点 · ${state.edges.length} 关系`;
  }

  // Only schedule a frame when something changes. Coalesce wheel, pointer and
  // resize events and drop detail on slow devices only while the camera moves.
  let pending = false;
  let lastTime = 0;
  let slowFrames = 0;
  function requestDraw() {
    if (!pending && !document.hidden) {
      pending = true;
      requestAnimationFrame(frame);
    }
  }

  function frame(time) {
    pending = false;
    const moving = state.auto || state.drag?.moved;
    const delta = lastTime ? Math.min(50, time - lastTime) : 0;
    if (state.auto && !state.drag) state.yaw += delta * 0.00015;
    if (!moving) slowFrames = 0;
    else if (delta > 24) slowFrames = Math.min(8, slowFrames + 2);
    else if (delta < 19) slowFrames = Math.max(0, slowFrames - 1);
    state.compact = slowFrames >= 4;
    lastTime = moving ? time : 0;
    draw();
    if (state.auto && !state.drag) requestDraw();
  }

  function bind() {
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture?.(event.pointerId);
      state.drag = {
        x: event.clientX,
        y: event.clientY,
        yaw: state.yaw,
        pitch: state.pitch,
        panX: state.panX,
        panY: state.panY,
        moved: false,
        button: event.button,
        pointerId: event.pointerId,
      };
    });
    canvas.addEventListener('pointermove', (event) => {
      if (state.drag !== null) {
        const dx = event.clientX - state.drag.x;
        const dy = event.clientY - state.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) state.drag.moved = true;
        if (state.drag.button === 0) {
          state.yaw = state.drag.yaw + dx * 0.006;
          state.pitch = clamp(state.drag.pitch + dy * 0.0045, -1.25, 1.25);
        } else {
          state.panX = state.drag.panX + dx;
          state.panY = state.drag.panY + dy;
        }
        requestDraw();
        return;
      }
      const node = pick(event.clientX, event.clientY);
      if ((node?.id ?? null) !== state.hoverId) {
        state.hoverId = node?.id ?? null;
        canvas.style.cursor = node === null ? 'grab' : 'pointer';
        requestDraw();
      }
    });
    const end = (event) => {
      if (state.drag === null) return;
      const drag = state.drag;
      state.drag = null;
      requestDraw();
      canvas.releasePointerCapture?.(drag.pointerId);
      if (event.type === 'pointerup' && !drag.moved && drag.button === 0) select(pick(event.clientX, event.clientY)?.id ?? null);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      state.zoom = clamp(state.zoom * Math.exp(-event.deltaY * 0.0012), 0.4, 3.4);
      requestDraw();
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('dblclick', () => resetView());
    canvas.addEventListener('pointerleave', () => {
      if (state.hoverId !== null) {
        state.hoverId = null;
        requestDraw();
      }
    });
    document.addEventListener('visibilitychange', () => {
      lastTime = 0;
      if (!document.hidden) void refreshLights();
      requestDraw();
    });
    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(stage);
  }

  function resetView() {
    state.yaw = -0.62;
    state.pitch = 0.34;
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    fitView();
    requestDraw();
  }

  function openPopout() {
    const url = new URL(location.href);
    url.searchParams.delete('embed');
    url.searchParams.set('popout', '1');
    const opened = window.open(url.toString(), 'dsh-memory-graph', 'popup=yes,width=1120,height=820,resizable=yes,scrollbars=no');
    if (opened === null) {
      // A blocked popup is still recoverable: fullscreen keeps the graph usable.
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  async function load() {
    try {
      const response = await fetch('./api/graph', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ limit: 600 }),
        credentials: 'same-origin',
      });
      const payload = await response.json();
      if (!payload.ok) throw new Error(payload.error?.message || '加载图谱失败');
      const data = payload.value;
      state.lightToken = data.lightToken;
      state.nodes = Array.isArray(data.nodes) ? data.nodes : [];
      state.edges = Array.isArray(data.edges) ? data.edges : [];
      state.byId = new Map(state.nodes.map((node) => [node.id, node]));
      state.categories = Array.isArray(data.categories) ? data.categories : [];
      state.total = data.total ?? state.nodes.length;
      state.shown = data.shown ?? state.nodes.length;
      await layout(state.nodes, state.edges);
      for (const node of state.nodes) node.matches = matchesQuery(node);
      state.ready = true;
      if (state.nodes.length === 0) loading.textContent = '暂无可显示的记忆';
      else loading.classList.add('hidden');
      refreshStats();
      renderLegend();
      renderDetail(null);
      resize();
      fitView();
      requestDraw();
      // Allow interaction immediately, even if sky generation is slow or fails.
      if (state.nodes.length) void buildSky().catch(() => { document.body.dataset.sky = 'fallback'; });
      window.__DSM_GRAPH__ = {
        state,
        nodes: state.nodes,
        edges: state.edges,
        categories: state.categories,
        edgeWidth,
        nodeRadius: (node) => nodeRadius(node),
        project: (node) => project(node),
        select,
        resetView,
      };
    } catch (error) {
      loading.textContent = `加载失败：${error instanceof Error ? error.message : String(error)}`;
    }
  }

  // Reuse the layout and baked sky. Only update the displayed stars on a
  // version change, never inside the frame loop or in a hidden window.
  let checking = false;
  async function refreshLights() {
    if (checking || document.hidden || !state.ready || !state.nodes.length) return;
    checking = true;
    try {
      const response = await fetch('./api/lights', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lightToken: state.lightToken, ids: state.nodes.map(n => n.id) }),
        credentials: 'same-origin', signal: AbortSignal.timeout(8000),
      });
      const { value } = await response.json();
      if (!Array.isArray(value?.nodes)) return;
      if (value.nodes.length !== state.nodes.length) {
        // A star was deleted or blocked. Rebuild without stale text or edges.
        location.reload();
        return;
      }
      state.lightToken = value.lightToken;
      let changed = false;
      for (const next of value.nodes) {
        const node = state.byId.get(next.id);
        if (node && (node.brightness !== next.brightness || node.stage !== next.stage)) {
          Object.assign(node, next);
          changed = true;
        }
      }
      if (changed) {
        renderDetail(state.selectedId);
        requestDraw();
      }
    } catch {
      // A transient disconnect should leave the current view usable.
    } finally {
      checking = false;
    }
  }
  window.setInterval(refreshLights, 15000);

  document.getElementById('labels').addEventListener('click', (event) => {
    state.labels = !state.labels;
    event.currentTarget.dataset.active = String(state.labels);
    event.currentTarget.setAttribute('aria-pressed', String(state.labels));
    requestDraw();
  });
  document.getElementById('auto').addEventListener('click', (event) => {
    state.auto = !state.auto;
    requestDraw();
    event.currentTarget.dataset.active = state.auto ? 'true' : 'false';
    event.currentTarget.setAttribute('aria-pressed', String(state.auto));
  });
  document.getElementById('reset').addEventListener('click', resetView);
  document.getElementById('full').addEventListener('click', toggleFullscreen);
  document.getElementById('popout').addEventListener('click', openPopout);
  bind();
  void load();
})();
