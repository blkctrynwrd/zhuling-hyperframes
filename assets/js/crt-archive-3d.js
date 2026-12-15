// crt-archive-3d.js — Deterministic Three.js 3D Engine for HyperFrames
// Uses ONE shared WebGLRenderer pooled across all 26 compositions (zero WebGL context eviction!),
// driven strictly by timeline time `t` via `hf-seek` (no requestAnimationFrame, no unseeded Math.random).

(function () {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function easeInOut(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function getSharedRenderer() {
    if (!window.THREE) return null;
    if (!window.__ZL_SHARED_GL) {
      const offCanvas = document.createElement("canvas");
      offCanvas.width = 1920;
      offCanvas.height = 1080;
      const renderer = new THREE.WebGLRenderer({
        canvas: offCanvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(1);
      renderer.setSize(1920, 1080, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      window.__ZL_SHARED_GL = { renderer, offCanvas };
    }
    return window.__ZL_SHARED_GL;
  }

  function makeGlowSpriteTex(colorHex) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, colorHex);
    g.addColorStop(0.35, colorHex + "88");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function makeLabelPlane(text, subtext, accentHex, width = 3.2, height = 1.1) {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = Math.round((640 * height) / width);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(10,14,20,0.88)";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
    ctx.fillStyle = "#f2ede3";
    ctx.font = "bold 46px ArchiveSerif, SimSun, serif";
    ctx.fillText(text, 28, Math.round(c.height * 0.48));
    if (subtext) {
      ctx.fillStyle = "#b0bac9";
      ctx.font = "28px ArchiveMono, Consolas, monospace";
      ctx.fillText(subtext, 28, Math.round(c.height * 0.8));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  }

  // =========================================================================
  // SCENE 1: 3D Guqin Resonant Strings & Warm Concert Dust (S01, S26)
  // =========================================================================
  function buildGuqinStage(opts) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07090d, 0.045);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    const key = new THREE.DirectionalLight(0xffe1b8, 2.2);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x4a8fd6, 1.1);
    rim.position.set(-6, 3, -4);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0x1f2633, 1.2));

    // Dark lacquered Guqin soundboard
    const boardGeo = new THREE.BoxGeometry(16, 0.45, 3.2);
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 0.46, metalness: 0.22 });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, -1.2, 0);
    scene.add(board);

    // 13 Mother-of-Pearl Hui markers
    const huiMat = new THREE.MeshStandardMaterial({ color: 0xf4e8c8, emissive: 0x6b5832, roughness: 0.3 });
    for (let i = 0; i < 13; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), huiMat);
      m.position.set(-6.2 + i * 1.03, -0.96, 1.25);
      scene.add(m);
    }

    // 7 Silk Strings (animated sinusoidal vibration by t)
    const strings = [];
    for (let s = 0; s < 7; s++) {
      const pts = [];
      for (let k = 0; k <= 40; k++) {
        pts.push(new THREE.Vector3(-7.6 + (k / 40) * 15.2, -0.78, -0.9 + s * 0.3));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: s === 2 || s === 4 ? 0xf5cc82 : 0xd4c3a3,
        transparent: true,
        opacity: 0.85,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      strings.push({ line, z: -0.9 + s * 0.3, idx: s });
    }

    // Drifting golden stage dust
    const rng = mulberry32(19941211);
    const count = 240;
    const pPos = new Float32Array(count * 3);
    const pBase = [];
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 18;
      const y = (rng() - 0.3) * 8;
      const z = (rng() - 0.5) * 10;
      pPos[i * 3] = x;
      pPos[i * 3 + 1] = y;
      pPos[i * 3 + 2] = z;
      pBase.push([x, y, z, rng() * 6.28]);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.14,
      map: makeGlowSpriteTex("#f6d594"),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      camera.position.set(-4.5 + p * 6.8, 1.4 - p * 0.4 + Math.sin(t * 0.25) * 0.12, 6.2 - p * 1.4);
      camera.lookAt(0.4, -0.6, 0);

      for (const st of strings) {
        const arr = st.line.geometry.attributes.position.array;
        const pluck = Math.pow(Math.max(0, Math.sin(t * 0.85 + st.idx * 0.9)), 6) * 0.18;
        for (let k = 0; k <= 40; k++) {
          const u = k / 40;
          const env = Math.sin(u * Math.PI);
          arr[k * 3 + 1] = -0.78 + env * pluck * Math.sin(t * 28 + st.idx * 2.1 + u * 6.28);
        }
        st.line.geometry.attributes.position.needsUpdate = true;
      }

      const arr = dust.geometry.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const [bx, by, bz, ph] = pBase[i];
        arr[i * 3] = bx + Math.sin(t * 0.22 + ph) * 0.35;
        arr[i * 3 + 1] = by + ((t * 0.14 + ph) % 4) - 2;
        arr[i * 3 + 2] = bz + Math.cos(t * 0.18 + ph) * 0.25;
      }
      dust.geometry.attributes.position.needsUpdate = true;
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 2: 3D 30-Year Archive Corridor (S02, S15)
  // =========================================================================
  function buildArchiveCorridor(opts) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a0f, 0.042);
    const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 140);

    scene.add(new THREE.AmbientLight(0x283244, 1.4));
    const l1 = new THREE.PointLight(0xc84b31, 18, 28);
    l1.position.set(0, 4, 2);
    scene.add(l1);
    const l2 = new THREE.PointLight(0x3a84cc, 16, 32);
    l2.position.set(0, 4, -22);
    scene.add(l2);

    const years = opts.years || [
      ["1994.12", "北京音乐厅·广陵散", "#e2872c"],
      ["1995.04", "跨国求救·铊中毒确诊", "#3a84cc"],
      ["1995.05", "五一失窃·正式立案", "#c84b31"],
      ["1998.08", "复函称结办·非解除嫌疑", "#c84b31"],
      ["2006.01", "天涯风暴·舆论失焦", "#e2872c"],
      ["2013.05", "平安北京官方通报", "#3a84cc"],
      ["2018.10", "头发质谱国际论文", "#3a84cc"],
      ["2023.12", "五十岁安静离世", "#ebe3d3"],
      ["2025.08", "万安公墓·姐妹重逢", "#ebe3d3"],
    ];

    const step = typeof opts.step === "number" ? opts.step : 5.8;
    const floorY = -2.6;
    const cardW = 3.8;
    const cardH = 1.35;
    const monolithY = typeof opts.monolithY === "number" ? opts.monolithY : 0.1;
    const corridorSpan = Math.max(68, years.length * step + 34);
    const corridorCenterZ = -(years.length * step) * 0.5;

    // Architectural CRT Grid Floor & Ceiling
    const gridSize = Math.max(90, Math.ceil((corridorSpan + 36) / 2) * 2);
    const gridFloor = new THREE.GridHelper(gridSize, Math.round(gridSize / 2), 0x2f435a, 0x16202c);
    gridFloor.position.set(0, floorY, corridorCenterZ);
    scene.add(gridFloor);

    // Central crimson timeline rail
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, corridorSpan + 24),
      new THREE.MeshBasicMaterial({ color: 0xc84b31 })
    );
    rail.position.set(0, floorY + 0.06, corridorCenterZ);
    scene.add(rail);

    const monoliths = [];
    const cardBottomWorldY = monolithY - cardH / 2;
    const pillarH = Math.max(0.2, cardBottomWorldY - floorY);

    years.forEach(([yr, lbl, col], idx) => {
      const z = -idx * step;
      const side = idx % 2 === 0 ? -3.4 : 3.4;
      const g = new THREE.Group();
      g.position.set(side, monolithY, z);
      g.rotation.y = side < 0 ? 0.28 : -0.28;

      const card = makeLabelPlane(yr, lbl, col, cardW, cardH);
      g.add(card);

      // Vertical light pillar connecting cleanly from the bottom edge of the card down to the floor (never occludes card text)
      const pillarMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72 });
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, pillarH, 8),
        pillarMat
      );
      pillar.position.set(0, -cardH / 2 - pillarH / 2, -0.02);
      g.add(pillar);

      scene.add(g);
      monoliths.push({ group: g, card, pillar, pillarMat, z, side });
    });

    // Corridor framing arches
    const archMat = new THREE.MeshBasicMaterial({ color: 0x223042, wireframe: true, transparent: true, opacity: 0.35 });
    const archCount = Math.max(12, Math.ceil((years.length * step + 28) / 5.2));
    for (let i = 0; i < archCount; i++) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(11.5, 6.4, 0.08), archMat);
      frame.position.set(0, 0.6, 8 - i * 5.2);
      scene.add(frame);
    }

    const keyframes = Array.isArray(opts.keyframes) && opts.keyframes.length >= 2 ? opts.keyframes : null;
    const baseCamY = typeof opts.cameraY === "number" ? opts.cameraY : 0.55;
    const baseLookY = typeof opts.lookY === "number" ? opts.lookY : 0.15;

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      let camZ;
      let camX;
      let camY;
      let lookX = 0;
      let lookY = baseLookY;

      if (keyframes) {
        let k0 = keyframes[0];
        let k1 = keyframes[keyframes.length - 1];
        if (t <= k0.t) {
          k1 = k0;
        } else if (t >= k1.t) {
          k0 = k1;
        } else {
          for (let i = 0; i < keyframes.length - 1; i++) {
            if (t >= keyframes[i].t && t <= keyframes[i + 1].t) {
              k0 = keyframes[i];
              k1 = keyframes[i + 1];
              break;
            }
          }
        }
        const span = Math.max(0.001, k1.t - k0.t);
        const rawU = k0 === k1 ? 0 : clamp((t - k0.t) / span, 0, 1);
        const u = k0.idx === k1.idx ? rawU : easeInOut(rawU);

        const z0 = -k0.idx * step + k0.dz;
        const z1 = -k1.idx * step + k1.dz;
        camZ = z0 + (z1 - z0) * u;

        const s0 = k0.idx % 2 === 0 ? -1 : 1;
        const s1 = k1.idx % 2 === 0 ? -1 : 1;
        const focusSide = s0 + (s1 - s0) * u;

        camX = focusSide * 0.55;
        camY = baseCamY + Math.sin(p * Math.PI * 2) * 0.06;
        lookX = focusSide * 0.42;

        // Keep active monolith crisp, dissolve passed monoliths cleanly before they clip frame edges
        monoliths.forEach((m) => {
          const dz = camZ - m.z;
          let alpha;
          if (dz <= 3.8) {
            alpha = 0;
          } else if (dz < 6.4) {
            alpha = (dz - 3.8) / (6.4 - 3.8);
          } else if (dz <= 11.4) {
            alpha = 1;
          } else {
            alpha = clamp(1 - (dz - 11.4) * 0.032, 0.65, 1);
          }
          m.group.visible = alpha > 0.01;
          m.card.material.opacity = alpha;
          m.pillarMat.opacity = alpha * 0.72;
        });
      } else {
        camZ = 6.5 - p * (years.length * 5.2);
        camX = Math.sin(p * Math.PI * 2) * 0.75;
        camY = baseCamY + Math.cos(p * Math.PI) * 0.2;
      }

      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookX, lookY, camZ - 10);
      l1.position.z = camZ - 5;
      l2.position.z = camZ - 16;
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 3: 3D Architectural Cutaway Model of Tsinghua Dorm 6 Room 114 (S05, S07, S13)
  // Ultra-detailed architectural model + crisp billboarded 3D floating callout tags & leader pins
  // =========================================================================
  function buildDorm114(opts) {
    const mode = opts.mode || "intro"; // "intro" | "theft"
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0e15, 0.022);
    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 100);

    // Bright, crisp architectural museum lighting
    scene.add(new THREE.AmbientLight(0x52647d, 1.85));
    const key = new THREE.DirectionalLight(0xfff4e2, 2.2);
    key.position.set(7, 14, 10);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x69a8e8, 1.35);
    fill.position.set(-10, 9, 6);
    scene.add(fill);
    const roomLamp = new THREE.PointLight(0xffe6ba, 14, 14);
    roomLamp.position.set(0, 3.3, -0.2);
    scene.add(roomLamp);

    const room = new THREE.Group();
    scene.add(room);

    // Helper: Crisp 2x HiDPI auto-sized 3D Billboard Callout Sprite + Angled Glowing Leader Line
    function add3DCallout({ x, y, z, labelX, labelY, labelZ, title, sub, accent = "#5ca6eb", bg = "rgba(8,13,20,0.95)", scaleMult = 1.0 }) {
      const lx = labelX !== undefined ? labelX : x;
      const ly = labelY !== undefined ? labelY : y + 1.0;
      const lz = labelZ !== undefined ? labelZ : z;

      // Clean 2-segment architectural elbow leader line from object (x,y,z) -> (x, ly-0.25, z) -> (lx, ly-0.25, lz)
      const elbowY = Math.max(y + 0.12, ly - 0.22);
      const pts = [new THREE.Vector3(x, y, z), new THREE.Vector3(x, elbowY, z), new THREE.Vector3(lx, elbowY, lz)];
      const pinGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const pinLine = new THREE.Line(
        pinGeo,
        new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.92 })
      );
      room.add(pinLine);

      // Anchor dot on target object
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: accent })
      );
      dot.position.set(x, y, z);
      room.add(dot);

      const dpr = 2;
      const c = document.createElement("canvas");
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      const scaleFactor = 0.0042 * scaleMult;
      sp.position.set(lx, ly, lz);
      sp.renderOrder = 25;
      room.add(sp);

      function drawLabel() {
        const probe = document.createElement("canvas").getContext("2d");
        probe.font = "bold 38px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w1 = probe.measureText(title).width;
        probe.font = "600 28px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w2 = sub ? probe.measureText(sub).width : 0;
        const cw = Math.max(240, Math.ceil(Math.max(w1, w2) + 60));
        const ch = sub ? 132 : 84;

        c.width = cw * dpr;
        c.height = ch * dpr;
        const ctx = c.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(2, 2, cw - 4, ch - 4);

        ctx.fillStyle = "#f7f3eb";
        ctx.font = "bold 38px ArchiveSans, 'Microsoft YaHei', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText(title, 24, sub ? 44 : ch / 2 + 1);

        if (sub) {
          ctx.fillStyle = accent === "#ff5c42" ? "#ffb8ad" : accent === "#ffd15c" ? "#ffe69e" : "#d8e9fa";
          ctx.font = "600 28px ArchiveSans, 'Microsoft YaHei', sans-serif";
          ctx.fillText(sub, 24, 96);
        }

        sp.scale.set(cw * scaleFactor, ch * scaleFactor, 1);
        tex.needsUpdate = true;
      }

      drawLabel();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(drawLabel);
      }
      return sp;
    }

    // 1. Floor Slab (6.6m x 4.8m) + Terrazzo Blueprint Grid + Perimeter Outline
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.14, 4.8),
      new THREE.MeshStandardMaterial({ color: 0x252d3a, roughness: 0.72 })
    );
    floor.position.set(0, -0.07, 0);
    room.add(floor);

    const floorEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(6.62, 0.15, 4.82)),
      new THREE.LineBasicMaterial({ color: 0x4d6b8a, transparent: true, opacity: 0.7 })
    );
    floorEdge.position.set(0, -0.07, 0);
    room.add(floorEdge);

    const grid = new THREE.GridHelper(18, 36, 0x2e4359, 0x16202b);
    grid.position.set(0, -0.005, 0);
    room.add(grid);

    // 2. Cutaway Concrete Walls (Back Wall + Left Wall + Low Right Cutaway Wall + Entrance Threshold)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x2f3b4d,
      roughness: 0.75,
      transparent: true,
      opacity: 0.88,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.75, 0.14), wallMat);
    backWall.position.set(0, 1.375, -2.4);
    room.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 4.8), wallMat);
    leftWall.position.set(-3.3, 1.375, 0);
    room.add(leftWall);

    // Low cutaway right wall so furniture on right stays 100% visible!
    const rightLowWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 4.8), wallMat);
    rightLowWall.position.set(3.3, 0.275, 0);
    room.add(rightLowWall);

    // Entrance door threshold mat on front wall (center-front)
    const doorMat = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.04, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x4b5c72, emissive: 0x142233, roughness: 0.6 })
    );
    doorMat.position.set(0, 0.02, 2.25);
    room.add(doorMat);

    // Multi-pane 1990s Steel Window on Back Wall (moonlit glow)
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.42, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x5c728a, roughness: 0.5 })
    );
    winFrame.position.set(0, 1.65, -2.38);
    room.add(winFrame);
    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 1.26),
      new THREE.MeshBasicMaterial({ color: 0x4f84b8, transparent: true, opacity: 0.55 })
    );
    winGlass.position.set(0, 1.65, -2.28);
    room.add(winGlass);
    // Window mullions
    const mullionMat = new THREE.MeshBasicMaterial({ color: 0x1a2634 });
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.28, 0.04), mullionMat);
    vBar.position.set(0, 1.65, -2.27);
    room.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.05, 0.04), mullionMat);
    hBar.position.set(0, 1.65, -2.27);
    room.add(hBar);

    // 3. Detailed 3D Metal Bunk Beds (with ladders, pillows, blankets & guardrails)
    function makeBunk(x, z, upperColor, lowerColor, isLeft) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x899bb2, roughness: 0.42, metalness: 0.5 });
      for (const px of [-0.96, 0.96]) {
        for (const pz of [-0.48, 0.48]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.15, 10), frameMat);
          post.position.set(px, 1.075, pz);
          g.add(post);
        }
      }
      // Bed base frames
      for (const by of [0.38, 1.48]) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.98), frameMat);
        base.position.set(0, by, 0);
        g.add(base);
      }
      // Lower mattress + pillow
      const lowM = new THREE.Mesh(
        new THREE.BoxGeometry(1.88, 0.16, 0.92),
        new THREE.MeshStandardMaterial({ color: lowerColor, roughness: 0.72 })
      );
      lowM.position.set(0, 0.49, 0);
      g.add(lowM);
      const lowP = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.12, 0.56),
        new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.8 })
      );
      lowP.position.set(isLeft ? -0.68 : 0.68, 0.62, 0);
      g.add(lowP);

      // Upper mattress + pillow
      const upM = new THREE.Mesh(
        new THREE.BoxGeometry(1.88, 0.16, 0.92),
        new THREE.MeshStandardMaterial({ color: upperColor, roughness: 0.68 })
      );
      upM.position.set(0, 1.59, 0);
      g.add(upM);
      const upP = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.12, 0.56),
        new THREE.MeshStandardMaterial({ color: 0xf0e9da, roughness: 0.8 })
      );
      upP.position.set(isLeft ? -0.68 : 0.68, 1.72, 0);
      g.add(upP);

      // Upper safety rail & side ladder
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 0.045), frameMat);
      rail.position.set(0, 1.88, 0.48);
      g.add(rail);
      for (let r = 0; r < 4; r++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.035), frameMat);
        rung.position.set(isLeft ? 0.65 : -0.65, 0.42 + r * 0.34, 0.50);
        g.add(rung);
      }
      return g;
    }

    // Left bunk: Upper = Zhu Ling (Warm Amber), Lower = Shaanxi Roommate
    room.add(makeBunk(-2.12, -0.85, 0xd9823b, 0x455a73, true));
    // Right bunk: Upper = Sun (Cool Steel Blue), Lower = Xinjiang Roommate
    room.add(makeBunk(2.12, -0.85, 0x4e6785, 0x455a73, false));

    // 4. Furniture: Window Desk, Right Long Table, Left 3-Tier Shared Shelf, Zhu Ling Bedside Wall Rack
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5e48, roughness: 0.62 });
    const winDesk = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.78, 0.76), woodMat);
    winDesk.position.set(0, 0.39, -1.84);
    room.add(winDesk);

    // Desk books stack
    const books = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x3a648c, roughness: 0.7 })
    );
    books.position.set(0.42, 0.85, -1.86);
    room.add(books);

    // Right Long Table (for 4 shower caddies)
    const rightTable = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 2.05), woodMat);
    rightTable.position.set(2.68, 0.39, 1.15);
    room.add(rightTable);

    // Left 3-Tier Public Shelf (top tier holds contact lens case)
    const leftShelfGroup = new THREE.Group();
    leftShelfGroup.position.set(-2.85, 0, 1.38);
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.82, 0.92), woodMat);
    shelfBack.position.set(0, 0.91, 0);
    leftShelfGroup.add(shelfBack);
    // Highlight top tier plate
    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.05, 0.96),
      new THREE.MeshStandardMaterial({ color: 0x9c7b5e, roughness: 0.55 })
    );
    topPlate.position.set(0, 1.83, 0);
    leftShelfGroup.add(topPlate);
    room.add(leftShelfGroup);

    // Zhu Ling Bedside Wall Small Shelf (mounted by upper bunk head on left wall)
    const bedsideRack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.62), woodMat);
    bedsideRack.position.set(-3.04, 1.66, -1.58);
    room.add(bedsideRack);

    // 5. Key Evidence Items
    const itemAccentMat = new THREE.MeshStandardMaterial({
      color: mode === "theft" ? 0xff4b36 : 0x4ca6ff,
      emissive: mode === "theft" ? 0xa81d0f : 0x1c5999,
      wireframe: mode === "theft",
      roughness: 0.35,
    });
    const cupMat = new THREE.MeshStandardMaterial({
      color: 0xe6effa,
      emissive: mode === "theft" ? 0x8f4312 : 0x26629e,
      metalness: 0.78,
      roughness: 0.25,
    });

    // (A) Stainless Steel Cup
    const cupPos = mode === "theft" ? [1.55, 0.13, -0.45] : [-0.28, 0.91, -1.78];
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.25, 20), cupMat);
    cup.position.set(...cupPos);
    room.add(cup);

    // In theft mode, draw dashed amber trajectory from window desk to under right bunk!
    if (mode === "theft") {
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-0.28, 0.91, -1.78),
        new THREE.Vector3(0.8, 0.75, -1.35),
        new THREE.Vector3(1.72, 0.16, -0.58)
      );
      const trail = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(arcCurve.getPoints(32)),
        new THREE.LineBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.9 })
      );
      room.add(trail);
    }

    // (B) Zhu Ling's Shower Caddy + 3 Roommates' Caddies
    const caddy = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.30), itemAccentMat);
    caddy.position.set(2.65, 0.91, 0.42);
    room.add(caddy);
    const intactCaddyMat = new THREE.MeshStandardMaterial({ color: 0x5d7691, roughness: 0.6 });
    for (let i = 1; i <= 3; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.28), intactCaddyMat);
      c.position.set(2.65, 0.90, 0.42 + i * 0.44);
      room.add(c);
    }

    // (C) Contact Lens Case (Top of Left Shared Shelf)
    const lensCase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, 0.18), itemAccentMat);
    lensCase.position.set(-2.82, 1.91, 1.38);
    room.add(lensCase);

    // (D) Lipstick & Cosmetics (Zhu Ling Bedside Rack)
    const lipstick = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 14), itemAccentMat);
    lipstick.position.set(-3.0, 1.82, -1.58);
    room.add(lipstick);
    const bottle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.11), itemAccentMat);
    bottle.position.set(-3.0, 1.80, -1.38);
    room.add(bottle);

    // (E) Scattered Cash Bills on Floor in Theft Mode
    if (mode === "theft") {
      const rng = mulberry32(19950501);
      const billMat = new THREE.MeshStandardMaterial({
        color: 0xffd15c,
        emissive: 0x9e6c10,
        roughness: 0.4,
      });
      for (let i = 0; i < 20; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.015, 0.13), billMat);
        b.position.set((rng() - 0.5) * 2.3, 0.02, 0.2 + (rng() - 0.35) * 1.9);
        b.rotation.y = rng() * Math.PI;
        room.add(b);
      }
    }

    // Pulsing Ground/Object Beacon Rings
    const rings = [];
    const targets = [
      [cup.position.x, cup.position.y, cup.position.z, mode === "theft" ? 0xf5a623 : 0x4ca6ff],
      [caddy.position.x, caddy.position.y, caddy.position.z, mode === "theft" ? 0xff4b36 : 0x4ca6ff],
      [lensCase.position.x, lensCase.position.y, lensCase.position.z, mode === "theft" ? 0xff4b36 : 0x4ca6ff],
      [lipstick.position.x, lipstick.position.y, lipstick.position.z, mode === "theft" ? 0xff4b36 : 0x4ca6ff],
    ];
    for (const [tx, ty, tz, col] of targets) {
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.31, 32),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      r.rotation.x = -Math.PI / 2;
      r.position.set(tx, ty + 0.04, tz);
      room.add(r);
      rings.push(r);
    }

    // 6. CRISP 3D FLOATING ANNOTATIONS (Fanned cleanly outward around perimeter -> ZERO overlap!)
    if (mode === "intro") {
      add3DCallout({ x: -1.95, y: 1.72, z: -0.82, labelX: -2.05, labelY: 2.88, labelZ: -0.82, title: "朱令（上铺）", sub: "北京 · 靠左床位", accent: "#f0a44d" });
      add3DCallout({ x: -1.65, y: 0.56, z: -0.35, labelX: -1.65, labelY: 0.96, labelZ: 0.35, title: "下铺室友（位置示意）", accent: "#8ea4bf" });
      add3DCallout({ x: 2.05, y: 1.72, z: -0.82, labelX: 2.25, labelY: 2.95, labelZ: -0.82, title: "同室同学孙维（上铺）", sub: "北京 · 靠右床位", accent: "#7da2cc" });
      add3DCallout({ x: 1.65, y: 0.56, z: -0.35, labelX: 1.55, labelY: 0.96, labelZ: 0.35, title: "下铺室友（位置示意）", accent: "#8ea4bf" });

      add3DCallout({ x: -3.0, y: 1.92, z: -1.55, labelX: -4.45, labelY: 2.38, labelZ: -1.55, title: "① 床头小架", sub: "口红与化妆品", accent: "#4ca6ff", scaleMult: 1.15 });
      add3DCallout({ x: -0.28, y: 1.04, z: -1.78, labelX: 0.05, labelY: 2.86, labelZ: -1.78, title: "② 靠窗书桌", sub: "常放不锈钢水杯", accent: "#4ca6ff", scaleMult: 1.26 });
      add3DCallout({ x: -2.82, y: 1.98, z: 1.38, labelX: -4.35, labelY: 1.78, labelZ: 1.48, title: "③ 左手公用架最上层", sub: "朱令隐形眼镜盒", accent: "#4ca6ff" });
      add3DCallout({ x: 2.65, y: 1.02, z: 0.92, labelX: 4.35, labelY: 1.78, labelZ: 1.05, title: "④ 进门右手长桌", sub: "摆放四人洗澡篮", accent: "#4ca6ff" });
      add3DCallout({ x: 0, y: 0.08, z: 2.25, labelX: 0, labelY: 0.45, labelZ: 2.62, title: "宿舍门入口", sub: "1995年走廊无监控", accent: "#c8b99e" });
    } else {
      // Forensic Theft Mode (S13) — 6 cleanly separated perimeter callouts
      add3DCallout({ x: -3.0, y: 1.92, z: -1.55, labelX: -4.45, labelY: 2.42, labelZ: -1.55, title: "口红 / 化妆品", sub: "【异常丢失】", accent: "#ff5c42" });
      add3DCallout({ x: -2.82, y: 1.98, z: 1.38, labelX: -4.35, labelY: 1.75, labelZ: 1.45, title: "隐形眼镜盒", sub: "【异常丢失】", accent: "#ff5c42" });
      add3DCallout({ x: 2.65, y: 1.02, z: 0.42, labelX: 4.45, labelY: 1.95, labelZ: 0.85, title: "朱令洗澡篮/洗漱品", sub: "【丢失】其余3人完好", accent: "#ff5c42" });
      add3DCallout({ x: 1.72, y: 0.25, z: -0.58, labelX: 2.35, labelY: 1.48, labelZ: -0.68, title: "不锈钢水杯", sub: "某室友床底发现（不指认床主）", accent: "#f5a623" });
      add3DCallout({ x: 0.0, y: 0.06, z: 0.85, labelX: -0.15, labelY: 0.72, labelZ: 1.75, title: "地面散落现金", sub: "【未丢失】书夹现金/贵重物完好", accent: "#ffd15c" });
      add3DCallout({ x: -0.28, y: 0.92, z: -1.84, labelX: -0.15, labelY: 2.48, labelZ: -1.84, title: "靠窗原水杯位", sub: "失窃后不知去向", accent: "#8ea4bf" });
    }

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      // Graceful architectural showcase orbit (pulled slightly back so all perimeter callouts fit comfortably!)
      const angle = -0.34 + easeInOut(p) * 0.68;
      const rad = 11.1 - Math.sin(p * Math.PI) * 0.8;
      camera.position.set(Math.sin(angle) * rad, 5.45 - Math.sin(p * Math.PI) * 0.35, Math.cos(angle) * rad + 0.8);
      camera.lookAt(0, 1.25, -0.05);

      rings.forEach((r, idx) => {
        const s = 1 + 0.22 * Math.sin(t * 3.0 + idx * 1.3);
        r.scale.set(s, s, 1);
      });
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 4: 3D Satellite Earth Globe & 1995 Usenet Signal Arcs (S09)
  // Uses exact Equirectangular (EPSG:4326) satellite texture + spherical geodesic SLERP arcs
  // so every trajectory launches from Beijing and lands precisely on target cities, strictly above surface.
  // =========================================================================
  function buildUsenetGlobe(opts) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x465b75, 1.45));
    const sun = new THREE.DirectionalLight(0xfff5e4, 2.15);
    sun.position.set(6, 6, 10);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x42e888, 0.85);
    rim.position.set(-8, -3, -6);
    scene.add(rim);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const R = 2.65;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(opts.earthTex || "assets/maps/earth_satellite_globe.jpg");
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(R, 96, 64),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.06 })
    );
    globeGroup.add(earth);

    // Clean spherical lat/lon graticule (high-segment curves at R*1.003 so lines never clip into Earth)
    const gratMat = new THREE.LineBasicMaterial({ color: 0x42e888, transparent: true, opacity: 0.14 });
    const gratR = R * 1.003;
    for (let lat = -60; lat <= 60; lat += 30) {
      const gPts = [];
      for (let k = 0; k <= 96; k++) {
        gPts.push(latLonToVec3(lat, -180 + (k / 96) * 360, gratR));
      }
      globeGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(gPts), gratMat));
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const gPts = [];
      for (let k = 0; k <= 72; k++) {
        gPts.push(latLonToVec3(-90 + (k / 72) * 180, lon, gratR));
      }
      globeGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(gPts), gratMat));
    }

    // Atmospheric Fresnel Glow Shell
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.06, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0x2d74b8, transparent: true, opacity: 0.16, side: THREE.BackSide })
    );
    globeGroup.add(atmo);

    // Exact match to Three.js SphereGeometry UV mapping for Equirectangular EPSG:4326 textures
    function latLonToVec3(lat, lon, radius) {
      const phi = ((90 - lat) * Math.PI) / 180;
      const theta = ((lon + 180) * Math.PI) / 180;
      return new THREE.Vector3(
        -radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
      );
    }

    // Exact spherical geodesic (great-circle SLERP) sampler — guaranteed r >= 1.006*R everywhere (never enters seafloor/earth!)
    function sampleGeodesicArc(u0, u1, omega, sinOmega, archHeight, u) {
      let dir;
      if (sinOmega < 1e-5) {
        dir = u0.clone().lerp(u1, u).normalize();
      } else {
        const a = Math.sin((1 - u) * omega) / sinOmega;
        const b = Math.sin(u * omega) / sinOmega;
        dir = u0.clone().multiplyScalar(a).addScaledVector(u1, b).normalize();
      }
      const lift = Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.85) * archHeight;
      return dir.multiplyScalar(R * (1.006 + lift));
    }

    const beijingLat = 39.9042;
    const beijingLon = 116.4074;
    const beijingUnit = latLonToVec3(beijingLat, beijingLon, 1).normalize();
    const beijing = beijingUnit.clone().multiplyScalar(R * 1.006);

    // Beijing Origin Beacon + Surface Pulse Ring
    const bjPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xff5a3d })
    );
    bjPin.position.copy(beijing);
    globeGroup.add(bjPin);

    const bjRing = new THREE.Mesh(
      new THREE.RingGeometry(0.085, 0.118, 32),
      new THREE.MeshBasicMaterial({ color: 0xff7b54, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    bjRing.position.copy(beijingUnit.clone().multiplyScalar(R * 1.009));
    bjRing.lookAt(beijingUnit.clone().multiplyScalar(R * 2.0));
    globeGroup.add(bjRing);

    // 14 exact international reply cities (US, UK, Germany, France, Canada, Australia, Japan, Singapore, Switzerland, Sweden)
    const destinations = [
      [38.9847, -77.0947], // Washington DC / Bethesda (Dr. Steve Cunnion — primary amber arc)
      [37.7749, -122.2500], // San Francisco Bay Area
      [42.3601, -71.0589], // Boston
      [40.7128, -74.0060], // New York
      [51.5074, -0.1278], // London
      [52.5200, 13.4050], // Berlin
      [48.8566, 2.3522], // Paris
      [43.6532, -79.3832], // Toronto
      [-33.8688, 150.9500], // Sydney
      [35.6762, 139.6503], // Tokyo
      [1.3521, 103.8198], // Singapore
      [47.3769, 8.5417], // Zurich
      [59.3293, 18.0686], // Stockholm
      [34.0522, -118.2437], // Los Angeles
    ];

    const arcs = [];
    const pulseSpriteGreen = makeGlowSpriteTex("#7dffb8");
    const pulseSpriteAmber = makeGlowSpriteTex("#ffd078");

    destinations.forEach(([lat, lon], idx) => {
      const isPrimary = idx === 0;
      const dstUnit = latLonToVec3(lat, lon, 1).normalize();
      const dst = dstUnit.clone().multiplyScalar(R * 1.006);

      // Exact city surface beacon on destination landmass
      const dstPin = new THREE.Mesh(
        new THREE.SphereGeometry(isPrimary ? 0.048 : 0.034, 12, 12),
        new THREE.MeshBasicMaterial({ color: isPrimary ? 0xffb347 : 0x5effa8 })
      );
      dstPin.position.copy(dst);
      globeGroup.add(dstPin);

      const dotProd = clamp(beijingUnit.dot(dstUnit), -1, 1);
      const omega = Math.acos(dotProd);
      const sinOmega = Math.sin(omega);
      // Proportional orbital height: strictly above surface & cleanly framed within 1080p viewport
      const archHeight = 0.062 + 0.145 * (omega / Math.PI) + (idx % 3) * 0.01;

      const pts = [];
      const segs = 72;
      for (let k = 0; k <= segs; k++) {
        pts.push(sampleGeodesicArc(beijingUnit, dstUnit, omega, sinOmega, archHeight, k / segs));
      }
      const curve = new THREE.CatmullRomCurve3(pts);

      // Sleek 3D orbital tube (respects depth occlusion behind Earth, crisp anti-aliased thickness)
      const tubeGeo = new THREE.TubeGeometry(curve, segs, isPrimary ? 0.013 : 0.0075, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: isPrimary ? 0xffa63d : 0x42e888,
        transparent: true,
        opacity: isPrimary ? 0.94 : 0.68,
      });
      globeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Signal pulse sphere + subtle glow halo traveling strictly along the geodesic curve
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(isPrimary ? 0.048 : 0.036, 10, 10),
        new THREE.MeshBasicMaterial({ color: isPrimary ? 0xffe09e : 0xa6ffd0 })
      );
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: isPrimary ? pulseSpriteAmber : pulseSpriteGreen,
          transparent: true,
          opacity: isPrimary ? 0.9 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(isPrimary ? 0.28 : 0.20, isPrimary ? 0.28 : 0.20, 1);
      dot.add(halo);
      globeGroup.add(dot);

      arcs.push({
        u0: beijingUnit,
        u1: dstUnit,
        omega,
        sinOmega,
        archHeight,
        dot,
        offset: idx * 0.13,
        // Alternate outgoing SOS (Beijing -> World) & incoming replies (World -> Beijing)
        incoming: idx % 2 === 0,
      });
    });

    // Starfield
    const rng = mulberry32(19950410);
    const sPos = new Float32Array(450 * 3);
    for (let i = 0; i < 450; i++) {
      sPos[i * 3] = (rng() - 0.5) * 45;
      sPos[i * 3 + 1] = (rng() - 0.5) * 28;
      sPos[i * 3 + 2] = -10 - rng() * 25;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xbcd4eb, size: 0.08, transparent: true, opacity: 0.65 })));

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      // Offset globe right so left side holds CRT UNIX Terminal cleanly, with full top/bottom orbital margin
      globeGroup.position.set(2.35, -0.04, 0);

      // Center longitude sweeps smoothly from 72°E (Europe + China) -> 118°E (Beijing dead center at 10:30!) -> 162°E (China + Pacific + US West Coast)
      // Formula: ry = (-90 - centerLonDeg) * PI / 180 places centerLonDeg facing +Z camera
      const centerLon = 72 + p * 90;
      globeGroup.rotation.y = ((-90 - centerLon) * Math.PI) / 180;
      globeGroup.rotation.x = 0.46 - p * 0.08;

      camera.position.set(0, 0.24, 9.35 - p * 0.45);
      camera.lookAt(0.55, 0.02, 0);

      // Gentle beacon pulse at Beijing
      const pulse = 1 + 0.35 * ((t * 0.85) % 1);
      bjRing.scale.set(pulse, pulse, 1);
      bjRing.material.opacity = 0.9 * (1 - ((t * 0.85) % 1) * 0.75);

      arcs.forEach((a) => {
        const raw = (t * 0.30 + a.offset) % 1;
        const u = a.incoming ? 1 - raw : raw;
        a.dot.position.copy(sampleGeodesicArc(a.u0, a.u1, a.omega, a.sinOmega, a.archHeight, u));
      });
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 5: 3D Thallium-81 Atom + Prussian Blue Cage & 19.4mL vs 1500mL Vials (S10, S11)
  // =========================================================================
  function buildThalliumAtom(opts) {
    const mode = opts.mode || "atom"; // "atom" | "antidote"
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x28384e, 1.5));
    const key = new THREE.DirectionalLight(0xe8f3ff, 2.2);
    key.position.set(6, 8, 7);
    scene.add(key);
    const blueRim = new THREE.PointLight(0x2b7de0, 18, 22);
    blueRim.position.set(-4, 2, 4);
    scene.add(blueRim);

    const root = new THREE.Group();
    scene.add(root);

    // Nucleus cluster
    const nucGroup = new THREE.Group();
    const rng = mulberry32(81204);
    const pMat = new THREE.MeshStandardMaterial({ color: 0x3a84cc, roughness: 0.38, metalness: 0.55 });
    const nMat = new THREE.MeshStandardMaterial({ color: 0xb8c5d6, roughness: 0.45, metalness: 0.65 });
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 14), i % 2 === 0 ? pMat : nMat);
      const a = rng() * Math.PI * 2;
      const b = Math.acos(2 * rng() - 1);
      const r = 0.25 + rng() * 0.34;
      m.position.set(r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a));
      nucGroup.add(m);
    }
    root.add(nucGroup);

    // 6 Electron Shells (2, 8, 18, 32, 18, 3)
    const shells = [];
    const shellRadii = [1.1, 1.55, 2.0, 2.48, 2.95, 3.45];
    const shellCounts = [2, 6, 10, 14, 10, 3];
    shellRadii.forEach((rad, idx) => {
      const sg = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.016, 10, 72),
        new THREE.MeshBasicMaterial({
          color: idx === 5 ? 0xc84b31 : 0x4b93d6,
          transparent: true,
          opacity: idx === 5 ? 0.85 : 0.42,
        })
      );
      sg.add(ring);
      const eMat = new THREE.MeshBasicMaterial({ color: idx === 5 ? 0xff7b63 : 0xaad4ff });
      for (let e = 0; e < shellCounts[idx]; e++) {
        const ang = (e / shellCounts[idx]) * Math.PI * 2;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), eMat);
        dot.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
        sg.add(dot);
      }
      sg.rotation.set(idx * 0.42, idx * 0.55, 0);
      root.add(sg);
      shells.push(sg);
    });

    // If antidote mode, surround with Prussian Blue cubic Fe-CN-Fe lattice cage!
    let cage = null;
    if (mode === "antidote") {
      cage = new THREE.Group();
      const boxWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(4.6, 4.6, 4.6)),
        new THREE.LineBasicMaterial({ color: 0x2b7de0, transparent: true, opacity: 0.78 })
      );
      cage.add(boxWire);
      const cornerMat = new THREE.MeshStandardMaterial({ color: 0x1e5ea8, emissive: 0x0b2a52, roughness: 0.35 });
      for (const x of [-2.3, 2.3]) {
        for (const y of [-2.3, 2.3]) {
          for (const z of [-2.3, 2.3]) {
            const node = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), cornerMat);
            node.position.set(x, y, z);
            cage.add(node);
          }
        }
      }
      root.add(cage);
    }

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      root.position.set(mode === "antidote" ? -2.2 : 2.5, 0.1, 0);
      nucGroup.rotation.y = t * 0.45;
      nucGroup.rotation.x = t * 0.25;
      shells.forEach((sg, i) => {
        sg.rotation.z = t * (0.55 - i * 0.06) * (i % 2 === 0 ? 1 : -1);
        sg.rotation.y = i * 0.55 + t * 0.18;
      });
      if (cage) {
        cage.rotation.y = -t * 0.24;
        cage.rotation.x = Math.sin(t * 0.3) * 0.18;
      }
      camera.position.set(0, 0.6, 9.6 - p * 0.9);
      camera.lookAt(0, 0.1, 0);
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 6: 3D Hair Shaft LA-ICP-MS Laser Ablation & 3D Mass-Spec Peaks (S18, S19, S20)
  // =========================================================================
  function buildHairLaser(opts) {
    const showLead = !!opts.showLead;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06090e, 0.04);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x223044, 1.4));
    const key = new THREE.DirectionalLight(0xd9ecff, 1.9);
    key.position.set(4, 9, 6);
    scene.add(key);

    // Optical bench grid
    const grid = new THREE.GridHelper(32, 32, 0x22384f, 0x101822);
    grid.position.set(0, -1.8, 0);
    scene.add(grid);

    // 3D Keratin Hair Cylinder lying along X axis (-6 to +6)
    const hair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.24, 12.4, 32),
      new THREE.MeshStandardMaterial({
        color: 0x3b2c23,
        roughness: 0.45,
        metalness: 0.22,
        transparent: true,
        opacity: 0.92,
      })
    );
    hair.rotation.z = Math.PI / 2;
    hair.position.set(0, -0.7, 0.6);
    scene.add(hair);

    // Laser Emitter Nozzle & Scanning Beam
    const laserGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.08, 4.4, 12),
      new THREE.MeshBasicMaterial({ color: 0x42e888, transparent: true, opacity: 0.85 })
    );
    beam.position.set(0, 1.5, 0.6);
    laserGroup.add(beam);

    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff6a4a })
    );
    spark.position.set(0, -0.45, 0.6);
    laserGroup.add(spark);
    scene.add(laserGroup);

    // 3D Extruded Mass-Spec Bars (Thallium = Prussian Blue, Lead = Amber Orange)
    const rng = mulberry32(20181029);
    const tlBars = [];
    const pbBars = [];
    const barCount = 56;
    const tlMat = new THREE.MeshStandardMaterial({ color: 0x3a84cc, emissive: 0x123a66, roughness: 0.38 });
    const pbMat = new THREE.MeshStandardMaterial({ color: 0xe2872c, emissive: 0x6b3508, roughness: 0.38 });

    for (let i = 0; i < barCount; i++) {
      const u = i / (barCount - 1);
      const x = -5.8 + u * 11.6;
      // Model realistic peaks: early Aug/Sep small peaks, Oct HUGE 200x spike at u=0.52, Nov-Dec dense cluster at u=0.78..0.95
      let h = 0.14 + rng() * 0.16;
      if (u > 0.1 && u < 0.22) h += 0.55 * Math.abs(Math.sin(i * 1.6));
      if (u > 0.28 && u < 0.44) h += 0.9 * Math.abs(Math.sin(i * 2.1));
      if (Math.abs(u - 0.52) < 0.045) h += 3.2 * Math.exp(-Math.pow((u - 0.52) / 0.022, 2));
      if (u > 0.72 && u < 0.96) h += 1.85 * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.9)));
      if (showLead) h = 0.35 + 2.3 * Math.abs(Math.sin(i * 1.35 + 0.4)) * (0.6 + 0.4 * rng());

      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 0.24), tlMat);
      bar.position.set(x, -1.75, -1.3);
      scene.add(bar);
      tlBars.push({ bar, targetH: h, u });

      if (showLead) {
        const pbH = h * (0.68 + 0.28 * rng());
        const pBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 0.24), pbMat);
        pBar.position.set(x, -1.75, -1.85);
        scene.add(pBar);
        pbBars.push({ bar: pBar, targetH: pbH, u });
      }
    }

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      const scanU = clamp(p * 1.15, 0, 1);
      const scanX = -5.8 + scanU * 11.6;
      laserGroup.position.x = scanX;
      spark.scale.setScalar(0.85 + 0.4 * Math.abs(Math.sin(t * 24)));

      for (const b of tlBars) {
        const rev = clamp((scanU - b.u + 0.08) / 0.08, 0.02, 1);
        const curH = b.targetH * rev;
        b.bar.scale.y = curH;
        b.bar.position.y = -1.75 + curH * 0.5;
      }
      for (const b of pbBars) {
        const rev = clamp((scanU - b.u + 0.08) / 0.08, 0.02, 1);
        const curH = b.targetH * rev;
        b.bar.scale.y = curH;
        b.bar.position.y = -1.75 + curH * 0.5;
      }

      camera.position.set(-2.4 + p * 4.8, 2.35 - p * 0.35, 7.8);
      camera.lookAt(0, -0.35, -0.4);
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 7: 3D 9-Day Evidence Time-Vacuum Prism (S12, S14)
  // =========================================================================
  function buildEvidenceVault() {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080a0e, 0.04);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x282e3b, 1.4));
    const redL = new THREE.PointLight(0xc84b31, 22, 24);
    redL.position.set(2, 4, 5);
    scene.add(redL);

    const g = new THREE.Group();
    scene.add(g);

    // 9 concentric fracturing time rings (representing 9 unsealed days 04.28 -> 05.07)
    const rings = [];
    for (let i = 0; i < 9; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.4 + i * 0.28, 0.035, 10, 64, Math.PI * 1.72),
        new THREE.MeshStandardMaterial({
          color: i >= 3 && i <= 6 ? 0xc84b31 : 0x5c6d82,
          emissive: i >= 3 && i <= 6 ? 0x5a160c : 0x101824,
          roughness: 0.45,
        })
      );
      r.position.z = -i * 0.45;
      g.add(r);
      rings.push(r);
    }

    // Floating wireframe evidence box inside center slowly dissolving
    const cube = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.5, 1.5, 1.5)),
      new THREE.LineBasicMaterial({ color: 0xf0a44d })
    );
    g.add(cube);

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      g.position.set(2.4, 0.1, 0);
      rings.forEach((r, idx) => {
        r.rotation.z = t * 0.22 * (idx % 2 === 0 ? 1 : -1) + idx * 0.5;
        r.rotation.x = Math.sin(t * 0.18 + idx * 0.3) * 0.22;
      });
      cube.rotation.y = t * 0.35;
      cube.rotation.x = t * 0.22;
      camera.position.set(0, 0.4, 9.2 - p * 1.4);
      camera.lookAt(0.6, 0.1, -1.2);
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 8: 3D Forensic Chasm — Reasonable Doubt vs Direct Evidence (S21, S24)
  // Architectural stepped plateaus, forensic mass-spec skyline, fractured bridge,
  // parabolic inference arcs halting at a shimmering YZ legal threshold plane,
  // and minimalist 3D judicial balance monoliths across the abyss.
  // =========================================================================
  function buildTruthChasm() {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06090f, 0.028);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);

    // Balanced museum-grade chiaroscuro lighting
    scene.add(new THREE.AmbientLight(0x263448, 1.45));
    const topKey = new THREE.DirectionalLight(0xdcebff, 1.55);
    topKey.position.set(0, 12, 8);
    scene.add(topKey);

    const lLeftNear = new THREE.PointLight(0x3a84cc, 28, 28);
    lLeftNear.position.set(-5.6, 3.2, 2.5);
    scene.add(lLeftNear);
    const lLeftFar = new THREE.PointLight(0x2868b0, 18, 26);
    lLeftFar.position.set(-4.8, 1.8, -8.5);
    scene.add(lLeftFar);

    const lRightNear = new THREE.PointLight(0xc84b31, 26, 28);
    lRightNear.position.set(5.6, 3.2, 2.5);
    scene.add(lRightNear);
    const lRightFar = new THREE.PointLight(0xe2872c, 18, 26);
    lRightFar.position.set(4.8, 2.2, -8.5);
    scene.add(lRightFar);

    const abyssGlow = new THREE.PointLight(0x8a2c1b, 18, 20);
    abyssGlow.position.set(0, -3.0, -2.5);
    scene.add(abyssGlow);

    const CHASM_HALF = 1.92;
    const DECK_Y = -1.18;
    const FLOOR_Y = -3.85;

    // -----------------------------------------------------------------------
    // 0. Distant Atmospheric Horizon Glow (Dual-Hue Subtle Sky Backdrop)
    // -----------------------------------------------------------------------
    const horizonCanvas = document.createElement("canvas");
    horizonCanvas.width = 512;
    horizonCanvas.height = 256;
    const hCtx = horizonCanvas.getContext("2d");
    const gBlue = hCtx.createRadialGradient(155, 195, 10, 155, 195, 195);
    gBlue.addColorStop(0, "rgba(58, 132, 204, 0.28)");
    gBlue.addColorStop(0.55, "rgba(28, 72, 128, 0.10)");
    gBlue.addColorStop(1, "rgba(0, 0, 0, 0)");
    hCtx.fillStyle = gBlue;
    hCtx.fillRect(0, 0, 512, 256);

    const gCrim = hCtx.createRadialGradient(357, 195, 10, 357, 195, 195);
    gCrim.addColorStop(0, "rgba(200, 75, 49, 0.26)");
    gCrim.addColorStop(0.55, "rgba(130, 44, 28, 0.09)");
    gCrim.addColorStop(1, "rgba(0, 0, 0, 0)");
    hCtx.fillStyle = gCrim;
    hCtx.fillRect(0, 0, 512, 256);

    const gCenter = hCtx.createRadialGradient(256, 215, 4, 256, 215, 95);
    gCenter.addColorStop(0, "rgba(226, 135, 44, 0.20)");
    gCenter.addColorStop(1, "rgba(0, 0, 0, 0)");
    hCtx.fillStyle = gCenter;
    hCtx.fillRect(0, 0, 512, 256);

    const horizonPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 15),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(horizonCanvas),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    horizonPlane.position.set(0, 1.4, -26);
    scene.add(horizonPlane);

    // -----------------------------------------------------------------------
    // 1. Deep Abyss Floor & Perspective Chasm Grid
    // -----------------------------------------------------------------------
    const abyssFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 36),
      new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.9, metalness: 0.1 })
    );
    abyssFloor.rotation.x = -Math.PI / 2;
    abyssFloor.position.set(0, FLOOR_Y, -9);
    scene.add(abyssFloor);

    const abyssGridPts = [];
    for (let i = -3; i <= 3; i++) {
      const gx = (i / 3) * (CHASM_HALF - 0.08);
      abyssGridPts.push(new THREE.Vector3(gx, FLOOR_Y + 0.015, 6), new THREE.Vector3(gx, FLOOR_Y + 0.015, -24));
    }
    for (let gz = 5; gz >= -24; gz -= 1.5) {
      abyssGridPts.push(
        new THREE.Vector3(-CHASM_HALF, FLOOR_Y + 0.015, gz),
        new THREE.Vector3(CHASM_HALF, FLOOR_Y + 0.015, gz)
      );
    }
    scene.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(abyssGridPts),
        new THREE.LineBasicMaterial({ color: 0x26384d, transparent: true, opacity: 0.55 })
      )
    );

    // Subtle crimson fault-seam running down the canyon floor centerline
    const faultSeam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.055, 30),
      new THREE.MeshBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    faultSeam.rotation.x = -Math.PI / 2;
    faultSeam.position.set(0, FLOOR_Y + 0.025, -9);
    scene.add(faultSeam);

    // -----------------------------------------------------------------------
    // 2. Sculpted Stepped Architectural Cliff Plateaus (Left = Science, Right = Law)
    // -----------------------------------------------------------------------
    function buildPlateau(side) {
      const isLeft = side < 0;
      const group = new THREE.Group();
      const baseColor = isLeft ? 0x101c2b : 0x201316;
      const deckColor = isLeft ? 0x152538 : 0x29171a;
      const upperColor = isLeft ? 0x122030 : 0x241418;
      const accentHex = isLeft ? 0x3a84cc : 0xc84b31;
      const curbHex = isLeft ? 0x5ca6eb : 0xe06246;
      const gridHex = isLeft ? 0x2c649c : 0x943b2a;

      const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.65, metalness: 0.25 });
      const deckMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.5, metalness: 0.32 });
      const upperMat = new THREE.MeshStandardMaterial({ color: upperColor, roughness: 0.56, metalness: 0.28 });

      // Substructure cliff wall
      const subW = 11.2;
      const subH = Math.abs(FLOOR_Y - DECK_Y) - 0.14;
      const subMesh = new THREE.Mesh(new THREE.BoxGeometry(subW, subH, 32), baseMat);
      subMesh.position.set(side * (CHASM_HALF + subW / 2), FLOOR_Y + subH / 2, -9);
      group.add(subMesh);

      // Main terrace deck slab + crisp blueprint wireframe outline
      const deckGeo = new THREE.BoxGeometry(11.0, 0.22, 32);
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(side * (CHASM_HALF + 5.5), DECK_Y - 0.11, -9);
      group.add(deckMesh);

      const deckEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(deckGeo),
        new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.52 })
      );
      deckEdge.position.copy(deckMesh.position);
      group.add(deckEdge);

      // Upper stepped architectural terrace (recessed outward for depth)
      const upperGeo = new THREE.BoxGeometry(8.2, 0.44, 30);
      const upperMesh = new THREE.Mesh(upperGeo, upperMat);
      upperMesh.position.set(side * (CHASM_HALF + 7.2), DECK_Y + 0.22, -9.5);
      group.add(upperMesh);

      const upperEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(upperGeo),
        new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.32 })
      );
      upperEdge.position.copy(upperMesh.position);
      group.add(upperEdge);

      // Luminous architectural cliff-edge curb rail
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.045, 32),
        new THREE.MeshBasicMaterial({ color: curbHex, transparent: true, opacity: 0.92 })
      );
      curb.position.set(side * (CHASM_HALF + 0.03), DECK_Y + 0.02, -9);
      group.add(curb);

      // Vertical cliff buttress ribs descending along the chasm wall
      const ribMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.45, metalness: 0.4 });
      const ribEdgeMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.36 });
      const ribGeo = new THREE.BoxGeometry(0.16, subH + 0.08, 0.18);
      for (let rz = 4.2; rz >= -21; rz -= 2.2) {
        const rib = new THREE.Mesh(ribGeo, ribMat);
        rib.position.set(side * (CHASM_HALF + 0.06), FLOOR_Y + (subH + 0.08) / 2, rz);
        group.add(rib);
        const re = new THREE.LineSegments(new THREE.EdgesGeometry(ribGeo), ribEdgeMat);
        re.position.copy(rib.position);
        group.add(re);
      }

      // Deck surface blueprint gridlines (main + upper terrace)
      const gPts = [];
      for (let gx = 0.6; gx <= 9.6; gx += 1.0) {
        const xPos = side * (CHASM_HALF + gx);
        const yGrid = gx > 3.15 ? DECK_Y + 0.452 : DECK_Y + 0.012;
        gPts.push(new THREE.Vector3(xPos, yGrid, 6), new THREE.Vector3(xPos, yGrid, -23));
      }
      for (let gz = 5; gz >= -23; gz -= 1.6) {
        gPts.push(
          new THREE.Vector3(side * (CHASM_HALF + 0.1), DECK_Y + 0.012, gz),
          new THREE.Vector3(side * (CHASM_HALF + 3.1), DECK_Y + 0.012, gz)
        );
        gPts.push(
          new THREE.Vector3(side * (CHASM_HALF + 3.15), DECK_Y + 0.452, gz),
          new THREE.Vector3(side * (CHASM_HALF + 10.6), DECK_Y + 0.452, gz)
        );
      }
      group.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(gPts),
          new THREE.LineBasicMaterial({ color: gridHex, transparent: true, opacity: 0.34 })
        )
      );

      scene.add(group);
    }

    buildPlateau(-1);
    buildPlateau(1);

    // -----------------------------------------------------------------------
    // 3. Left Plateau Motif: 3D Forensic Mass-Spec Timeline Ridge (echoing S19-S20)
    // -----------------------------------------------------------------------
    const rng = mulberry32(20181029);
    const dataPeaks = [];
    const peakMatBase = new THREE.MeshStandardMaterial({
      color: 0x2f7ac4,
      emissive: 0x0d2b4f,
      roughness: 0.3,
      metalness: 0.4,
      transparent: true,
      opacity: 0.78,
    });
    const peakEdgeMat = new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.38 });
    const peakGlowTex = makeGlowSpriteTex("#6cb4f5");
    const peakCount = 38;
    for (let i = 0; i < peakCount; i++) {
      const u = i / (peakCount - 1);
      const pz = 2.4 - u * 16.4;
      // Sculpted forensic profile: quiet baseline -> autumn peaks -> Oct spike -> dense winter cluster
      let h = 0.2 + rng() * 0.18;
      if (u > 0.14 && u < 0.3) h += 0.65 * Math.abs(Math.sin(i * 1.4));
      if (Math.abs(u - 0.45) < 0.065) h += 2.15 * Math.exp(-Math.pow((u - 0.45) / 0.032, 2));
      if (u > 0.58 && u < 0.88) h += 1.28 * (0.42 + 0.58 * Math.abs(Math.sin(i * 1.85)));

      const px = -3.15 - (i % 2) * 0.55;
      const barGeo = new THREE.BoxGeometry(0.11, h, 0.14);
      const bar = new THREE.Mesh(barGeo, peakMatBase);
      bar.position.set(px, DECK_Y + h / 2, pz);
      scene.add(bar);

      if (h > 0.75) {
        const bEdge = new THREE.LineSegments(new THREE.EdgesGeometry(barGeo), peakEdgeMat);
        bEdge.position.copy(bar.position);
        scene.add(bEdge);
      }

      const capMat = new THREE.MeshBasicMaterial({ color: 0x76bfff, transparent: true, opacity: 0.72 });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.025, 0.155), capMat);
      cap.position.set(px, DECK_Y + h + 0.015, pz);
      scene.add(cap);

      if (h > 1.35) {
        const glowSp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: peakGlowTex,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glowSp.scale.set(0.45, 0.45, 1);
        glowSp.position.set(px, DECK_Y + h + 0.05, pz);
        scene.add(glowSp);
      }

      dataPeaks.push({ capMat, u });
    }

    // Subtle continuous forensic baseline curve connecting the ridge along the left plateau
    const ridgePts = [];
    for (let i = 0; i <= 52; i++) {
      const u = i / 52;
      const pz = 2.6 - u * 16.6;
      const py =
        DECK_Y +
        0.16 +
        0.72 * Math.exp(-Math.pow((u - 0.45) / 0.04, 2)) +
        0.38 * Math.max(0, Math.sin(u * 22)) * (u > 0.55 ? 1 : 0.28);
      ridgePts.push(new THREE.Vector3(-2.45, py, pz));
    }
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(ridgePts),
        new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.62 })
      )
    );

    // -----------------------------------------------------------------------
    // 4. Right Plateau Motif: Judicial Monolith Pillars & 3D Geometric Balance
    // -----------------------------------------------------------------------
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x21151a,
      roughness: 0.34,
      metalness: 0.62,
      transparent: true,
      opacity: 0.9,
    });
    // Placed cleanly behind & outward from the scales so the balance stands in unobstructed silhouette
    const pillarSpecs = [
      { x: 5.55, z: -2.4, h: 2.55 },
      { x: 6.15, z: -6.2, h: 3.1 },
      { x: 5.35, z: -10.0, h: 3.45 },
      { x: 6.05, z: -13.8, h: 3.7 },
    ];
    pillarSpecs.forEach(({ x, z, h }, idx) => {
      const baseY = DECK_Y + 0.44;
      const pGeo = new THREE.BoxGeometry(0.54, h, 0.54);
      const pillar = new THREE.Mesh(pGeo, pillarMat);
      pillar.position.set(x, baseY + h / 2, z);
      scene.add(pillar);

      const accent = idx % 2 === 0 ? 0xc84b31 : 0xe2872c;
      const pFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(pGeo),
        new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.52 })
      );
      pFrame.position.copy(pillar.position);
      scene.add(pFrame);

      // Sleek vertical inner light-spine on the chasm-facing face of each monolith
      const spine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.035, h * 0.78),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.48, side: THREE.DoubleSide })
      );
      spine.rotation.y = -Math.PI / 2;
      spine.position.set(x - 0.275, baseY + h / 2, z);
      scene.add(spine);
    });

    // Minimalist 3D Judicial Scales Sculpture standing cleanly on the Right Plateau
    const scalesRoot = new THREE.Group();
    scalesRoot.position.set(3.55, DECK_Y, -3.5);
    scene.add(scalesRoot);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6a852,
      emissive: 0x4f2c0c,
      roughness: 0.32,
      metalness: 0.72,
    });
    const goldWireMat = new THREE.LineBasicMaterial({ color: 0xf0b868, transparent: true, opacity: 0.78 });

    // Stepped octagonal plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.24, 8), pillarMat);
    plinth.position.set(0, 0.12, 0);
    scalesRoot.add(plinth);
    const plinthRim = new THREE.LineSegments(new THREE.EdgesGeometry(plinth.geometry), goldWireMat);
    plinthRim.position.copy(plinth.position);
    scalesRoot.add(plinthRim);

    // Central upright column
    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 2.55, 16), goldMat);
    upright.position.set(0, 1.48, 0);
    scalesRoot.add(upright);

    // Subtle architectural halo ring behind the fulcrum
    const scaleHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.014, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.32 })
    );
    scaleHalo.position.set(0, 2.15, -0.05);
    scalesRoot.add(scaleHalo);

    // Pivoting balance crossbeam & suspended pans
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 2.68, 0);
    scalesRoot.add(beamPivot);

    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.055, 0.055), goldMat);
    beamPivot.add(crossBeam);

    const fulcrumGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    fulcrumGem.position.set(0, 0.14, 0);
    beamPivot.add(fulcrumGem);

    const panGroups = [];
    for (const px of [-0.96, 0.96]) {
      const pg = new THREE.Group();
      pg.position.set(px, 0, 0);
      // 3 fine tension wires down to pan
      const cordPts = [
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.28, -0.82, 0.16),
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.28, -0.82, 0.16),
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.82, -0.26),
      ];
      pg.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cordPts), goldWireMat));
      const panRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.018, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xf2c67d, transparent: true, opacity: 0.85 })
      );
      panRing.rotation.x = Math.PI / 2;
      panRing.position.set(0, -0.82, 0);
      pg.add(panRing);
      const panDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.31, 24),
        new THREE.MeshBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
      );
      panDisc.rotation.x = -Math.PI / 2;
      panDisc.position.set(0, -0.83, 0);
      pg.add(panDisc);
      beamPivot.add(pg);
      panGroups.push(pg);
    }

    // -----------------------------------------------------------------------
    // 5. Fractured Cantilever Bridges & Suspended Chasm Shards
    // -----------------------------------------------------------------------
    const bridgeDeckMat = new THREE.MeshStandardMaterial({
      color: 0x162940,
      roughness: 0.35,
      metalness: 0.5,
      transparent: true,
      opacity: 0.84,
    });
    const rightAbutMat = new THREE.MeshStandardMaterial({
      color: 0x2d181b,
      roughness: 0.4,
      metalness: 0.5,
      transparent: true,
      opacity: 0.84,
    });

    const bridgeSpecs = [
      { z: 0.4, leftLen: 1.54, rightLen: 0.62 },
      { z: -3.2, leftLen: 1.38, rightLen: 0.56 },
      { z: -7.0, leftLen: 1.18, rightLen: 0.52 },
    ];
    bridgeSpecs.forEach(({ z, leftLen, rightLen }) => {
      // Left fractured cantilever reaching out toward center, breaking before x=0
      const lGeo = new THREE.BoxGeometry(leftLen, 0.1, 0.72);
      const lSpan = new THREE.Mesh(lGeo, bridgeDeckMat);
      lSpan.position.set(-CHASM_HALF + leftLen / 2, DECK_Y - 0.04, z);
      scene.add(lSpan);
      const lEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(lGeo),
        new THREE.LineBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.78 })
      );
      lEdge.position.copy(lSpan.position);
      scene.add(lEdge);

      // Diagonal under-strut supporting left bridge from cliff wall
      const strutPts = [
        new THREE.Vector3(-CHASM_HALF, DECK_Y - 0.85, z - 0.32),
        new THREE.Vector3(-CHASM_HALF + leftLen * 0.75, DECK_Y - 0.09, z - 0.32),
        new THREE.Vector3(-CHASM_HALF, DECK_Y - 0.85, z + 0.32),
        new THREE.Vector3(-CHASM_HALF + leftLen * 0.75, DECK_Y - 0.09, z + 0.32),
      ];
      scene.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(strutPts),
          new THREE.LineBasicMaterial({ color: 0x3a84cc, transparent: true, opacity: 0.55 })
        )
      );

      // Right unconnected bridge abutment waiting across the void
      const rGeo = new THREE.BoxGeometry(rightLen, 0.1, 0.72);
      const rSpan = new THREE.Mesh(rGeo, rightAbutMat);
      rSpan.position.set(CHASM_HALF - rightLen / 2, DECK_Y - 0.04, z);
      scene.add(rSpan);
      const rEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(rGeo),
        new THREE.LineBasicMaterial({ color: 0xd9583b, transparent: true, opacity: 0.74 })
      );
      rEdge.position.copy(rSpan.position);
      scene.add(rEdge);
    });

    // Suspended angular fracture shards hovering near the broken bridge tips (sleek architectural deck plates)
    const shardRng = mulberry32(19950507);
    const shards = [];
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x244a72,
      emissive: 0x0d223b,
      roughness: 0.25,
      metalness: 0.62,
      transparent: true,
      opacity: 0.82,
    });
    const shardEdgeMat = new THREE.LineBasicMaterial({ color: 0x7bc0ff, transparent: true, opacity: 0.68 });
    for (let i = 0; i < 21; i++) {
      const spec = bridgeSpecs[i % bridgeSpecs.length];
      const frac = shardRng(); // 0 near broken tip (larger), 1 closer to x=0 (finer)
      const sw = (0.16 - frac * 0.10) * (0.75 + shardRng() * 0.5);
      const sh = 0.022 + shardRng() * 0.032;
      const sd = (0.18 - frac * 0.11) * (0.75 + shardRng() * 0.5);
      const g = new THREE.Group();
      const sGeo = new THREE.BoxGeometry(sw, sh, sd);
      g.add(new THREE.Mesh(sGeo, shardMat));
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(sGeo), shardEdgeMat));
      const bx = -CHASM_HALF + spec.leftLen + 0.06 + frac * 0.42;
      const by = DECK_Y - 0.22 + (shardRng() - 0.42) * 0.42;
      const bz = spec.z + (shardRng() - 0.5) * 0.78;
      g.position.set(bx, by, bz);
      g.rotation.set(shardRng() * 2.5, shardRng() * 3.1, shardRng() * 2.5);
      scene.add(g);
      shards.push({
        g,
        bx,
        by,
        bz,
        rx: g.rotation.x,
        ry: g.rotation.y,
        ph: shardRng() * 6.28,
        spd: 0.45 + shardRng() * 0.5,
      });
    }

    // -----------------------------------------------------------------------
    // 6. Soft Dual-Layer Spatial Legal Threshold Veil (Always Luminous in 3D!)
    // -----------------------------------------------------------------------
    const veilCanvas = document.createElement("canvas");
    veilCanvas.width = 256;
    veilCanvas.height = 256;
    const vCtx = veilCanvas.getContext("2d");
    const vGrad = vCtx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, "rgba(200, 75, 49, 0)");
    vGrad.addColorStop(0.24, "rgba(200, 75, 49, 0.12)");
    vGrad.addColorStop(0.58, "rgba(226, 135, 44, 0.28)");
    vGrad.addColorStop(0.78, "rgba(200, 75, 49, 0.38)");
    vGrad.addColorStop(1.0, "rgba(200, 75, 49, 0)");
    vCtx.fillStyle = vGrad;
    vCtx.fillRect(0, 0, 256, 256);
    vCtx.fillStyle = "rgba(255, 192, 138, 0.20)";
    for (let y = 48; y < 232; y += 14) {
      vCtx.fillRect(16, y, 224, 1);
    }
    vCtx.globalCompositeOperation = "destination-in";
    const hGrad = vCtx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0.0, "rgba(0,0,0,0)");
    hGrad.addColorStop(0.16, "rgba(0,0,0,1)");
    hGrad.addColorStop(0.84, "rgba(0,0,0,1)");
    hGrad.addColorStop(1.0, "rgba(0,0,0,0)");
    vCtx.fillStyle = hGrad;
    vCtx.fillRect(0, 0, 256, 256);

    const veilTex = new THREE.CanvasTexture(veilCanvas);
    const veilMat = new THREE.MeshBasicMaterial({
      map: veilTex,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const thresholdVeil = new THREE.Mesh(new THREE.PlaneGeometry(21, 5.0), veilMat);
    thresholdVeil.rotation.y = Math.PI / 2;
    thresholdVeil.position.set(0, -1.25, -4.8);
    scene.add(thresholdVeil);

    // Subtle rising boundary energy filaments along x=0 (receding into the canyon depth)
    const filamentMat = new THREE.LineBasicMaterial({ color: 0xe06a45, transparent: true, opacity: 0.26 });
    const filPts = [];
    for (let fz = 2.0; fz >= -14.0; fz -= 1.6) {
      filPts.push(new THREE.Vector3(0, FLOOR_Y + 0.05, fz), new THREE.Vector3(0, DECK_Y + 1.05, fz));
    }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(filPts), filamentMat));

    // -----------------------------------------------------------------------
    // 7. Slender 3D Parabolic Inference Arcs Halting at the Threshold + Ripples
    // -----------------------------------------------------------------------
    const pulseSpriteBlue = makeGlowSpriteTex("#7fc6ff");
    const arcs = [];
    const arcConfigs = [
      { z: 1.6, startX: -3.5, peakY: 0.42, endY: -0.52, offset: 0.02 },
      { z: -0.2, startX: -3.2, peakY: 0.88, endY: -0.18, offset: 0.21 },
      { z: -2.0, startX: -3.8, peakY: 0.64, endY: -0.45, offset: 0.44 },
      { z: -3.6, startX: -3.3, peakY: 1.18, endY: 0.08, offset: 0.63 },
      { z: -5.4, startX: -4.0, peakY: 0.78, endY: -0.32, offset: 0.79 },
      { z: -7.4, startX: -3.4, peakY: 0.96, endY: -0.15, offset: 0.35 },
      { z: -9.6, startX: -3.9, peakY: 0.68, endY: -0.40, offset: 0.56 },
    ];

    arcConfigs.forEach((cfg) => {
      const p0 = new THREE.Vector3(cfg.startX, DECK_Y + 0.38, cfg.z);
      const p1 = new THREE.Vector3(-1.55, cfg.peakY, cfg.z + 0.12);
      const p2 = new THREE.Vector3(-0.08, cfg.endY, cfg.z);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 44, 0.015, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.46 })
      );
      scene.add(tube);

      const dotMat = new THREE.MeshBasicMaterial({ color: 0xc2e4ff, transparent: true, opacity: 0.95 });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), dotMat);
      const haloMat = new THREE.SpriteMaterial({
        map: pulseSpriteBlue,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(0.34, 0.34, 1);
      dot.add(halo);
      scene.add(dot);

      // Vertical YZ-plane impact ripple ring where each arc stalls at x = -0.02
      const rippleMat = new THREE.MeshBasicMaterial({
        color: 0xf08c55,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.16, 32), rippleMat);
      ripple.rotation.y = Math.PI / 2;
      ripple.position.set(-0.02, cfg.endY, cfg.z);
      scene.add(ripple);

      arcs.push({ curve, dot, dotMat, haloMat, ripple, rippleMat, offset: cfg.offset });
    });

    // -----------------------------------------------------------------------
    // 8. Atmospheric Rising Dust Motes (Blue Left, Warm Amber-Crimson Right)
    // -----------------------------------------------------------------------
    const dustRng = mulberry32(20241108);
    function makeDustField(count, xMin, xMax, colorHex) {
      const pos = new Float32Array(count * 3);
      const base = [];
      for (let i = 0; i < count; i++) {
        const x = xMin + dustRng() * (xMax - xMin);
        const y = FLOOR_Y + dustRng() * 7.8;
        const z = 4 - dustRng() * 20;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        base.push([x, y, z, dustRng() * 6.28]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          size: 0.13,
          map: makeGlowSpriteTex(colorHex),
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      scene.add(pts);
      return { pts, base, count };
    }
    const leftDust = makeDustField(130, -8.5, -0.3, "#78bfff");
    const rightDust = makeDustField(130, 0.3, 8.5, "#f29d63");

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);

      // Majestic slow dolly-in down the chasm with subtle balanced lateral parallax
      // Starts slightly off-axis (-0.42) so the YZ legal threshold veil catches true 3D depth from frame 0!
      const camX = -0.42 * Math.cos(p * Math.PI * 1.15) + Math.sin(p * Math.PI) * 0.72;
      const camY = 2.28 - easeInOut(p) * 0.56 + Math.sin(p * Math.PI * 2) * 0.05;
      const camZ = 10.2 - easeInOut(p) * 1.9;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(camX * 0.18, -0.56 + easeInOut(p) * 0.14, -3.4);

      // Gentle judicial scales poise oscillation
      const tilt = Math.sin(t * 0.42) * 0.048;
      beamPivot.rotation.z = tilt;
      panGroups.forEach((pg) => {
        pg.rotation.z = -tilt;
      });
      scaleHalo.rotation.z = t * 0.08;

      // Subtle scan pulse sweeping along left forensic skyline
      const scanPos = (t * 0.09) % 1;
      for (const pk of dataPeaks) {
        const d = Math.abs(pk.u - scanPos);
        pk.capMat.opacity = 0.52 + 0.48 * Math.exp(-(d * d) / 0.008);
      }

      // Gently hovering fractured bridge shards
      for (const sh of shards) {
        sh.g.position.y = sh.by + Math.sin(t * sh.spd + sh.ph) * 0.065;
        sh.g.rotation.x = sh.rx + Math.sin(t * 0.35 + sh.ph) * 0.14;
        sh.g.rotation.y = sh.ry + t * 0.12;
      }

      // Parabolic inference pulses advancing and extinguishing right before crossing x=0
      for (const a of arcs) {
        const raw = (t * 0.22 + a.offset) % 1;
        const travelU = clamp(raw / 0.84, 0, 1);
        a.dot.position.copy(a.curve.getPoint(travelU));
        const fadeOut = raw < 0.84 ? Math.min(1, raw * 6) : Math.max(0, 1 - (raw - 0.84) / 0.16);
        a.dotMat.opacity = 0.95 * fadeOut;
        a.haloMat.opacity = 0.85 * fadeOut;

        // Expanding legal-threshold ripple right as the pulse stalls
        if (raw >= 0.78) {
          const rProg = (raw - 0.78) / 0.22;
          const rScale = 0.55 + rProg * 2.8;
          a.ripple.scale.set(rScale, rScale, 1);
          a.rippleMat.opacity = 0.72 * (1 - rProg);
        } else {
          a.rippleMat.opacity = 0;
        }
      }

      // Shimmer on threshold veil
      thresholdVeil.material.opacity = 0.54 + 0.1 * Math.sin(t * 0.75);

      // Rising archival dust motes
      for (const field of [leftDust, rightDust]) {
        const arr = field.pts.geometry.attributes.position.array;
        for (let i = 0; i < field.count; i++) {
          const [bx, by, bz, ph] = field.base[i];
          arr[i * 3] = bx + Math.sin(t * 0.2 + ph) * 0.22;
          arr[i * 3 + 1] = FLOOR_Y + ((by - FLOOR_Y + t * 0.14) % 7.8);
          arr[i * 3 + 2] = bz + Math.cos(t * 0.16 + ph) * 0.18;
        }
        field.pts.geometry.attributes.position.needsUpdate = true;
      }

      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 9: Cinematic 3D Dark Obsidian Mirror Gallery (S26 Epilogue)
  // One-take architectural camera choreography across 4 suspended monolith mirrors:
  //   0.0 - 11.2s : Atmospheric dark-gallery approach; 4 monoliths emerge from mist
  //  11.2 - 15.6s : Sequential overhead volumetric spotlights ignite all 4 mirrors
  //  15.6 - 23.6s : Arc push-in to Mirror 1 (Lab Dual-Lock, mirror-left / text-right)
  //  23.6 - 30.3s : Smooth gallery sweep to Mirror 2 (Clinical Corridor, mirror-right / text-left)
  //  30.3 - 39.6s : Sweep to Mirror 3 (Dorm 114 Doorway + 9-Day dissolving dust, mirror-left)
  //  39.6 - 48.9s : Center confrontation with Mirror 4 (Screen Reflection) -> pass-through dawn glow
  // =========================================================================
  function buildFourMirrors(opts = {}, requestRedraw = null) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05080e, 0.029);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 120);

    const ts = Object.assign(
      {
        unfold: 6.87,
        revealAll: 11.27,
        m1: 15.6,
        m1Lock: 17.96,
        m2: 23.84,
        m2Gate: 25.84,
        m3: 30.5,
        m3Nine: 32.42,
        m3Lost: 36.74,
        m4: 39.87,
        m4Calm: 45.42,
        passEnd: 49.2,
      },
      opts.ts || {}
    );

    const lerp = (a, b, u) => a + (b - a) * u;
    const smoothstep = (e0, e1, x) => {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * (3 - 2 * u);
    };
    const smootherstep = (e0, e1, x) => {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * u * (u * (u * 6 - 15) + 10);
    };

    // Restrained dark-gallery museum lighting
    const ambLight = new THREE.AmbientLight(0x233044, 1.35);
    scene.add(ambLight);

    const rimKey = new THREE.DirectionalLight(0xd9e8ff, 1.15);
    rimKey.position.set(0, 11, 10);
    scene.add(rimKey);

    const backRim = new THREE.DirectionalLight(0x7aa4d6, 0.65);
    backRim.position.set(-6, 6, -12);
    scene.add(backRim);

    const FLOOR_Y = -1.92;
    const MIRROR_Y = 0.68;
    const GLASS_W = 3.1;
    const GLASS_H = 4.35;
    const GLASS_ASPECT = GLASS_W / GLASS_H;

    // 1. Subtle Atmospheric Horizon Mist Backdrop
    const bgC = document.createElement("canvas");
    bgC.width = 512;
    bgC.height = 256;
    const bgCtx = bgC.getContext("2d");
    const bgGrad = bgCtx.createRadialGradient(256, 170, 12, 256, 170, 260);
    bgGrad.addColorStop(0, "rgba(38, 56, 82, 0.34)");
    bgGrad.addColorStop(0.55, "rgba(14, 22, 34, 0.16)");
    bgGrad.addColorStop(1, "rgba(5, 8, 14, 0)");
    bgCtx.fillStyle = bgGrad;
    bgCtx.fillRect(0, 0, 512, 256);
    const bgTex = new THREE.CanvasTexture(bgC);
    const horizonPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 24),
      new THREE.MeshBasicMaterial({ map: bgTex, transparent: true, opacity: 0.9, depthWrite: false })
    );
    horizonPlane.position.set(0, 3.2, -16.5);
    scene.add(horizonPlane);

    // 2. Dark Honed Slate Gallery Floor (deep matte-satin charcoal, zero harsh specular band)
    const floorC = document.createElement("canvas");
    floorC.width = 512;
    floorC.height = 512;
    const fCtx = floorC.getContext("2d");
    fCtx.fillStyle = "#06090e";
    fCtx.fillRect(0, 0, 512, 512);
    const randFloor = mulberry32(2609);
    for (let i = 0; i < 360; i++) {
      const fx = randFloor() * 512;
      const fy = randFloor() * 512;
      const fr = 14 + randFloor() * 54;
      const g = fCtx.createRadialGradient(fx, fy, 1, fx, fy, fr);
      const v = 10 + Math.floor(randFloor() * 10);
      g.addColorStop(0, `rgba(${v},${v + 4},${v + 9},0.10)`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      fCtx.fillStyle = g;
      fCtx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
    }
    fCtx.strokeStyle = "rgba(120, 148, 184, 0.04)";
    fCtx.lineWidth = 1;
    for (let k = 0; k <= 512; k += 128) {
      fCtx.beginPath();
      fCtx.moveTo(k, 0);
      fCtx.lineTo(k, 512);
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.moveTo(0, k);
      fCtx.lineTo(512, k);
      fCtx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(floorC);
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(10, 10);

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(96, 80),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        color: 0x0b1018,
        roughness: 0.72,
        metalness: 0.14,
      })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, FLOOR_Y, 1.5);
    scene.add(floorMesh);

    // Subtle dark architectural ceiling beam far overhead (anchors the suspension cables)
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.7, metalness: 0.45 });
    const ceilingArch = new THREE.Mesh(new THREE.BoxGeometry(32, 0.28, 0.45), beamMat);
    ceilingArch.position.set(0, 6.2, -0.35);
    scene.add(ceilingArch);

    // 3. Shared Procedural Textures: Volumetric Cone Shaft, Specular Glass Sheen, Floor Light Pool, Vignette Mask
    function makeBeamTexture() {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 512;
      const ctx = c.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0.0, "rgba(255, 248, 236, 0.0)");
      g.addColorStop(0.12, "rgba(255, 245, 228, 0.52)");
      g.addColorStop(0.58, "rgba(220, 232, 248, 0.18)");
      g.addColorStop(1.0, "rgba(200, 220, 245, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 512);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      return t;
    }

    function makeGlassSheenTexture() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, 512, 512);
      // Primary crisp diagonal specular reflection band
      const g1 = ctx.createLinearGradient(0, 0, 512, 512);
      g1.addColorStop(0.0, "rgba(255,255,255,0)");
      g1.addColorStop(0.28, "rgba(218,234,255,0.03)");
      g1.addColorStop(0.42, "rgba(242,248,255,0.22)");
      g1.addColorStop(0.47, "rgba(255,252,245,0.34)");
      g1.addColorStop(0.52, "rgba(220,236,255,0.09)");
      g1.addColorStop(0.68, "rgba(255,255,255,0)");
      g1.addColorStop(0.8, "rgba(235,244,255,0.11)");
      g1.addColorStop(0.86, "rgba(255,255,255,0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 512, 512);
      // Fine top-edge bevel reflection
      const gTop = ctx.createLinearGradient(0, 0, 0, 90);
      gTop.addColorStop(0, "rgba(245,248,255,0.26)");
      gTop.addColorStop(1, "rgba(245,248,255,0)");
      ctx.fillStyle = gTop;
      ctx.fillRect(0, 0, 512, 90);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    }

    function makeVignetteOverlayTexture() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      const rg = ctx.createRadialGradient(256, 232, 95, 256, 256, 330);
      rg.addColorStop(0.0, "rgba(6, 9, 14, 0.0)");
      rg.addColorStop(0.68, "rgba(6, 9, 14, 0.14)");
      rg.addColorStop(0.92, "rgba(4, 7, 12, 0.62)");
      rg.addColorStop(1.0, "rgba(3, 5, 10, 0.88)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 512, 512);
      return new THREE.CanvasTexture(c);
    }

    function makeFloorPoolTexture(rgbStr) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
      g.addColorStop(0, `rgba(${rgbStr}, 0.42)`);
      g.addColorStop(0.45, `rgba(${rgbStr}, 0.14)`);
      g.addColorStop(1, `rgba(${rgbStr}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      return new THREE.CanvasTexture(c);
    }

    function makeReflAlphaTexture() {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, 256, 256);
      // Softly feather edges horizontally and fade cleanly forward away from the mirror base
      const gx = ctx.createLinearGradient(0, 0, 256, 0);
      gx.addColorStop(0.0, "rgba(0,0,0,1)");
      gx.addColorStop(0.16, "rgba(0,0,0,0)");
      gx.addColorStop(0.84, "rgba(0,0,0,0)");
      gx.addColorStop(1.0, "rgba(0,0,0,1)");

      const gy = ctx.createLinearGradient(0, 0, 0, 256);
      gy.addColorStop(0.0, "rgba(255,255,255,0.0)");
      gy.addColorStop(0.32, "rgba(255,255,255,0.22)");
      gy.addColorStop(0.76, "rgba(255,255,255,0.68)");
      gy.addColorStop(0.94, "rgba(255,255,255,0.85)");
      gy.addColorStop(1.0, "rgba(255,255,255,0.0)");
      ctx.fillStyle = gy;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, 256, 256);
      return new THREE.CanvasTexture(c);
    }

    const beamTex = makeBeamTexture();
    const sheenTexBase = makeGlassSheenTexture();
    const vignetteTex = makeVignetteOverlayTexture();
    const reflAlphaTex = makeReflAlphaTexture();

    // 4. Mirror Specifications (Wider Architectural Arc for Clean Solo Isolation)
    const R_ARC = 18.4;
    const ARC_CENTER_Z = 16.9;
    const ANGLES = [-0.465, -0.155, 0.155, 0.465];
    const SPECS = [
      {
        idx: 0,
        src: (opts.images && opts.images[0]) || "assets/images/s05b_fume_hood_lab.jpg",
        imgEl: opts.imgEls && opts.imgEls[0],
        focusU: 0.64,
        focusV: 0.5,
        accentHex: 0xd96144,
        lightHex: 0xf4a872,
        poolRgb: "217, 114, 76",
        sideSign: 1, // mirror left, text right
      },
      {
        idx: 1,
        src: (opts.images && opts.images[1]) || "assets/images/s08_pumch_corridor_1995.jpg",
        imgEl: opts.imgEls && opts.imgEls[1],
        focusU: 0.44,
        focusV: 0.5,
        accentHex: 0x5ea8e8,
        lightHex: 0xaad4ff,
        poolRgb: "94, 168, 232",
        sideSign: -1, // mirror right, text left
      },
      {
        idx: 2,
        src: (opts.images && opts.images[2]) || "assets/images/s12_dorm114_corridor.jpg",
        imgEl: opts.imgEls && opts.imgEls[2],
        focusU: 0.36,
        focusV: 0.52,
        accentHex: 0xe2873c,
        lightHex: 0xf5b97a,
        poolRgb: "226, 135, 60",
        sideSign: 1, // mirror left, text right
      },
      {
        idx: 3,
        src: (opts.images && opts.images[3]) || "assets/images/s16_bbs_night_2005.jpg",
        imgEl: opts.imgEls && opts.imgEls[3],
        focusU: 0.66,
        focusV: 0.48,
        accentHex: 0xf0c278,
        lightHex: 0xffe4b8,
        poolRgb: "240, 194, 120",
        sideSign: 0, // centered confrontation
      },
    ];

    // Helper: create cover-cropped THREE.Texture from DOM <img> or URL
    function createMirrorTexture(spec) {
      const fallbackC = document.createElement("canvas");
      fallbackC.width = 64;
      fallbackC.height = 64;
      const fc = fallbackC.getContext("2d");
      fc.fillStyle = "#0e1520";
      fc.fillRect(0, 0, 64, 64);

      const tex = new THREE.Texture(fallbackC);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      const cropState = { rx: 1, ry: 1, ox: 0, oy: 0, ready: false };

      function applyImg(img) {
        if (!img || !img.naturalWidth || !img.naturalHeight) return;
        tex.image = img;
        const imgAspect = img.naturalWidth / img.naturalHeight;
        if (imgAspect > GLASS_ASPECT) {
          cropState.rx = GLASS_ASPECT / imgAspect;
          cropState.ry = 1;
          cropState.ox = clamp((1 - cropState.rx) * spec.focusU, 0, 1 - cropState.rx);
          cropState.oy = 0;
        } else {
          cropState.rx = 1;
          cropState.ry = imgAspect / GLASS_ASPECT;
          cropState.ox = 0;
          cropState.oy = clamp((1 - cropState.ry) * spec.focusV, 0, 1 - cropState.ry);
        }
        tex.repeat.set(cropState.rx, cropState.ry);
        tex.offset.set(cropState.ox, cropState.oy);
        cropState.ready = true;
        tex.needsUpdate = true;
        if (typeof requestRedraw === "function") requestRedraw();
      }

      if (spec.imgEl) {
        if (spec.imgEl.complete && spec.imgEl.naturalWidth > 0) {
          applyImg(spec.imgEl);
        } else {
          spec.imgEl.addEventListener("load", () => applyImg(spec.imgEl), { once: true });
        }
      } else {
        const img = new Image();
        img.onload = () => applyImg(img);
        img.src = spec.src;
      }

      return { tex, cropState };
    }

    const mirrors = [];

    SPECS.forEach((spec, i) => {
      const ang = ANGLES[i];
      const mx = Math.sin(ang) * R_ARC;
      const mz = ARC_CENTER_Z - Math.cos(ang) * R_ARC;
      const rotY = -ang; // face inward toward gallery center
      const normal = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)).normalize();
      const right = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY)).normalize();

      const g = new THREE.Group();
      g.position.set(mx, MIRROR_Y, mz);
      g.rotation.y = rotY;
      scene.add(g);

      // 4A. Obsidian Monolith Body & Brushed Gunmetal Recessed Frame
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0x0b1018,
        roughness: 0.32,
        metalness: 0.78,
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(GLASS_W + 0.22, GLASS_H + 0.22, 0.22), slabMat);
      g.add(slab);

      // Slim dark-steel outer bezel rails (4 crisp architectural bars around glass)
      const bezelMat = new THREE.MeshStandardMaterial({
        color: 0x263142,
        roughness: 0.28,
        metalness: 0.88,
      });
      const bThick = 0.055;
      const bDepth = 0.26;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(GLASS_W + 0.24, bThick, bDepth), bezelMat);
      topBar.position.set(0, GLASS_H / 2 + 0.095, 0.01);
      g.add(topBar);
      const botBar = topBar.clone();
      botBar.position.y = -(GLASS_H / 2 + 0.095);
      g.add(botBar);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(bThick, GLASS_H + 0.24, bDepth), bezelMat);
      leftBar.position.set(-(GLASS_W / 2 + 0.095), 0, 0.01);
      g.add(leftBar);
      const rightBar = leftBar.clone();
      rightBar.position.x = GLASS_W / 2 + 0.095;
      g.add(rightBar);

      // Hairline luminous inner trim (illuminates softly only when this mirror is active)
      const trimMat = new THREE.LineBasicMaterial({
        color: spec.accentHex,
        transparent: true,
        opacity: 0.18,
      });
      const trimPts = [
        new THREE.Vector3(-GLASS_W / 2 - 0.015, -GLASS_H / 2 - 0.015, 0.132),
        new THREE.Vector3(GLASS_W / 2 + 0.015, -GLASS_H / 2 - 0.015, 0.132),
        new THREE.Vector3(GLASS_W / 2 + 0.015, GLASS_H / 2 + 0.015, 0.132),
        new THREE.Vector3(-GLASS_W / 2 - 0.015, GLASS_H / 2 + 0.015, 0.132),
        new THREE.Vector3(-GLASS_W / 2 - 0.015, -GLASS_H / 2 - 0.015, 0.132),
      ];
      const trimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(trimPts), trimMat);
      g.add(trimLine);

      // Twin fine steel suspension cables hanging from above ("悬在社会头顶的四面镜子")
      const cableMat = new THREE.MeshStandardMaterial({ color: 0x3b485c, roughness: 0.4, metalness: 0.85 });
      const cableGeo = new THREE.CylinderGeometry(0.011, 0.011, 5.2, 8);
      for (const sx of [-GLASS_W * 0.36, GLASS_W * 0.36]) {
        const cable = new THREE.Mesh(cableGeo, cableMat);
        cable.position.set(sx, GLASS_H / 2 + 2.65, 0);
        g.add(cable);
      }

      // 4B. Recessed Photographic Mirror Plane (real film still inside glass)
      const { tex: photoTex, cropState } = createMirrorTexture(spec);
      const photoMat = new THREE.MeshBasicMaterial({
        map: photoTex,
        color: new THREE.Color(0x8899aa),
        transparent: true,
        opacity: 0.96,
      });
      const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W, GLASS_H), photoMat);
      photoPlane.position.set(0, 0, 0.114);
      g.add(photoPlane);

      // Subtle inner-edge vignette shading so image sits deeply inside the glass frame
      const vigMat = new THREE.MeshBasicMaterial({
        map: vignetteTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const vigPlane = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W, GLASS_H), vigMat);
      vigPlane.position.set(0, 0, 0.118);
      g.add(vigPlane);

      // Animated diagonal optical glass sheen layer (independent texture clone for per-mirror glint)
      const sheenTex = sheenTexBase.clone();
      sheenTex.needsUpdate = true;
      const sheenMat = new THREE.MeshBasicMaterial({
        map: sheenTex,
        color: 0xdceeff,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sheenPlane = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W, GLASS_H), sheenMat);
      sheenPlane.position.set(0, 0, 0.123);
      g.add(sheenPlane);

      // 4C. Subtle Volumetric Overhead Spotlight Cone + Local Point Light + Floor Glow Pool
      const coneMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: spec.lightHex,
        transparent: true,
        opacity: 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.55, 8.2, 28, 1, true), coneMat);
      cone.position.set(mx + normal.x * 0.45, 2.25, mz + normal.z * 0.45);
      scene.add(cone);

      const spotPt = new THREE.PointLight(spec.lightHex, 2.0, 11.5);
      spotPt.position.set(mx + normal.x * 2.1, 3.35, mz + normal.z * 2.1);
      scene.add(spotPt);

      const poolMat = new THREE.MeshBasicMaterial({
        map: makeFloorPoolTexture(spec.poolRgb),
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(mx + normal.x * 0.85, FLOOR_Y + 0.012, mz + normal.z * 0.85);
      scene.add(poolMesh);

      // 4D. Soft Feathered Floor Reflection (inverted photo reflection fading smoothly across honed stone floor)
      const reflMat = new THREE.MeshBasicMaterial({
        map: photoTex,
        alphaMap: reflAlphaTex,
        color: new THREE.Color(0x46586e),
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const reflPlane = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W * 1.0, GLASS_H * 0.64), reflMat);
      reflPlane.rotation.order = "YXZ";
      reflPlane.rotation.set(-Math.PI / 2, rotY, 0);
      reflPlane.scale.set(1, -1, 1);
      reflPlane.position.set(mx + normal.x * 1.48, FLOOR_Y + 0.01, mz + normal.z * 1.48);
      scene.add(reflPlane);

      // 4E. Unique Diegetic Subtle 3D Symbolic Accents per Mirror (zero noisy sci-fi HUD!)
      const fx = {};

      if (i === 0) {
        // Mirror 1: Twin brushed-brass horizontal dual-lock bars + twin interlocking rings ("双人双锁")
        const lockBarMat = new THREE.MeshStandardMaterial({
          color: 0xe6a856,
          emissive: 0x7c3618,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.88,
          transparent: true,
          opacity: 0,
        });
        const lockLeft = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.055, 0.04), lockBarMat);
        const lockRight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.055, 0.04), lockBarMat);
        lockLeft.position.set(-1.12, -GLASS_H / 2 + 0.56, 0.145);
        lockRight.position.set(1.12, -GLASS_H / 2 + 0.56, 0.145);
        g.add(lockLeft, lockRight);

        const claspMat = new THREE.MeshBasicMaterial({
          color: 0xffd088,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const claspRingL = new THREE.Mesh(new THREE.RingGeometry(0.115, 0.175, 32), claspMat);
        const claspRingR = new THREE.Mesh(new THREE.RingGeometry(0.115, 0.175, 32), claspMat);
        claspRingL.position.set(-0.085, -GLASS_H / 2 + 0.56, 0.148);
        claspRingR.position.set(0.085, -GLASS_H / 2 + 0.56, 0.148);
        g.add(claspRingL, claspRingR);
        fx.lockLeft = lockLeft;
        fx.lockRight = lockRight;
        fx.lockBarMat = lockBarMat;
        fx.claspRingL = claspRingL;
        fx.claspRingR = claspRingR;
        fx.claspMat = claspMat;
      }

      if (i === 1) {
        // Mirror 2: Subtle clinical ECG wave across lower glass + brief crimson blockage line parting open
        const ecgPts = [];
        const N_ECG = 96;
        for (let k = 0; k < N_ECG; k++) {
          const u = k / (N_ECG - 1);
          const x = (u - 0.5) * (GLASS_W * 0.84);
          let y = 0;
          const phase = (u * 3.0) % 1;
          if (phase > 0.42 && phase < 0.46) y = 0.07;
          else if (phase >= 0.46 && phase < 0.49) y = -0.09;
          else if (phase >= 0.49 && phase < 0.53) y = 0.34;
          else if (phase >= 0.53 && phase < 0.57) y = -0.16;
          else if (phase >= 0.62 && phase < 0.72) y = 0.08 * Math.sin(((phase - 0.62) / 0.1) * Math.PI);
          ecgPts.push(new THREE.Vector3(x, -GLASS_H / 2 + 0.62 + y, 0.142));
        }
        const ecgGeo = new THREE.BufferGeometry().setFromPoints(ecgPts);
        const ecgMat = new THREE.LineBasicMaterial({
          color: 0x7ac4ff,
          transparent: true,
          opacity: 0,
        });
        const ecgLine = new THREE.Line(ecgGeo, ecgMat);
        g.add(ecgLine);

        const gateMat = new THREE.MeshBasicMaterial({
          color: 0xd9533a,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const gateL = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W * 0.45, 0.032), gateMat);
        const gateR = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W * 0.45, 0.032), gateMat);
        gateL.position.set(-GLASS_W * 0.225, -GLASS_H / 2 + 0.62, 0.148);
        gateR.position.set(GLASS_W * 0.225, -GLASS_H / 2 + 0.62, 0.148);
        g.add(gateL, gateR);
        fx.ecgGeo = ecgGeo;
        fx.ecgMat = ecgMat;
        fx.N_ECG = N_ECG;
        fx.gateL = gateL;
        fx.gateR = gateR;
        fx.gateMat = gateMat;
      }

      if (i === 2) {
        // Mirror 3: 9 subtle day-tick hairlines along lower edge + drifting evidence dust particles dissolving away
        const ticks = [];
        for (let d = 0; d < 9; d++) {
          const tx = -1.12 + d * 0.28;
          const tMat = new THREE.MeshBasicMaterial({
            color: 0xf0a44d,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.22), tMat);
          tick.position.set(tx, -GLASS_H / 2 + 0.42, 0.142);
          g.add(tick);
          ticks.push({ mesh: tick, mat: tMat, idx: d });
        }

        const randEv = mulberry32(1149);
        const EV_COUNT = 85;
        const evPos = new Float32Array(EV_COUNT * 3);
        const evBase = [];
        for (let p = 0; p < EV_COUNT; p++) {
          const bx = (randEv() - 0.5) * (GLASS_W * 0.85);
          const by = -GLASS_H * 0.42 + randEv() * (GLASS_H * 0.72);
          const bz = 0.15 + randEv() * 0.12;
          evBase.push([bx, by, bz, (randEv() - 0.5) * 1.4, 0.45 + randEv() * 1.1, 0.5 + randEv() * 1.6, randEv()]);
          evPos[p * 3] = bx;
          evPos[p * 3 + 1] = by;
          evPos[p * 3 + 2] = bz;
        }
        const evGeo = new THREE.BufferGeometry();
        evGeo.setAttribute("position", new THREE.BufferAttribute(evPos, 3));
        const evMat = new THREE.PointsMaterial({
          map: makeGlowSpriteTex("#f0a44d"),
          color: 0xf5be7e,
          size: 0.11,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const evPts = new THREE.Points(evGeo, evMat);
        g.add(evPts);

        fx.ticks = ticks;
        fx.evGeo = evGeo;
        fx.evBase = evBase;
        fx.evMat = evMat;
      }

      if (i === 3) {
        // Mirror 4: Restrained warm amber dawn glow (softly illuminates mirror heart without blowing out text)
        const haloC = document.createElement("canvas");
        haloC.width = 512;
        haloC.height = 512;
        const hCtx = haloC.getContext("2d");
        const hg = hCtx.createRadialGradient(256, 256, 12, 256, 256, 248);
        hg.addColorStop(0.0, "rgba(245, 198, 124, 0.58)");
        hg.addColorStop(0.42, "rgba(196, 138, 72, 0.24)");
        hg.addColorStop(0.75, "rgba(82, 56, 30, 0.08)");
        hg.addColorStop(1.0, "rgba(0, 0, 0, 0)");
        hCtx.fillStyle = hg;
        hCtx.fillRect(0, 0, 512, 512);
        const haloMat = new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(haloC),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(GLASS_W * 1.05, GLASS_H * 0.9), haloMat);
        haloPlane.position.set(0, 0.02, 0.138);
        g.add(haloPlane);
        fx.haloMat = haloMat;
        fx.haloPlane = haloPlane;
      }

      mirrors.push({
        spec,
        group: g,
        basePos: new THREE.Vector3(mx, MIRROR_Y, mz),
        pos: new THREE.Vector3(mx, MIRROR_Y, mz),
        normal,
        right,
        rotY,
        photoTex,
        cropState,
        photoMat,
        trimMat,
        sheenTex,
        sheenMat,
        cone,
        coneMat,
        spotPt,
        poolMesh,
        poolMat,
        reflPlane,
        reflMat,
        fx,
      });
    });

    // 5. Floating Gallery Dust Motes (260 deterministic particles catching overhead spotlights)
    const randDust = mulberry32(2626);
    const DUST_COUNT = 260;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustBase = [];
    for (let i = 0; i < DUST_COUNT; i++) {
      const bx = (randDust() - 0.5) * 24;
      const by = FLOOR_Y + 0.25 + randDust() * 7.6;
      const bz = -3.8 + randDust() * 17.5;
      const ph = randDust() * Math.PI * 2;
      const spd = 0.09 + randDust() * 0.14;
      dustBase.push([bx, by, bz, ph, spd]);
      dustPos[i * 3] = bx;
      dustPos[i * 3 + 1] = by;
      dustPos[i * 3 + 2] = bz;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      map: makeGlowSpriteTex("#ffe4b8"),
      color: 0xe8d9be,
      size: 0.085,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Helper: compute exact hero camera pose for Mirror i (anchored to mirror's active forward depth)
    function heroPose(idx, dist, sideShift, camDy, lookDy, fwdAdvance = 1.25) {
      const m = mirrors[idx];
      const activeCenter = m.basePos.clone().addScaledVector(m.normal, fwdAdvance);
      const look = activeCenter
        .clone()
        .addScaledVector(m.right, sideShift)
        .add(new THREE.Vector3(0, lookDy, 0));
      const pos = activeCenter
        .clone()
        .addScaledVector(m.normal, dist)
        .addScaledVector(m.right, sideShift * 0.96)
        .add(new THREE.Vector3(0, camDy, 0));
      return { pos, look };
    }

    // Keyframed continuous one-take camera path (generous margins in wide shot, clean isolation on every solo mirror)
    function evalCamera(t) {
      // Pose A: Opening high wide establishing shot (0s -> 6.87s) — all 4 monoliths framed with generous side margins
      const p0 = { pos: new THREE.Vector3(0, 2.55, 20.6), look: new THREE.Vector3(0, 0.62, -0.6) };
      // Pose B: Mid approach as files unfold (6.87s -> 11.27s)
      const p1 = { pos: new THREE.Vector3(0, 1.55, 18.0), look: new THREE.Vector3(0, 0.68, -0.7) };
      // Pose C: Grand illuminated 4-mirror gallery wide (11.27s -> 15.1s) — zero edge clipping
      const p2 = { pos: new THREE.Vector3(-0.35, 1.25, 17.1), look: new THREE.Vector3(-0.2, 0.7, -0.7) };

      // Mirror 1 Hero (Mirror Left, Text Right) — active monolith glides forward +1.25 into spotlight
      const m1Start = heroPose(0, 8.7, 2.02, 0.2, -0.26, 1.25);
      const m1End = heroPose(0, 7.65, 1.86, 0.06, -0.22, 1.25);

      // Mirror 2 Hero (Mirror Right, Text Left)
      const m2Start = heroPose(1, 8.65, -2.02, 0.18, -0.26, 1.25);
      const m2End = heroPose(1, 7.62, -1.86, 0.05, -0.22, 1.25);

      // Mirror 3 Hero (Mirror Left, Text Right)
      const m3Start = heroPose(2, 8.7, 2.02, 0.2, -0.26, 1.25);
      const m3End = heroPose(2, 7.6, 1.84, 0.05, -0.22, 1.25);

      // Mirror 4 Hero (Centered Symmetrical Confrontation: generous top margin for header above bezel, clean bottom safe zone)
      const m4Start = heroPose(3, 9.65, 0.0, 0.24, 0.54, 1.25);
      const m4Mid = heroPose(3, 7.65, 0.0, 0.08, 0.22, 1.25);
      const m4Pass = heroPose(3, 2.2, 0.0, 0.02, 0.04, 1.25);

      const pos = new THREE.Vector3();
      const look = new THREE.Vector3();

      if (t < ts.unfold) {
        const u = smoothstep(0, ts.unfold, t);
        pos.lerpVectors(p0.pos, p1.pos, u);
        look.lerpVectors(p0.look, p1.look, u);
      } else if (t < ts.revealAll) {
        const u = smoothstep(ts.unfold, ts.revealAll, t);
        pos.lerpVectors(p1.pos, p2.pos, u * 0.45);
        look.lerpVectors(p1.look, p2.look, u * 0.45);
      } else if (t < ts.m1 - 0.55) {
        const u = smoothstep(ts.revealAll, ts.m1 - 0.55, t);
        pos.lerpVectors(p1.pos.clone().lerp(p2.pos, 0.45), p2.pos, u);
        look.lerpVectors(p1.look.clone().lerp(p2.look, 0.45), p2.look, u);
      } else if (t < ts.m1 + 1.45) {
        const u = smootherstep(ts.m1 - 0.55, ts.m1 + 1.45, t);
        pos.lerpVectors(p2.pos, m1Start.pos, u);
        // Gentle outward arc so camera sweeps cleanly around the gallery
        pos.z += Math.sin(u * Math.PI) * 1.1;
        look.lerpVectors(p2.look, m1Start.look, u);
      } else if (t < ts.m2 - 0.65) {
        const u = clamp((t - (ts.m1 + 1.45)) / Math.max(0.1, ts.m2 - 0.65 - (ts.m1 + 1.45)), 0, 1);
        pos.lerpVectors(m1Start.pos, m1End.pos, u);
        look.lerpVectors(m1Start.look, m1End.look, u);
      } else if (t < ts.m2 + 1.35) {
        const u = smootherstep(ts.m2 - 0.65, ts.m2 + 1.35, t);
        pos.lerpVectors(m1End.pos, m2Start.pos, u);
        pos.z += Math.sin(u * Math.PI) * 1.45;
        look.lerpVectors(m1End.look, m2Start.look, u);
      } else if (t < ts.m3 - 0.65) {
        const u = clamp((t - (ts.m2 + 1.35)) / Math.max(0.1, ts.m3 - 0.65 - (ts.m2 + 1.35)), 0, 1);
        pos.lerpVectors(m2Start.pos, m2End.pos, u);
        look.lerpVectors(m2Start.look, m2End.look, u);
      } else if (t < ts.m3 + 1.35) {
        const u = smootherstep(ts.m3 - 0.65, ts.m3 + 1.35, t);
        pos.lerpVectors(m2End.pos, m3Start.pos, u);
        pos.z += Math.sin(u * Math.PI) * 1.45;
        look.lerpVectors(m2End.look, m3Start.look, u);
      } else if (t < ts.m4 - 0.7) {
        const u = clamp((t - (ts.m3 + 1.35)) / Math.max(0.1, ts.m4 - 0.7 - (ts.m3 + 1.35)), 0, 1);
        pos.lerpVectors(m3Start.pos, m3End.pos, u);
        look.lerpVectors(m3Start.look, m3End.look, u);
      } else if (t < ts.m4 + 1.5) {
        const u = smootherstep(ts.m4 - 0.7, ts.m4 + 1.5, t);
        pos.lerpVectors(m3End.pos, m4Start.pos, u);
        pos.z += Math.sin(u * Math.PI) * 1.55;
        look.lerpVectors(m3End.look, m4Start.look, u);
      } else if (t < 46.85) {
        const u = smoothstep(ts.m4 + 1.5, 46.85, t);
        pos.lerpVectors(m4Start.pos, m4Mid.pos, u);
        look.lerpVectors(m4Start.look, m4Mid.look, u);
      } else {
        const u = smootherstep(46.85, ts.passEnd, t);
        pos.lerpVectors(m4Mid.pos, m4Pass.pos, u);
        look.lerpVectors(m4Mid.look, m4Pass.look, u);
      }

      // Very restrained deterministic handheld-cinema breathing micro-sway
      const breathe = 1 - smoothstep(47.2, 48.8, t);
      pos.x += Math.sin(t * 0.42) * 0.045 * breathe;
      pos.y += Math.cos(t * 0.36) * 0.03 * breathe;

      return { pos, look };
    }

    const tmpToCam = new THREE.Vector3();

    return function render(t) {
      const { pos, look } = evalCamera(t);
      camera.position.copy(pos);
      camera.lookAt(look);

      // Global warm-up & 4-mirror ignition progression
      const galleryWake = smoothstep(0.4, 10.6, t);
      const allLitWave = [
        smoothstep(ts.revealAll + 0.0, ts.revealAll + 1.3, t),
        smoothstep(ts.revealAll + 0.38, ts.revealAll + 1.68, t),
        smoothstep(ts.revealAll + 0.76, ts.revealAll + 2.06, t),
        smoothstep(ts.revealAll + 1.14, ts.revealAll + 2.44, t),
      ];

      // Individual active focus envelopes (smoothly highlight current mirror & soften neighbors)
      const focusEnv = [
        smoothstep(ts.m1 - 0.5, ts.m1 + 0.9, t) * (1 - smoothstep(ts.m2 - 0.6, ts.m2 + 0.7, t)),
        smoothstep(ts.m2 - 0.5, ts.m2 + 0.9, t) * (1 - smoothstep(ts.m3 - 0.6, ts.m3 + 0.7, t)),
        smoothstep(ts.m3 - 0.5, ts.m3 + 0.9, t) * (1 - smoothstep(ts.m4 - 0.6, ts.m4 + 0.7, t)),
        smoothstep(ts.m4 - 0.5, ts.m4 + 0.95, t),
      ];
      const inSoloPhase = smoothstep(ts.m1 - 0.5, ts.m1 + 0.9, t);

      mirrors.forEach((m, i) => {
        const lit = allLitWave[i];
        const act = focusEnv[i];
        const inactive = inSoloPhase * (1 - act);
        const basePresence = lerp(0.18 + galleryWake * 0.24, 0.78, lit);
        // Strongly recess & dim inactive mirrors during solo focus so text side stays velvety dark
        const dimOthers = lerp(1.0, 0.09, inactive);
        const vis = clamp(basePresence * dimOthers + act * 0.52, 0.07, 1.12);

        // Active mirror glides forward into spotlight (+1.25 along normal); inactive mirrors recess (-0.85)
        const depthShift = act * 1.25 - inactive * 0.85;
        m.pos.copy(m.basePos).addScaledVector(m.normal, depthShift);
        m.group.position.set(m.pos.x, MIRROR_Y + Math.sin(t * 0.55 + i * 1.45) * 0.032, m.pos.z);
        m.cone.position.set(m.pos.x + m.normal.x * 0.45, 2.25, m.pos.z + m.normal.z * 0.45);
        m.spotPt.position.set(m.pos.x + m.normal.x * 2.1, 3.35, m.pos.z + m.normal.z * 2.1);
        m.poolMesh.position.set(m.pos.x + m.normal.x * 0.85, FLOOR_Y + 0.012, m.pos.z + m.normal.z * 0.85);
        m.reflPlane.position.set(m.pos.x + m.normal.x * 1.48, FLOOR_Y + 0.01, m.pos.z + m.normal.z * 1.48);

        // Mirror photo brightness (subdued dark-gallery reflection when idle; Mirror 4 calms down for maxim contrast)
        let tint = lerp(0.16, 1.0, clamp(vis, 0, 1));
        if (i === 3) {
          // Tone down bright monitor hotspot & smoothly dim glass as "不造谣 · 不私刑" appears at 45.4s
          const calmDim = smoothstep(ts.m4Calm - 0.8, ts.m4Calm + 0.9, t);
          const passDim = smoothstep(47.2, 48.9, t);
          tint *= lerp(0.76, 0.24, calmDim) * lerp(1.0, 0.35, passDim);
        }
        m.photoMat.color.setRGB(tint * 0.96, tint * 0.98, tint * 1.02);

        // Real optical mirror parallax: shift UV subtly against camera viewing angle
        if (m.cropState.ready) {
          tmpToCam.subVectors(camera.position, m.pos).normalize();
          const sideDot = tmpToCam.dot(m.right);
          const maxShiftX = Math.max(0, (1 - m.cropState.rx) * 0.45);
          const pShiftX = clamp(-sideDot * 0.08, -maxShiftX, maxShiftX);
          m.photoTex.offset.x = clamp(m.cropState.ox + pShiftX, 0, 1 - m.cropState.rx);
        }

        // Specular optical glass glint gliding smoothly with viewing angle + time
        tmpToCam.subVectors(camera.position, m.pos).normalize();
        const glintAngle = tmpToCam.dot(m.right);
        m.sheenTex.offset.x = clamp(glintAngle * 0.28 + Math.sin(t * 0.28 + i) * 0.06, -0.35, 0.35);
        m.sheenMat.opacity = (0.1 + lit * 0.1 + act * 0.14) * lerp(1.0, 0.15, inactive);

        // Luminous hairline bezel trim
        m.trimMat.opacity = (0.12 + lit * 0.28) * lerp(1.0, 0.18, inactive) + act * 0.54;

        // Overhead volumetric spotlight shaft + local light + floor reflection pool
        m.coneMat.opacity = (0.02 + lit * 0.13) * lerp(1.0, 0.04, inactive) + act * 0.14;
        m.spotPt.intensity = (0.6 + lit * 2.4) * lerp(1.0, 0.08, inactive) + act * 2.2;
        m.poolMat.opacity = (0.04 + lit * 0.14) * lerp(1.0, 0.05, inactive) + act * 0.14;
        m.reflMat.opacity = (0.03 + lit * 0.1) * lerp(1.0, 0.06, inactive) + act * 0.06;

        // Per-mirror restrained diegetic symbolism
        if (i === 0 && m.fx.lockBarMat) {
          const lockAppear = smoothstep(ts.m1 + 0.6, ts.m1 + 1.5, t) * (1 - smoothstep(ts.m2 - 0.4, ts.m2 + 0.5, t));
          const lockClose = smootherstep(ts.m1Lock - 0.1, ts.m1Lock + 1.25, t);
          m.fx.lockBarMat.opacity = 0.88 * lockAppear;
          m.fx.lockLeft.position.x = lerp(-1.12, -0.62, lockClose);
          m.fx.lockRight.position.x = lerp(1.12, 0.62, lockClose);
          const claspPulse = smoothstep(ts.m1Lock + 0.85, ts.m1Lock + 1.35, t);
          m.fx.claspMat.opacity = 0.92 * lockAppear * claspPulse * (0.82 + 0.18 * Math.sin(t * 3.4));
          m.fx.claspRingL.scale.setScalar(lerp(1.3, 1.0, claspPulse));
          m.fx.claspRingR.scale.setScalar(lerp(1.3, 1.0, claspPulse));
        }

        if (i === 1 && m.fx.ecgMat) {
          const clinVis = smoothstep(ts.m2 + 0.3, ts.m2 + 1.1, t) * (1 - smoothstep(ts.m3 - 0.4, ts.m3 + 0.5, t));
          const drawFrac = smoothstep(ts.m2 + 0.4, ts.m2 + 3.2, t);
          m.fx.ecgGeo.setDrawRange(0, Math.floor(drawFrac * m.fx.N_ECG));
          m.fx.ecgMat.opacity = 0.62 * clinVis;
          // Crimson blockage flashes on "一纸无接触史" (25.84s) then parts open cleanly
          const gateIn = smoothstep(ts.m2Gate - 0.1, ts.m2Gate + 0.45, t);
          const gateOpen = smootherstep(ts.m2Gate + 1.35, ts.m2Gate + 2.85, t);
          m.fx.gateMat.opacity = 0.78 * clinVis * gateIn * (1 - gateOpen * 0.85);
          m.fx.gateL.position.x = lerp(-GLASS_W * 0.225, -GLASS_W * 0.54, gateOpen);
          m.fx.gateR.position.x = lerp(GLASS_W * 0.225, GLASS_W * 0.54, gateOpen);
        }

        if (i === 2 && m.fx.ticks) {
          const dormVis = smoothstep(ts.m3 + 0.3, ts.m3 + 1.1, t) * (1 - smoothstep(ts.m4 - 0.4, ts.m4 + 0.5, t));
          const lostP = smoothstep(ts.m3Lost - 0.2, ts.m4 - 0.5, t);
          m.fx.ticks.forEach((tk) => {
            const tOn = smoothstep(ts.m3Nine + tk.idx * 0.22, ts.m3Nine + tk.idx * 0.22 + 0.35, t);
            const tFade = 1 - smoothstep(ts.m3Lost + tk.idx * 0.14, ts.m3Lost + tk.idx * 0.14 + 1.1, t);
            tk.mat.opacity = 0.72 * dormVis * tOn * tFade;
          });
          // Evidence dust particles softly detaching and dissolving into void on "证据一旦流失"
          const evIn = smoothstep(ts.m3Nine + 0.4, ts.m3Nine + 1.6, t);
          m.fx.evMat.opacity = 0.58 * dormVis * evIn * (1 - smoothstep(ts.m4 - 1.1, ts.m4, t));
          const arr = m.fx.evGeo.attributes.position.array;
          for (let p = 0; p < m.fx.evBase.length; p++) {
            const [bx, by, bz, vx, vy, vz, ph] = m.fx.evBase[p];
            const drift = lostP * (0.4 + ph * 0.9);
            arr[p * 3] = bx + vx * drift + Math.sin(t * 0.8 + ph * 6) * 0.04;
            arr[p * 3 + 1] = by + vy * drift + Math.sin(t * 0.6 + ph * 9) * 0.03;
            arr[p * 3 + 2] = bz + vz * drift * 0.65;
          }
          m.fx.evGeo.attributes.position.needsUpdate = true;
        }

        if (i === 3 && m.fx.haloMat) {
          const calmIn = smoothstep(ts.m4Calm - 0.5, ts.m4Calm + 1.4, t);
          const passBloom = smootherstep(47.2, 48.95, t);
          m.fx.haloMat.opacity = calmIn * 0.26 + passBloom * 0.34;
          m.fx.haloPlane.scale.setScalar(0.85 + calmIn * 0.2 + passBloom * 0.55);
        }
      });

      // Continuous drifting gallery dust
      const dArr = dustGeo.attributes.position.array;
      for (let i = 0; i < DUST_COUNT; i++) {
        const [bx, by, bz, ph, spd] = dustBase[i];
        dArr[i * 3] = bx + Math.sin(t * 0.24 + ph) * 0.22;
        dArr[i * 3 + 1] = FLOOR_Y + 0.2 + ((by - FLOOR_Y + t * spd) % 7.6);
        dArr[i * 3 + 2] = bz + Math.cos(t * 0.2 + ph) * 0.16;
      }
      dustGeo.attributes.position.needsUpdate = true;

      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 10: 3D Forensic Behavioral Profile Silhouette & 4 Filter Rings (S21B)
  // =========================================================================
  function buildSuspectProfile(opts = {}) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05080d, 0.042);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);

    scene.add(new THREE.AmbientLight(0x283548, 1.4));
    const rimCyan = new THREE.DirectionalLight(0x5fa8f0, 1.9);
    rimCyan.position.set(-6, 5, 4);
    scene.add(rimCyan);
    const rimCrimson = new THREE.DirectionalLight(0xd45a3c, 1.5);
    rimCrimson.position.set(6, 3, -3);
    scene.add(rimCrimson);

    // Subtle forensic floor grid
    const floor = new THREE.GridHelper(44, 44, 0x243347, 0x0e141d);
    floor.position.set(0, -2.35, -1.5);
    scene.add(floor);

    // Anonymous human head-and-shoulders silhouette group (positioned cleanly in open left-upper stage above tracker pills)
    const bustGroup = new THREE.Group();
    bustGroup.position.set(-2.95, 0.38, -0.5);
    bustGroup.scale.set(0.84, 0.84, 0.84);
    scene.add(bustGroup);

    const darkCoreMat = new THREE.MeshStandardMaterial({
      color: 0x090e16,
      roughness: 0.45,
      metalness: 0.52,
      transparent: true,
      opacity: 0.88,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x529ae3,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });

    // 1. Cranium + jaw (sculpted ovoid head profile, anatomically narrower jaw than cranium)
    const headPts = [
      new THREE.Vector2(0.01, -0.58),
      new THREE.Vector2(0.32, -0.54),
      new THREE.Vector2(0.49, -0.36),
      new THREE.Vector2(0.56, -0.08),
      new THREE.Vector2(0.59, 0.24),
      new THREE.Vector2(0.57, 0.52),
      new THREE.Vector2(0.45, 0.74),
      new THREE.Vector2(0.24, 0.86),
      new THREE.Vector2(0.01, 0.9),
    ];
    const headGeo = new THREE.LatheGeometry(headPts, 32);
    headGeo.scale(0.92, 1.0, 1.06);
    const headCore = new THREE.Mesh(headGeo, darkCoreMat);
    headCore.position.y = 0.88;
    bustGroup.add(headCore);
    const headWire = new THREE.Mesh(headGeo, wireMat);
    headWire.position.y = 0.88;
    headWire.scale.set(1.01, 1.006, 1.01);
    bustGroup.add(headWire);

    // 2. Neck column
    const neckGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.56, 24, 4);
    neckGeo.scale(1.0, 1.0, 0.92);
    const neckCore = new THREE.Mesh(neckGeo, darkCoreMat);
    neckCore.position.y = 0.12;
    bustGroup.add(neckCore);
    const neckWire = new THREE.Mesh(neckGeo, wireMat);
    neckWire.position.y = 0.12;
    neckWire.scale.set(1.015, 1.0, 1.015);
    bustGroup.add(neckWire);

    // 3. Broad anatomical shoulders & upper chest (wide X, flat Z — clearly human torso, not a circular pawn)
    const torsoPts = [
      new THREE.Vector2(0.01, -1.28),
      new THREE.Vector2(1.26, -1.28),
      new THREE.Vector2(1.38, -0.92),
      new THREE.Vector2(1.42, -0.52),
      new THREE.Vector2(1.24, -0.22),
      new THREE.Vector2(0.76, -0.04),
      new THREE.Vector2(0.32, 0.06),
      new THREE.Vector2(0.01, 0.08),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 36);
    torsoGeo.scale(1.18, 1.0, 0.44);
    const torsoCore = new THREE.Mesh(torsoGeo, darkCoreMat);
    torsoCore.position.y = -0.14;
    bustGroup.add(torsoCore);
    const torsoWire = new THREE.Mesh(torsoGeo, wireMat);
    torsoWire.position.y = -0.14;
    torsoWire.scale.set(1.008, 1.004, 1.015);
    bustGroup.add(torsoWire);

    // Horizontal topographic contour scan rings matching anatomical head/neck/shoulders proportions
    const sliceRings = [];
    for (let i = 0; i < 18; i++) {
      const y = -1.32 + i * 0.18;
      let rx = 0.54;
      let rz = 0.54;
      if (y < -0.22) {
        const u = clamp((y + 1.32) / 1.1, 0, 1);
        rx = (1.42 - Math.pow(u, 2.2) * 0.34) * 1.18;
        rz = rx * 0.38;
      } else if (y < 0.36) {
        rx = 0.28 + Math.max(0, -y) * 0.65;
        rz = rx * 0.88;
      } else {
        const dy = (y - 1.08) / 0.72;
        rx = Math.max(0.14, 0.57 * Math.sqrt(Math.max(0.06, 1 - dy * dy * 0.85)));
        rz = rx * 1.08;
      }

      const ringGeo = new THREE.RingGeometry(0.985, 1.018, 56);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x6cb4f5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(rx, rz, 1.0);
      ring.position.y = y;
      bustGroup.add(ring);
      sliceRings.push({ ring, mat: ringMat, y });
    }

    // Razor-thin sweeping holographic laser scan ring (not a thick opaque disc)
    const scanDiscMat = new THREE.MeshBasicMaterial({
      color: 0xf0785a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanDisc = new THREE.Mesh(new THREE.RingGeometry(1.72, 1.77, 72), scanDiscMat);
    scanDisc.rotation.x = Math.PI / 2;
    bustGroup.add(scanDisc);

    // 4 Concentric Forensic Sieve Rings (lock in sequentially across the 4 profiling phases)
    const sieveSpecs = [
      { radius: 2.18, y: 1.08, tiltX: 0.22, tiltZ: 0.14, color: 0x3a84cc, startAt: opts.s1 || 14 },
      { radius: 2.02, y: 0.44, tiltX: -0.18, tiltZ: -0.16, color: 0xe2872c, startAt: opts.s2 || 38 },
      { radius: 1.88, y: -0.22, tiltX: 0.16, tiltZ: -0.2, color: 0xc84b31, startAt: opts.s3 || 62 },
      { radius: 1.74, y: -0.84, tiltX: -0.2, tiltZ: 0.15, color: 0x42e888, startAt: opts.s4 || 96 },
    ];
    const sieves = sieveSpecs.map((spec) => {
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(spec.radius - 0.026, spec.radius, 72), mat);
      mesh.rotation.x = Math.PI / 2 + spec.tiltX;
      mesh.rotation.z = spec.tiltZ;
      mesh.position.y = spec.y;
      bustGroup.add(mesh);
      return { mesh, mat, spec };
    });

    // Subtle floating forensic data motes
    const rng = mulberry32(19950507);
    const moteCount = 190;
    const motePos = new Float32Array(moteCount * 3);
    const moteBase = [];
    for (let i = 0; i < moteCount; i++) {
      const x = -8 + rng() * 16;
      const y = -2.4 + rng() * 6.5;
      const z = -6 + rng() * 8;
      motePos[i * 3] = x;
      motePos[i * 3 + 1] = y;
      motePos[i * 3 + 2] = z;
      moteBase.push([x, y, z, rng() * 6.28]);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        size: 0.12,
        map: makeGlowSpriteTex("#7ab8f5"),
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(motes);

    return function render(t, dur) {
      const p = clamp(t / Math.max(1, dur), 0, 1);
      const revealStart = opts.revealStart || opts.climaxAt || dur * 0.75;
      const convergeAt = opts.convergeAt || revealStart + 39.0;
      const guardrailAt = opts.guardrailAt || convergeAt + 10.0;

      // Phase blends for the Jobs-style 4-in-1 convergence reveal:
      // 1) Fade bust back during the 2D 4-icon presentation & orbital carousel (revealStart .. convergeAt)
      // 2) Surge bust into dead-center prominence on the convergence slam (convergeAt)
      // 3) Softly dim behind closing legal guardrail (guardrailAt .. end)
      const enterReveal = easeInOut(clamp((t - (revealStart - 0.3)) / 1.1, 0, 1));
      const preConverge = easeInOut(clamp((t - (convergeAt - 5.5)) / 4.2, 0, 1));
      const slam = easeInOut(clamp((t - (convergeAt - 0.15)) / 0.55, 0, 1));
      const postSlamPulse = Math.exp(-Math.pow((t - (convergeAt + 0.15)) / 0.65, 2));
      const enterGuard = easeInOut(clamp((t - (guardrailAt - 0.4)) / 0.9, 0, 1));

      // Bust visibility: full during sieves -> ghostly 14% during 4-icon orbit -> full dramatic center on slam -> dimmed for guardrail
      const bustVis = 1.0 - 0.86 * enterReveal * (1 - slam) - 0.52 * enterGuard;
      darkCoreMat.opacity = 0.88 * bustVis;
      wireMat.opacity = (0.22 + 0.18 * slam + 0.28 * postSlamPulse) * bustVis;
      wireMat.color.setHex(postSlamPulse > 0.35 ? 0xf0785a : slam > 0.5 ? 0x7ac2ff : 0x529ae3);

      // Glide bust from left (-2.95, 0.38) to dead center (0, 0.08) as the orbit collapses inward
      const centerMix = Math.max(preConverge, slam);
      bustGroup.position.x = -2.95 * (1 - centerMix);
      bustGroup.position.y = 0.38 - 0.32 * centerMix;
      const sc = 0.84 + 0.14 * slam + 0.06 * postSlamPulse - 0.06 * enterGuard;
      bustGroup.scale.set(sc, sc, sc);
      bustGroup.rotation.y = Math.sin(t * 0.24) * 0.34 + (p - 0.5) * 0.42;

      // Sweeping vertical laser scan ring
      const scanY = -1.35 + ((Math.sin(t * 0.72) * 0.5 + 0.5) * 3.12);
      scanDisc.position.y = scanY;
      scanDiscMat.opacity = (0.72 + 0.28 * postSlamPulse) * bustVis;
      for (const sr of sliceRings) {
        const d = Math.abs(sr.y - scanY);
        const glow = Math.exp(-(d * d) / 0.1);
        sr.mat.opacity = (0.14 + 0.66 * glow + 0.22 * postSlamPulse) * bustVis;
        sr.mat.color.setHex(glow > 0.45 || postSlamPulse > 0.4 ? 0xf0785a : 0x5ca6eb);
      }

      // Activate each forensic sieve ring when its profiling dimension enters;
      // tighten dramatically around the single bust on convergence slam!
      sieves.forEach((sv, i) => {
        const active = clamp((t - sv.spec.startAt) / 1.4, 0, 1);
        const ringFade = 1.0 - 0.78 * enterReveal * (1 - slam) - 0.55 * enterGuard;
        sv.mat.opacity = (0.11 + 0.56 * active + 0.28 * postSlamPulse) * ringFade;
        const tighten = 1.07 - 0.11 * active - 0.12 * slam + 0.18 * enterReveal * (1 - slam);
        sv.mesh.scale.set(tighten, tighten, 1);
        const spinMult = 1 + 2.8 * enterReveal * (1 - slam) + 1.2 * postSlamPulse;
        sv.mesh.rotation.z = sv.spec.tiltZ + t * (i % 2 === 0 ? 0.18 : -0.15) * spinMult;
      });

      // Gentle camera dolly & subtle push-in on convergence slam
      const camX = -0.25 * Math.cos(p * Math.PI * 1.2) * (1 - centerMix * 0.8);
      const camY = 0.56 + Math.sin(p * Math.PI) * 0.2 - 0.14 * slam;
      const camZ = 8.9 - easeInOut(clamp(p * 1.15, 0, 1)) * 0.85 + 0.55 * enterReveal * (1 - slam) - 0.65 * slam + 0.5 * enterGuard;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(bustGroup.position.x * 0.22, 0.08, -0.5);

      // Drift particles
      const arr = motes.geometry.attributes.position.array;
      for (let i = 0; i < moteCount; i++) {
        const [bx, by, bz, ph] = moteBase[i];
        arr[i * 3] = bx + Math.sin(t * 0.18 + ph) * 0.22;
        arr[i * 3 + 1] = -2.4 + ((by + 2.4 + t * 0.11) % 6.5);
        arr[i * 3 + 2] = bz + Math.cos(t * 0.14 + ph) * 0.18;
      }
      motes.geometry.attributes.position.needsUpdate = true;

      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 11: 3D Institutional Loophole 5-Act Camera Journey (S14)
  // Act 1: Sealed "No Contact" Glass Barrier -> Crimson Crack
  // Act 2: Cross-City Forensic Trace Radar (100+ Beijing Units -> Shijiazhuang Invoice -> Tsinghua Lab)
  // Act 3: Unsecured Chemistry Lab Reagent Cabinet (Broken Double Lock + TlNO3 Bottle + Blank Ledger)
  // Act 4: Twin-University Resonance Pillars (1995 Tsinghua vs 1997.05 PKU over Shared Fault-Line)
  // Act 5: Monumental 3D Red-Header Document (JiaoBeiTing [1997] No.13) + Physical Stamp Slam at 69.62s
  // =========================================================================
  function buildLabLoophole(opts = {}) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06090f, 0.021);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 140);

    function smoothstep(e0, e1, x) {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * (3 - 2 * u);
    }
    function lerp(a, b, u) {
      return a + (b - a) * u;
    }

    const fontRefreshHooks = [];
    function registerCanvasDraw(fn) {
      fn();
      fontRefreshHooks.push(fn);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        fontRefreshHooks.forEach((fn) => fn());
      });
    }

    // Helper: HiDPI 3D Billboard Tag (can be faded cleanly by act)
    function make3DTag(title, sub, accentHex, scaleMult = 1.0) {
      const dpr = 2;
      const c = document.createElement("canvas");
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 30;
      const scaleFactor = 0.0038 * scaleMult;

      registerCanvasDraw(() => {
        const probe = document.createElement("canvas").getContext("2d");
        probe.font = "bold 36px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w1 = probe.measureText(title).width;
        probe.font = "600 24px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w2 = sub ? probe.measureText(sub).width : 0;
        const cw = Math.max(210, Math.ceil(Math.max(w1, w2) + 52));
        const ch = sub ? 116 : 76;
        c.width = cw * dpr;
        c.height = ch * dpr;
        const ctx = c.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = "rgba(8, 13, 21, 0.94)";
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = accentHex;
        ctx.fillRect(0, 0, 7, ch);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(1.5, 1.5, cw - 3, ch - 3);

        ctx.fillStyle = "#f5f0e6";
        ctx.font = "bold 36px ArchiveSans, 'Microsoft YaHei', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText(title, 24, sub ? 40 : ch / 2 + 1);

        if (sub) {
          ctx.fillStyle =
            accentHex === "#ff6347" || accentHex === "#e05a42"
              ? "#ffb9ab"
              : accentHex === "#f0a44d"
              ? "#ffe0a8"
              : accentHex === "#42e888"
              ? "#b5f7cf"
              : "#b9dcff";
          ctx.font = "600 24px ArchiveSans, 'Microsoft YaHei', sans-serif";
          ctx.fillText(sub, 24, 84);
        }

        sp.scale.set(cw * scaleFactor, ch * scaleFactor, 1);
        tex.needsUpdate = true;
      });
      return { sprite: sp, mat };
    }

    // -----------------------------------------------------------------------
    // 0. Global Cinematic Lighting & Architectural Archive Floor
    // -----------------------------------------------------------------------
    scene.add(new THREE.AmbientLight(0x36465c, 1.6));
    const keyDir = new THREE.DirectionalLight(0xfff1dc, 1.9);
    keyDir.position.set(6, 12, 8);
    scene.add(keyDir);
    const rimDir = new THREE.DirectionalLight(0x4b94de, 1.25);
    rimDir.position.set(-8, 6, -12);
    scene.add(rimDir);

    const followLight = new THREE.PointLight(0xe05b3c, 20, 22);
    followLight.position.set(0, 3.2, 5);
    scene.add(followLight);

    const accentSpot = new THREE.PointLight(0x52a2ee, 18, 24);
    accentSpot.position.set(-3, 4, -8);
    scene.add(accentSpot);

    const FLOOR_Y = -2.15;
    const floorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 78),
      new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.85, metalness: 0.18 })
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.set(0, FLOOR_Y - 0.02, -18);
    scene.add(floorPlane);

    const gridFloor = new THREE.GridHelper(68, 68, 0x26384e, 0x111a26);
    gridFloor.position.set(0, FLOOR_Y, -18);
    scene.add(gridFloor);

    // Continuous Jagged Angular Crimson Institutional Fault-Line embedded on floor from Act 1 -> Act 4
    const faultPts = [];
    const faultRng = mulberry32(19950315);
    for (let i = 0; i <= 56; i++) {
      const fz = 2.6 - (i / 56) * 33.5;
      const jitter = i === 0 || i === 56 ? 0 : (faultRng() - 0.5) * 0.28;
      faultPts.push(new THREE.Vector3(jitter, FLOOR_Y + 0.025, fz));
    }
    const faultLineGeo = new THREE.BufferGeometry().setFromPoints(faultPts);
    const faultMat = new THREE.LineBasicMaterial({
      color: 0xff5a3c,
      transparent: true,
      opacity: 0.0,
    });
    const faultLineMesh = new THREE.Line(faultLineGeo, faultMat);
    scene.add(faultLineMesh);
    // Subtle glowing crimson floor fissure ribbon underneath the jagged line
    const faultGlowPts = [];
    for (let i = 0; i < faultPts.length - 1; i++) {
      faultGlowPts.push(faultPts[i], faultPts[i + 1]);
    }
    const faultRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xc83a24,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const faultRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 33.5), faultRibbonMat);
    faultRibbon.rotation.x = -Math.PI / 2;
    faultRibbon.position.set(0, FLOOR_Y + 0.015, -14.15);
    scene.add(faultRibbon);

    // Subtle rising archival dust motes across the corridor
    const dustRng = mulberry32(199713);
    const dustCount = 240;
    const dustPos = new Float32Array(dustCount * 3);
    const dustBase = [];
    for (let i = 0; i < dustCount; i++) {
      const x = (dustRng() - 0.5) * 16;
      const y = FLOOR_Y + dustRng() * 6.8;
      const z = 7 - dustRng() * 48;
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = z;
      dustBase.push([x, y, z, dustRng() * 6.28]);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustPts = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        size: 0.12,
        map: makeGlowSpriteTex("#9ecbff"),
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(dustPts);

    // =======================================================================
    // ACT 1 (0.0s - 13.5s): Sealed Institutional Glass Barrier ("No Contact")
    // =======================================================================
    const act1Group = new THREE.Group();
    act1Group.position.set(0, 0.35, 2.0);
    scene.add(act1Group);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x162638,
      emissive: 0x0a1726,
      roughness: 0.24,
      metalness: 0.52,
      transparent: true,
      opacity: 0.88,
    });
    const glassEdgeMat = new THREE.LineBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.72 });

    function makeBarrierHalf(side) {
      const hg = new THREE.Group();
      const slabGeo = new THREE.BoxGeometry(2.95, 3.25, 0.16);
      const slab = new THREE.Mesh(slabGeo, glassMat);
      slab.position.x = side * 1.48;
      hg.add(slab);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(slabGeo), glassEdgeMat);
      wire.position.copy(slab.position);
      hg.add(wire);

      // Subtle architectural steel mullions
      const barMat = new THREE.MeshStandardMaterial({ color: 0x3b4d63, metalness: 0.7, roughness: 0.35 });
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.08, 0.22), barMat);
      topBar.position.set(side * 1.48, 1.64, 0);
      hg.add(topBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.08, 0.22), barMat);
      botBar.position.set(side * 1.48, -1.64, 0);
      hg.add(botBar);
      return hg;
    }
    const leftBarrier = makeBarrierHalf(-1);
    const rightBarrier = makeBarrierHalf(1);
    act1Group.add(leftBarrier, rightBarrier);

    // Official Certification Plaque split cleanly onto left/right halves so it fractures apart!
    const certCanvas = document.createElement("canvas");
    certCanvas.width = 1280;
    certCanvas.height = 640;
    const certTex = new THREE.CanvasTexture(certCanvas);
    certTex.anisotropy = 8;
    certTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = certCanvas.getContext("2d");
      ctx.clearRect(0, 0, 1280, 640);
      ctx.fillStyle = "rgba(11, 20, 32, 0.92)";
      ctx.fillRect(24, 24, 1232, 592);
      ctx.strokeStyle = "#5ca6eb";
      ctx.lineWidth = 5;
      ctx.strokeRect(28, 28, 1224, 584);
      ctx.strokeStyle = "rgba(92, 166, 235, 0.32)";
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 46, 1188, 548);

      // Header tag
      ctx.fillStyle = "rgba(58, 132, 204, 0.22)";
      ctx.fillRect(420, 86, 440, 56);
      ctx.strokeStyle = "#5ca6eb";
      ctx.lineWidth = 2;
      ctx.strokeRect(420, 86, 440, 56);
      ctx.fillStyle = "#9fd0ff";
      ctx.font = "bold 30px ArchiveMono, Consolas, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("1995.03 · 校方书面证明", 640, 114);

      // Main bold claim
      ctx.fillStyle = "#f4efe6";
      ctx.font = "bold 76px ArchiveSerif, SimSun, serif";
      ctx.fillText("本科生无铊盐接触史", 640, 290);

      // Divider
      ctx.strokeStyle = "rgba(242, 237, 227, 0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(220, 385);
      ctx.lineTo(1060, 385);
      ctx.stroke();

      // Consequence tag
      ctx.fillStyle = "#b5c6da";
      ctx.font = "600 34px ArchiveSans, 'Microsoft YaHei', sans-serif";
      ctx.fillText("协和会诊据此排除铊中毒", 640, 468);

      // Blue stamp box on right corner
      ctx.save();
      ctx.translate(1030, 490);
      ctx.rotate(-0.14);
      ctx.strokeStyle = "rgba(92, 166, 235, 0.78)";
      ctx.lineWidth = 4;
      ctx.strokeRect(-125, -42, 250, 84);
      ctx.fillStyle = "#7ec0ff";
      ctx.font = "bold 32px ArchiveSans, 'Microsoft YaHei', sans-serif";
      ctx.fillText("已排除接触", 0, 2);
      ctx.restore();
      certTex.needsUpdate = true;
    });

    function makeHalfPlaque(isLeft) {
      const geo = new THREE.PlaneGeometry(2.5, 2.5);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i);
        uv.setX(i, isLeft ? u * 0.5 : 0.5 + u * 0.5);
      }
      const mat = new THREE.MeshBasicMaterial({ map: certTex, transparent: true, opacity: 0.96 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(isLeft ? -1.25 : 1.25, 0.0, 0.11);
      return { mesh, mat };
    }
    const plaqueL = makeHalfPlaque(true);
    const plaqueR = makeHalfPlaque(false);
    leftBarrier.add(plaqueL.mesh);
    rightBarrier.add(plaqueR.mesh);

    // Razor-sharp Angular Glass Fracture Vein + Micro-Branches down the barrier center seam
    function buildJaggedRibbon(points, halfWidth) {
      const verts = [];
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * halfWidth;
        const ny = (dx / len) * halfWidth;
        verts.push(
          a.x - nx, a.y - ny, a.z,
          a.x + nx, a.y + ny, a.z,
          b.x + nx, b.y + ny, b.z,
          a.x - nx, a.y - ny, a.z,
          b.x + nx, b.y + ny, b.z,
          b.x - nx, b.y - ny, b.z
        );
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      return g;
    }
    const crackPts = [
      new THREE.Vector3(0.01, 1.62, 0.14),
      new THREE.Vector3(-0.08, 1.24, 0.14),
      new THREE.Vector3(0.06, 0.88, 0.14),
      new THREE.Vector3(-0.09, 0.46, 0.14),
      new THREE.Vector3(0.07, 0.12, 0.14),
      new THREE.Vector3(-0.08, -0.32, 0.14),
      new THREE.Vector3(0.06, -0.78, 0.14),
      new THREE.Vector3(-0.06, -1.22, 0.14),
      new THREE.Vector3(0.02, -1.62, 0.14),
    ];
    const crackGeo = buildJaggedRibbon(crackPts, 0.018);
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xff6242, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const crackMesh = new THREE.Mesh(crackGeo, crackMat);
    act1Group.add(crackMesh);

    // Fine crystalline branch cracks fanning subtly off the main seam
    const branchPts = [
      new THREE.Vector3(-0.08, 1.24, 0.14), new THREE.Vector3(-0.42, 1.04, 0.14),
      new THREE.Vector3(0.06, 0.88, 0.14), new THREE.Vector3(0.46, 0.72, 0.14),
      new THREE.Vector3(-0.09, 0.46, 0.14), new THREE.Vector3(-0.36, 0.32, 0.14),
      new THREE.Vector3(0.07, 0.12, 0.14), new THREE.Vector3(0.38, -0.04, 0.14),
      new THREE.Vector3(-0.08, -0.32, 0.14), new THREE.Vector3(-0.48, -0.54, 0.14),
      new THREE.Vector3(0.06, -0.78, 0.14), new THREE.Vector3(0.42, -0.96, 0.14),
    ];
    const branchMat = new THREE.LineBasicMaterial({ color: 0xff8a6b, transparent: true, opacity: 0 });
    act1Group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(branchPts), branchMat));

    const crackGlowMat = new THREE.SpriteMaterial({
      map: makeGlowSpriteTex("#ff5233"),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crackGlow = new THREE.Sprite(crackGlowMat);
    crackGlow.scale.set(2.2, 3.6, 1);
    crackGlow.position.set(0, 0, 0.17);
    act1Group.add(crackGlow);

    // =======================================================================
    // ACT 2 (13.3s - 35.0s): Forensic Trace Radar (Beijing 100+ -> Shijiazhuang -> Tsinghua)
    // =======================================================================
    const act2Group = new THREE.Group();
    act2Group.position.set(0, FLOOR_Y + 0.18, -8.2);
    scene.add(act2Group);

    // Concentric radar rings
    const radarRingMats = [];
    [1.1, 2.25, 3.45, 4.65].forEach((rad, i) => {
      const rm = new THREE.MeshBasicMaterial({
        color: i === 3 ? 0x3a648c : 0x2f5a82,
        transparent: true,
        opacity: 0.42 - i * 0.05,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.025, rad, 72), rm);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      act2Group.add(ring);
      radarRingMats.push(rm);
    });

    // Crosshairs on radar table
    const crossPts = [
      new THREE.Vector3(-4.9, 0.02, 0), new THREE.Vector3(4.9, 0.02, 0),
      new THREE.Vector3(0, 0.02, -4.9), new THREE.Vector3(0, 0.02, 4.9),
    ];
    act2Group.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(crossPts),
        new THREE.LineBasicMaterial({ color: 0x264461, transparent: true, opacity: 0.45 })
      )
    );

    // Rotating radar sweep wedge
    const sweepGeo = new THREE.CircleGeometry(4.65, 40, 0, Math.PI * 0.24);
    const sweepMat = new THREE.MeshBasicMaterial({
      color: 0x4ca6ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
    sweepMesh.rotation.x = -Math.PI / 2;
    sweepMesh.position.y = 0.03;
    act2Group.add(sweepMesh);

    // 112 Beijing chemical unit nodes (scanned & ruled out one by one)
    const unitRng = mulberry32(19950507);
    const bjNodes = [];
    const unitCylGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8);
    for (let i = 0; i < 112; i++) {
      const ang = unitRng() * Math.PI * 2;
      const dist = 0.45 + Math.sqrt(unitRng()) * 2.95;
      const ux = Math.cos(ang) * dist;
      const uz = Math.sin(ang) * dist;
      // Avoid crowding directly on top of Tsinghua target (1.55, -0.4)
      if (Math.hypot(ux - 1.55, uz + 0.4) < 0.55) continue;
      const mat = new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.72 });
      const m = new THREE.Mesh(unitCylGeo, mat);
      m.position.set(ux, 0.12, uz);
      act2Group.add(m);
      bjNodes.push({ mesh: m, mat, order: unitRng() });
    }

    // Southwest Shijiazhuang Chemical Store Invoice Beacon (framed cleanly inside viewport!)
    const sjzPos = new THREE.Vector3(-2.78, 0.0, 1.48);
    const sjzGroup = new THREE.Group();
    sjzGroup.position.copy(sjzPos);
    act2Group.add(sjzGroup);

    const sjzPillarMat = new THREE.MeshStandardMaterial({
      color: 0xf0a44d,
      emissive: 0x9c5510,
      roughness: 0.3,
      metalness: 0.4,
      transparent: true,
      opacity: 0,
    });
    const sjzPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 16), sjzPillarMat);
    sjzPillar.position.y = 0.45;
    sjzGroup.add(sjzPillar);

    // Floating 3D Invoice Card above Shijiazhuang beacon
    const invCanvas = document.createElement("canvas");
    invCanvas.width = 512;
    invCanvas.height = 320;
    const invTex = new THREE.CanvasTexture(invCanvas);
    invTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = invCanvas.getContext("2d");
      ctx.fillStyle = "#efe5d2";
      ctx.fillRect(0, 0, 512, 320);
      ctx.strokeStyle = "#c84b31";
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 492, 300);
      ctx.fillStyle = "#b7281a";
      ctx.font = "bold 36px ArchiveSerif, SimSun, serif";
      ctx.textAlign = "center";
      ctx.fillText("石家庄化工商店 · 发票", 256, 74);
      ctx.strokeStyle = "#c84b31";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(42, 104);
      ctx.lineTo(470, 104);
      ctx.stroke();
      ctx.fillStyle = "#1b2028";
      ctx.font = "bold 32px ArchiveFang, SimSun, serif";
      ctx.textAlign = "left";
      ctx.fillText("品名：硝酸铊（TlNO₃）", 48, 168);
      ctx.fillText("购货单位：清华大学化学系", 48, 224);
      ctx.fillStyle = "#7a5332";
      ctx.font = "24px ArchiveMono, Consolas, monospace";
      ctx.fillText("INVOICE TRACE · 1995", 48, 276);
      invTex.needsUpdate = true;
    });
    const invCardMat = new THREE.MeshBasicMaterial({
      map: invTex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const invCard = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.18), invCardMat);
    invCard.position.set(0, 1.56, 0);
    invCard.rotation.y = 0.26;
    invCard.rotation.x = -0.14;
    sjzGroup.add(invCard);

    const sjzRingMat = new THREE.MeshBasicMaterial({
      color: 0xf0a44d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const sjzRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 36), sjzRingMat);
    sjzRing.rotation.x = -Math.PI / 2;
    sjzRing.position.y = 0.05;
    sjzGroup.add(sjzRing);

    // Tsinghua Chemistry Dept Target Node
    const thuPos = new THREE.Vector3(1.55, 0.0, -0.4);
    const thuGroup = new THREE.Group();
    thuGroup.position.copy(thuPos);
    act2Group.add(thuGroup);

    const thuCoreMat = new THREE.MeshStandardMaterial({
      color: 0xe65238,
      emissive: 0xa82210,
      roughness: 0.25,
      metalness: 0.45,
      transparent: true,
      opacity: 0,
    });
    const thuCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.45, 24), thuCoreMat);
    thuCore.position.y = 0.725;
    thuGroup.add(thuCore);

    const thuHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff6347,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const thuHalo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 48), thuHaloMat);
    thuHalo.rotation.x = -Math.PI / 2;
    thuHalo.position.y = 0.06;
    thuGroup.add(thuHalo);

    const thuOrbRingMat = new THREE.MeshBasicMaterial({
      color: 0xff8a6e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const thuOrbRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.024, 10, 48), thuOrbRingMat);
    thuOrbRing.position.y = 1.15;
    thuGroup.add(thuOrbRing);

    // Boomerang Parabolic 3D Trace Arc (Shijiazhuang -> Tsinghua)
    const traceCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(sjzPos.x, 0.92, sjzPos.z),
      new THREE.Vector3(-0.65, 3.15, 0.48),
      new THREE.Vector3(thuPos.x, 1.25, thuPos.z)
    );
    const traceGeo = new THREE.TubeGeometry(traceCurve, 80, 0.052, 8, false);
    const traceMat = new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.95 });
    const traceArcMesh = new THREE.Mesh(traceGeo, traceMat);
    traceGeo.setDrawRange(0, 0);
    act2Group.add(traceArcMesh);

    const traceHeadMat = new THREE.SpriteMaterial({
      map: makeGlowSpriteTex("#ff7a45"),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const traceHead = new THREE.Sprite(traceHeadMat);
    traceHead.scale.set(0.95, 0.95, 1);
    act2Group.add(traceHead);

    // Act 2 3D Floating Tags
    const tagBJ = make3DTag("全北京 100+ 单位", "立案后地毯式排查", "#5ca6eb", 0.95);
    tagBJ.sprite.position.set(-1.35, 1.35, -2.5);
    act2Group.add(tagBJ.sprite);

    const tagTHU = make3DTag("清华化学系 · 室温磷光课题组", "李隆弟、童爱军组 · 使用硝酸铊 TlNO₃", "#ff6347", 1.05);
    tagTHU.sprite.position.set(2.15, 2.45, -0.5);
    act2Group.add(tagTHU.sprite);

    // =======================================================================
    // ACT 3 (35.0s - 57.2s): Unsecured Chemistry Lab Toxic Reagent Cabinet
    // =======================================================================
    const act3Group = new THREE.Group();
    act3Group.position.set(-1.68, FLOOR_Y + 0.18, -18.5);
    scene.add(act3Group);

    const cabFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e2836, roughness: 0.42, metalness: 0.65 });
    const cabEdgeMat = new THREE.LineBasicMaterial({ color: 0x4f8cc9, transparent: true, opacity: 0.62 });
    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.25, 0.1), cabFrameMat);
    cabBack.position.set(0, 1.625, -0.55);
    act3Group.add(cabBack);
    const cabTop = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.1, 1.18), cabFrameMat);
    cabTop.position.set(0, 3.25, 0);
    act3Group.add(cabTop);
    const cabBot = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.12, 1.18), cabFrameMat);
    cabBot.position.set(0, 0.06, 0);
    act3Group.add(cabBot);
    for (const sx of [-1.12, 1.12]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.25, 1.14), cabFrameMat);
      sidePanel.position.set(sx, 1.625, 0);
      act3Group.add(sidePanel);
    }
    const cabWire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.36, 3.3, 1.2)), cabEdgeMat);
    cabWire.position.set(0, 1.65, 0);
    act3Group.add(cabWire);

    // 2 interior shelves
    for (const sy of [1.15, 2.22]) {
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(2.12, 0.06, 1.0),
        new THREE.MeshStandardMaterial({ color: 0x2b394d, roughness: 0.5, metalness: 0.5 })
      );
      shelf.position.set(0, sy, -0.02);
      act3Group.add(shelf);
    }

    // Translucent Glass Double Doors (Left fixed/closed, Right hinged to swing ajar!)
    const doorGlassMat = new THREE.MeshStandardMaterial({
      color: 0x4d7ca8,
      roughness: 0.15,
      metalness: 0.25,
      transparent: true,
      opacity: 0.26,
    });
    const leftDoor = new THREE.Group();
    leftDoor.position.set(-1.08, 1.65, 0.57);
    const ldPane = new THREE.Mesh(new THREE.BoxGeometry(1.04, 3.05, 0.04), doorGlassMat);
    ldPane.position.x = 0.52;
    leftDoor.add(ldPane);
    const ldEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 3.07, 0.05)), cabEdgeMat);
    ldEdge.position.x = 0.52;
    leftDoor.add(ldEdge);
    act3Group.add(leftDoor);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(1.08, 1.65, 0.57);
    const rdPane = new THREE.Mesh(new THREE.BoxGeometry(1.04, 3.05, 0.04), doorGlassMat);
    rdPane.position.x = -0.52;
    rightDoorPivot.add(rdPane);
    const rdEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 3.07, 0.05)),
      new THREE.LineBasicMaterial({ color: 0xe66245, transparent: true, opacity: 0.8 })
    );
    rdEdge.position.x = -0.52;
    rightDoorPivot.add(rdEdge);
    act3Group.add(rightDoorPivot);

    // Broken / Unlatched Double-Lock Padlock mounted on right door edge
    const lockGroup = new THREE.Group();
    lockGroup.position.set(-0.98, 0.0, 0.1);
    rightDoorPivot.add(lockGroup);
    const lockBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.26, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xd99b43, emissive: 0x5c2e08, metalness: 0.72, roughness: 0.3 })
    );
    lockGroup.add(lockBody);
    const lockShackle = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.022, 10, 24, Math.PI * 1.15),
      new THREE.MeshStandardMaterial({ color: 0xd0dae6, metalness: 0.85, roughness: 0.2 })
    );
    lockShackle.position.set(0.04, 0.16, 0);
    lockGroup.add(lockShackle);

    const lockAlertRingMat = new THREE.MeshBasicMaterial({
      color: 0xff5438,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const lockAlertRing = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.32, 32), lockAlertRingMat);
    lockAlertRing.position.z = 0.08;
    lockGroup.add(lockAlertRing);

    // Hero Glowing TlNO3 Reagent Bottle on middle shelf (centered-left so open door padlock never blocks label!)
    const bottleGroup = new THREE.Group();
    bottleGroup.position.set(-0.18, 1.18, 0.08);
    act3Group.add(bottleGroup);

    const bPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.26, 0.0),
      new THREE.Vector2(0.28, 0.06),
      new THREE.Vector2(0.28, 0.56),
      new THREE.Vector2(0.22, 0.68),
      new THREE.Vector2(0.11, 0.76),
      new THREE.Vector2(0.11, 0.92),
      new THREE.Vector2(0.135, 0.95),
    ];
    const bottleGeo = new THREE.LatheGeometry(bPts, 32);
    const bottleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x7a341c,
      emissive: 0x5e180b,
      roughness: 0.18,
      metalness: 0.2,
      transparent: true,
      opacity: 0.86,
    });
    bottleGroup.add(new THREE.Mesh(bottleGeo, bottleGlassMat));

    // Glowing inner fluid core
    const fluidCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.44, 24),
      new THREE.MeshBasicMaterial({ color: 0xff5a36, transparent: true, opacity: 0.65 })
    );
    fluidCore.position.y = 0.26;
    bottleGroup.add(fluidCore);

    // Glass stopper
    const stopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.09, 0.14, 20),
      new THREE.MeshStandardMaterial({ color: 0xdce8f5, roughness: 0.2, metalness: 0.15 })
    );
    stopper.position.y = 1.0;
    bottleGroup.add(stopper);

    // Hazard label wrapped around front of bottle
    const lblCanvas = document.createElement("canvas");
    lblCanvas.width = 384;
    lblCanvas.height = 256;
    const lblTex = new THREE.CanvasTexture(lblCanvas);
    lblTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = lblCanvas.getContext("2d");
      ctx.fillStyle = "#f4ece0";
      ctx.fillRect(0, 0, 384, 256);
      ctx.strokeStyle = "#c62828";
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 364, 236);
      ctx.fillStyle = "#c62828";
      ctx.fillRect(10, 10, 364, 62);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 36px ArchiveSans, 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("剧毒 · TOXIC", 192, 42);
      ctx.fillStyle = "#161a22";
      ctx.font = "bold 56px ArchiveMono, Consolas, monospace";
      ctx.fillText("TlNO₃", 192, 136);
      ctx.fillStyle = "#8a1c12";
      ctx.font = "bold 34px ArchiveSerif, SimSun, serif";
      ctx.fillText("硝 酸 铊", 192, 202);
      lblTex.needsUpdate = true;
    });
    const bottleLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.288, 0.288, 0.36, 28, 1, true, -0.78, 1.56),
      new THREE.MeshBasicMaterial({ map: lblTex })
    );
    bottleLabel.position.y = 0.34;
    bottleGroup.add(bottleLabel);

    const bottleGlowMat = new THREE.SpriteMaterial({
      map: makeGlowSpriteTex("#ff5c38"),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bottleGlow = new THREE.Sprite(bottleGlowMat);
    bottleGlow.scale.set(1.5, 1.5, 1);
    bottleGlow.position.y = 0.45;
    bottleGroup.add(bottleGlow);

    // Secondary muted lab bottles on shelves for authentic depth
    const mutedBotMat = new THREE.MeshStandardMaterial({
      color: 0x354b66,
      roughness: 0.3,
      metalness: 0.25,
      transparent: true,
      opacity: 0.65,
    });
    [
      [-0.78, 1.18, -0.18, 0.68],
      [0.52, 1.18, -0.22, 0.62],
      [-0.65, 2.25, -0.05, 0.68],
      [0.05, 2.25, -0.1, 0.76],
      [0.58, 2.25, -0.15, 0.62],
    ].forEach(([bx, by, bz, sc]) => {
      const mb = new THREE.Mesh(bottleGeo, mutedBotMat);
      mb.position.set(bx, by, bz);
      mb.scale.set(sc, sc, sc);
      act3Group.add(mb);
    });

    // Lab Bench + Open Blank Registration Ledger beside the cabinet
    const benchGroup = new THREE.Group();
    benchGroup.position.set(1.88, 0, 0.15);
    act3Group.add(benchGroup);
    const benchTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.96, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x1a2330, roughness: 0.55, metalness: 0.4 })
    );
    benchTop.position.y = 0.48;
    benchGroup.add(benchTop);
    benchGroup.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.17, 0.98, 0.97)),
        cabEdgeMat
      ).translateY(0.48)
    );

    // Open blank ledger texture
    const ledCanvas = document.createElement("canvas");
    ledCanvas.width = 512;
    ledCanvas.height = 340;
    const ledTex = new THREE.CanvasTexture(ledCanvas);
    ledTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = ledCanvas.getContext("2d");
      ctx.fillStyle = "#ece3d0";
      ctx.fillRect(0, 0, 512, 340);
      ctx.strokeStyle = "#8a7f6c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(256, 0);
      ctx.lineTo(256, 340);
      ctx.stroke();
      ctx.strokeStyle = "rgba(90, 108, 128, 0.4)";
      for (let y = 78; y < 310; y += 34) {
        ctx.beginPath();
        ctx.moveTo(24, y);
        ctx.lineTo(238, y);
        ctx.moveTo(274, y);
        ctx.lineTo(488, y);
        ctx.stroke();
      }
      ctx.fillStyle = "#2b3340";
      ctx.font = "bold 24px ArchiveSerif, SimSun, serif";
      ctx.textAlign = "center";
      ctx.fillText("剧毒品领用登记簿", 132, 46);
      ctx.fillText("归还 / 核销记录", 382, 46);
      ctx.fillStyle = "rgba(200, 58, 42, 0.85)";
      ctx.font = "bold 40px ArchiveSans, 'Microsoft YaHei', sans-serif";
      ctx.fillText("缺 失", 132, 198);
      ctx.fillText("未 严 管", 382, 198);
      ledTex.needsUpdate = true;
    });
    const ledgerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.05, 0.58),
      new THREE.MeshBasicMaterial({ map: ledTex })
    );
    ledgerMesh.position.set(0, 1.04, 0.06);
    ledgerMesh.rotation.x = 0.24;
    ledgerMesh.rotation.y = -0.18;
    benchGroup.add(ledgerMesh);

    const tagLock = make3DTag("双人双锁 · 缺失", "柜门未锁 / 登记台账空白", "#ff6347", 0.92);
    tagLock.sprite.position.set(0.92, 3.68, 0.45);
    act3Group.add(tagLock.sprite);

    const act3Spot = new THREE.PointLight(0xff6b45, 0, 11);
    act3Spot.position.set(-1.3, 0.6, -16.8);
    scene.add(act3Spot);

    // =======================================================================
    // ACT 4 (57.2s - 69.0s): Twin University Resonance Pillars (Tsinghua vs PKU)
    // =======================================================================
    const act4Group = new THREE.Group();
    act4Group.position.set(0, FLOOR_Y, -28.6);
    scene.add(act4Group);

    // Left Pillar: 1995 Tsinghua (Crimson, fractured)
    const thuPillarG = new THREE.Group();
    thuPillarG.position.set(-2.55, 0, 0);
    act4Group.add(thuPillarG);
    const thuColGeo = new THREE.BoxGeometry(1.72, 3.55, 1.05);
    const thuColMat = new THREE.MeshStandardMaterial({
      color: 0x3b1718,
      emissive: 0x701e14,
      roughness: 0.32,
      metalness: 0.45,
      transparent: true,
      opacity: 0.9,
    });
    const thuColMesh = new THREE.Mesh(thuColGeo, thuColMat);
    thuColMesh.position.y = 1.775;
    thuPillarG.add(thuColMesh);
    thuPillarG.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(thuColGeo),
        new THREE.LineBasicMaterial({ color: 0xff6247, transparent: true, opacity: 0.88 })
      ).translateY(1.775)
    );

    // Architectural horizontal glass louver ribs + sharp angular fracture across left pillar
    const thuRibMat = new THREE.MeshBasicMaterial({ color: 0xff7a5c, transparent: true, opacity: 0.22 });
    for (let ry = 0.55; ry <= 3.15; ry += 0.52) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.022, 1.08), thuRibMat);
      rib.position.y = ry;
      thuPillarG.add(rib);
    }
    const pCrackPts = [
      new THREE.Vector3(-0.26, 3.5, 0.54),
      new THREE.Vector3(0.08, 2.75, 0.54),
      new THREE.Vector3(-0.18, 2.1, 0.54),
      new THREE.Vector3(0.14, 1.42, 0.54),
      new THREE.Vector3(-0.14, 0.72, 0.54),
      new THREE.Vector3(0.04, 0.05, 0.54),
    ];
    thuPillarG.add(
      new THREE.Mesh(
        buildJaggedRibbon(pCrackPts, 0.026),
        new THREE.MeshBasicMaterial({ color: 0xff8a66, side: THREE.DoubleSide })
      )
    );
    const thuHeader = make3DTag("1995 · 清华", "延误隐瞒 · 50 天误诊", "#ff6347", 0.88);
    thuHeader.sprite.position.set(0, 4.02, 0);
    thuPillarG.add(thuHeader.sprite);

    // Right Pillar: 1997.05 Peking University (Emerald-Cyan, rising & recovering)
    const pkuPillarG = new THREE.Group();
    pkuPillarG.position.set(2.55, 0, 0);
    act4Group.add(pkuPillarG);
    const pkuColGeo = new THREE.BoxGeometry(1.72, 2.95, 1.05);
    const pkuColMat = new THREE.MeshStandardMaterial({
      color: 0x11362c,
      emissive: 0x16634b,
      roughness: 0.28,
      metalness: 0.45,
      transparent: true,
      opacity: 0.9,
    });
    const pkuColMesh = new THREE.Mesh(pkuColGeo, pkuColMat);
    pkuColMesh.position.y = 1.475;
    pkuPillarG.add(pkuColMesh);
    pkuPillarG.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(pkuColGeo),
        new THREE.LineBasicMaterial({ color: 0x42e888, transparent: true, opacity: 0.88 })
      ).translateY(1.475)
    );
    const pkuRibMat = new THREE.MeshBasicMaterial({ color: 0x62f5a2, transparent: true, opacity: 0.22 });
    for (let ry = 0.52; ry <= 2.6; ry += 0.52) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.022, 1.08), pkuRibMat);
      rib.position.y = ry;
      pkuPillarG.add(rib);
    }
    const pkuHeader = make3DTag("1997.05 · 北大", "承认速救 · 两周痊愈", "#42e888", 0.88);
    pkuHeader.sprite.position.set(0, 3.42, 0);
    pkuPillarG.add(pkuHeader.sprite);

    // Expanding emerald recovery rings around PKU pillar
    const pkuRings = [];
    for (let i = 0; i < 3; i++) {
      const rm = new THREE.MeshBasicMaterial({
        color: 0x42e888,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.12, 48), rm);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(0, 0.15 + i * 0.95, 0);
      pkuPillarG.add(rMesh);
      pkuRings.push({ mesh: rMesh, mat: rm, idx: i });
    }

    // Shared crimson institutional fault bridge linking both university bases
    const bridgePts = [
      new THREE.Vector3(-2.55, 0.08, 0.2),
      new THREE.Vector3(-1.35, 0.11, -0.15),
      new THREE.Vector3(0.0, 0.08, 0.22),
      new THREE.Vector3(1.35, 0.11, -0.12),
      new THREE.Vector3(2.55, 0.08, 0.2),
    ];
    const sharedCrackMat = new THREE.MeshBasicMaterial({ color: 0xff5438, transparent: true, opacity: 0.92 });
    act4Group.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bridgePts), 56, 0.065, 6, false), sharedCrackMat)
    );

    const pkuLight = new THREE.PointLight(0x42e888, 0, 14);
    pkuLight.position.set(2.55, 1.4, -27.2);
    scene.add(pkuLight);
    const thuLight = new THREE.PointLight(0xe65238, 0, 14);
    thuLight.position.set(-2.55, 1.6, -27.2);
    scene.add(thuLight);

    // =======================================================================
    // ACT 5 (69.0s - 87.15s): Monumental 3D Red-Header Document + Physical Seal Slam
    // =======================================================================
    const act5Group = new THREE.Group();
    act5Group.position.set(0, 0.36, -37.5);
    scene.add(act5Group);

    const docGroup = new THREE.Group();
    act5Group.add(docGroup);

    const docW = 5.05;
    const docH = 3.28;
    const docCanvas = document.createElement("canvas");
    docCanvas.width = 1680;
    docCanvas.height = 1094;
    const docTex = new THREE.CanvasTexture(docCanvas);
    docTex.anisotropy = 8;
    docTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = docCanvas.getContext("2d");
      // Warm archival paper texture base
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 1094);
      bgGrad.addColorStop(0, "#f5eee0");
      bgGrad.addColorStop(1, "#e8dec9");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1680, 1094);

      // Subtle paper border
      ctx.strokeStyle = "rgba(150, 128, 98, 0.35)";
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 28, 1624, 1038);

      // Red-header title
      ctx.fillStyle = "#b81d18";
      ctx.font = "bold 84px ArchiveSerif, SimSun, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("国家教育委员会办公厅文件", 840, 152);

      // Document code
      ctx.fillStyle = "#2b2f38";
      ctx.font = "600 40px ArchiveFang, SimSun, serif";
      ctx.fillText("教备厅〔1997〕13 号", 840, 236);

      // Classic double red header rule
      ctx.fillStyle = "#c62828";
      ctx.fillRect(110, 282, 1460, 7);
      ctx.fillRect(110, 295, 1460, 2.5);

      // Notice title
      ctx.fillStyle = "#181c24";
      ctx.font = "bold 46px ArchiveSerif, SimSun, serif";
      ctx.fillText("《关于加强学校实验室化学危险品管理工作的通知》", 840, 382);

      // Muted context lines
      ctx.textAlign = "left";
      ctx.fillStyle = "#3a404c";
      ctx.font = "500 44px ArchiveFang, SimSun, serif";
      ctx.fillText("“1995 年 5 月，1997 年 5 月，清华大学、北京大学先后发生", 136, 512);
      ctx.fillText("了两起学生铊盐中毒案件。除涉嫌人为作案外，", 136, 588);

      // Core highlighted sentence (huge & unmistakable!)
      ctx.fillStyle = "#96170e";
      ctx.font = "bold 62px ArchiveSerif, SimSun, serif";
      ctx.fillText("铊盐未按剧毒品管理是其重要原因。”", 136, 714);

      // Subtle archival footer
      ctx.fillStyle = "#6c6458";
      ctx.font = "30px ArchiveMono, Consolas, monospace";
      ctx.fillText("ARCHIVE DOC · STATE EDUCATION COMMISSION · 1997", 136, 984);

      docTex.needsUpdate = true;
    });

    const paperEdgeMat = new THREE.MeshStandardMaterial({ color: 0xcfc2a9, roughness: 0.75 });
    const paperFrontMat = new THREE.MeshStandardMaterial({
      map: docTex,
      roughness: 0.62,
      metalness: 0.04,
      emissive: 0x262018,
      emissiveIntensity: 0.32,
    });
    const docMats = [paperEdgeMat, paperEdgeMat, paperEdgeMat, paperEdgeMat, paperFrontMat, paperEdgeMat];
    const docSlab = new THREE.Mesh(new THREE.BoxGeometry(docW, docH, 0.09), docMats);
    docGroup.add(docSlab);

    // Subtle dark crimson metallic backing halo behind the document
    const docBackFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(docW + 0.14, docH + 0.14, 0.12)),
      new THREE.LineBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.55 })
    );
    docGroup.add(docBackFrame);

    // Animated Crimson Highlighter Bar sweeping across the core sentence at t = 76.42s
    const hlW = 3.22;
    const hlH = 0.31;
    const hlCenterX = -0.48;
    const hlMat = new THREE.MeshBasicMaterial({
      color: 0xd93b26,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const hlBar = new THREE.Mesh(new THREE.PlaneGeometry(hlW, hlH), hlMat);
    // Align precisely to y=714/1094 on canvas -> local y = (0.5 - 714/1094) * docH = -0.501
    hlBar.position.set(hlCenterX, -0.501, 0.056);
    hlBar.scale.set(0.001, 1, 1);
    docGroup.add(hlBar);

    const hlUnderlineMat = new THREE.MeshBasicMaterial({
      color: 0xc62828,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const hlUnderline = new THREE.Mesh(new THREE.PlaneGeometry(hlW, 0.028), hlUnderlineMat);
    hlUnderline.position.set(hlCenterX, -0.658, 0.058);
    hlUnderline.scale.set(0.001, 1, 1);
    docGroup.add(hlUnderline);

    // Circular Official Red Stamp Imprint (authentic curved arc characters around top rim!)
    const stampCanvas = document.createElement("canvas");
    stampCanvas.width = 512;
    stampCanvas.height = 512;
    const stampTex = new THREE.CanvasTexture(stampCanvas);
    stampTex.colorSpace = THREE.SRGBColorSpace;
    registerCanvasDraw(() => {
      const ctx = stampCanvas.getContext("2d");
      ctx.clearRect(0, 0, 512, 512);
      ctx.strokeStyle = "rgba(194, 30, 22, 0.92)";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 222, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(256, 256, 198, 0, Math.PI * 2);
      ctx.stroke();

      // Five-point star in center
      ctx.fillStyle = "rgba(194, 30, 22, 0.9)";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 58 : 24;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = 256 + Math.cos(a) * r;
        const py = 256 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Authentic curved seal characters along top circular arc
      const arcChars = "国家教育委员会办公厅".split("");
      const radius = 152;
      const startAng = -Math.PI * 0.88;
      const endAng = -Math.PI * 0.12;
      ctx.fillStyle = "rgba(194, 30, 22, 0.95)";
      ctx.font = "bold 36px ArchiveSerif, SimSun, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      arcChars.forEach((ch, idx) => {
        const a = startAng + (idx / (arcChars.length - 1)) * (endAng - startAng);
        ctx.save();
        ctx.translate(256 + Math.cos(a) * radius, 256 + Math.sin(a) * radius);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      });
      ctx.font = "bold 34px ArchiveMono, Consolas, monospace";
      ctx.fillText("1997 · 13号", 256, 392);
      stampTex.needsUpdate = true;
    });

    const stampImprintMat = new THREE.MeshBasicMaterial({
      map: stampTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const stampImprint = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.02), stampImprintMat);
    stampImprint.position.set(1.62, -0.94, 0.062);
    stampImprint.rotation.z = -0.12;
    docGroup.add(stampImprint);

    // Expanding crimson shockwave ring at the stamp point on slam
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xff5233,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), shockMat);
    shockRing.position.set(1.62, -0.94, 0.08);
    docGroup.add(shockRing);

    // Physical 3D Carved Red-Lacquer & Brass Stamp Handle (slams down at 69.62s!)
    const physStamp = new THREE.Group();
    const stampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.48, 0.16, 32),
      new THREE.MeshStandardMaterial({ color: 0x9c1e16, roughness: 0.35, metalness: 0.35 })
    );
    stampBase.rotation.x = Math.PI / 2;
    physStamp.add(stampBase);
    const stampNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.28, 0.42, 24),
      new THREE.MeshStandardMaterial({ color: 0xc99a49, roughness: 0.28, metalness: 0.78 })
    );
    stampNeck.rotation.x = Math.PI / 2;
    stampNeck.position.z = 0.28;
    physStamp.add(stampNeck);
    const stampKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0x8f1a12, roughness: 0.3, metalness: 0.3 })
    );
    stampKnob.position.z = 0.56;
    physStamp.add(stampKnob);
    physStamp.position.set(1.62, -0.94, 2.2);
    physStamp.visible = false;
    docGroup.add(physStamp);

    const act5Spot = new THREE.PointLight(0xfff0d4, 0, 16);
    act5Spot.position.set(0, 2.6, -32.2);
    scene.add(act5Spot);

    // =======================================================================
    // DETERMINISTIC RENDER LOOP (Driven solely by timeline time `t`)
    // =======================================================================
    const STAMP_T = opts.stampAt || 69.62; // Exact match with sfx-s14-stamp (1257.53 - 1187.91)
    const HL_T = opts.highlightAt || 76.42;

    // Camera choreography waypoints: [time, posX, posY, posZ, lookX, lookY, lookZ]
    const CAM_KEYS = [
      [0.0, 0.0, 0.52, 10.6, 0.0, 0.28, 2.0],
      [12.4, 0.16, 0.38, 8.9, 0.0, 0.28, 2.0],
      // Fly through split barrier into Act 2 Radar Table (wide overview showing full Shijiazhuang invoice + Tsinghua!)
      [14.5, 0.45, 4.15, 0.55, -0.42, -1.2, -8.0],
      [21.8, -0.45, 3.85, 0.45, -0.38, -1.15, -8.0],
      [26.2, 0.55, 3.05, -1.25, 0.15, -1.08, -8.3],
      [34.4, 0.85, 2.75, -1.85, 0.25, -1.08, -8.4],
      // Glide into Act 3 Unsecured Lab Cabinet (cabinet on left, open stage on right)
      [36.6, 0.35, 0.35, -10.55, -0.18, -0.25, -18.5],
      [56.6, -0.05, 0.24, -11.05, -0.18, -0.25, -18.5],
      // Glide to Act 4 Twin University Pillars
      [58.4, 0.0, 1.02, -19.25, 0.0, -0.3, -28.6],
      [68.4, 0.0, 0.85, -20.25, 0.0, -0.3, -28.6],
      // Glide to Act 5 Monumental Red-Header Document (clean dark margins on all 4 sides!)
      [69.45, 0.0, 0.42, -29.25, 0.0, 0.16, -37.5],
      [76.4, 0.0, 0.36, -29.55, 0.0, 0.14, -37.5],
      [87.15, 0.0, 0.3, -29.95, 0.0, 0.12, -37.5],
    ];

    function sampleCamera(t) {
      let k0 = CAM_KEYS[0];
      let k1 = CAM_KEYS[CAM_KEYS.length - 1];
      if (t <= k0[0]) {
        k1 = k0;
      } else if (t >= k1[0]) {
        k0 = k1;
      } else {
        for (let i = 0; i < CAM_KEYS.length - 1; i++) {
          if (t >= CAM_KEYS[i][0] && t <= CAM_KEYS[i + 1][0]) {
            k0 = CAM_KEYS[i];
            k1 = CAM_KEYS[i + 1];
            break;
          }
        }
      }
      const span = Math.max(0.001, k1[0] - k0[0]);
      const raw = k0 === k1 ? 0 : clamp((t - k0[0]) / span, 0, 1);
      const u = easeInOut(raw);
      return {
        px: lerp(k0[1], k1[1], u),
        py: lerp(k0[2], k1[2], u),
        pz: lerp(k0[3], k1[3], u),
        lx: lerp(k0[4], k1[4], u),
        ly: lerp(k0[5], k1[5], u),
        lz: lerp(k0[6], k1[6], u),
      };
    }

    return function render(t, dur) {
      const cam = sampleCamera(t);

      // Subtle camera micro-shake right when the 3D seal slams at STAMP_T (69.62s)
      let shakeX = 0;
      let shakeY = 0;
      if (t >= STAMP_T && t < STAMP_T + 0.32) {
        const dt = t - STAMP_T;
        const decay = Math.exp(-dt * 14);
        shakeX = Math.sin(dt * 85) * 0.09 * decay;
        shakeY = Math.cos(dt * 72) * 0.11 * decay;
      }

      camera.position.set(cam.px + shakeX, cam.py + shakeY, cam.pz);
      camera.lookAt(cam.lx, cam.ly, cam.lz);
      followLight.position.set(cam.px, cam.py + 2.4, cam.pz - 3.5);

      // --- Floor Crimson Fault-Line glows from 4.6s through Act 4, dims in Act 5 ---
      const faultOn = smoothstep(4.5, 6.4, t) * (1 - smoothstep(68.2, 69.8, t));
      faultMat.opacity = faultOn * (0.78 + 0.16 * Math.sin(t * 2.2));
      faultRibbonMat.opacity = faultOn * 0.22;

      // --- ACT 1: Glass Barrier Crack & Split ---
      const act1Vis = 1 - smoothstep(13.6, 14.4, t);
      act1Group.visible = act1Vis > 0.01;
      if (act1Group.visible) {
        const crackProg = smoothstep(4.4, 6.2, t);
        const splitOpen = smoothstep(12.5, 14.2, t);
        const preGap = crackProg * 0.06;
        const openGap = splitOpen * 3.8;
        leftBarrier.position.x = -(preGap + openGap);
        rightBarrier.position.x = preGap + openGap;
        leftBarrier.rotation.y = splitOpen * 0.35;
        rightBarrier.rotation.y = -splitOpen * 0.35;

        crackMat.opacity = crackProg * (1 - splitOpen) * (0.85 + 0.15 * Math.sin(t * 4.5));
        branchMat.opacity = crackProg * (1 - splitOpen) * 0.65;
        crackGlowMat.opacity = crackProg * (1 - splitOpen) * (0.34 + 0.12 * Math.sin(t * 3.8));
        glassMat.opacity = 0.88 * act1Vis;
        plaqueL.mat.opacity = 0.96 * act1Vis;
        plaqueR.mat.opacity = 0.96 * act1Vis;
      }

      // --- ACT 2: Forensic Radar & Shijiazhuang -> Tsinghua Arc ---
      const act2In = smoothstep(12.8, 14.2, t);
      const act2Out = 1 - smoothstep(34.6, 36.2, t);
      const act2Alpha = act2In * act2Out;
      act2Group.visible = act2Alpha > 0.01;
      if (act2Group.visible) {
        sweepMesh.rotation.z = -t * 1.15;
        sweepMat.opacity = 0.18 * act2Alpha;

        // Scan and rule out the 112 Beijing units during 13.4s -> 18.2s
        const scanFrac = smoothstep(13.4, 18.4, t);
        for (const n of bjNodes) {
          const ruledOut = n.order < scanFrac;
          n.mat.opacity = (ruledOut ? 0.16 : 0.78) * act2Alpha;
          n.mat.color.setHex(ruledOut ? 0x26384d : 0x5ca6eb);
          n.mesh.scale.y = ruledOut ? 0.35 : 1.0 + 0.15 * Math.sin(t * 3.5 + n.order * 12);
        }

        // Shijiazhuang Invoice Beacon enters at 18.0s
        const sjzIn = smoothstep(17.9, 18.9, t);
        sjzPillarMat.opacity = sjzIn * act2Alpha;
        invCardMat.opacity = sjzIn * act2Alpha;
        invCard.position.y = 1.62 + Math.sin(t * 1.8) * 0.06;
        const sjzPulse = (t * 0.9) % 1;
        sjzRing.scale.setScalar(0.8 + sjzPulse * 1.3);
        sjzRingMat.opacity = sjzIn * (1 - sjzPulse) * 0.78 * act2Alpha;

        // Parabolic Boomerang Arc draws from 18.6s -> 21.8s
        const arcProg = smoothstep(18.6, 21.8, t);
        const totalIndices = traceGeo.index ? traceGeo.index.count : 0;
        traceGeo.setDrawRange(0, Math.floor(totalIndices * arcProg));
        traceMat.opacity = 0.95 * act2Alpha;
        if (arcProg > 0.01 && arcProg < 0.995) {
          traceHead.position.copy(traceCurve.getPoint(arcProg));
          traceHeadMat.opacity = 0.95 * act2Alpha;
        } else if (arcProg >= 0.995) {
          // Periodic signal pulse flowing along established arc
          const flowU = (t * 0.38) % 1;
          traceHead.position.copy(traceCurve.getPoint(flowU));
          traceHeadMat.opacity = 0.75 * act2Alpha;
        } else {
          traceHeadMat.opacity = 0;
        }

        // Tsinghua Chemistry Dept Target erupts at 21.6s
        const thuIn = smoothstep(21.4, 22.4, t);
        thuCoreMat.opacity = thuIn * act2Alpha;
        thuCore.scale.y = 0.1 + 0.9 * thuIn;
        const tPulse = (t * 0.85 + 0.4) % 1;
        thuHalo.scale.setScalar(0.85 + tPulse * 1.5);
        thuHaloMat.opacity = thuIn * (1 - tPulse) * 0.82 * act2Alpha;
        thuOrbRingMat.opacity = thuIn * 0.72 * act2Alpha;
        thuOrbRing.rotation.x = Math.PI * 0.4 + Math.sin(t * 1.1) * 0.25;
        thuOrbRing.rotation.y = t * 0.9;

        // 3D floating tags cleanly gated by beat
        tagBJ.mat.opacity = smoothstep(13.8, 14.6, t) * (1 - smoothstep(21.5, 22.6, t)) * act2Alpha;
        tagTHU.mat.opacity = smoothstep(21.9, 22.8, t) * act2Alpha;
      }

      // --- ACT 3: Unsecured Chemistry Lab Reagent Cabinet ---
      const act3In = smoothstep(34.8, 36.2, t);
      const act3Out = 1 - smoothstep(56.8, 58.2, t);
      const act3Alpha = act3In * act3Out;
      act3Group.visible = act3Alpha > 0.01;
      act3Spot.intensity = 18 * act3Alpha;
      if (act3Group.visible) {
        // Right cabinet door swings wide ajar so BOTH TlNO3 bottle label AND dangling padlock are 100% clear!
        const doorOpen = smoothstep(36.2, 38.6, t);
        rightDoorPivot.rotation.y = doorOpen * 1.24;
        // Padlock shackle pops open & tilts broken
        lockShackle.position.y = 0.16 + doorOpen * 0.09;
        lockShackle.rotation.z = -doorOpen * 0.48;
        lockGroup.rotation.z = doorOpen * 0.22;

        // Pulse padlock warning ring strongly when police confirm "未严格登记管理" (48.86s)
        const p1Boost = smoothstep(48.6, 49.4, t) * (1 - smoothstep(52.4, 53.0, t));
        const lScale = 1 + 0.28 * Math.sin(t * 4.5) + p1Boost * 0.35;
        lockAlertRing.scale.set(lScale, lScale, 1);
        lockAlertRingMat.opacity = (0.68 + 0.28 * p1Boost) * act3Alpha;

        // Bottle glow intensifies on confirmation beats
        const p2Boost = smoothstep(52.3, 53.0, t) * (1 - smoothstep(54.4, 55.0, t));
        bottleGlowMat.opacity = (0.48 + 0.16 * Math.sin(t * 2.6) + 0.32 * p2Boost) * act3Alpha;
        tagLock.mat.opacity = smoothstep(37.5, 38.5, t) * act3Alpha;
      }

      // --- ACT 4: Twin University Pillars (1995 Tsinghua vs 1997.05 PKU) ---
      const act4In = smoothstep(56.8, 58.2, t);
      const act4Out = 1 - smoothstep(68.4, 69.5, t);
      const act4Alpha = act4In * act4Out;
      act4Group.visible = act4Alpha > 0.01;
      thuLight.intensity = 18 * act4Alpha;
      if (act4Group.visible) {
        thuHeader.mat.opacity = act4Alpha;
        // Right PKU pillar rises smoothly at 59.5s ("北大又发生一起高校铊投毒案")
        const pkuRise = smoothstep(59.2, 61.2, t);
        pkuPillarG.scale.y = Math.max(0.02, pkuRise);
        pkuPillarG.visible = pkuRise > 0.01;
        pkuHeader.mat.opacity = pkuRise * act4Alpha;
        pkuLight.intensity = 18 * pkuRise * act4Alpha;

        // Recovery rings bloom at 63.0s ("两位同学两周痊愈")
        const recOn = smoothstep(62.8, 64.0, t);
        for (const r of pkuRings) {
          const rp = (t * 0.65 + r.idx * 0.33) % 1;
          r.mesh.scale.setScalar(0.85 + rp * 0.95);
          r.mat.opacity = recOn * (1 - rp) * 0.72 * act4Alpha;
        }
      }

      // --- ACT 5: Monumental 3D Red-Header Document + Physical Seal Slam at 69.62s ---
      const act5In = smoothstep(68.4, 69.45, t);
      act5Group.visible = act5In > 0.01;
      act5Spot.intensity = 22 * act5In;
      if (act5Group.visible) {
        // Document descends dramatically into view right before 69.62s
        docGroup.position.y = lerp(2.35, 0.0, act5In);
        docGroup.rotation.x = lerp(-0.34, -0.02, act5In);
        docGroup.rotation.y = Math.sin((t - 69.5) * 0.35) * 0.042 * act5In;

        // Physical 3D stamp slams onto paper at exactly STAMP_T (69.62s)
        if (t >= STAMP_T - 0.38 && t <= STAMP_T + 1.15) {
          physStamp.visible = true;
          if (t < STAMP_T) {
            const downU = easeInOut((t - (STAMP_T - 0.38)) / 0.38);
            physStamp.position.z = lerp(2.2, 0.14, downU);
          } else if (t < STAMP_T + 0.28) {
            physStamp.position.z = 0.14;
          } else {
            const upU = easeInOut((t - (STAMP_T + 0.28)) / 0.87);
            physStamp.position.z = lerp(0.14, 3.2, upU);
          }
        } else {
          physStamp.visible = false;
        }

        // Permanent crimson seal imprint locks onto paper right at STAMP_T
        stampImprintMat.opacity = t >= STAMP_T ? 0.92 : 0;

        // Crimson shockwave ring expands outward from stamp point right at STAMP_T
        if (t >= STAMP_T && t < STAMP_T + 1.2) {
          const sp = (t - STAMP_T) / 1.2;
          shockRing.scale.setScalar(0.8 + sp * 4.4);
          shockMat.opacity = (1 - sp) * 0.82;
        } else {
          shockMat.opacity = 0;
        }

        // Animated crimson highlighter sweeps cleanly across the key sentence at HL_T (76.42s)
        const hlProg = smoothstep(HL_T, HL_T + 1.65, t);
        const sx = Math.max(0.001, hlProg);
        hlBar.scale.set(sx, 1, 1);
        hlBar.position.x = hlCenterX - (hlW * (1 - sx)) / 2;
        hlUnderline.scale.set(sx, 1, 1);
        hlUnderline.position.x = hlCenterX - (hlW * (1 - sx)) / 2;
        hlMat.opacity = hlProg > 0.01 ? 0.24 + 0.06 * Math.sin(t * 2.8) : 0;
        hlUnderlineMat.opacity = hlProg > 0.01 ? 0.92 : 0;
      }

      // Drift ambient forensic dust
      const dArr = dustPts.geometry.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        const [bx, by, bz, ph] = dustBase[i];
        dArr[i * 3] = bx + Math.sin(t * 0.22 + ph) * 0.22;
        dArr[i * 3 + 1] = FLOOR_Y + ((by - FLOOR_Y + t * 0.11) % 6.8);
        dArr[i * 3 + 2] = bz + Math.cos(t * 0.16 + ph) * 0.18;
      }
      dustPts.geometry.attributes.position.needsUpdate = true;

      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 12: S08 Act 1 — PUMCH Clinical Diagnostic Rig + Bilateral 3D Hands
  // & Animated Mees' Lines (米氏线) Macro Scan (1995.03.09 李舜伟教授初诊)
  // =========================================================================
  function buildMeesClinic(opts) {
    const triadAt = typeof opts.triadAt === "number" ? opts.triadAt : 10.8;
    const quoteAt = typeof opts.quoteAt === "number" ? opts.quoteAt : 15.4;
    const meesAt = typeof opts.meesAt === "number" ? opts.meesAt : 21.45;
    const bandAt = typeof opts.bandAt === "number" ? opts.bandAt : 26.3;
    const metalAt = typeof opts.metalAt === "number" ? opts.metalAt : 28.85;

    function smoothstep(e0, e1, x) {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * (3 - 2 * u);
    }
    function lerp(a, b, u) {
      return a + (b - a) * u;
    }

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a10, 0.024);
    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 100);

    // Clinical Documentary Lighting
    scene.add(new THREE.AmbientLight(0x3a4a62, 1.45));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(4, 9, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x52a6eb, 1.35);
    rimLight.position.set(-7, 5, -4);
    scene.add(rimLight);
    const warmAccent = new THREE.PointLight(0xe86b4a, 10, 18);
    warmAccent.position.set(2.2, 1.4, 3.6);
    scene.add(warmAccent);
    const macroSpot = new THREE.PointLight(0xdff4ff, 0, 16);
    macroSpot.position.set(0.8, 2.6, 5.2);
    scene.add(macroSpot);

    // Subtle Clinical Blueprint Grid Floor
    const floorGrid = new THREE.GridHelper(28, 42, 0x2a3f57, 0x131d29);
    floorGrid.position.set(0, -2.35, -1.0);
    scene.add(floorGrid);

    // Crisp HiDPI 3D Billboard Badge Helper
    function makeBadgeSprite(title, sub, accentHex, bgColor, scaleMult) {
      const dpr = 2;
      const c = document.createElement("canvas");
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const sf = 0.0036 * (scaleMult || 1.0);
      sp.renderOrder = 30;

      function draw() {
        const probe = document.createElement("canvas").getContext("2d");
        probe.font = "bold 34px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w1 = probe.measureText(title).width;
        probe.font = "600 24px ArchiveSans, 'Microsoft YaHei', sans-serif";
        const w2 = sub ? probe.measureText(sub).width : 0;
        const cw = Math.max(180, Math.ceil(Math.max(w1, w2) + 46));
        const ch = sub ? 112 : 70;
        c.width = cw * dpr;
        c.height = ch * dpr;
        const ctx = c.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = bgColor || "rgba(9,14,22,0.92)";
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, cw - 4, ch - 4);
        ctx.fillStyle = "#f7f3eb";
        ctx.font = "bold 34px ArchiveSans, 'Microsoft YaHei', sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillText(title, 22, sub ? 38 : ch / 2 + 1);
        if (sub) {
          ctx.fillStyle = accentHex === "#ff6b54" ? "#ffb8ad" : accentHex === "#f0a44d" ? "#f7d49e" : "#b8dcf7";
          ctx.font = "600 24px ArchiveSans, 'Microsoft YaHei', sans-serif";
          ctx.fillText(sub, 22, 82);
        }
        sp.scale.set(cw * sf, ch * sf, 1);
        tex.needsUpdate = true;
      }
      draw();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(draw);
      }
      return { sprite: sp, mat };
    }

    // Procedural High-Res Fingernail Plate Texture (Natural rounded-oval nail contour + Lunula + striations)
    function makeNailTexture() {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, 512, 512);

      // Natural anatomical fingernail silhouette clip path (rounded proximal cuticle U-curve + rounded oval free edge)
      function traceNailPath() {
        ctx.beginPath();
        ctx.moveTo(64, 412);
        ctx.quadraticCurveTo(64, 494, 256, 494);
        ctx.quadraticCurveTo(448, 494, 448, 412);
        ctx.lineTo(454, 148);
        ctx.quadraticCurveTo(454, 22, 256, 22);
        ctx.quadraticCurveTo(58, 22, 58, 148);
        ctx.closePath();
      }

      ctx.save();
      traceNailPath();
      ctx.clip();

      // Nail bed gradient (cuticle bottom -> rose-peach vascular bed -> pale translucent ivory free edge top)
      const g = ctx.createLinearGradient(0, 494, 0, 22);
      g.addColorStop(0.0, "#cfa092");
      g.addColorStop(0.14, "#dfaea0");
      g.addColorStop(0.74, "#e6b8aa");
      g.addColorStop(0.84, "#f0dfd2");
      g.addColorStop(1.0, "#f9f3eb");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle vertical keratin micro-striations
      const rngN = mulberry32(8133);
      for (let i = 0; i < 64; i++) {
        const x = 60 + rngN() * 392;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.065)" : "rgba(130,78,64,0.04)";
        ctx.fillRect(x, 0, 2 + rngN() * 3, 512);
      }

      // Pale crescent Lunula (甲半月) at proximal root (bottom of nail)
      const lg = ctx.createRadialGradient(256, 516, 18, 256, 516, 168);
      lg.addColorStop(0.0, "rgba(253,248,243,0.92)");
      lg.addColorStop(0.68, "rgba(250,242,235,0.72)");
      lg.addColorStop(0.84, "rgba(244,228,220,0.18)");
      lg.addColorStop(1.0, "rgba(244,228,220,0.0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(256, 506, 175, 114, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Subtle dark lateral nail groove shading for 3D depth
      const edgeL = ctx.createLinearGradient(58, 0, 118, 0);
      edgeL.addColorStop(0, "rgba(75,40,32,0.34)");
      edgeL.addColorStop(1, "rgba(75,40,32,0)");
      ctx.fillStyle = edgeL;
      ctx.fillRect(58, 0, 62, 512);

      const edgeR = ctx.createLinearGradient(454, 0, 394, 0);
      edgeR.addColorStop(0, "rgba(75,40,32,0.34)");
      edgeR.addColorStop(1, "rgba(75,40,32,0)");
      ctx.fillStyle = edgeR;
      ctx.fillRect(394, 0, 62, 512);

      // Soft glossy longitudinal highlight ridge
      const sg = ctx.createLinearGradient(135, 0, 225, 0);
      sg.addColorStop(0, "rgba(255,255,255,0)");
      sg.addColorStop(0.5, "rgba(255,255,255,0.22)");
      sg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(135, 0, 90, 512);
      ctx.restore();

      // Delicate proximal cuticle rim shadow
      ctx.save();
      traceNailPath();
      ctx.strokeStyle = "rgba(110,66,54,0.38)";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }

    // Feathered curved Mees' Line Band Texture (gently arched parallel to the Lunula!)
    function makeMeesBandTexture(isPrimary) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, 512, 128);

      // Soft vertical feathering + gentle anatomical lunula-parallel arch across width
      const steps = 40;
      for (let i = 0; i < steps; i++) {
        const u = (i + 0.5) / steps;
        const x = 44 + u * 424;
        const dx = (u - 0.5) * 2; // -1..1
        // Gentle downward dip toward lateral edges matching natural lunula curvature
        const archY = 58 + dx * dx * 18;
        const edgeFade = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dx), 4)), 0.7);
        const h = isPrimary ? 46 : 26;
        const g = ctx.createLinearGradient(0, archY - h, 0, archY + h);
        g.addColorStop(0.0, "rgba(255,255,255,0)");
        g.addColorStop(0.25, `rgba(248,252,255,${(0.78 * edgeFade).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(255,255,255,${(0.98 * edgeFade).toFixed(3)})`);
        g.addColorStop(0.75, `rgba(248,252,255,${(0.78 * edgeFade).toFixed(3)})`);
        g.addColorStop(1.0, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - 8, archY - h, 18, h * 2);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    }

    const nailPlateTex = makeNailTexture();
    const meesPrimaryTex = makeMeesBandTexture(true);
    const meesSecTex = makeMeesBandTexture(false);

    // =========================================================================
    // STAGE A (0 -> meesAt): PUMCH Clinical Diagnostic Triad & Tl-81 Core
    // Positioned cleanly on right half (x = +1.72) so left portrait stays unobstructed!
    // =========================================================================
    const stageA = new THREE.Group();
    stageA.position.set(1.72, 0.24, 0);
    scene.add(stageA);

    // Outer calibrated diagnostic rings
    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: 0x4f93d4,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
    });
    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(1.92, 1.97, 72), ringOuterMat);
    stageA.add(ringOuter);

    const ringMidMat = new THREE.MeshBasicMaterial({
      color: 0xf0a44d,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const ringMid = new THREE.Mesh(new THREE.RingGeometry(1.26, 1.30, 64), ringMidMat);
    stageA.add(ringMid);

    // Rotating 3D gyroscopic diagnostic hoops around Tl-81 core
    const gyro1Mat = new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.52 });
    const gyro1 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.015, 10, 64), gyro1Mat);
    stageA.add(gyro1);

    const gyro2Mat = new THREE.MeshBasicMaterial({ color: 0xff6b54, transparent: true, opacity: 0.25 });
    const gyro2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.014, 10, 64), gyro2Mat);
    gyro2.rotation.x = Math.PI * 0.38;
    stageA.add(gyro2);

    // Central Tl-81 Crystalline Diagnostic Core
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x3b6694,
      emissive: 0x162f4f,
      roughness: 0.28,
      metalness: 0.65,
      transparent: true,
      opacity: 0.94,
    });
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), coreMat);
    stageA.add(coreMesh);

    const coreWireMat = new THREE.MeshBasicMaterial({
      color: 0xff8c75,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    });
    const coreWire = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), coreWireMat);
    stageA.add(coreWire);

    // Diagnostic Lock-on Shockwave Ring (fires at quoteAt)
    const lockWaveMat = new THREE.MeshBasicMaterial({
      color: 0xff5e47,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const lockWave = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 64), lockWaveMat);
    stageA.add(lockWave);

    // Core floating label sprite ("Tl-81 · 高度怀疑铊盐中毒")
    const coreLabel = makeBadgeSprite("81 Tl · 铊盐中毒", "高度怀疑 · 建议会诊", "#ff6b54", "rgba(44,14,12,0.94)", 0.95);
    coreLabel.sprite.position.set(0, -1.38, 0.35);
    coreLabel.mat.opacity = 0;
    stageA.add(coreLabel.sprite);

    // Three Orbiting Symptom Nodes + Curved Glowing Fiber Arcs + Pulse Beads
    const triadDefs = [
      {
        title: "剧烈腹痛",
        sub: "消化道首发症状",
        pos: new THREE.Vector3(-1.82, 1.05, 0.15),
        ctrl: new THREE.Vector3(-0.92, 0.95, 0.45),
        lblOffset: new THREE.Vector3(0.0, 0.56, 0.1),
        accent: "#f0a44d",
        hex: 0xf0a44d,
        delay: 0.0,
      },
      {
        title: "双足剧痛",
        sub: "周围神经痛觉过敏",
        pos: new THREE.Vector3(-1.76, -1.02, 0.18),
        ctrl: new THREE.Vector3(-0.86, -0.82, 0.42),
        lblOffset: new THREE.Vector3(0.0, -0.58, 0.1),
        accent: "#f0a44d",
        hex: 0xff7b4d,
        delay: 0.65,
      },
      {
        title: "大把脱发",
        sub: "生长期毛囊损伤",
        pos: new THREE.Vector3(1.82, 0.98, 0.15),
        ctrl: new THREE.Vector3(0.95, 0.88, 0.42),
        lblOffset: new THREE.Vector3(0.0, 0.56, 0.1),
        accent: "#ff6b54",
        hex: 0xff5e47,
        delay: 1.3,
      },
    ];

    const triadNodes = triadDefs.map((d) => {
      const ng = new THREE.Group();
      ng.position.copy(d.pos);
      stageA.add(ng);

      const sMat = new THREE.MeshStandardMaterial({
        color: d.hex,
        emissive: d.hex,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 24), sMat);
      ng.add(sphere);

      const hMat = new THREE.MeshBasicMaterial({
        color: d.hex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.30, 32), hMat);
      ng.add(halo);

      const badge = makeBadgeSprite(d.title, d.sub, d.accent, "rgba(12,17,26,0.92)", 0.86);
      badge.sprite.position.copy(d.lblOffset);
      badge.mat.opacity = 0;
      ng.add(badge.sprite);

      const curve = new THREE.QuadraticBezierCurve3(d.pos, d.ctrl, new THREE.Vector3(0, 0, 0));
      const arcPts = curve.getPoints(36);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
      const arcMat = new THREE.LineBasicMaterial({ color: d.hex, transparent: true, opacity: 0 });
      const arcLine = new THREE.Line(arcGeo, arcMat);
      stageA.add(arcLine);

      const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffe4cc, transparent: true, opacity: 0 });
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), pulseMat);
      stageA.add(pulse);

      return { ng, sMat, hMat, halo, badge, curve, arcMat, pulse, pulseMat, delay: d.delay };
    });

    // =========================================================================
    // STAGE B (meesAt -> duration): Bilateral 3D Hands + Animated Mees' Lines
    // & 3.5x Clinical Magnifying Loupe + Laser Scan + Tl / As Ion Deposition
    // =========================================================================
    const stageB = new THREE.Group();
    stageB.visible = false;
    scene.add(stageB);

    // Clinical Examination Slate beneath both hands (left-center x = -1.62, scaled 0.85 for generous breathing room)
    const bilateralGroup = new THREE.Group();
    bilateralGroup.position.set(-1.62, 0.18, 0.0);
    bilateralGroup.scale.setScalar(0.85);
    bilateralGroup.rotation.x = -0.30;
    stageB.add(bilateralGroup);

    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x101824,
      roughness: 0.48,
      metalness: 0.32,
      transparent: true,
      opacity: 0.86,
    });
    const examSlab = new THREE.Mesh(new THREE.BoxGeometry(4.55, 3.05, 0.12), slabMat);
    examSlab.position.set(0, 0.24, -0.26);
    bilateralGroup.add(examSlab);

    const slabEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.57, 3.07, 0.14)),
      new THREE.LineBasicMaterial({ color: 0x4ca6eb, transparent: true, opacity: 0.55 })
    );
    slabEdge.position.set(0, 0.24, -0.26);
    bilateralGroup.add(slabEdge);

    // Subtle millimeter calibration grid lines on the clinical desk
    const calMat = new THREE.LineBasicMaterial({ color: 0x3b678f, transparent: true, opacity: 0.24 });
    for (let gx = -2.0; gx <= 2.01; gx += 0.5) {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(gx, -1.22, -0.19),
        new THREE.Vector3(gx, 1.72, -0.19),
      ]);
      bilateralGroup.add(new THREE.Line(g, calMat));
    }
    for (let gy = -1.0; gy <= 1.61; gy += 0.4) {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.2, gy, -0.19),
        new THREE.Vector3(2.2, gy, -0.19),
      ]);
      bilateralGroup.add(new THREE.Line(g, calMat));
    }

    // Anatomical Clinical Hand Material (warm alabaster-ivory medical sculpture look)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd8bfb0,
      emissive: 0x1d130f,
      roughness: 0.46,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    });
    const nailBaseMat = new THREE.MeshStandardMaterial({
      map: nailPlateTex,
      roughness: 0.22,
      metalness: 0.08,
      emissive: 0x261614,
      emissiveIntensity: 0.3,
      side: THREE.DoubleSide,
      transparent: true,
      alphaTest: 0.05,
      opacity: 0.98,
    });

    const handMeesMats = [];
    const handMeesSecMats = [];
    const handBandGlows = [];
    let rightMiddleNailAnchor = null;

    function buildAnatomicalHand(side) {
      // side = -1 (Left Hand: thumb on +x inner), side = +1 (Right Hand: thumb on -x inner)
      const hg = new THREE.Group();
      hg.position.set(side * 1.15, -0.34, 0.0);
      hg.rotation.z = side * -0.06;

      // s = +1 for Left Hand (thumb on +x), -1 for Right Hand (thumb on -x)
      const s = -side;

      // Sculpted Anatomical Trapezoidal Metacarpal Dorsum + Tapered Wrist (ExtrudeGeometry with soft bevel)
      const palmShape = new THREE.Shape();
      palmShape.moveTo(-0.36 * s, -0.64);
      palmShape.lineTo(0.36 * s, -0.64);
      palmShape.quadraticCurveTo(0.46 * s, -0.30, 0.56 * s, -0.02);
      palmShape.quadraticCurveTo(0.60 * s, 0.30, 0.50 * s, 0.58);
      palmShape.quadraticCurveTo(0.15 * s, 0.72, -0.22 * s, 0.68);
      palmShape.quadraticCurveTo(-0.54 * s, 0.62, -0.56 * s, 0.44);
      palmShape.quadraticCurveTo(-0.54 * s, 0.02, -0.44 * s, -0.32);
      palmShape.closePath();

      const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.11,
        bevelSize: 0.08,
        bevelSegments: 8,
        curveSegments: 20,
      });
      palmGeo.translate(0, 0, -0.08);
      const palm = new THREE.Mesh(palmGeo, skinMat);
      hg.add(palm);

      // Soft dorsal metacarpal fullness & thenar thumb web contour
      const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), skinMat);
      thenar.scale.set(0.95, 1.25, 0.52);
      thenar.position.set(0.38 * s, 0.04, 0.01);
      hg.add(thenar);

      // 4 Fingers (Pinky -> Ring -> Middle -> Index) + Thumb
      const fingers = [
        { name: "pinky",  x: -0.46 * s, baseY: 0.52, len: 0.88, r: 0.090, splay: 0.12 * s,  nailW: 0.086, nailL: 0.25 },
        { name: "ring",   x: -0.17 * s, baseY: 0.61, len: 1.12, r: 0.102, splay: 0.04 * s,  nailW: 0.098, nailL: 0.29 },
        { name: "middle", x:  0.12 * s, baseY: 0.65, len: 1.24, r: 0.108, splay: -0.01 * s, nailW: 0.104, nailL: 0.32 },
        { name: "index",  x:  0.41 * s, baseY: 0.58, len: 1.10, r: 0.104, splay: -0.07 * s, nailW: 0.100, nailL: 0.29 },
        { name: "thumb",  x:  0.56 * s, baseY: 0.04, len: 0.82, r: 0.122, splay: -0.44 * s, nailW: 0.116, nailL: 0.30 },
      ];

      fingers.forEach((f, fIdx) => {
        const fg = new THREE.Group();
        fg.position.set(f.x, f.baseY, 0.01);
        fg.rotation.z = f.splay;
        hg.add(fg);

        // Knuckle (MCP joint)
        const mcp = new THREE.Mesh(new THREE.SphereGeometry(f.r * 1.14, 16, 14), skinMat);
        mcp.scale.set(1.0, 0.9, 0.78);
        fg.add(mcp);

        // Proximal + Middle phalanx tapered shaft
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(f.r * 0.85, f.r * 1.02, f.len * 0.72, 18),
          skinMat
        );
        shaft.scale.set(1.0, 1.0, 0.80);
        shaft.position.set(0, f.len * 0.36, 0.0);
        fg.add(shaft);

        // Distal fingertip capsule
        const tip = new THREE.Mesh(new THREE.CapsuleGeometry(f.r * 0.82, f.len * 0.28, 12, 18), skinMat);
        tip.scale.set(1.0, 1.0, 0.76);
        tip.position.set(0, f.len * 0.82, -0.005);
        fg.add(tip);

        // Sculpted Curved 3D Fingernail Plate on dorsal (+Z) tip (with natural rounded contour texture)
        const nailR = f.nailW * 0.96;
        const nailY = f.len * 0.83;
        const nailZ = f.r * 0.08;

        const nailPlate = new THREE.Mesh(
          new THREE.CylinderGeometry(nailR * 0.96, nailR, f.nailL, 22, 1, true, -0.94, 1.88),
          nailBaseMat
        );
        nailPlate.scale.set(1.0, 1.0, 0.82);
        nailPlate.position.set(0, nailY, nailZ);
        fg.add(nailPlate);

        // PRIMARY TRANSVERSE WHITE MEES' LINE (米氏线) with natural lunula-parallel curve!
        const mMat = new THREE.MeshStandardMaterial({
          map: meesPrimaryTex,
          color: 0xffffff,
          emissive: 0xf4fbff,
          emissiveIntensity: 1.5,
          roughness: 0.15,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const meesBand = new THREE.Mesh(
          new THREE.CylinderGeometry(nailR * 0.995, nailR * 1.01, f.nailL * 0.28, 22, 1, true, -0.90, 1.80),
          mMat
        );
        meesBand.scale.set(1.0, 1.0, 0.84);
        meesBand.position.set(0, nailY - f.nailL * 0.02, nailZ + 0.005);
        fg.add(meesBand);
        handMeesMats.push({ mat: mMat, delay: (side < 0 ? 0 : 0.28) + fIdx * 0.08 });

        // SECONDARY PROXIMAL MEES' LINE (fainter parallel transverse band)
        const sMat = new THREE.MeshStandardMaterial({
          map: meesSecTex,
          color: 0xf0f7ff,
          emissive: 0xd2ecff,
          emissiveIntensity: 0.95,
          roughness: 0.2,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const meesSec = new THREE.Mesh(
          new THREE.CylinderGeometry(nailR * 1.0, nailR * 1.01, f.nailL * 0.20, 20, 1, true, -0.88, 1.76),
          sMat
        );
        meesSec.scale.set(1.0, 1.0, 0.84);
        meesSec.position.set(0, nailY - f.nailL * 0.24, nailZ + 0.005);
        fg.add(meesSec);
        handMeesSecMats.push({ mat: sMat, delay: 0.55 + (side < 0 ? 0 : 0.24) + fIdx * 0.07 });

        // Subtle luminous target halo on nail
        const gMat = new THREE.SpriteMaterial({
          map: makeGlowSpriteTex("#e8f6ff"),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const gSp = new THREE.Sprite(gMat);
        gSp.scale.set(0.34, 0.22, 1);
        gSp.position.set(0, nailY, nailZ + nailR * 0.95);
        fg.add(gSp);
        handBandGlows.push({ mat: gMat, delay: (side < 0 ? 0 : 0.28) + fIdx * 0.08 });

        // Save anchor on Right Hand's middle fingernail for optical zoom tether -> Loupe!
        if (side === 1 && f.name === "middle") {
          rightMiddleNailAnchor = new THREE.Object3D();
          rightMiddleNailAnchor.position.set(0, nailY, nailZ + nailR * 0.95);
          fg.add(rightMiddleNailAnchor);
        }
      });

      return hg;
    }

    const leftHand = buildAnatomicalHand(-1);
    const rightHand = buildAnatomicalHand(1);
    bilateralGroup.add(leftHand);
    bilateralGroup.add(rightHand);

    // Crisp 3D labels cleanly tucked inside lower slate well above bottom HUD strip
    const lblLeft = makeBadgeSprite("左手五指", "双侧对称出现", "#8ccbff", "rgba(9,15,24,0.92)", 0.72);
    lblLeft.sprite.position.set(-1.15, -1.04, 0.24);
    bilateralGroup.add(lblLeft.sprite);

    const lblRight = makeBadgeSprite("右手五指", "横向白色条纹", "#8ccbff", "rgba(9,15,24,0.92)", 0.72);
    lblRight.sprite.position.set(1.15, -1.04, 0.24);
    bilateralGroup.add(lblRight.sprite);

    // =========================================================================
    // 3.5x MAGNIFIED MACRO NAIL LOUPE (Right side: x = +2.48, y = +0.08, R = 1.32)
    // Strictly below top step pills & strictly above bottom HUD strip!
    // =========================================================================
    const LOUPE_R = 1.32;
    const loupeGroup = new THREE.Group();
    loupeGroup.position.set(2.48, 0.08, 0.35);
    stageB.add(loupeGroup);

    // Dark optical backing lens so the macro fingertip & Mees' lines pop cleanly
    const lensBackMat = new THREE.MeshStandardMaterial({
      color: 0x09101a,
      roughness: 0.35,
      metalness: 0.25,
      transparent: true,
      opacity: 0.94,
    });
    const lensBack = new THREE.Mesh(new THREE.CircleGeometry(LOUPE_R - 0.02, 64), lensBackMat);
    lensBack.position.z = -0.35;
    loupeGroup.add(lensBack);

    // Outer metallic loupe bezel + glowing cyan calibration ring
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x8ea8c4,
      emissive: 0x162b42,
      roughness: 0.26,
      metalness: 0.78,
    });
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(LOUPE_R, 0.048, 16, 72), bezelMat);
    loupeGroup.add(bezel);

    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x73c8ff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(LOUPE_R - 0.11, LOUPE_R - 0.08, 72), innerRingMat);
    innerRing.position.z = 0.04;
    loupeGroup.add(innerRing);

    // Precision radial tick marks around loupe bezel
    const tickMat = new THREE.LineBasicMaterial({ color: 0x73c8ff, transparent: true, opacity: 0.5 });
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const r0 = k % 6 === 0 ? LOUPE_R - 0.20 : LOUPE_R - 0.15;
      const r1 = LOUPE_R - 0.09;
      const tg = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a) * r0, Math.sin(a) * r0, 0.05),
        new THREE.Vector3(Math.cos(a) * r1, Math.sin(a) * r1, 0.05),
      ]);
      loupeGroup.add(new THREE.Line(tg, tickMat));
    }

    // 3.5x Macro Sculpted Fingertip + Curved Rounded-Oval Nail Plate inside the Loupe
    const macroFinger = new THREE.Group();
    macroFinger.position.set(0, -0.04, -0.05);
    loupeGroup.add(macroFinger);

    // Slightly tapered anatomical distal phalanx extending smoothly from lower bezel rim
    const macroShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.50, 0.88, 32), skinMat);
    macroShaft.scale.set(1.06, 1.0, 0.72);
    macroShaft.position.set(0, -0.58, -0.04);
    macroFinger.add(macroShaft);

    const macroTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.78, 20, 32), skinMat);
    macroTip.scale.set(1.06, 1.0, 0.72);
    macroTip.position.set(0, 0.12, -0.04);
    macroFinger.add(macroTip);

    // Delicate proximal nail fold (cuticle) tucked snugly onto finger width
    const cuticle = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.028, 12, 32, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xc9a394, roughness: 0.55 })
    );
    cuticle.rotation.z = Math.PI;
    cuticle.scale.set(1.02, 0.34, 0.65);
    cuticle.position.set(0, -0.35, 0.29);
    macroFinger.add(cuticle);

    // High-Detail Curved Macro Nail Plate (rounded-oval silhouette via alpha-masked nailPlateTex!)
    const macroNailR = 0.46;
    const macroNailL = 1.06;
    const macroNail = new THREE.Mesh(
      new THREE.CylinderGeometry(macroNailR * 0.96, macroNailR, macroNailL, 36, 1, true, -0.96, 1.92),
      nailBaseMat
    );
    macroNail.scale.set(1.02, 1.0, 0.76);
    macroNail.position.set(0, 0.16, 0.02);
    macroFinger.add(macroNail);

    // HERO PRIMARY TRANSVERSE WHITE MEES' LINE ON MACRO NAIL (feathered curved chalk-white band!)
    const macroMeesMat = new THREE.MeshStandardMaterial({
      map: meesPrimaryTex,
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.6,
      roughness: 0.12,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const macroMeesPrimary = new THREE.Mesh(
      new THREE.CylinderGeometry(macroNailR * 0.995, macroNailR * 1.005, 0.26, 40, 1, true, -0.92, 1.84),
      macroMeesMat
    );
    macroMeesPrimary.scale.set(1.024, 1.0, 0.775);
    macroMeesPrimary.position.set(0, 0.16, 0.032);
    macroFinger.add(macroMeesPrimary);

    // Soft feathered chalk-white aura flanking primary Mees' line
    const macroMeesHaloMat = new THREE.MeshBasicMaterial({
      map: meesPrimaryTex,
      color: 0xdff6ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const macroMeesHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(macroNailR * 1.002, macroNailR * 1.012, 0.36, 40, 1, true, -0.92, 1.84),
      macroMeesHaloMat
    );
    macroMeesHalo.scale.set(1.026, 1.0, 0.78);
    macroMeesHalo.position.set(0, 0.16, 0.036);
    macroFinger.add(macroMeesHalo);

    // Secondary Proximal Transverse White Mees' Line (parallel to lunula)
    const macroMeesSecMat = new THREE.MeshStandardMaterial({
      map: meesSecTex,
      color: 0xf2f8ff,
      emissive: 0xcfeaff,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const macroMeesSec = new THREE.Mesh(
      new THREE.CylinderGeometry(macroNailR * 1.0, macroNailR * 1.008, 0.16, 36, 1, true, -0.90, 1.80),
      macroMeesSecMat
    );
    macroMeesSec.scale.set(1.024, 1.0, 0.775);
    macroMeesSec.position.set(0, -0.10, 0.032);
    macroFinger.add(macroMeesSec);

    // Sweeping Clinical Optical Laser Scan Bar across macro nail
    const scanBarMat = new THREE.MeshBasicMaterial({
      color: 0x7be0ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const scanBar = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.034), scanBarMat);
    scanBar.position.set(0, -0.40, 0.50);
    macroFinger.add(scanBar);

    // Caliper Bracket Arrows pointing horizontally across the Mees' Line at bandAt
    const caliperGroup = new THREE.Group();
    macroFinger.add(caliperGroup);
    const calLineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    const leftCal = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.72, 0.16, 0.40),
        new THREE.Vector3(-0.50, 0.16, 0.40),
      ]),
      calLineMat
    );
    const rightCal = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0.50, 0.16, 0.40),
        new THREE.Vector3(0.72, 0.16, 0.40),
      ]),
      calLineMat
    );
    caliperGroup.add(leftCal, rightCal);

    // Heavy-Metal Ion Deposition Particles (Tl-81 crimson & As-33 amber rising into Mees' line!)
    const rngIon = mulberry32(19950309);
    const ionCount = 44;
    const ions = [];
    const tlIonGeo = new THREE.SphereGeometry(0.028, 10, 10);
    for (let i = 0; i < ionCount; i++) {
      const isTl = i % 2 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isTl ? 0xff5e47 : 0xf6c24d,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(tlIonGeo, mat);
      macroFinger.add(mesh);
      const theta = (rngIon() - 0.5) * 1.48;
      const targetX = Math.sin(theta) * (macroNailR * 1.03);
      const targetZ = Math.cos(theta) * (macroNailR * 0.78) + 0.05;
      const targetY = 0.16 + (rngIon() - 0.5) * 0.12;
      const startY = -0.82 - rngIon() * 0.25;
      const startX = targetX * (0.65 + rngIon() * 0.50);
      const delay = rngIon() * 1.15;
      ions.push({ mesh, mat, startX, startY, targetX, targetY, targetZ, delay, phase: rngIon() * 6.28 });
    }

    // Loupe Header Badge (strictly below top step pills!) + Flanking Tl/As Badges cleanly inside lower rim!
    const loupeTopLbl = makeBadgeSprite("3.5× 指甲显微特写", "Mees 纹（米氏线）", "#ffffff", "rgba(10,16,26,0.94)", 0.72);
    loupeTopLbl.sprite.position.set(0, LOUPE_R + 0.24, 0.2);
    loupeGroup.add(loupeTopLbl.sprite);

    const tlBadge = makeBadgeSprite("81 Tl · 铊", "重金属沉积", "#ff6b54", "rgba(46,14,12,0.95)", 0.64);
    tlBadge.sprite.position.set(-0.96, -0.84, 0.48);
    tlBadge.mat.opacity = 0;
    loupeGroup.add(tlBadge.sprite);

    const asBadge = makeBadgeSprite("33 As · 砷", "亦可见米氏线", "#f0a44d", "rgba(38,24,10,0.95)", 0.64);
    asBadge.sprite.position.set(0.98, -0.84, 0.48);
    asBadge.mat.opacity = 0;
    loupeGroup.add(asBadge.sprite);

    // Optical Zoom Tether connecting Right Hand's Middle Nail -> Magnifying Loupe Left Edge
    const tetherMat = new THREE.LineBasicMaterial({ color: 0x73c8ff, transparent: true, opacity: 0 });
    const tetherPts = [new THREE.Vector3(-0.5, 0.5, 0.2), new THREE.Vector3(0.4, 0.6, 0.35), new THREE.Vector3(1.05, 0.26, 0.35)];
    const tetherGeo = new THREE.BufferGeometry().setFromPoints(tetherPts);
    const tetherLine = new THREE.Line(tetherGeo, tetherMat);
    stageB.add(tetherLine);

    const tetherDotMat = new THREE.MeshBasicMaterial({ color: 0x8be2ff, transparent: true, opacity: 0 });
    const tetherDot = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 24), tetherDotMat);
    stageB.add(tetherDot);

    // Ambient Clinical Dust Motes
    const rngDust = mulberry32(950309);
    const dustCount = 150;
    const dPos = new Float32Array(dustCount * 3);
    const dBase = [];
    for (let i = 0; i < dustCount; i++) {
      const x = (rngDust() - 0.5) * 14;
      const y = (rngDust() - 0.4) * 7;
      const z = (rngDust() - 0.5) * 8;
      dPos[i * 3] = x;
      dPos[i * 3 + 1] = y;
      dPos[i * 3 + 2] = z;
      dBase.push([x, y, z, rngDust() * 6.28]);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.11,
      map: makeGlowSpriteTex("#9cd4ff"),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustPts = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPts);

    const tmpAnchorWorld = new THREE.Vector3();

    return function render(t, dur) {
      // Smooth transition factor from Stage A (Li Shunwei triad) -> Stage B (Mees' lines macro)
      const stageBBlend = smoothstep(meesAt - 0.45, meesAt + 0.55, t);
      const stageAAlpha = 1 - smoothstep(meesAt - 0.55, meesAt + 0.05, t);

      // Camera Choreography (smooth single continuous move, zero jarring cuts!)
      const camX = lerp(0.0 + Math.sin(t * 0.28) * 0.18, 0.08 + Math.sin((t - meesAt) * 0.25) * 0.14, stageBBlend);
      const camY = lerp(0.32 + Math.cos(t * 0.22) * 0.08, 0.92 - smoothstep(bandAt, dur, t) * 0.22, stageBBlend);
      const camZ = lerp(9.2 - smoothstep(triadAt, quoteAt + 2.0, t) * 0.55, 8.75 - smoothstep(bandAt, dur, t) * 0.45, stageBBlend);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(
        lerp(0.0, 0.06, stageBBlend),
        lerp(0.16, 0.12, stageBBlend),
        0
      );

      // Update Lighting Balance
      warmAccent.intensity = lerp(10, 4, stageBBlend);
      macroSpot.intensity = 16 * stageBBlend;

      // ==================== STAGE A UPDATE ====================
      stageA.visible = stageAAlpha > 0.01;
      if (stageA.visible) {
        const triadPow = smoothstep(triadAt - 0.2, triadAt + 1.4, t);
        const quotePow = smoothstep(quoteAt - 0.2, quoteAt + 0.7, t);

        stageA.position.y = 0.24 + (1 - stageAAlpha) * 1.1;
        ringOuter.rotation.z = t * 0.18;
        ringMid.rotation.z = -t * 0.32;
        ringOuterMat.opacity = 0.34 * stageAAlpha;
        ringMidMat.opacity = lerp(0.28, 0.62, triadPow) * stageAAlpha;

        gyro1.rotation.x = t * 0.55;
        gyro1.rotation.y = t * 0.42;
        gyro1Mat.opacity = lerp(0.45, 0.85, triadPow) * stageAAlpha;

        gyro2.rotation.y = -t * 0.64;
        gyro2.rotation.z = t * 0.35;
        gyro2Mat.opacity = lerp(0.18, 0.88, quotePow) * stageAAlpha;

        // Core powers from clinical blue -> intense pulsing crimson Tl-81
        coreMesh.rotation.y = t * 0.48;
        coreMesh.rotation.x = t * 0.28;
        coreMat.color.setHex(quotePow > 0.35 ? 0xd64830 : triadPow > 0.3 ? 0xc26538 : 0x3b6694);
        coreMat.emissive.setHex(quotePow > 0.35 ? 0x8f1e10 : triadPow > 0.3 ? 0x5c2712 : 0x162f4f);
        coreMat.opacity = 0.94 * stageAAlpha;
        const pulseScale = 1 + 0.06 * Math.sin(t * 4.2) * (0.3 + 0.7 * quotePow);
        coreMesh.scale.setScalar(pulseScale);
        coreWire.rotation.y = -t * 0.32;
        coreWire.scale.setScalar(pulseScale * 1.02);
        coreWireMat.opacity = lerp(0.25, 0.68, quotePow) * stageAAlpha;

        // Lock-on Crimson Shockwave at quoteAt
        if (t >= quoteAt - 0.1 && t <= quoteAt + 1.5) {
          const wp = clamp((t - (quoteAt - 0.1)) / 1.6, 0, 1);
          lockWave.scale.setScalar(0.8 + wp * 3.1);
          lockWaveMat.opacity = (1 - wp) * 0.85 * stageAAlpha;
        } else {
          lockWaveMat.opacity = 0;
        }

        coreLabel.mat.opacity = quotePow * stageAAlpha;

        // Three Symptom Nodes & Energy Pulses
        triadNodes.forEach((n, idx) => {
          const vis = smoothstep(triadAt + n.delay - 0.15, triadAt + n.delay + 0.45, t) * stageAAlpha;
          n.sMat.opacity = vis;
          n.hMat.opacity = vis * 0.78;
          n.halo.scale.setScalar(1 + 0.16 * Math.sin(t * 3.4 + idx * 1.4));
          n.badge.mat.opacity = vis;
          n.arcMat.opacity = vis * 0.68;

          const uPulse = ((t - triadAt) * 0.65 + idx * 0.33) % 1;
          if (vis > 0.25 && uPulse >= 0) {
            const pPos = n.curve.getPoint(clamp(uPulse, 0, 1));
            n.pulse.position.copy(pPos);
            n.pulseMat.opacity = vis * Math.sin(clamp(uPulse, 0, 1) * Math.PI);
          } else {
            n.pulseMat.opacity = 0;
          }
        });
      }

      // ==================== STAGE B UPDATE (Mees' Lines 3D Hands + Macro Loupe) ====================
      stageB.visible = stageBBlend > 0.01;
      if (stageB.visible) {
        // Gentle sculptural float & slight presentation tilt
        bilateralGroup.position.y = lerp(-0.75, 0.16, stageBBlend) + Math.sin(t * 0.7) * 0.02;
        bilateralGroup.rotation.y = Math.sin((t - meesAt) * 0.32) * 0.07;
        bilateralGroup.rotation.x = -0.30 + Math.sin((t - meesAt) * 0.25) * 0.035;

        // Loupe slides cleanly in from right-back
        loupeGroup.position.x = lerp(3.35, 2.48, stageBBlend);
        loupeGroup.scale.setScalar(lerp(0.84, 1.0, stageBBlend));
        loupeTopLbl.mat.opacity = stageBBlend;
        lblLeft.mat.opacity = stageBBlend * 0.92;
        lblRight.mat.opacity = stageBBlend * 0.92;

        // Macro fingertip gentle 3D inspection rotation (reveals nail curvature + transverse white stripe!)
        const rock = Math.sin((t - meesAt) * 0.65) * 0.24;
        macroFinger.rotation.y = rock;
        macroFinger.rotation.x = -0.08 + Math.cos((t - meesAt) * 0.48) * 0.05;

        // 1. Crystallize Transverse White Mees' Lines on ALL 10 Fingernails of Both Hands!
        const bandBoost = smoothstep(bandAt - 0.15, bandAt + 0.65, t);
        const shimmer = 0.88 + 0.12 * Math.sin(t * 4.5);

        handMeesMats.forEach((item) => {
          const p = smoothstep(meesAt + 0.4 + item.delay, meesAt + 1.65 + item.delay, t);
          item.mat.opacity = p * stageBBlend * 0.96;
          item.mat.emissiveIntensity = lerp(1.0, 2.1, bandBoost) * shimmer;
        });
        handMeesSecMats.forEach((item) => {
          const p = smoothstep(meesAt + 0.9 + item.delay, meesAt + 2.2 + item.delay, t);
          item.mat.opacity = p * stageBBlend * 0.62;
        });
        handBandGlows.forEach((item) => {
          const p = smoothstep(meesAt + 0.6 + item.delay, meesAt + 1.8 + item.delay, t);
          item.mat.opacity = p * stageBBlend * (0.35 + 0.25 * bandBoost) * shimmer;
        });

        // 2. Macro Nail Mees' Line Illumination + Laser Optical Scan
        const macroMeesProg = smoothstep(meesAt + 0.6, meesAt + 2.2, t);
        macroMeesMat.opacity = macroMeesProg * stageBBlend * 0.98;
        macroMeesMat.emissiveIntensity = lerp(1.15, 2.35, bandBoost) * shimmer;
        macroMeesHaloMat.opacity = macroMeesProg * stageBBlend * (0.22 + 0.22 * bandBoost) * shimmer;
        macroMeesSecMat.opacity = smoothstep(meesAt + 1.3, meesAt + 2.8, t) * stageBBlend * 0.68;

        // Clinical laser scan sweeps across macro nail from cuticle (-0.48) -> tip (+0.68) at bandAt
        const scanU = smoothstep(bandAt - 0.35, bandAt + 2.15, t);
        const scanActive = scanU > 0.01 && scanU < 0.99;
        scanBar.position.y = lerp(-0.48, 0.68, scanU);
        scanBarMat.opacity = scanActive ? Math.sin(scanU * Math.PI) * 0.88 * stageBBlend : 0;

        // Horizontal caliper bracket flares cleanly around Mees' line at bandAt
        calLineMat.opacity = bandBoost * stageBBlend * 0.9;

        // 3. Heavy-Metal Ion Deposition (Tl-81 & As-33 rising into Mees' line at metalAt!)
        const metalVis = smoothstep(metalAt - 0.2, metalAt + 0.55, t);
        tlBadge.mat.opacity = metalVis * stageBBlend;
        asBadge.mat.opacity = smoothstep(metalAt + 0.25, metalAt + 0.95, t) * stageBBlend;

        ions.forEach((ion) => {
          const u = smoothstep(metalAt - 0.15 + ion.delay, metalAt + 1.25 + ion.delay, t);
          if (u <= 0.01) {
            ion.mat.opacity = 0;
          } else {
            const easeU = easeInOut(u);
            const x = lerp(ion.startX, ion.targetX, easeU) + Math.sin(t * 3.2 + ion.phase) * 0.025 * (1 - easeU);
            const y = lerp(ion.startY, ion.targetY, easeU);
            const z = lerp(0.18, ion.targetZ, easeU);
            ion.mesh.position.set(x, y, z);
            ion.mat.opacity = clamp(u * 1.4, 0, 0.92) * stageBBlend;
          }
        });

        // 4. Update Optical Zoom Tether from Right Hand Middle Nail -> Loupe Left Rim
        if (rightMiddleNailAnchor) {
          stageB.updateMatrixWorld(true);
          rightMiddleNailAnchor.getWorldPosition(tmpAnchorWorld);
          const posAttr = tetherLine.geometry.attributes.position;
          const endX = loupeGroup.position.x - LOUPE_R;
          const endY = loupeGroup.position.y;
          const endZ = loupeGroup.position.z;
          posAttr.setXYZ(0, tmpAnchorWorld.x, tmpAnchorWorld.y, tmpAnchorWorld.z);
          posAttr.setXYZ(1, (tmpAnchorWorld.x + endX) * 0.5, Math.max(tmpAnchorWorld.y, endY) + 0.35, 0.45);
          posAttr.setXYZ(2, endX, endY, endZ);
          posAttr.needsUpdate = true;

          tetherDot.position.copy(tmpAnchorWorld);
          tetherDot.position.z += 0.06;
          tetherDot.scale.setScalar(1 + 0.18 * Math.sin(t * 4.0));
          const tetherOp = smoothstep(meesAt + 0.25, meesAt + 1.0, t) * stageBBlend;
          tetherMat.opacity = tetherOp * 0.78;
          tetherDotMat.opacity = tetherOp * 0.92;
        }
      }

      // Drift ambient clinical dust
      const dArr = dustPts.geometry.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        const [bx, by, bz, ph] = dBase[i];
        dArr[i * 3] = bx + Math.sin(t * 0.2 + ph) * 0.22;
        dArr[i * 3 + 1] = by + Math.cos(t * 0.16 + ph) * 0.16;
        dArr[i * 3 + 2] = bz;
      }
      dustPts.geometry.attributes.position.needsUpdate = true;

      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 13: Suspect Sun Wei 5-Act 3D Dossier (S15B)
  // Act 1: 7-Person Lab/Dorm Spatial Convergence (0 - 53s)
  // Act 2: "Window Paper" Glass Barrier & 4 Monoliths (53 - 89s)
  // Act 3A: Interrogation Spotlight + 8-Hour Sweeping Clock Ring (89 - 120.2s)
  // Act 3B: 99% Forensic Ring & Missing <1% Crimson Shard (120.2 - 164.2s)
  // Act 4A: 3D Dorm Bunk Cutaway + Fluttering Bills + Rolling Steel Cup (164.2 - 216.6s)
  // Act 4B: Atmospheric Storm Embers for 2013 Response (216.6 - 231.8s)
  // Act 5: 1998-2008 10-Year Gap Abyss + Judicial Scales + Cyber Storm Vortex (231.8 - end)
  // =========================================================================
  function buildSunweiDossier(opts) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a0f, 0.032);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140);

    const lerp = (a, b, u) => a + (b - a) * u;
    const smoothstep = (e0, e1, x) => {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * (3 - 2 * u);
    };

    const ts = opts.ts || {
      s2: 53.0,
      s3a: 89.05,
      s3b: 120.18,
      s4a: 164.18,
      s4b: 216.59,
      s5: 231.77,
      p1Start: 15.15,
      p1Teach: 30.8,
      p1Grad: 33.4,
      p1Under: 37.8,
      p1Away: 42.9,
      p1Focus: 46.8,
      p2t1: 61.0,
      p2t2: 66.8,
      p2t3: 74.9,
      p2t4: 79.7,
      p3Clock0: 96.4,
      p3Clock1: 108.5,
      p3Dip: 109.1,
      p3DipOk: 112.4,
      p4Letter: 124.5,
      p4Destroy: 134.3,
      p4Gap: 139.3,
      p4Eleven: 148.1,
      p4Lss: 151.8,
      p5Box: 181.3,
      p5Upper: 193.2,
      p5Scene: 201.2,
      p5Cup: 211.0,
      p7Gap: 245.4,
      p7Scale: 259.9,
      p7Storm: 270.5,
    };

    // Global archival lighting
    const amb = new THREE.AmbientLight(0x6d82a8, 0.65);
    scene.add(amb);
    const key = new THREE.DirectionalLight(0xf6e6d0, 1.55);
    key.position.set(5, 9, 7);
    scene.add(key);
    const rimBlue = new THREE.PointLight(0x3a84cc, 2.2, 26);
    rimBlue.position.set(-7, 4, -3);
    scene.add(rimBlue);
    const rimRed = new THREE.PointLight(0xc84b31, 2.0, 24);
    rimRed.position.set(6, 3.5, 2);
    scene.add(rimRed);

    // Subtle dark architectural floor grid shared across acts
    const floorGrid = new THREE.GridHelper(40, 40, 0x26354a, 0x131b26);
    floorGrid.position.y = -2.1;
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.42;
    scene.add(floorGrid);

    // Ambient floating dust motes
    const dustRng = mulberry32(19970402);
    const dustCount = 240;
    const dustPos = new Float32Array(dustCount * 3);
    const dustBase = [];
    for (let i = 0; i < dustCount; i++) {
      const x = (dustRng() - 0.5) * 20;
      const y = (dustRng() - 0.5) * 10;
      const z = (dustRng() - 0.5) * 18;
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = z;
      dustBase.push([x, y, z, dustRng() * Math.PI * 2]);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.08,
      color: 0xaec8e8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dustPts = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPts);

    function makeMiniTag(title, sub, borderHex, w = 2.1, h = 0.72) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = Math.round((512 * h) / w);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgba(8,12,18,0.9)";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
      ctx.fillStyle = "#f4efe6";
      ctx.font = "bold 46px ArchiveSans, Microsoft YaHei, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(title, c.width / 2, sub ? Math.round(c.height * 0.48) : Math.round(c.height * 0.62));
      if (sub) {
        ctx.fillStyle = borderHex;
        ctx.font = "bold 28px ArchiveMono, Consolas, sans-serif";
        ctx.fillText(sub, c.width / 2, Math.round(c.height * 0.84));
      }
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      return { mesh, mat };
    }

    // -----------------------------------------------------------------------
    // ACT 1 GROUP: 7-Person Lab × Dorm Spatial Convergence (0 - 53s)
    // -----------------------------------------------------------------------
    const gAct1 = new THREE.Group();
    scene.add(gAct1);

    // Central Lab Core (Tl-81)
    const labCore = new THREE.Group();
    labCore.position.set(0, -0.1, -3.2);
    gAct1.add(labCore);
    const coreOct = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({ color: 0x3a84cc, emissive: 0x163d66, roughness: 0.25, metalness: 0.6, transparent: true, opacity: 0.88 })
    );
    labCore.add(coreOct);
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.84, 0)),
      new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.65 })
    );
    labCore.add(coreWire);
    const labRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x3a84cc, transparent: true, opacity: 0.45 })
    );
    labRing.rotation.x = Math.PI / 2;
    labRing.position.y = -1.95;
    labCore.add(labRing);
    const labTag = makeMiniTag("含铊实验室", "Tl-81 · 7人可接触", "#5ca6eb", 2.4, 0.76);
    labTag.mesh.position.set(0, 1.32, 0);
    labCore.add(labTag.mesh);

    // Dorm 114 Wireframe Zone (Foreground Right-Center)
    const dormBoxGroup = new THREE.Group();
    dormBoxGroup.position.set(0, -1.05, 2.55);
    gAct1.add(dormBoxGroup);
    const dormWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.7, 1.5, 1.7)),
      new THREE.LineBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.55 })
    );
    dormBoxGroup.add(dormWire);
    const dormGlowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 1.65),
      new THREE.MeshBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
    );
    dormGlowFloor.rotation.x = -Math.PI / 2;
    dormGlowFloor.position.y = -0.74;
    dormBoxGroup.add(dormGlowFloor);
    const dormTag = makeMiniTag("6号楼 114室", "朱令日常起居空间", "#f0a44d", 2.35, 0.72);
    dormTag.mesh.position.set(0, -1.18, 0.92);
    dormBoxGroup.add(dormTag.mesh);

    // 7 People Monolith Nodes
    const peopleSpecs = [
      { id: "t1", name: "李隆弟", sub: "教师", cat: "teacher", base: [-3.4, -0.8, -1.8], away: [-4.6, -0.8, -2.5], color: 0x3a84cc, hex: "#6cb4f5" },
      { id: "t2", name: "童爱军", sub: "教师", cat: "teacher", base: [-2.1, -0.8, -1.2], away: [-3.2, -0.8, -1.8], color: 0x3a84cc, hex: "#6cb4f5" },
      { id: "g1", name: "87级 陈某", sub: "女研·别楼", cat: "grad", base: [2.2, -0.8, -1.5], away: [4.2, -0.8, -2.6], color: 0x4b779e, hex: "#8cb4d6" },
      { id: "g2", name: "88级 赵某", sub: "女研·别楼", cat: "grad", base: [3.4, -0.8, -0.7], away: [5.4, -0.8, -1.6], color: 0x4b779e, hex: "#8cb4d6" },
      { id: "g3", name: "89级 朱某", sub: "女研·别楼", cat: "grad", base: [2.9, -0.8, 0.5], away: [5.1, -0.8, -0.2], color: 0x4b779e, hex: "#8cb4d6" },
      { id: "u1", name: "90级 吴某", sub: "本科·男寝", cat: "under", base: [-3.3, -0.8, 0.5], away: [-5.1, -0.8, 0.7], color: 0x64788c, hex: "#9aa8ba" },
      { id: "sun", name: "92级 孙维", sub: "本科·114同室", cat: "sun", base: [0, -0.65, 1.85], away: [0, -0.65, 1.85], color: 0xc84b31, hex: "#ff7e66" },
    ];
    const peopleNodes = peopleSpecs.map((sp) => {
      const grp = new THREE.Group();
      grp.position.set(sp.base[0], sp.base[1], sp.base[2]);
      const h = sp.cat === "sun" ? 1.85 : 1.35;
      const bodyGeo = new THREE.CylinderGeometry(sp.cat === "sun" ? 0.34 : 0.26, sp.cat === "sun" ? 0.42 : 0.3, h, 8);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: sp.color,
        emissive: sp.cat === "sun" ? 0x6b1b10 : 0x0e2238,
        roughness: 0.3,
        metalness: 0.5,
        transparent: true,
        opacity: 0.86,
      });
      const mesh = new THREE.Mesh(bodyGeo, bodyMat);
      grp.add(mesh);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(bodyGeo),
        new THREE.LineBasicMaterial({ color: sp.color, transparent: true, opacity: 0.9 })
      );
      grp.add(edges);
      const tag = makeMiniTag(sp.name, sp.sub, sp.hex, sp.cat === "sun" ? 2.25 : 1.78, sp.cat === "sun" ? 0.72 : 0.62);
      tag.mesh.position.set(0, h / 2 + 0.56, 0);
      grp.add(tag.mesh);

      // Tether line from Lab Core to person
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -0.1, -3.2),
        new THREE.Vector3(sp.base[0], sp.base[1], sp.base[2]),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: sp.cat === "sun" ? 0xff6b52 : 0x4ca6ff,
        transparent: true,
        opacity: 0.35,
      });
      const tether = new THREE.Line(lineGeo, lineMat);
      gAct1.add(tether);
      gAct1.add(grp);
      return { sp, grp, bodyMat, edgeMat: edges.material, tag, tether, lineMat };
    });

    // Spotlight cone locking onto Sun Wei node
    const sunConeMat = new THREE.MeshBasicMaterial({
      color: 0xd94b32,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sunCone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.2, 32, 1, true), sunConeMat);
    sunCone.position.set(0, 1.3, 1.85);
    gAct1.add(sunCone);

    // -----------------------------------------------------------------------
    // ACT 2 GROUP: "一层窗户纸" Frosted Barrier & 4 Glass Monoliths (53 - 89s)
    // -----------------------------------------------------------------------
    const gAct2 = new THREE.Group();
    gAct2.visible = false;
    scene.add(gAct2);

    // Frosted window-paper plane across the far corridor
    const paperWallMat = new THREE.MeshStandardMaterial({
      color: 0xe8dfd0,
      emissive: 0x3b261b,
      roughness: 0.7,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const paperWall = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 5.8), paperWallMat);
    paperWall.position.set(0, 0.85, -5.8);
    gAct2.add(paperWall);
    const paperFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(11.5, 5.8)),
      new THREE.LineBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.72 })
    );
    paperFrame.position.copy(paperWall.position);
    gAct2.add(paperFrame);

    // Delicate crack lines across the frosted barrier (glows but never shatters)
    const crackPts = [
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(-1.8, 1.65, -5.75),
      new THREE.Vector3(-1.8, 1.65, -5.75), new THREE.Vector3(-3.1, 1.25, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(1.6, 1.9, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(1.2, -0.5, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(-1.3, -0.65, -5.75),
    ];
    const crackMat = new THREE.LineBasicMaterial({ color: 0xff8a6b, transparent: true, opacity: 0.15 });
    gAct2.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(crackPts), crackMat));
    const wallLabel = makeMiniTag("侦查拉锯", "1996 — 1997 · 多次预告", "#f0a44d", 3.1, 0.86);
    wallLabel.mesh.position.set(0, 2.9, -5.68);
    gAct2.add(wallLabel.mesh);

    // 3 Chronological Monoliths arranged in a wide symmetric 3D arc facing camera
    const mSpecs = [
      { t: ts.p2t1, x: -3.35, z: -1.1, ry: 0.2, title: "1996 · 李慕成", sub: "批准后短兵相接", hex: "#f0a44d" },
      { t: ts.p2t2, x: 0.0, z: -2.2, ry: 0.0, title: "1996.02 · 14处", sub: "难度很大仍在努力", hex: "#6cb4f5" },
      { t: ts.p2t3, x: 3.35, z: -1.1, ry: -0.2, title: "1997.02 · 薛芳渝", sub: "有效侦破 · 无下文", hex: "#ff7e66" },
    ];
    const act2Monoliths = mSpecs.map((ms) => {
      const grp = new THREE.Group();
      grp.position.set(ms.x, -0.45, ms.z);
      grp.rotation.y = ms.ry;
      const slabGeo = new THREE.BoxGeometry(2.35, 2.05, 0.14);
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0x111a28,
        emissive: 0x0a131f,
        roughness: 0.35,
        metalness: 0.6,
        transparent: true,
        opacity: 0.88,
      });
      grp.add(new THREE.Mesh(slabGeo, slabMat));
      grp.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(slabGeo),
          new THREE.LineBasicMaterial({ color: ms.hex, transparent: true, opacity: 0.82 })
        )
      );
      const lbl = makeMiniTag(ms.title, ms.sub, ms.hex, 2.32, 0.92);
      lbl.mesh.position.set(0, 0.18, 0.09);
      grp.add(lbl.mesh);
      // Light beam aiming at barrier center
      const beamGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(ms.x, 0.2, ms.z),
        new THREE.Vector3(0, 0.85, -5.74),
      ]);
      const beamMat = new THREE.LineBasicMaterial({ color: ms.hex, transparent: true, opacity: 0 });
      const beam = new THREE.Line(beamGeo, beamMat);
      gAct2.add(beam);
      gAct2.add(grp);
      return { ms, grp, beamMat };
    });

    // -----------------------------------------------------------------------
    // ACT 3A GROUP: Interrogation Spotlight & 8-Hour Sweeping Clock Ring
    // -----------------------------------------------------------------------
    const gAct3a = new THREE.Group();
    gAct3a.visible = false;
    scene.add(gAct3a);

    // Dark interrogation table
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.14, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.45, metalness: 0.55 })
    );
    tableTop.position.set(0, -1.0, 0);
    gAct3a.add(tableTop);
    gAct3a.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(4.8, 0.14, 2.4)),
        new THREE.LineBasicMaterial({ color: 0x455873, transparent: true, opacity: 0.6 })
      )
    );
    gAct3a.children[gAct3a.children.length - 1].position.copy(tableTop.position);

    // Glowing dossier sheet on table ("犯罪嫌疑人签字")
    const docSheet = makeMiniTag("犯罪嫌疑人", "1997.04.02 · 签字", "#ff745c", 2.4, 1.35);
    docSheet.mesh.rotation.x = -Math.PI / 2 + 0.16;
    docSheet.mesh.position.set(0, -0.82, 0.15);
    gAct3a.add(docSheet.mesh);

    // Overhead volumetric spotlight cone
    const spotConeMat = new THREE.MeshBasicMaterial({
      color: 0xf4dec0,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spotCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7.2, 40, 1, true), spotConeMat);
    spotCone.position.set(0, 2.4, 0);
    gAct3a.add(spotCone);

    // Sweeping 8-Hour 3D Clock Ring (32 discrete hour/quarter arcs)
    const clockGroup = new THREE.Group();
    clockGroup.position.set(0, 1.15, -1.1);
    gAct3a.add(clockGroup);
    const clockBaseRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.02, 10, 80),
      new THREE.MeshBasicMaterial({ color: 0x3b4e68, transparent: true, opacity: 0.45 })
    );
    clockGroup.add(clockBaseRing);
    const clockSegs = [];
    const CLOCK_N = 32;
    for (let i = 0; i < CLOCK_N; i++) {
      const ang = Math.PI / 2 - (i / CLOCK_N) * (Math.PI * 2 * (8 / 12)); // 0h to 8h (240 deg)
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.28, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.12 })
      );
      seg.position.set(Math.cos(ang) * 2.35, Math.sin(ang) * 2.35, 0);
      seg.rotation.z = ang + Math.PI / 2;
      clockGroup.add(seg);
      clockSegs.push(seg);
    }
    // Clock hand sweeping 0h -> 8h
    const handPivot = new THREE.Group();
    const handBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.1, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xff7e66, transparent: true, opacity: 0.9 })
    );
    handBar.position.y = 1.05;
    handPivot.add(handBar);
    clockGroup.add(handPivot);

    // Floating 3D Diploma Scroll Cylinder on right side (缓发 -> 发放)
    const dipGroup = new THREE.Group();
    dipGroup.position.set(2.95, 0.25, 0.2);
    gAct3a.add(dipGroup);
    const dipCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 1.65, 24),
      new THREE.MeshStandardMaterial({ color: 0xebe3d3, emissive: 0x2c2016, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 0.9 })
    );
    dipCyl.rotation.z = Math.PI / 2 - 0.25;
    dipGroup.add(dipCyl);
    const dipRibbonMat = new THREE.MeshBasicMaterial({ color: 0xd94b32 });
    const dipRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 10, 28), dipRibbonMat);
    dipRibbon.rotation.y = Math.PI / 2;
    dipRibbon.rotation.x = 0.25;
    dipGroup.add(dipRibbon);
    const dipTag = makeMiniTag("毕业证风波", "缓发 → 交涉发放", "#f0a44d", 2.1, 0.68);
    dipTag.mesh.position.set(0, -0.82, 0);
    // Hide diploma scroll in v2 (already covered in S15)
    dipGroup.visible = false;

    // -----------------------------------------------------------------------
    // ACT 3B GROUP: Precision 36-Segment Forensic Ring + UCLA Letter + <1% Keystone (120.2 - 164.2s)
    // -----------------------------------------------------------------------
    const gAct3b = new THREE.Group();
    gAct3b.visible = false;
    scene.add(gAct3b);

    const ringGroup = new THREE.Group();
    ringGroup.position.set(0, 0.32, 0);
    gAct3b.add(ringGroup);

    // Outer & inner precision instrument caliper rails
    const railMat = new THREE.MeshBasicMaterial({ color: 0x3f648c, transparent: true, opacity: 0.45 });
    const outerRail = new THREE.Mesh(new THREE.TorusGeometry(3.04, 0.014, 10, 96), railMat);
    const innerRail = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.014, 10, 96), railMat);
    ringGroup.add(outerRail);
    ringGroup.add(innerRail);

    // 36 cleanly separated beveled segments (arc spacing 0.47, bar tangent width 0.27 -> ZERO Z-fighting!)
    const RING_N = 36;
    const MISSING_IDX = 9; // Top center (90 deg)
    const ringPieces = [];
    for (let i = 0; i < RING_N; i++) {
      const ang = (i / RING_N) * Math.PI * 2;
      const isMissing = i === MISSING_IDX;
      // Box local X = radial depth (0.38), local Y = tangential arc width (0.26), local Z = thickness (0.14)
      const geo = new THREE.BoxGeometry(0.38, 0.26, 0.14);
      const mat = new THREE.MeshStandardMaterial({
        color: isMissing ? 0xe05038 : 0x3b84cc,
        emissive: isMissing ? 0x8f2210 : 0x102f52,
        roughness: 0.28,
        metalness: 0.65,
        transparent: true,
        opacity: 0.12,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const edgeMat = new THREE.LineBasicMaterial({
        color: isMissing ? 0xff947d : 0x7bc2ff,
        transparent: true,
        opacity: 0.18,
      });
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
      mesh.add(edges);
      const r = 2.71;
      mesh.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0);
      mesh.rotation.z = ang;
      ringGroup.add(mesh);
      // Sequential build order starting right after MISSING_IDX and sweeping full circle
      const order = (i - MISSING_IDX - 1 + RING_N) % RING_N;
      ringPieces.push({ mesh, mat, edgeMat, ang, r, isMissing, order });
    }

    // Center 3D Archival UCLA Letter Hologram (124.5s - 139s)
    const uclaGroup = new THREE.Group();
    uclaGroup.position.set(0, 0.15, 0.15);
    ringGroup.add(uclaGroup);
    const uclaCard = makeMiniTag("UCLA 远程诊断网", "1997.11 · 朱明新公开信", "#6cb4f5", 3.1, 1.05);
    uclaGroup.add(uclaCard.mesh);
    // Expanding wireless transmission rings behind the letter
    const waveRings = [];
    for (let w = 0; w < 3; w++) {
      const wm = new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0, side: THREE.DoubleSide });
      const wr = new THREE.Mesh(new THREE.RingGeometry(0.95, 0.99, 48), wm);
      wr.position.z = -0.12;
      uclaGroup.add(wr);
      waveRings.push({ mesh: wr, mat: wm, phase: w / 3 });
    }

    // 18 translucent evidence shards fracturing outward when narration mentions "破坏了宿舍物品"
    const shRng = mulberry32(19971115);
    const evShards = [];
    for (let i = 0; i < 18; i++) {
      const sGeo = new THREE.OctahedronGeometry(0.08 + shRng() * 0.08, 0);
      const sMat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xe05038 : 0x5ca6eb,
        emissive: i % 3 === 0 ? 0x5c140a : 0x123254,
        roughness: 0.3,
        metalness: 0.6,
        transparent: true,
        opacity: 0,
      });
      const sm = new THREE.Mesh(sGeo, sMat);
      const a = shRng() * Math.PI * 2;
      const rad = 0.5 + shRng() * 1.65;
      ringGroup.add(sm);
      evShards.push({
        mesh: sm,
        mat: sMat,
        a,
        rad,
        zOff: (shRng() - 0.5) * 1.4,
        rotSpd: 0.6 + shRng() * 1.4,
      });
    }

    // -----------------------------------------------------------------------
    // ACT 4A GROUP: 3D Lab Desk & Glowing Reagent Flask (2005 Defense: "桌上已配好的铊溶液")
    // -----------------------------------------------------------------------
    const gAct4a = new THREE.Group();
    gAct4a.visible = false;
    scene.add(gAct4a);

    const labBench = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.16, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x131c28, roughness: 0.4, metalness: 0.6 })
    );
    labBench.position.set(0, -1.25, 0);
    gAct4a.add(labBench);
    const labBenchEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(6.8, 0.16, 3.0)),
      new THREE.LineBasicMaterial({ color: 0x4ca6ff, transparent: true, opacity: 0.55 })
    );
    labBenchEdge.position.copy(labBench.position);
    gAct4a.add(labBenchEdge);

    // Translucent Erlenmeyer Flask sitting on the lab desk
    const flaskGroup = new THREE.Group();
    flaskGroup.position.set(0, -1.16, 0);
    gAct4a.add(flaskGroup);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xaad6ff,
      emissive: 0x16385c,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.34,
    });
    const flaskCone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.15, 1.85, 32, 1, false), glassMat);
    flaskCone.position.y = 0.92;
    flaskGroup.add(flaskCone);
    const flaskNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 24, 1, true), glassMat);
    flaskNeck.position.y = 2.18;
    flaskGroup.add(flaskNeck);
    const flaskLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.03, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0.8 })
    );
    flaskLip.rotation.x = Math.PI / 2;
    flaskLip.position.y = 2.54;
    flaskGroup.add(flaskLip);

    // Glowing Prussian-blue Thallium Solution inside flask
    const liquidMat = new THREE.MeshStandardMaterial({
      color: 0x3a84cc,
      emissive: 0x1c5999,
      roughness: 0.2,
      metalness: 0.3,
      transparent: true,
      opacity: 0.78,
    });
    const liquidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.06, 0.85, 32), liquidMat);
    liquidMesh.position.y = 0.44;
    flaskGroup.add(liquidMesh);
    const flaskHalo = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.44, 48),
      new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    flaskHalo.rotation.x = -Math.PI / 2;
    flaskHalo.position.y = 0.02;
    flaskGroup.add(flaskHalo);
    const flaskTag = makeMiniTag("桌面铊溶液", "2005 声明 · 称非唯一接触", "#6cb4f5", 2.8, 0.82);
    flaskTag.mesh.position.set(0, 2.08, 0);
    gAct4a.add(flaskTag.mesh);

    // Subtle secondary background flasks on bench
    for (const [fx, fz, sc] of [[-2.2, -0.55, 0.62], [2.35, -0.4, 0.72]]) {
      const mini = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.55, 1.1, 20), glassMat);
      mini.position.set(fx, -1.16 + 0.55 * sc, fz);
      mini.scale.setScalar(sc);
      gAct4a.add(mini);
    }

    // -----------------------------------------------------------------------
    // ACT 5 GROUP: 1998-2008 10-Year Abyss + Judicial Scales + Cyber Vortex
    // -----------------------------------------------------------------------
    const gAct5 = new THREE.Group();
    gAct5.visible = false;
    scene.add(gAct5);

    // Two towering time walls separated by a 10-year chasm
    const leftWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 4.4, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x2b1718, emissive: 0x1a0b0c, roughness: 0.4, metalness: 0.5 })
    );
    leftWall.position.set(-3.8, 0.1, -1.2);
    gAct5.add(leftWall);
    gAct5.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.3, 4.4, 3.6)),
        new THREE.LineBasicMaterial({ color: 0xd94b32, transparent: true, opacity: 0.8 })
      )
    );
    gAct5.children[gAct5.children.length - 1].position.copy(leftWall.position);
    const lwTag = makeMiniTag("程序悬置", "缺乏定罪铁证", "#ff7e66", 2.35, 0.78);
    lwTag.mesh.position.set(-3.8, 2.75, -0.2);
    gAct5.add(lwTag.mesh);

    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 4.4, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x162436, emissive: 0x0a1626, roughness: 0.4, metalness: 0.5 })
    );
    rightWall.position.set(3.8, 0.1, -1.2);
    gAct5.add(rightWall);
    gAct5.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.3, 4.4, 3.6)),
        new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.8 })
      )
    );
    gAct5.children[gAct5.children.length - 1].position.copy(rightWall.position);
    const rwTag = makeMiniTag("公开自辩", "等待真相 · 笑骂由人", "#6cb4f5", 2.45, 0.78);
    rwTag.mesh.position.set(3.8, 2.75, -0.2);
    gAct5.add(rwTag.mesh);

    // Pulsing signal line across the 10-year gap
    const gapLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-3.6, 0.3, -0.4),
        new THREE.Vector3(3.6, 0.3, -0.4),
      ]),
      new THREE.LineBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.65 })
    );
    gAct5.add(gapLine);
    const gapPulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf6c27a })
    );
    gAct5.add(gapPulse);

    // Minimalist 3D Judicial Scales rising in center of chasm
    const scalesGrp = new THREE.Group();
    scalesGrp.position.set(0, -1.8, -0.6);
    gAct5.add(scalesGrp);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6a852, emissive: 0x452408, roughness: 0.3, metalness: 0.78 });
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 14), goldMat);
    sPost.position.y = 1.3;
    scalesGrp.add(sPost);
    const sBeamPivot = new THREE.Group();
    sBeamPivot.position.y = 2.55;
    scalesGrp.add(sBeamPivot);
    sBeamPivot.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.06), goldMat));
    for (const px of [-1.08, 1.08]) {
      const pan = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.022, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0xf2c67d })
      );
      pan.rotation.x = Math.PI / 2;
      pan.position.set(px, -0.82, 0);
      sBeamPivot.add(pan);
      sBeamPivot.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(px, 0, 0), new THREE.Vector3(px, -0.82, 0)]),
          new THREE.LineBasicMaterial({ color: 0xf2c67d, transparent: true, opacity: 0.75 })
        )
      );
    }

    // Cyber Storm Vortex Particles spiraling upward at finale
    const vRng = mulberry32(20051230);
    const V_N = 320;
    const vPos = new Float32Array(V_N * 3);
    const vCol = new Float32Array(V_N * 3);
    const vMeta = [];
    for (let i = 0; i < V_N; i++) {
      const r = 1.4 + vRng() * 5.2;
      const a = vRng() * Math.PI * 2;
      const y = (vRng() - 0.5) * 7.5;
      const isRed = vRng() > 0.55;
      vCol[i * 3] = isRed ? 0.92 : 0.32;
      vCol[i * 3 + 1] = isRed ? 0.35 : 0.62;
      vCol[i * 3 + 2] = isRed ? 0.24 : 0.95;
      vMeta.push({ r, a, y, spd: 0.7 + vRng() * 1.4 });
    }
    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute("position", new THREE.BufferAttribute(vPos, 3));
    vGeo.setAttribute("color", new THREE.BufferAttribute(vCol, 3));
    const vMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const vortexPts = new THREE.Points(vGeo, vMat);
    gAct5.add(vortexPts);

    return function render(t) {
      // Drift ambient dust
      const dArr = dustGeo.attributes.position.array;
      for (let i = 0; i < dustCount; i++) {
        const [bx, by, bz, ph] = dustBase[i];
        dArr[i * 3] = bx + Math.sin(t * 0.25 + ph) * 0.25;
        dArr[i * 3 + 1] = by + Math.cos(t * 0.2 + ph) * 0.18;
        dArr[i * 3 + 2] = bz;
      }
      dustGeo.attributes.position.needsUpdate = true;

      // Toggle active 3D act cleanly
      const in1 = t < ts.s2;
      const in2 = t >= ts.s2 && t < ts.s3a;
      const in3a = t >= ts.s3a && t < ts.s3b;
      const in3b = t >= ts.s3b && t < ts.s4a;
      const in4a = t >= ts.s4a && t < ts.s4b;
      const in4b = t >= ts.s4b && t < ts.s5;
      const in5 = t >= ts.s5;

      gAct1.visible = in1;
      gAct2.visible = in2;
      gAct3a.visible = in3a;
      gAct3b.visible = in3b;
      gAct4a.visible = in4a;
      gAct5.visible = in5 || in4b;

      if (in1) {
        const networkU = smoothstep(ts.p1Start - 0.5, ts.p1Start + 1.8, t);
        const awayU = smoothstep(ts.p1Away - 0.3, ts.p1Away + 2.2, t);
        const focusU = smoothstep(ts.p1Focus - 0.4, ts.p1Focus + 1.4, t);

        coreOct.rotation.y = t * 0.55;
        coreOct.rotation.x = Math.sin(t * 0.4) * 0.25;
        coreWire.rotation.y = -t * 0.38;
        labRing.scale.setScalar(1 + 0.06 * Math.sin(t * 2.1));

        // Camera sweeps smoothly from wide moody backdrop (while photos are on screen) into the 3D 7-person arena
        const orbit = (t - ts.p1Start) * 0.045;
        const camX = lerp(0, Math.sin(orbit) * 2.2, networkU);
        const camY = lerp(2.2, 3.1 - focusU * 0.65, networkU);
        const camZ = lerp(11.8, 8.8 - focusU * 1.35, networkU);
        camera.position.set(camX, camY, camZ);
        camera.lookAt(0, lerp(-0.2, -0.35, networkU), lerp(-0.5, 0.35 + focusU * 0.75, networkU));

        labCore.scale.setScalar(lerp(0.5, 1.0, networkU));
        dormBoxGroup.scale.setScalar(lerp(0.01, 1.0, networkU));

        peopleNodes.forEach((n) => {
          const sp = n.sp;
          let revT = ts.p1Teach;
          if (sp.cat === "grad") revT = ts.p1Grad;
          else if (sp.cat === "under" || sp.cat === "sun") revT = ts.p1Under;
          const vis = smoothstep(revT - 0.5, revT + 0.8, t) * networkU;
          n.grp.visible = vis > 0.02;
          n.tether.visible = vis > 0.02;
          const x = lerp(sp.base[0], sp.away[0], awayU);
          const z = lerp(sp.base[2], sp.away[2], awayU);
          const y = sp.base[1] + (1 - vis) * -1.2 + (sp.cat === "sun" ? Math.sin(t * 2.4) * 0.05 * focusU : 0);
          n.grp.position.set(x, y, z);
          n.grp.scale.setScalar(sp.cat === "sun" ? 1 + focusU * 0.16 : 1);

          const dimFactor = sp.cat === "sun" ? 1 : lerp(1, 0.34, awayU);
          n.bodyMat.opacity = 0.86 * vis * dimFactor;
          n.edgeMat.opacity = 0.9 * vis * dimFactor;
          n.tag.mat.opacity = vis * (sp.cat === "sun" ? 1 : lerp(1, 0.45, awayU));
          n.lineMat.opacity = (sp.cat === "sun" ? lerp(0.45, 0.95, focusU) : 0.35 * dimFactor) * vis;

          const pa = n.tether.geometry.attributes.position;
          pa.setXYZ(1, x, y + 0.2, z);
          pa.needsUpdate = true;
        });

        sunConeMat.opacity = focusU * (0.16 + 0.04 * Math.sin(t * 3.5));
      } else if (in2) {
        const u = clamp((t - ts.s2) / (ts.s3a - ts.s2), 0, 1);
        camera.position.set(Math.sin(u * Math.PI * 1.1) * 0.6, 1.15, lerp(8.8, 7.2, u));
        camera.lookAt(0, 0.65, -5.8);

        let hits = 0;
        act2Monoliths.forEach((m) => {
          const vis = smoothstep(m.ms.t - 0.6, m.ms.t + 0.7, t);
          m.grp.visible = vis > 0.01;
          m.grp.position.y = lerp(-3.0, -0.3, easeInOut(vis));
          m.beamMat.opacity = vis * 0.52;
          if (vis > 0.5) hits++;
        });
        crackMat.opacity = 0.12 + hits * 0.16 + 0.05 * Math.sin(t * 4.2);
        paperWallMat.opacity = 0.2 + 0.04 * Math.sin(t * 2.5);
      } else if (in3a) {
        const u = clamp((t - ts.s3a) / Math.max(1, ts.s3b - ts.s3a), 0, 1);
        camera.position.set(Math.sin(u * 1.4) * 0.75, 1.25, lerp(8.6, 7.6, u));
        camera.lookAt(0, 0.4, -0.3);

        const sweepU = smoothstep(ts.p3Clock0, ts.p3Clock1, t);
        handPivot.rotation.z = -sweepU * (Math.PI * 2 * (8 / 12));
        clockSegs.forEach((seg, idx) => {
          const lit = idx / CLOCK_N <= sweepU;
          seg.material.opacity = lit ? 0.92 : 0.12;
          seg.material.color.setHex(lit ? 0xf0a44d : 0x455873);
        });
        spotConeMat.opacity = 0.11 + 0.03 * Math.sin(t * 3.2);
        dipGroup.visible = false;
      } else if (in3b) {
        const enterU = smoothstep(ts.s3b, ts.s3b + 1.1, t);
        const letterU = smoothstep((ts.p4Letter || 124.5) - 0.3, (ts.p4Letter || 124.5) + 0.9, t);
        const destroyU = smoothstep((ts.p4Destroy || 134.3) - 0.3, (ts.p4Destroy || 134.3) + 1.6, t);
        const gapU = smoothstep(ts.p4Gap - 0.5, ts.p4Gap + 1.3, t);
        const lssU = smoothstep(ts.p4Lss - 0.6, ts.p4Lss + 1.4, t);

        // Smooth sweeping camera: glides in gently, locks onto <1% gap, then pulls back into moody horizon for Li Shusen
        const camX = Math.sin((t - ts.s3b) * 0.14) * 1.05 * (1 - lssU * 0.6);
        const camY = lerp(1.1, 0.55, enterU) + lssU * 0.65;
        const camZ = lerp(11.4, 9.5, easeInOut(enterU)) + lssU * 1.2;
        camera.position.set(camX, camY, camZ);
        camera.lookAt(0, 0.32, 0);

        // Ring gracefully tilts back into perspective during Li Shusen quote
        ringGroup.rotation.x = lerp(0.12, 0.65, lssU);
        ringGroup.rotation.y = Math.sin((t - ts.s3b) * 0.18) * 0.22 * (1 - lssU);
        ringGroup.scale.setScalar(lerp(0.84, 0.96, easeInOut(enterU)));
        railMat.opacity = enterU * lerp(0.42, 0.2, lssU);

        // Progressive 0% -> 99% ring assembly across 120.2s -> 138.8s!
        const buildProg = smoothstep(ts.s3b + 0.4, ts.p4Gap - 0.3, t);
        ringPieces.forEach((p) => {
          if (p.isMissing) {
            const drift = 1.0 + gapU * 0.22;
            p.mesh.position.set(
              Math.cos(p.ang) * p.r * drift,
              Math.sin(p.ang) * p.r * drift + Math.sin(t * 3.0) * 0.06 * gapU,
              gapU * 0.72
            );
            p.mesh.rotation.x = gapU * 0.42;
            p.mat.opacity = enterU * lerp(0.28, 0.96, gapU) * lerp(1, 0.38, lssU);
            p.edgeMat.opacity = enterU * lerp(0.35, 0.98, gapU) * lerp(1, 0.35, lssU);
          } else {
            const lit = smoothstep(p.order / (RING_N - 1) - 0.06, p.order / (RING_N - 1) + 0.04, buildProg);
            p.mesh.position.z = lerp(-0.45, 0, easeInOut(lit));
            p.mat.opacity = enterU * lerp(0.12, 0.9, lit) * lerp(1, 0.26, lssU);
            p.edgeMat.opacity = enterU * lerp(0.18, 0.82, lit) * lerp(1, 0.24, lssU);
          }
        });

        // Center UCLA Letter appears at 124.5s, fades smoothly as <1% metric takes center at 139.2s
        const uclaVis = letterU * (1 - smoothstep(ts.p4Gap - 0.9, ts.p4Gap - 0.1, t));
        uclaGroup.visible = uclaVis > 0.02;
        uclaCard.mat.opacity = uclaVis;
        uclaGroup.position.y = lerp(-0.2, 0.15, letterU) + Math.sin(t * 1.8) * 0.04;
        waveRings.forEach((w) => {
          const cycle = ((t * 0.45 + w.phase) % 1);
          w.mesh.scale.setScalar(0.8 + cycle * 1.45);
          w.mat.opacity = uclaVis * (1 - cycle) * 0.42;
        });

        // Translucent evidence shards drift outward when "破坏了宿舍物品" hits (134.3s)
        evShards.forEach((s) => {
          const su = destroyU * (1 - lssU * 0.65);
          s.mesh.visible = su > 0.02;
          const dist = lerp(0.2, s.rad * 1.35, easeInOut(destroyU));
          s.mesh.position.set(
            Math.cos(s.a + t * 0.12) * dist,
            Math.sin(s.a + t * 0.12) * dist,
            s.zOff * destroyU
          );
          s.mesh.rotation.x = t * s.rotSpd;
          s.mesh.rotation.y = t * s.rotSpd * 0.7;
          s.mat.opacity = su * 0.68;
        });
      } else if (in4a) {
        const u = clamp((t - ts.s4a) / Math.max(1, ts.s4b - ts.s4a), 0, 1);
        const enterU = smoothstep(ts.s4a, ts.s4a + 1.0, t);
        camera.position.set(Math.sin(u * 1.4) * 1.4, lerp(1.5, 1.05, enterU), lerp(8.8, 7.2, u));
        camera.lookAt(0, 0.2, 0);
        flaskGroup.rotation.y = t * 0.35;
        flaskHalo.scale.setScalar(1 + 0.08 * Math.sin(t * 2.8));
        liquidMat.opacity = 0.72 + 0.12 * Math.sin(t * 2.2);
        flaskTag.mat.opacity = enterU;
      } else if (in4b) {
        // Dark atmospheric ember drift for 2013 response (hide Act 5 walls/scales, show subtle vortex glow)
        leftWall.visible = false;
        rightWall.visible = false;
        lwTag.mesh.visible = false;
        rwTag.mesh.visible = false;
        gapLine.visible = false;
        gapPulse.visible = false;
        scalesGrp.visible = false;
        gAct5.children.forEach((ch) => {
          if (ch.type === "LineSegments") ch.visible = false;
        });

        camera.position.set(0, 0.6, 8.6);
        camera.lookAt(0, 0.3, 0);
        vMat.opacity = 0.38;
        const arr = vGeo.attributes.position.array;
        for (let i = 0; i < V_N; i++) {
          const m = vMeta[i];
          const ang = m.a + t * 0.18 * m.spd;
          arr[i * 3] = Math.cos(ang) * m.r * 1.4;
          arr[i * 3 + 1] = m.y + Math.sin(t * 0.4 + m.a) * 0.3;
          arr[i * 3 + 2] = Math.sin(ang) * m.r * 1.2 - 3.5;
        }
        vGeo.attributes.position.needsUpdate = true;
      } else if (in5) {
        leftWall.visible = true;
        rightWall.visible = true;
        lwTag.mesh.visible = true;
        rwTag.mesh.visible = true;
        gapLine.visible = true;
        gapPulse.visible = true;
        scalesGrp.visible = true;
        gAct5.children.forEach((ch) => {
          if (ch.type === "LineSegments") ch.visible = true;
        });

        const u = clamp((t - ts.s5) / Math.max(1, (opts.duration || 278.5) - ts.s5), 0, 1);
        const scaleU = smoothstep(ts.p7Scale - 0.6, ts.p7Scale + 1.5, t);
        const stormU = smoothstep(ts.p7Storm - 0.5, ts.p7Storm + 4.0, t);

        camera.position.set(Math.sin(u * 1.2) * 1.1, lerp(1.1, 1.9, stormU), lerp(10.6, 7.8, u));
        camera.lookAt(0, 0.55, -0.8);

        // Pulsing "正在调查中" ping traversing the 10-year chasm
        const ping = ((t * 0.45) % 1);
        gapPulse.position.set(lerp(-3.5, 3.5, ping), 0.3, -0.4);

        // Judicial scales rise and gently balance level
        scalesGrp.position.y = lerp(-4.5, -1.7, easeInOut(scaleU));
        sBeamPivot.rotation.z = Math.sin(t * 1.4) * 0.12 * (1 - clamp((t - ts.p7Scale) / 8, 0, 0.8));

        // Swirling cyber storm vortex accelerates into S16!
        vMat.opacity = lerp(0.18, 0.88, stormU);
        const arr = vGeo.attributes.position.array;
        for (let i = 0; i < V_N; i++) {
          const m = vMeta[i];
          const ang = m.a + t * lerp(0.25, 1.45, stormU) * m.spd;
          const rad = m.r * lerp(1.3, 0.85, stormU);
          arr[i * 3] = Math.cos(ang) * rad;
          arr[i * 3 + 1] = ((m.y + t * lerp(0.15, 1.3, stormU) + 4) % 8) - 4;
          arr[i * 3 + 2] = Math.sin(ang) * rad - 1.5;
        }
        vGeo.attributes.position.needsUpdate = true;
      }

      return { scene, camera };
    };
  }

  // =========================================================================
  // SHARED CH5 CHRONOLOGICAL 3D HELPERS
  // =========================================================================
  function ch5Lerp(a, b, u) {
    return a + (b - a) * u;
  }
  function ch5Smooth(e0, e1, x) {
    const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
    return u * u * (3 - 2 * u);
  }
  function makeCh5Tag(title, sub, borderHex, w = 2.2, h = 0.74) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.round((512 * h) / w);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(8,12,18,0.92)";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
    ctx.fillStyle = "#f4efe6";
    ctx.font = "bold 44px ArchiveSans, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, c.width / 2, sub ? Math.round(c.height * 0.47) : Math.round(c.height * 0.62));
    if (sub) {
      ctx.fillStyle = borderHex;
      ctx.font = "bold 26px ArchiveMono, Consolas, sans-serif";
      ctx.fillText(sub, c.width / 2, Math.round(c.height * 0.84));
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    return { mesh, mat };
  }
  function makeCh5BaseStage(seed, fogDensity = 0.036) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a0f, fogDensity);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140);
    scene.add(new THREE.AmbientLight(0x6d82a8, 0.68));
    const key = new THREE.DirectionalLight(0xf6e6d0, 1.55);
    key.position.set(5, 9, 7);
    scene.add(key);
    const rimBlue = new THREE.PointLight(0x3a84cc, 2.2, 28);
    rimBlue.position.set(-7, 4, -3);
    scene.add(rimBlue);
    const rimRed = new THREE.PointLight(0xc84b31, 2.0, 26);
    rimRed.position.set(6, 3.5, 2);
    scene.add(rimRed);

    const floorGrid = new THREE.GridHelper(44, 44, 0x26354a, 0x131b26);
    floorGrid.position.y = -2.1;
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.42;
    scene.add(floorGrid);

    const rng = mulberry32(seed);
    const count = 220;
    const pos = new Float32Array(count * 3);
    const base = [];
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 22;
      const y = (rng() - 0.5) * 10;
      const z = (rng() - 0.5) * 18;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      base.push([x, y, z, rng() * Math.PI * 2]);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dustPts = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ size: 0.075, color: 0xaec8e8, transparent: true, opacity: 0.42, depthWrite: false })
    );
    scene.add(dustPts);

    function updateDust(t) {
      const arr = dustGeo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const [bx, by, bz, ph] = base[i];
        arr[i * 3] = bx + Math.sin(t * 0.24 + ph) * 0.24;
        arr[i * 3 + 1] = by + Math.cos(t * 0.19 + ph) * 0.18;
        arr[i * 3 + 2] = bz;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    return { scene, camera, floorGrid, updateDust };
  }

  // =========================================================================
  // CH5-S15: 1995—1997.04 Seven-Person Topology -> Window-Paper -> 8h Interrogation
  // =========================================================================
  function buildCh5S15Investigation(opts) {
    const { scene, camera, updateDust } = makeCh5BaseStage(19950428);
    const ts = opts.ts || {
      netStart: 40, teach: 52, grad: 56, under: 60, away: 66, focus: 70,
      act3: 78, m1: 82, m2: 92, m3: 102,
      act4: 112, clock0: 120, clock1: 132,
    };

    // ACT 1-2: 7-Person Lab × Dorm 114 Arena
    const gArena = new THREE.Group();
    scene.add(gArena);

    const labCore = new THREE.Group();
    labCore.position.set(0, -0.1, -3.2);
    gArena.add(labCore);
    const coreOct = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({ color: 0x3a84cc, emissive: 0x163d66, roughness: 0.25, metalness: 0.6, transparent: true, opacity: 0.88 })
    );
    labCore.add(coreOct);
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.84, 0)),
      new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.65 })
    );
    labCore.add(coreWire);
    const labRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x3a84cc, transparent: true, opacity: 0.45 })
    );
    labRing.rotation.x = Math.PI / 2;
    labRing.position.y = -1.95;
    labCore.add(labRing);
    const labTag = makeCh5Tag("含铊实验室", "Tl-81 · 7人可接触", "#5ca6eb", 2.4, 0.76);
    labTag.mesh.position.set(0, 1.32, 0);
    labCore.add(labTag.mesh);

    const dormBox = new THREE.Group();
    dormBox.position.set(0, -1.05, 2.55);
    gArena.add(dormBox);
    dormBox.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.7, 1.5, 1.7)),
        new THREE.LineBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.55 })
      )
    );
    const dormFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 1.65),
      new THREE.MeshBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
    );
    dormFloor.rotation.x = -Math.PI / 2;
    dormFloor.position.y = -0.74;
    dormBox.add(dormFloor);
    const dormTag = makeCh5Tag("6号楼 114室", "朱令日常空间", "#f0a44d", 2.3, 0.7);
    dormTag.mesh.position.set(0, -1.16, 0.92);
    dormBox.add(dormTag.mesh);

    const peopleSpecs = [
      { name: "李隆弟", sub: "教师", cat: "teacher", base: [-3.4, -0.8, -1.8], away: [-4.6, -0.8, -2.5], color: 0x3a84cc, hex: "#6cb4f5" },
      { name: "童爱军", sub: "教师", cat: "teacher", base: [-2.1, -0.8, -1.2], away: [-3.2, -0.8, -1.8], color: 0x3a84cc, hex: "#6cb4f5" },
      { name: "87级 女研", sub: "别楼", cat: "grad", base: [2.2, -0.8, -1.5], away: [4.3, -0.8, -2.6], color: 0x4b779e, hex: "#8cb4d6" },
      { name: "88级 女研", sub: "别楼", cat: "grad", base: [3.4, -0.8, -0.7], away: [5.4, -0.8, -1.6], color: 0x4b779e, hex: "#8cb4d6" },
      { name: "89级 女研", sub: "别楼", cat: "grad", base: [2.9, -0.8, 0.5], away: [5.1, -0.8, -0.2], color: 0x4b779e, hex: "#8cb4d6" },
      { name: "90级 吴某", sub: "本科·男寝", cat: "under", base: [-3.3, -0.8, 0.5], away: [-5.1, -0.8, 0.7], color: 0x64788c, hex: "#9aa8ba" },
      { name: "92级 孙维", sub: "本科·114同室", cat: "sun", base: [0, -0.65, 1.85], away: [0, -0.65, 1.85], color: 0xc84b31, hex: "#ff7e66" },
    ];
    const peopleNodes = peopleSpecs.map((sp) => {
      const grp = new THREE.Group();
      grp.position.set(sp.base[0], sp.base[1], sp.base[2]);
      const h = sp.cat === "sun" ? 1.85 : 1.35;
      const geo = new THREE.CylinderGeometry(sp.cat === "sun" ? 0.34 : 0.26, sp.cat === "sun" ? 0.42 : 0.3, h, 8);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: sp.color,
        emissive: sp.cat === "sun" ? 0x6b1b10 : 0x0e2238,
        roughness: 0.3,
        metalness: 0.5,
        transparent: true,
        opacity: 0.86,
      });
      grp.add(new THREE.Mesh(geo, bodyMat));
      const edgeMat = new THREE.LineBasicMaterial({ color: sp.color, transparent: true, opacity: 0.9 });
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      const tag = makeCh5Tag(sp.name, sp.sub, sp.hex, sp.cat === "sun" ? 2.25 : 1.78, sp.cat === "sun" ? 0.72 : 0.62);
      tag.mesh.position.set(0, h / 2 + 0.56, 0);
      grp.add(tag.mesh);

      const lineMat = new THREE.LineBasicMaterial({
        color: sp.cat === "sun" ? 0xff6b52 : 0x4ca6ff,
        transparent: true,
        opacity: 0.35,
      });
      const tether = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, -0.1, -3.2),
          new THREE.Vector3(sp.base[0], sp.base[1], sp.base[2]),
        ]),
        lineMat
      );
      gArena.add(tether);
      gArena.add(grp);
      return { sp, grp, bodyMat, edgeMat, tag, tether, lineMat };
    });

    const sunConeMat = new THREE.MeshBasicMaterial({
      color: 0xd94b32, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const sunCone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.2, 32, 1, true), sunConeMat);
    sunCone.position.set(0, 1.3, 1.85);
    gArena.add(sunCone);

    // ACT 3: Frosted Window-Paper Barrier + 3 Chronological Monoliths (1995末 -> 1996.02 -> 1997.02)
    const gBarrier = new THREE.Group();
    gBarrier.visible = false;
    scene.add(gBarrier);
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xe8dfd0, emissive: 0x3b261b, roughness: 0.7, metalness: 0.1, transparent: true, opacity: 0.24, side: THREE.DoubleSide,
    });
    const paperWall = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 5.8), paperMat);
    paperWall.position.set(0, 0.85, -5.8);
    gBarrier.add(paperWall);
    const paperFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(11.6, 5.8)),
      new THREE.LineBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.72 })
    );
    paperFrame.position.copy(paperWall.position);
    gBarrier.add(paperFrame);
    const crackPts = [
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(-1.8, 1.65, -5.75),
      new THREE.Vector3(-1.8, 1.65, -5.75), new THREE.Vector3(-3.1, 1.25, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(1.6, 1.9, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(1.2, -0.5, -5.75),
      new THREE.Vector3(0, 0.85, -5.75), new THREE.Vector3(-1.3, -0.65, -5.75),
    ];
    const crackMat = new THREE.LineBasicMaterial({ color: 0xff8a6b, transparent: true, opacity: 0.15 });
    gBarrier.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(crackPts), crackMat));
    const wallLbl = makeCh5Tag("“一层窗户纸”", "1995末 — 1997.02 · 久未捅破", "#f0a44d", 3.3, 0.86);
    wallLbl.mesh.position.set(0, 2.9, -5.68);
    gBarrier.add(wallLbl.mesh);

    const mSpecs = [
      { t: ts.m1, x: -3.35, z: -1.1, ry: 0.2, title: "1995末 · 李慕成", sub: "短兵相接 · 窗户纸", hex: "#f0a44d" },
      { t: ts.m2, x: 0.0, z: -2.2, ry: 0.0, title: "1996.02 · 14处", sub: "难度大 · 1996沉寂", hex: "#6cb4f5" },
      { t: ts.m3, x: 3.35, z: -1.1, ry: -0.2, title: "1997.02 · 薛芳渝", sub: "有效侦破 · 无下文", hex: "#ff7e66" },
    ];
    const monoliths = mSpecs.map((ms) => {
      const grp = new THREE.Group();
      grp.position.set(ms.x, -0.45, ms.z);
      grp.rotation.y = ms.ry;
      const slabGeo = new THREE.BoxGeometry(2.35, 2.05, 0.14);
      grp.add(
        new THREE.Mesh(
          slabGeo,
          new THREE.MeshStandardMaterial({ color: 0x111a28, emissive: 0x0a131f, roughness: 0.35, metalness: 0.6, transparent: true, opacity: 0.88 })
        )
      );
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(slabGeo), new THREE.LineBasicMaterial({ color: ms.hex, transparent: true, opacity: 0.82 })));
      const lbl = makeCh5Tag(ms.title, ms.sub, ms.hex, 2.32, 0.92);
      lbl.mesh.position.set(0, 0.18, 0.09);
      grp.add(lbl.mesh);
      const beamMat = new THREE.LineBasicMaterial({ color: ms.hex, transparent: true, opacity: 0 });
      gBarrier.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ms.x, 0.2, ms.z), new THREE.Vector3(0, 0.85, -5.74)]),
          beamMat
        )
      );
      gBarrier.add(grp);
      return { ms, grp, beamMat };
    });

    // ACT 4: 1997.03.25 Letter -> 1997.04.02 8-Hour Interrogation Table & Clock Ring
    const gInterr = new THREE.Group();
    gInterr.visible = false;
    scene.add(gInterr);

    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.14, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.45, metalness: 0.55 })
    );
    tableTop.position.set(0, -1.0, 0);
    gInterr.add(tableTop);
    const tableEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.8, 0.14, 2.4)),
      new THREE.LineBasicMaterial({ color: 0x455873, transparent: true, opacity: 0.65 })
    );
    tableEdge.position.copy(tableTop.position);
    gInterr.add(tableEdge);

    // 1997.03.25 Letter Envelope hovering before interrogation
    const letterCard = makeCh5Tag("1997.03.25 · 致信局长", "毕业季临近 · 催促侦破", "#f0a44d", 2.9, 0.95);
    letterCard.mesh.position.set(0, 0.55, 0.4);
    gInterr.add(letterCard.mesh);

    const docSheet = makeCh5Tag("犯罪嫌疑人", "1997.04.02 · 签字", "#ff745c", 2.4, 1.35);
    docSheet.mesh.rotation.x = -Math.PI / 2 + 0.16;
    docSheet.mesh.position.set(0, -0.82, 0.15);
    gInterr.add(docSheet.mesh);

    const spotMat = new THREE.MeshBasicMaterial({
      color: 0xf4dec0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const spotCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7.2, 40, 1, true), spotMat);
    spotCone.position.set(0, 2.4, 0);
    gInterr.add(spotCone);

    const clockGroup = new THREE.Group();
    clockGroup.position.set(0, 1.15, -1.1);
    gInterr.add(clockGroup);
    clockGroup.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(2.35, 0.02, 10, 80),
        new THREE.MeshBasicMaterial({ color: 0x3b4e68, transparent: true, opacity: 0.45 })
      )
    );
    const clockSegs = [];
    const CLOCK_N = 32;
    for (let i = 0; i < CLOCK_N; i++) {
      const ang = Math.PI / 2 - (i / CLOCK_N) * (Math.PI * 2 * (8 / 12));
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.28, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.12 })
      );
      seg.position.set(Math.cos(ang) * 2.35, Math.sin(ang) * 2.35, 0);
      seg.rotation.z = ang + Math.PI / 2;
      clockGroup.add(seg);
      clockSegs.push(seg);
    }
    const handPivot = new THREE.Group();
    const handBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 2.1, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xff7e66, transparent: true, opacity: 0.9 })
    );
    handBar.position.y = 1.05;
    handPivot.add(handBar);
    clockGroup.add(handPivot);

    return function render(t) {
      updateDust(t);
      const inArena = t < ts.act3;
      const inBarrier = t >= ts.act3 && t < ts.act4;
      const inInterr = t >= ts.act4;

      gArena.visible = inArena;
      gBarrier.visible = inBarrier;
      gInterr.visible = inInterr;

      if (inArena) {
        const netU = ch5Smooth(ts.netStart - 0.5, ts.netStart + 1.8, t);
        const awayU = ch5Smooth(ts.away - 0.3, ts.away + 2.0, t);
        const focusU = ch5Smooth(ts.focus - 0.4, ts.focus + 1.4, t);
        coreOct.rotation.y = t * 0.55;
        coreOct.rotation.x = Math.sin(t * 0.4) * 0.25;
        coreWire.rotation.y = -t * 0.38;
        labRing.scale.setScalar(1 + 0.06 * Math.sin(t * 2.1));

        const orbit = Math.max(0, t - ts.netStart) * 0.045;
        camera.position.set(ch5Lerp(0, Math.sin(orbit) * 2.1, netU), ch5Lerp(2.2, 3.1 - focusU * 0.65, netU), ch5Lerp(12.2, 8.8 - focusU * 1.35, netU));
        camera.lookAt(0, ch5Lerp(-0.2, -0.35, netU), ch5Lerp(-0.5, 0.35 + focusU * 0.75, netU));

        labCore.visible = netU > 0.02;
        dormBox.visible = netU > 0.02;
        labCore.scale.setScalar(ch5Lerp(0.45, 1.0, netU));
        dormBox.scale.setScalar(ch5Lerp(0.01, 1.0, netU));

        peopleNodes.forEach((n) => {
          const sp = n.sp;
          let revT = ts.teach;
          if (sp.cat === "grad") revT = ts.grad;
          else if (sp.cat === "under" || sp.cat === "sun") revT = ts.under;
          const vis = ch5Smooth(revT - 0.5, revT + 0.8, t) * netU;
          n.grp.visible = vis > 0.02;
          n.tether.visible = vis > 0.02;
          const x = ch5Lerp(sp.base[0], sp.away[0], awayU);
          const z = ch5Lerp(sp.base[2], sp.away[2], awayU);
          const y = sp.base[1] + (1 - vis) * -1.2 + (sp.cat === "sun" ? Math.sin(t * 2.4) * 0.05 * focusU : 0);
          n.grp.position.set(x, y, z);
          n.grp.scale.setScalar(sp.cat === "sun" ? 1 + focusU * 0.16 : 1);
          const dim = sp.cat === "sun" ? 1 : ch5Lerp(1, 0.34, awayU);
          n.bodyMat.opacity = 0.86 * vis * dim;
          n.edgeMat.opacity = 0.9 * vis * dim;
          n.tag.mat.opacity = vis * (sp.cat === "sun" ? 1 : ch5Lerp(1, 0.45, awayU));
          n.lineMat.opacity = (sp.cat === "sun" ? ch5Lerp(0.45, 0.95, focusU) : 0.35 * dim) * vis;
          const pa = n.tether.geometry.attributes.position;
          pa.setXYZ(1, x, y + 0.2, z);
          pa.needsUpdate = true;
        });
        sunConeMat.opacity = focusU * (0.16 + 0.04 * Math.sin(t * 3.5));
      } else if (inBarrier) {
        const u = clamp((t - ts.act3) / Math.max(1, ts.act4 - ts.act3), 0, 1);
        camera.position.set(Math.sin(u * Math.PI * 1.1) * 0.6, 1.15, ch5Lerp(8.8, 7.2, u));
        camera.lookAt(0, 0.65, -5.8);
        let hits = 0;
        monoliths.forEach((m) => {
          const vis = ch5Smooth(m.ms.t - 0.6, m.ms.t + 0.7, t);
          m.grp.visible = vis > 0.01;
          m.grp.position.y = ch5Lerp(-3.0, -0.3, easeInOut(vis));
          m.beamMat.opacity = vis * 0.52;
          if (vis > 0.5) hits++;
        });
        crackMat.opacity = 0.12 + hits * 0.16 + 0.05 * Math.sin(t * 4.2);
        paperMat.opacity = 0.2 + 0.04 * Math.sin(t * 2.5);
      } else {
        const clockU = ch5Smooth(ts.clock0 - 0.5, ts.clock0 + 0.5, t);
        const sweepU = ch5Smooth(ts.clock0, ts.clock1, t);
        const u = clamp((t - ts.act4) / Math.max(1, (opts.duration || 138) - ts.act4), 0, 1);
        camera.position.set(Math.sin(u * 1.4) * 0.75, 1.25, ch5Lerp(8.8, 7.5, u));
        camera.lookAt(0, 0.4, -0.3);

        const letterVis = ch5Smooth(ts.act4, ts.act4 + 0.6, t) * (1 - clockU);
        letterCard.mesh.visible = letterVis > 0.02;
        letterCard.mat.opacity = letterVis;
        letterCard.mesh.position.y = 0.55 + Math.sin(t * 2.1) * 0.05;

        clockGroup.visible = clockU > 0.02;
        docSheet.mesh.visible = clockU > 0.02;
        docSheet.mat.opacity = clockU;
        spotMat.opacity = clockU * (0.11 + 0.03 * Math.sin(t * 3.2));

        handPivot.rotation.z = -sweepU * (Math.PI * 2 * (8 / 12));
        clockSegs.forEach((seg, idx) => {
          const lit = idx / CLOCK_N <= sweepU;
          seg.material.opacity = (lit ? 0.92 : 0.12) * clockU;
          seg.material.color.setHex(lit ? 0xf0a44d : 0x455873);
        });
      }
      return { scene, camera };
    };
  }

  // =========================================================================
  // CH5-S15B: 1997.04—1998.08 Lab Video & Lock -> <1% Forensic Ring -> Chasm & Scales
  // =========================================================================
  function buildCh5S15BStalemate(opts) {
    const { scene, camera, updateDust } = makeCh5BaseStage(19971115);
    const ts = opts.ts || {
      video: 10, lock: 22, diploma: 28, diplomaOk: 32,
      act2: 36, letter: 42, destroy: 50, gap: 55,
      act3: 65, release: 74, storm: 84,
    };

    // ACT 1: Lab Bench + Toxic Reagent Bottle + Steel Cage Drop + Diploma Scroll
    const gLab = new THREE.Group();
    scene.add(gLab);

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.18, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x131c28, roughness: 0.4, metalness: 0.6 })
    );
    bench.position.set(0, -1.2, 0);
    gLab.add(bench);
    const benchEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(6.2, 0.18, 2.8)),
      new THREE.LineBasicMaterial({ color: 0x4ca6ff, transparent: true, opacity: 0.55 })
    );
    benchEdge.position.copy(bench.position);
    gLab.add(benchEdge);

    // Reagent bottle with glowing amber-red hazard band
    const bottleGrp = new THREE.Group();
    bottleGrp.position.set(-0.6, -1.1, 0);
    gLab.add(bottleGrp);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x5c221a, emissive: 0x3b0c06, roughness: 0.2, metalness: 0.25, transparent: true, opacity: 0.85 });
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.35, 24), bMat);
    bBody.position.y = 0.68;
    bottleGrp.add(bBody);
    const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.36, 20), bMat);
    bNeck.position.y = 1.52;
    bottleGrp.add(bNeck);
    const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.5 }));
    bCap.position.y = 1.78;
    bottleGrp.add(bCap);
    const skullTag = makeCh5Tag("☠ 剧毒试剂", "1997.04 · 录像取走", "#ff7e66", 2.15, 0.72);
    skullTag.mesh.position.set(0, 2.38, 0);
    bottleGrp.add(skullTag.mesh);

    // 3D Steel Security Cage Bars dropping on 1997.05.06
    const cageGrp = new THREE.Group();
    cageGrp.position.set(-0.6, 5.2, 0);
    gLab.add(cageGrp);
    const barMat = new THREE.MeshStandardMaterial({ color: 0x8ea4bf, emissive: 0x162230, roughness: 0.3, metalness: 0.85 });
    for (let i = -3; i <= 3; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.2, 10), barMat);
      bar.position.set(i * 0.52, 0.4, 1.1);
      cageGrp.add(bar);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.14), barMat);
    crossBar.position.set(0, 0.4, 1.15);
    cageGrp.add(crossBar);
    const lockTag = makeCh5Tag("1997.05.06", "实验室紧急整改上锁", "#f0a44d", 2.45, 0.76);
    lockTag.mesh.position.set(0, 1.45, 1.28);
    cageGrp.add(lockTag.mesh);

    // Floating 3D Diploma Scroll on right (1997.06 -> 09)
    const dipGrp = new THREE.Group();
    dipGrp.position.set(2.55, 0.15, 0.35);
    gLab.add(dipGrp);
    const dipCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 1.65, 24),
      new THREE.MeshStandardMaterial({ color: 0xebe3d3, emissive: 0x2c2016, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 0.92 })
    );
    dipCyl.rotation.z = Math.PI / 2 - 0.24;
    dipGrp.add(dipCyl);
    const dipRibbonMat = new THREE.MeshBasicMaterial({ color: 0xd94b32 });
    const dipRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.045, 10, 28), dipRibbonMat);
    dipRibbon.rotation.y = Math.PI / 2;
    dipRibbon.rotation.x = 0.24;
    dipGrp.add(dipRibbon);
    const dipTag = makeCh5Tag("毕业证风波", "6月缓发 → 9月底发放", "#f0a44d", 2.35, 0.72);
    dipTag.mesh.position.set(0, -0.88, 0);
    dipGrp.add(dipTag.mesh);

    // ACT 2: 36-Segment Precision Forensic Ring + UCLA Letter + <1% Keystone
    const gRing = new THREE.Group();
    gRing.visible = false;
    scene.add(gRing);
    const ringGrp = new THREE.Group();
    ringGrp.position.set(0, 0.12, 0);
    gRing.add(ringGrp);
    const railMat = new THREE.MeshBasicMaterial({ color: 0x3f648c, transparent: true, opacity: 0.45 });
    ringGrp.add(new THREE.Mesh(new THREE.TorusGeometry(3.04, 0.014, 10, 96), railMat));
    ringGrp.add(new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.014, 10, 96), railMat));

    const RING_N = 36;
    const MISSING_IDX = 9;
    const ringPieces = [];
    for (let i = 0; i < RING_N; i++) {
      const ang = (i / RING_N) * Math.PI * 2;
      const isMissing = i === MISSING_IDX;
      const geo = new THREE.BoxGeometry(0.38, 0.26, 0.14);
      const mat = new THREE.MeshStandardMaterial({
        color: isMissing ? 0xe05038 : 0x3b84cc,
        emissive: isMissing ? 0x8f2210 : 0x102f52,
        roughness: 0.28, metalness: 0.65, transparent: true, opacity: 0.12,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const edgeMat = new THREE.LineBasicMaterial({ color: isMissing ? 0xff947d : 0x7bc2ff, transparent: true, opacity: 0.18 });
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      mesh.position.set(Math.cos(ang) * 2.71, Math.sin(ang) * 2.71, 0);
      mesh.rotation.z = ang;
      ringGrp.add(mesh);
      ringPieces.push({ mesh, mat, edgeMat, ang, r: 2.71, isMissing, order: (i - MISSING_IDX - 1 + RING_N) % RING_N });
    }
    const uclaGrp = new THREE.Group();
    uclaGrp.position.set(0, 0.15, 0.15);
    ringGrp.add(uclaGrp);
    const uclaCard = makeCh5Tag("UCLA 远程诊断网", "1997.11 · 朱明新公开信", "#6cb4f5", 3.1, 1.02);
    uclaGrp.add(uclaCard.mesh);
    const waveRings = [];
    for (let w = 0; w < 3; w++) {
      const wm = new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0, side: THREE.DoubleSide });
      const wr = new THREE.Mesh(new THREE.RingGeometry(0.95, 0.99, 48), wm);
      wr.position.z = -0.12;
      uclaGrp.add(wr);
      waveRings.push({ mesh: wr, mat: wm, phase: w / 3 });
    }
    const shRng = mulberry32(199711);
    const shards = [];
    for (let i = 0; i < 18; i++) {
      const sMat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xe05038 : 0x5ca6eb,
        emissive: i % 3 === 0 ? 0x5c140a : 0x123254,
        roughness: 0.3, metalness: 0.6, transparent: true, opacity: 0,
      });
      const sm = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 + shRng() * 0.08, 0), sMat);
      ringGrp.add(sm);
      shards.push({ mesh: sm, mat: sMat, a: shRng() * Math.PI * 2, rad: 0.5 + shRng() * 1.65, zOff: (shRng() - 0.5) * 1.4, rotSpd: 0.6 + shRng() * 1.4 });
    }

    // ACT 3: 1998.08 Chasm + Judicial Scales + Rising Cyber Storm Horizon
    const gChasm = new THREE.Group();
    gChasm.visible = false;
    scene.add(gChasm);

    const makeWall = (x, col, em, edgeHex, title, sub) => {
      const wMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 4.4, 3.6),
        new THREE.MeshStandardMaterial({ color: col, emissive: em, roughness: 0.4, metalness: 0.5 })
      );
      wMesh.position.set(x, 0.1, -1.2);
      gChasm.add(wMesh);
      const we = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.3, 4.4, 3.6)), new THREE.LineBasicMaterial({ color: edgeHex, transparent: true, opacity: 0.8 }));
      we.position.copy(wMesh.position);
      gChasm.add(we);
      const tag = makeCh5Tag(title, sub, edgeHex, 2.5, 0.8);
      tag.mesh.position.set(x, 2.75, -0.2);
      gChasm.add(tag.mesh);
    };
    makeWall(-3.8, 0x2b1718, 0x1a0b0c, "#ff7e66", "1998.08.25", "约见 · 解除出境限制");
    makeWall(3.8, 0x162436, 0x0a1626, "#6cb4f5", "多年口头答复", "“正在调查中”");

    gChasm.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.6, 0.3, -0.4), new THREE.Vector3(3.6, 0.3, -0.4)]),
        new THREE.LineBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.65 })
      )
    );
    const gapPulse = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), new THREE.MeshBasicMaterial({ color: 0xf6c27a }));
    gChasm.add(gapPulse);

    const scalesGrp = new THREE.Group();
    scalesGrp.position.set(0, -1.8, -0.6);
    gChasm.add(scalesGrp);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6a852, emissive: 0x452408, roughness: 0.3, metalness: 0.78 });
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 14), goldMat);
    sPost.position.y = 1.3;
    scalesGrp.add(sPost);
    const sBeamPivot = new THREE.Group();
    sBeamPivot.position.y = 2.55;
    scalesGrp.add(sBeamPivot);
    sBeamPivot.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.06), goldMat));
    for (const px of [-1.08, 1.08]) {
      const pan = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 10, 28), new THREE.MeshBasicMaterial({ color: 0xf2c67d }));
      pan.rotation.x = Math.PI / 2;
      pan.position.set(px, -0.82, 0);
      sBeamPivot.add(pan);
      sBeamPivot.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(px, 0, 0), new THREE.Vector3(px, -0.82, 0)]),
          new THREE.LineBasicMaterial({ color: 0xf2c67d, transparent: true, opacity: 0.75 })
        )
      );
    }

    const vRng = mulberry32(19980825);
    const V_N = 300;
    const vPos = new Float32Array(V_N * 3);
    const vCol = new Float32Array(V_N * 3);
    const vMeta = [];
    for (let i = 0; i < V_N; i++) {
      const r = 1.4 + vRng() * 5.2;
      const a = vRng() * Math.PI * 2;
      const y = (vRng() - 0.5) * 7.5;
      const isRed = vRng() > 0.52;
      vCol[i * 3] = isRed ? 0.92 : 0.32;
      vCol[i * 3 + 1] = isRed ? 0.38 : 0.65;
      vCol[i * 3 + 2] = isRed ? 0.24 : 0.96;
      vMeta.push({ r, a, y, spd: 0.7 + vRng() * 1.4 });
    }
    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute("position", new THREE.BufferAttribute(vPos, 3));
    vGeo.setAttribute("color", new THREE.BufferAttribute(vCol, 3));
    const vMat = new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    gChasm.add(new THREE.Points(vGeo, vMat));

    return function render(t) {
      updateDust(t);
      const in1 = t < ts.act2;
      const in2 = t >= ts.act2 && t < ts.act3;
      const in3 = t >= ts.act3;
      gLab.visible = in1;
      gRing.visible = in2;
      gChasm.visible = in3;

      if (in1) {
        const u = clamp(t / Math.max(1, ts.act2), 0, 1);
        const liftU = ch5Smooth(ts.video - 0.5, ts.video + 2.5, t) * (1 - ch5Smooth(ts.lock - 0.4, ts.lock + 0.6, t));
        const lockU = ch5Smooth(ts.lock - 0.4, ts.lock + 0.9, t);
        const dipU = ch5Smooth(ts.diploma - 0.5, ts.diploma + 0.9, t);
        const dipOkU = ch5Smooth(ts.diplomaOk - 0.4, ts.diplomaOk + 0.9, t);

        camera.position.set(ch5Lerp(-0.8, 0.9, u), ch5Lerp(1.2, 0.85, u), ch5Lerp(8.4, 7.6, u));
        camera.lookAt(ch5Lerp(-0.4, 0.45, dipU), 0.15, 0);

        bottleGrp.position.y = -1.1 + liftU * 0.95;
        bBody.rotation.y = t * 0.45;
        skullTag.mat.opacity = 1 - lockU;
        skullTag.mesh.visible = lockU < 0.98;
        cageGrp.position.y = ch5Lerp(5.2, -0.45, easeInOut(lockU));
        cageGrp.visible = lockU > 0.01;
        dipGrp.visible = dipU > 0.02;
        dipGrp.position.y = ch5Lerp(-2.5, 0.15, easeInOut(dipU)) + Math.sin(t * 1.8) * 0.06;
        dipGrp.rotation.y = Math.sin(t * 0.9) * 0.18;
        dipRibbonMat.color.setHex(dipOkU > 0.5 ? 0xf0a44d : 0xd94b32);
        dipRibbon.scale.setScalar(1 + dipOkU * 0.25);
      } else if (in2) {
        const enterU = ch5Smooth(ts.act2, ts.act2 + 1.0, t);
        const letterU = ch5Smooth(ts.letter - 0.3, ts.letter + 0.9, t);
        const destroyU = ch5Smooth(ts.destroy - 0.3, ts.destroy + 1.5, t);
        const gapU = ch5Smooth(ts.gap - 0.5, ts.gap + 1.2, t);
        camera.position.set(Math.sin((t - ts.act2) * 0.15) * 1.0, ch5Lerp(1.0, 0.45, enterU), ch5Lerp(11.8, 10.2, easeInOut(enterU)));
        camera.lookAt(0, 0.18, 0);

        ringGrp.rotation.x = 0.12;
        ringGrp.rotation.y = Math.sin((t - ts.act2) * 0.18) * 0.2;
        ringGrp.scale.setScalar(ch5Lerp(0.84, 0.96, easeInOut(enterU)));
        railMat.opacity = enterU * 0.42;

        const buildProg = ch5Smooth(ts.act2 + 0.4, ts.gap - 0.3, t);
        ringPieces.forEach((p) => {
          if (p.isMissing) {
            const drift = 1.0 + gapU * 0.24;
            p.mesh.position.set(Math.cos(p.ang) * p.r * drift, Math.sin(p.ang) * p.r * drift + Math.sin(t * 3.0) * 0.06 * gapU, gapU * 0.72);
            p.mesh.rotation.x = gapU * 0.42;
            p.mat.opacity = enterU * ch5Lerp(0.28, 0.96, gapU);
            p.edgeMat.opacity = enterU * ch5Lerp(0.35, 0.98, gapU);
          } else {
            const lit = ch5Smooth(p.order / (RING_N - 1) - 0.06, p.order / (RING_N - 1) + 0.04, buildProg);
            p.mesh.position.z = ch5Lerp(-0.45, 0, easeInOut(lit));
            p.mat.opacity = enterU * ch5Lerp(0.12, 0.9, lit);
            p.edgeMat.opacity = enterU * ch5Lerp(0.18, 0.82, lit);
          }
        });

        const uclaVis = letterU * (1 - ch5Smooth(ts.gap - 0.9, ts.gap - 0.1, t));
        uclaGrp.visible = uclaVis > 0.02;
        uclaCard.mat.opacity = uclaVis;
        uclaGrp.position.y = ch5Lerp(-0.2, 0.15, letterU) + Math.sin(t * 1.8) * 0.04;
        waveRings.forEach((w) => {
          const cy = (t * 0.45 + w.phase) % 1;
          w.mesh.scale.setScalar(0.8 + cy * 1.45);
          w.mat.opacity = uclaVis * (1 - cy) * 0.42;
        });

        shards.forEach((s) => {
          s.mesh.visible = destroyU > 0.02;
          const dist = ch5Lerp(0.2, s.rad * 1.35, easeInOut(destroyU));
          s.mesh.position.set(Math.cos(s.a + t * 0.12) * dist, Math.sin(s.a + t * 0.12) * dist, s.zOff * destroyU);
          s.mesh.rotation.x = t * s.rotSpd;
          s.mesh.rotation.y = t * s.rotSpd * 0.7;
          s.mat.opacity = destroyU * 0.68;
        });
      } else {
        const u = clamp((t - ts.act3) / Math.max(1, (opts.duration || 95) - ts.act3), 0, 1);
        const relU = ch5Smooth(ts.release - 0.6, ts.release + 1.4, t);
        const stormU = ch5Smooth(ts.storm - 0.4, ts.storm + 3.5, t);
        camera.position.set(Math.sin(u * 1.2) * 1.1, ch5Lerp(1.1, 1.85, stormU), ch5Lerp(10.6, 8.0, u));
        camera.lookAt(0, 0.55, -0.8);

        gapPulse.position.set(ch5Lerp(-3.5, 3.5, (t * 0.45) % 1), 0.3, -0.4);
        scalesGrp.position.y = ch5Lerp(-4.5, -1.7, easeInOut(relU));
        sBeamPivot.rotation.z = Math.sin(t * 1.4) * 0.12;

        vMat.opacity = ch5Lerp(0.14, 0.88, stormU);
        const arr = vGeo.attributes.position.array;
        for (let i = 0; i < V_N; i++) {
          const m = vMeta[i];
          const ang = m.a + t * ch5Lerp(0.25, 1.35, stormU) * m.spd;
          const rad = m.r * ch5Lerp(1.3, 0.88, stormU);
          arr[i * 3] = Math.cos(ang) * rad;
          arr[i * 3 + 1] = ((m.y + t * ch5Lerp(0.15, 1.2, stormU) + 4) % 8) - 4;
          arr[i * 3 + 2] = Math.sin(ang) * rad - 1.5;
        }
        vGeo.attributes.position.needsUpdate = true;
      }
      return { scene, camera };
    };
  }

  // =========================================================================
  // CH5-S16: 2002—2005.12 Cyber Signal Lattice -> Lab Flask -> 31-Student Split -> Breach
  // =========================================================================
  function buildCh5S16Tianya(opts) {
    const { scene, camera, updateDust } = makeCh5BaseStage(20051230);
    const ts = opts.ts || {
      tianya: 10, act2: 20, act3: 36, gSupport: 40, gBoys: 44, gTong: 49, gSilent: 57, act4: 61,
    };

    // ACT 1: Cyber Signal Beacons (2002 新语丝 -> 2005 天涯《天妒红颜》)
    const gNet = new THREE.Group();
    scene.add(gNet);

    const makeBeacon = (x, z, col, hex, title, sub) => {
      const grp = new THREE.Group();
      grp.position.set(x, -2.0, z);
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.28, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.7 })
      );
      tower.position.y = 1.6;
      grp.add(tower);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshBasicMaterial({ color: hex }));
      orb.position.y = 3.5;
      grp.add(orb);
      const lbl = makeCh5Tag(title, sub, hex, 2.55, 0.78);
      lbl.mesh.position.set(0, 4.35, 0);
      grp.add(lbl.mesh);
      const rings = [];
      for (let k = 0; k < 3; k++) {
        const rm = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0, side: THREE.DoubleSide });
        const rr = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 48), rm);
        rr.rotation.x = -Math.PI / 2;
        rr.position.y = 0.08;
        grp.add(rr);
        rings.push({ mesh: rr, mat: rm, phase: k / 3 });
      }
      gNet.add(grp);
      return { grp, orb, rings, lbl };
    };
    const b2002 = makeBeacon(-2.8, -1.2, 0x3a84cc, "#6cb4f5", "2002.03 · 新语丝", "首次网络公开");
    const b2005 = makeBeacon(2.4, 0.2, 0xc84b31, "#ff7e66", "2005.11 · 天涯", "《天妒红颜》刷屏");
    const bridgeArc = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-2.8, 1.5, -1.2),
          new THREE.Vector3(-0.2, 3.1, -0.5),
          new THREE.Vector3(2.4, 1.5, 0.2)
        ).getPoints(32)
      ),
      new THREE.LineBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.7 })
    );
    gNet.add(bridgeArc);

    // ACT 2: 2005.12.30 Statement Lab Flask ("桌面已配好铊溶液")
    const gFlask = new THREE.Group();
    gFlask.visible = false;
    scene.add(gFlask);

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.16, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x131c28, roughness: 0.4, metalness: 0.6 })
    );
    bench.position.set(0, -1.25, 0);
    gFlask.add(bench);
    const benchE = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(6.8, 0.16, 3.0)), new THREE.LineBasicMaterial({ color: 0x4ca6ff, transparent: true, opacity: 0.55 }));
    benchE.position.copy(bench.position);
    gFlask.add(benchE);

    const flaskGrp = new THREE.Group();
    flaskGrp.position.set(0, -1.16, 0);
    gFlask.add(flaskGrp);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xaad6ff, emissive: 0x16385c, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.36 });
    const fCone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.15, 1.85, 32, 1, false), glassMat);
    fCone.position.y = 0.92;
    flaskGrp.add(fCone);
    const fNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 24, 1, true), glassMat);
    fNeck.position.y = 2.18;
    flaskGrp.add(fNeck);
    const fLip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 10, 28), new THREE.MeshBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0.85 }));
    fLip.rotation.x = Math.PI / 2;
    fLip.position.y = 2.54;
    flaskGrp.add(fLip);
    const liqMat = new THREE.MeshStandardMaterial({ color: 0x3a84cc, emissive: 0x1c5999, roughness: 0.2, metalness: 0.3, transparent: true, opacity: 0.8 });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.06, 0.85, 32), liqMat);
    liq.position.y = 0.44;
    flaskGrp.add(liq);
    const fHalo = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.44, 48), new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    fHalo.rotation.x = -Math.PI / 2;
    fHalo.position.y = 0.02;
    flaskGrp.add(fHalo);
    const flaskTag = makeCh5Tag("2005.12.30 · 孙维声明", "桌面已配好铊溶液 · 否认唯一接触", "#6cb4f5", 3.4, 0.84);
    flaskTag.mesh.position.set(0, 2.08, 0);
    gFlask.add(flaskTag.mesh);

    // ACT 3-4: 31-Student Class Constellation Physically Splitting into 4 Clusters!
    const gClass = new THREE.Group();
    gClass.visible = false;
    scene.add(gClass);

    const students = [];
    // 0..5: 6 support (crimson-amber, left-front)
    // 6..10: 5 boys (blue, right-front)
    // 11: 1 Tong Yufeng (gold beacon, center-front)
    // 12..30: 19 silent (slate gray, deep background arc)
    for (let i = 0; i < 31; i++) {
      const ang0 = (i / 31) * Math.PI * 2;
      const r0 = 3.1;
      const startPos = new THREE.Vector3(Math.cos(ang0) * r0, -0.45, Math.sin(ang0) * r0 * 0.72);
      let group = "silent";
      let targetPos = new THREE.Vector3();
      let col = 0x526175;
      let em = 0x121822;
      if (i < 6) {
        group = "support";
        const row = Math.floor(i / 3);
        const k = i % 3;
        targetPos.set(-4.1 + k * 0.95, -0.35 + row * 0.15, 0.8 + row * 0.9);
        col = 0xd94b32;
        em = 0x6b1b10;
      } else if (i < 11) {
        group = "boys";
        const k = i - 6;
        targetPos.set(2.35 + (k % 3) * 0.95, -0.35, 0.8 + Math.floor(k / 3) * 0.95);
        col = 0x3a84cc;
        em = 0x103357;
      } else if (i === 11) {
        group = "tong";
        targetPos.set(0, 0.25, 2.15);
        col = 0xf5b951;
        em = 0x8a540d;
      } else {
        group = "silent";
        const k = i - 12;
        const sa = ch5Lerp(-Math.PI * 0.85, -Math.PI * 0.15, k / 18);
        targetPos.set(Math.cos(sa) * 5.2, -0.85, Math.sin(sa) * 2.8 - 1.5);
      }
      const h = group === "tong" ? 2.1 : group === "silent" ? 0.95 : 1.45;
      const geo = new THREE.BoxGeometry(group === "tong" ? 0.56 : 0.42, h, group === "tong" ? 0.56 : 0.42);
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: em, roughness: 0.32, metalness: 0.55, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      const edgeMat = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      mesh.position.copy(startPos);
      gClass.add(mesh);
      students.push({ mesh, mat, edgeMat, startPos, targetPos, group, h, idx: i });
    }

    const supTag = makeCh5Tag("约 6 人 · 集中力挺", "亲密同学", "#ff7e66", 2.25, 0.7);
    supTag.mesh.position.set(-3.15, 1.4, 1.2);
    gClass.add(supTag.mesh);
    const boyTag = makeCh5Tag("4–5 男生 · 不信作案", "凭印象实名", "#6cb4f5", 2.4, 0.7);
    boyTag.mesh.position.set(3.25, 1.4, 1.2);
    gClass.add(boyTag.mesh);
    const tongTag = makeCh5Tag("童宇峰 · 实名质疑", "“以事实说明”", "#f5c469", 2.55, 0.74);
    tongTag.mesh.position.set(0, 2.05, 2.15);
    gClass.add(tongTag.mesh);
    const silTag = makeCh5Tag("过半同学 · 沉默", "物化2班 31人", "#9aa6b8", 2.35, 0.7);
    silTag.mesh.position.set(0, 1.15, -4.1);
    gClass.add(silTag.mesh);

    // Breach laser slash across the constellation on act4 ("邮件门")
    const breachMat = new THREE.LineBasicMaterial({ color: 0xff4b36, transparent: true, opacity: 0 });
    const breachLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-6.2, 2.2, 2.6),
        new THREE.Vector3(-1.4, 0.6, 2.4),
        new THREE.Vector3(1.1, 1.1, 2.4),
        new THREE.Vector3(6.2, -0.8, 2.6),
      ]),
      breachMat
    );
    gClass.add(breachLine);

    return function render(t) {
      updateDust(t);
      const in1 = t < ts.act2;
      const in2 = t >= ts.act2 && t < ts.act3;
      const in3 = t >= ts.act3;
      gNet.visible = in1;
      gFlask.visible = in2;
      gClass.visible = in3;

      if (in1) {
        const t2005U = ch5Smooth(ts.tianya - 0.5, ts.tianya + 1.4, t);
        camera.position.set(ch5Lerp(-2.0, 1.4, t2005U), ch5Lerp(2.3, 2.0, t2005U), ch5Lerp(9.2, 8.2, t2005U));
        camera.lookAt(ch5Lerp(-1.8, 0.6, t2005U), 0.5, -0.5);
        b2002.orb.rotation.y = t * 1.1;
        b2005.orb.rotation.y = -t * 1.4;
        b2005.grp.scale.setScalar(ch5Lerp(0.01, 1.0, easeInOut(t2005U)));
        bridgeArc.material.opacity = t2005U * 0.75;
        b2002.rings.forEach((r) => {
          const cy = (t * 0.45 + r.phase) % 1;
          r.mesh.scale.setScalar(1 + cy * 5.2);
          r.mat.opacity = (1 - cy) * 0.55;
        });
        b2005.rings.forEach((r) => {
          const cy = (t * 0.7 + r.phase) % 1;
          r.mesh.scale.setScalar(1 + cy * 7.5);
          r.mat.opacity = t2005U * (1 - cy) * 0.72;
        });
      } else if (in2) {
        const u = clamp((t - ts.act2) / Math.max(1, ts.act3 - ts.act2), 0, 1);
        const enterU = ch5Smooth(ts.act2, ts.act2 + 0.9, t);
        camera.position.set(Math.sin(u * 1.4) * 1.4, ch5Lerp(1.5, 1.0, enterU), ch5Lerp(8.8, 7.2, u));
        camera.lookAt(0, 0.2, 0);
        flaskGrp.rotation.y = t * 0.36;
        fHalo.scale.setScalar(1 + 0.08 * Math.sin(t * 2.8));
        liqMat.opacity = 0.74 + 0.12 * Math.sin(t * 2.2);
        flaskTag.mat.opacity = enterU;
      } else {
        const splitU = ch5Smooth(ts.gSupport - 0.5, ts.gSupport + 1.8, t);
        const boysU = ch5Smooth(ts.gBoys - 0.4, ts.gBoys + 1.2, t);
        const tongU = ch5Smooth(ts.gTong - 0.4, ts.gTong + 1.2, t);
        const silU = ch5Smooth(ts.gSilent - 0.4, ts.gSilent + 1.2, t);
        const breachU = ch5Smooth(ts.act4 - 0.3, ts.act4 + 1.2, t);

        camera.position.set(Math.sin((t - ts.act3) * 0.12) * 1.2, ch5Lerp(3.6, 2.2, tongU), ch5Lerp(11.4, 9.4, splitU));
        camera.lookAt(0, 0.2, 0.3);

        students.forEach((s) => {
          let moveU = splitU;
          if (s.group === "boys") moveU = Math.max(splitU * 0.5, boysU);
          if (s.group === "tong") moveU = Math.max(splitU * 0.4, tongU);
          if (s.group === "silent") moveU = Math.max(splitU * 0.6, silU);
          const eu = easeInOut(moveU);
          s.mesh.position.lerpVectors(s.startPos, s.targetPos, eu);
          if (s.group === "tong") {
            s.mesh.position.y += Math.sin(t * 2.4) * 0.08 * tongU;
            s.mesh.scale.setScalar(1 + tongU * 0.22);
          }
          if (breachU > 0.01) {
            s.mesh.position.x += (s.idx % 2 === 0 ? -1 : 1) * breachU * 0.65;
            s.mesh.rotation.z = (s.idx % 2 === 0 ? -1 : 1) * breachU * 0.18;
          }
          s.mat.opacity = s.group === "silent" ? ch5Lerp(0.85, 0.32, silU) : 0.9;
        });

        supTag.mat.opacity = splitU * (1 - breachU);
        boyTag.mat.opacity = boysU * (1 - breachU);
        tongTag.mat.opacity = tongU * (1 - breachU);
        silTag.mat.opacity = silU * (1 - breachU);
        breachMat.opacity = breachU * (0.75 + 0.25 * Math.sin(t * 9.0));
      }
      return { scene, camera };
    };
  }

  // =========================================================================
  // CH5-S16B: 2006—2008 Mail Intercept -> 9-Role 3D Matrix -> Draft Diff -> Li Shusen -> 2007/2008 Vault
  // =========================================================================
  function buildCh5S16BEmailgate(opts) {
    const { scene, camera, updateDust } = makeCh5BaseStage(20060129);
    const ts = opts.ts || {
      hack: 15, gmail: 25,
      act2: 36, roles: 48, rules: 65,
      act3: 85, diff: 96,
      act4: 125, lss: 132,
      act5: 145, docs2008: 156, spark2013: 174,
    };

    // ACT 1: Intercepted 6-Node Mail Ring + Hacker Node + Envelope Burst
    const gMail = new THREE.Group();
    scene.add(gMail);
    const ringNodes = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const mat = new THREE.MeshStandardMaterial({ color: 0xe2872c, emissive: 0x5c2e0a, roughness: 0.3, metalness: 0.6 });
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
      m.position.set(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 1.9);
      gMail.add(m);
      ringNodes.push({ mesh: m, mat, a });
    }
    const ringCircle = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.025, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.55 })
    );
    ringCircle.rotation.x = Math.PI / 2;
    ringCircle.position.y = 0.2;
    gMail.add(ringCircle);

    const hackerNode = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: 0xd94b32, emissive: 0x8f1a0d, roughness: 0.2, metalness: 0.7 })
    );
    hackerNode.position.set(-3.55, 1.35, 0.2);
    gMail.add(hackerNode);
    const hackerTag = makeCh5Tag("黑客“追铊”", "攻破邮箱 · 截获通信", "#ff7e66", 2.4, 0.72);
    hackerTag.mesh.position.set(-3.25, 2.28, 0.2);
    gMail.add(hackerTag.mesh);

    const pierceMat = new THREE.LineBasicMaterial({ color: 0xff523b, transparent: true, opacity: 0 });
    gMail.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.55, 1.35, 0.2), new THREE.Vector3(-2.3, 0.2, 0)]),
        pierceMat
      )
    );

    const eRng = mulberry32(20060129);
    const envelopes = [];
    for (let i = 0; i < 24; i++) {
      const em = new THREE.MeshStandardMaterial({ color: 0xf4e8d2, emissive: 0x5c3614, roughness: 0.4, transparent: true, opacity: 0 });
      const env = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), em);
      gMail.add(env);
      envelopes.push({ mesh: env, mat: em, vx: (eRng() - 0.5) * 7.2, vy: (eRng() - 0.3) * 4.2, vz: (eRng() - 0.5) * 4.5, spd: 0.8 + eRng() * 1.4 });
    }

    // ACT 2: 3x3 Rotating Role Matrix + 3 Holographic Discipline Bars
    const gMatrix = new THREE.Group();
    gMatrix.visible = false;
    scene.add(gMatrix);
    const roleSpecs = [
      ["大学同班", "核心跟帖", "#ff7e66"],
      ["高中同学", "侧面声援", "#f0a44d"],
      ["旁观者", "理性路人", "#6cb4f5"],
      ["社团人", "民乐/校内", "#f0a44d"],
      ["清华校友", "身份背书", "#6cb4f5"],
      ["长辈熟人", "家庭印象", "#f0a44d"],
      ["须立刻跟帖", "第一时间", "#ff7e66"],
      ["旧号 · 多IP", "多马甲", "#ff7e66"],
      ["非自家电脑", "规避追踪", "#6cb4f5"],
    ];
    const roleTiles = roleSpecs.map((rs, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const grp = new THREE.Group();
      grp.position.set((col - 1) * 2.7, (1 - row) * 1.25 + 0.35, -0.8);
      const tag = makeCh5Tag(rs[0], rs[1], rs[2], 2.35, 0.92);
      grp.add(tag.mesh);
      gMatrix.add(grp);
      return { grp, tag, idx };
    });

    const ruleSpecs = [
      ["先核对 · 绝不自相矛盾", "#ff7e66", 1.35],
      ["不透露现生活与工作", "#f0a44d", 0.2],
      ["统一口径：和睦 / 朴实 / 少回寝", "#6cb4f5", -0.95],
    ];
    const ruleBars = ruleSpecs.map((r, i) => {
      const tag = makeCh5Tag(r[0], "纪律模板", r[1], 5.4, 0.86);
      tag.mesh.position.set(0, r[2], 0.4);
      tag.mat.opacity = 0;
      gMatrix.add(tag.mesh);
      return { tag, i };
    });

    // ACT 3: Dual 3D Translucent Glass Manuscripts (初稿 97.3.25 -> 定稿 97.3)
    const gDiff = new THREE.Group();
    gDiff.visible = false;
    scene.add(gDiff);
    const leftDoc = new THREE.Group();
    leftDoc.position.set(-2.55, 0.25, 0);
    leftDoc.rotation.y = 0.22;
    gDiff.add(leftDoc);
    const dGeo = new THREE.BoxGeometry(3.6, 4.2, 0.12);
    leftDoc.add(new THREE.Mesh(dGeo, new THREE.MeshStandardMaterial({ color: 0x261214, emissive: 0x160809, roughness: 0.35, metalness: 0.5, transparent: true, opacity: 0.88 })));
    leftDoc.add(new THREE.LineSegments(new THREE.EdgesGeometry(dGeo), new THREE.LineBasicMaterial({ color: 0xff6b52, transparent: true, opacity: 0.85 })));
    const ld1 = makeCh5Tag("声明 · 初稿", "精确日期曝光", "#ff7e66", 3.2, 0.88);
    ld1.mesh.position.set(0, 1.32, 0.08);
    leftDoc.add(ld1.mesh);
    const ld2 = makeCh5Tag("97 年 3 月 25 日", "致信市公安局长", "#ff7e66", 3.2, 0.95);
    ld2.mesh.position.set(0, 0.1, 0.08);
    leftDoc.add(ld2.mesh);
    const ld3 = makeCh5Tag("97 年 5 月", "上书国家领导人", "#f0a44d", 3.2, 0.92);
    ld3.mesh.position.set(0, -1.1, 0.08);
    leftDoc.add(ld3.mesh);

    const rightDoc = new THREE.Group();
    rightDoc.position.set(2.55, 0.25, 0);
    rightDoc.rotation.y = -0.22;
    gDiff.add(rightDoc);
    rightDoc.add(new THREE.Mesh(dGeo, new THREE.MeshStandardMaterial({ color: 0x101d2e, emissive: 0x08101c, roughness: 0.35, metalness: 0.5, transparent: true, opacity: 0.88 })));
    rightDoc.add(new THREE.LineSegments(new THREE.EdgesGeometry(dGeo), new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.85 })));
    const rd1 = makeCh5Tag("声明 · 正式定稿", "模糊化修改", "#6cb4f5", 3.2, 0.88);
    rd1.mesh.position.set(0, 1.32, 0.08);
    rightDoc.add(rd1.mesh);
    const rd2 = makeCh5Tag("“97 年 3 月” / “不久”", "删去精确日", "#6cb4f5", 3.2, 0.95);
    rd2.mesh.position.set(0, 0.1, 0.08);
    rightDoc.add(rd2.mesh);
    const rd3 = makeCh5Tag("“广泛讲述才听到”", "新增来源解释", "#f0a44d", 3.2, 0.92);
    rd3.mesh.position.set(0, -1.1, 0.08);
    rightDoc.add(rd3.mesh);

    const scanBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 4.4),
      new THREE.MeshBasicMaterial({ color: 0xff6b52, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    scanBeam.position.set(0, 0.25, 0.4);
    gDiff.add(scanBeam);

    // ACT 4-5: Deep Archive Vault Pillars + Closing Heavy Doors + 2013 Crimson Ignition Spark
    const gVault = new THREE.Group();
    gVault.visible = false;
    scene.add(gVault);
    const pillars = [];
    for (let i = 0; i < 6; i++) {
      const z = -2 - i * 3.4;
      for (const sx of [-4.6, 4.6]) {
        const p = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 6.2, 0.55),
          new THREE.MeshStandardMaterial({ color: 0x151e2c, emissive: 0x0a111a, roughness: 0.4, metalness: 0.6 })
        );
        p.position.set(sx, 0.8, z);
        gVault.add(p);
        pillars.push(p);
      }
    }
    const doorL = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 5.6, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x111722, emissive: 0x080c12, roughness: 0.45, metalness: 0.7 })
    );
    doorL.position.set(-4.2, 0.6, -4.5);
    gVault.add(doorL);
    const doorR = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 5.6, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x111722, emissive: 0x080c12, roughness: 0.45, metalness: 0.7 })
    );
    doorR.position.set(4.2, 0.6, -4.5);
    gVault.add(doorR);
    const sparkOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 1),
      new THREE.MeshBasicMaterial({ color: 0xff5a3d, transparent: true, opacity: 0 })
    );
    sparkOrb.position.set(0, 0.4, -3.5);
    gVault.add(sparkOrb);
    const sparkRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.035, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xff7e66, transparent: true, opacity: 0 })
    );
    sparkRing.position.set(0, 0.4, -3.5);
    gVault.add(sparkRing);

    return function render(t) {
      updateDust(t);
      const in1 = t < ts.act2;
      const in2 = t >= ts.act2 && t < ts.act3;
      const in3 = t >= ts.act3 && t < ts.act4;
      const in45 = t >= ts.act4;
      gMail.visible = in1;
      gMatrix.visible = in2;
      gDiff.visible = in3;
      gVault.visible = in45;

      if (in1) {
        const hackU = ch5Smooth(ts.hack - 0.5, ts.hack + 1.4, t);
        const gmailU = ch5Smooth(ts.gmail - 0.4, ts.gmail + 1.5, t);
        camera.position.set(Math.sin(t * 0.14) * 1.1, 2.15, ch5Lerp(10.6, 9.4, hackU));
        camera.lookAt(-0.45, 0.45, 0);

        ringNodes.forEach((n, idx) => {
          const ang = n.a + t * 0.28;
          const shiftX = gmailU * 2.2;
          n.mesh.position.set(Math.cos(ang) * 2.5 + shiftX, 0.2 + Math.sin(t * 1.8 + idx) * 0.12, Math.sin(ang) * 1.9);
          n.mesh.rotation.y = t * 0.8;
          n.mat.color.setHex(gmailU > 0.5 ? 0x4ca6ff : 0xe2872c);
          n.mat.emissive.setHex(gmailU > 0.5 ? 0x10355c : 0x5c2e0a);
        });
        ringCircle.position.x = gmailU * 2.2;
        ringCircle.material.color.setHex(gmailU > 0.5 ? 0x4ca6ff : 0xf0a44d);
        hackerNode.rotation.y = -t * 1.2;
        hackerNode.scale.setScalar(ch5Lerp(0.01, 1.0, hackU));
        hackerTag.mat.opacity = hackU;
        pierceMat.opacity = hackU * (1 - gmailU * 0.85) * (0.65 + 0.35 * Math.sin(t * 10));

        envelopes.forEach((e) => {
          const burst = ch5Smooth(ts.hack + 0.5, ts.hack + 4.5, t);
          e.mat.opacity = burst * 0.82;
          e.mesh.position.set(e.vx * burst, 0.2 + e.vy * burst + Math.sin(t * e.spd) * 0.2, e.vz * burst);
          e.mesh.rotation.x = t * e.spd;
          e.mesh.rotation.y = t * e.spd * 0.7;
        });
      } else if (in2) {
        const rulesU = ch5Smooth(ts.rules - 0.5, ts.rules + 1.2, t);
        camera.position.set(Math.sin((t - ts.act2) * 0.18) * 1.2, 0.55, ch5Lerp(9.8, 8.6, rulesU));
        camera.lookAt(0, 0.25, 0);

        roleTiles.forEach((rt) => {
          const rev = ch5Smooth(ts.roles - 1.0 + rt.idx * 1.0, ts.roles + rt.idx * 1.0 + 0.8, t);
          const tileOp = rev * (1 - rulesU * 0.85);
          rt.grp.visible = tileOp > 0.01;
          rt.grp.scale.setScalar(ch5Lerp(0.65, 1.0, rev));
          rt.grp.position.z = ch5Lerp(-2.5, -0.8, rev) - rulesU * 2.8;
          rt.tag.mat.opacity = tileOp;
          rt.grp.rotation.y = Math.sin(t * 0.6 + rt.idx) * 0.08;
        });
        ruleBars.forEach((rb) => {
          const rv = ch5Smooth(ts.rules + rb.i * 3.0, ts.rules + rb.i * 3.0 + 1.0, t);
          rb.tag.mesh.visible = rv > 0.01;
          rb.tag.mat.opacity = rv;
          rb.tag.mesh.position.x = ch5Lerp(1.6, 0, easeInOut(rv));
        });
      } else if (in3) {
        const diffU = ch5Smooth(ts.diff - 0.4, ts.diff + 1.6, t);
        const u = clamp((t - ts.act3) / Math.max(1, ts.act4 - ts.act3), 0, 1);
        camera.position.set(Math.sin(u * 1.5) * 0.9, 0.45, ch5Lerp(9.6, 8.4, diffU));
        camera.lookAt(0, 0.25, 0);
        leftDoc.position.y = 0.25 + Math.sin(t * 1.3) * 0.06;
        rightDoc.position.y = 0.25 + Math.cos(t * 1.3) * 0.06;
        rightDoc.scale.setScalar(ch5Lerp(0.75, 1.0, easeInOut(diffU)));
        scanBeam.position.x = Math.sin((t - ts.act3) * 0.9) * 3.6;
        scanBeam.material.opacity = 0.28 + 0.25 * Math.sin(t * 5);
      } else {
        const closeU = ch5Smooth(ts.docs2008 - 0.5, ts.docs2008 + 3.0, t);
        const sparkU = ch5Smooth(ts.spark2013 - 0.4, ts.spark2013 + 2.2, t);
        const u = clamp((t - ts.act4) / Math.max(1, (opts.duration || 195) - ts.act4), 0, 1);
        camera.position.set(Math.sin(u * 1.6) * 0.7, 0.9, ch5Lerp(8.8, 6.4, u));
        camera.lookAt(0, 0.5, -4.5);

        doorL.position.x = ch5Lerp(-4.8, -2.18, easeInOut(closeU));
        doorR.position.x = ch5Lerp(4.8, 2.18, easeInOut(closeU));
        sparkOrb.material.opacity = sparkU;
        sparkOrb.scale.setScalar(ch5Lerp(0.1, 2.2, sparkU));
        sparkOrb.rotation.y = t * 2.5;
        sparkRing.material.opacity = sparkU * 0.85;
        sparkRing.scale.setScalar(ch5Lerp(0.4, 4.6, sparkU));
      }
      return { scene, camera };
    };
  }

  // =========================================================================
  // CH5-S17: 2013 Spring Vortex -> Cross-Verify Prism -> 2 Barriers -> 5 Police Pillars -> 2018 Hair Filament
  // =========================================================================
  function buildCh5S17Storm2013(opts) {
    const { scene, camera, updateDust } = makeCh5BaseStage(20130508);
    const ts = opts.ts || {
      quote22: 14, act2: 26, act3: 45, b2: 63,
      act4: 75, p1: 86, p2: 92, p3: 98, p4: 103, p5: 109,
      act5: 115, hair: 132,
    };

    // Storm Vortex Particles (active in Acts 1-3, softens in Act 4-5)
    const vRng = mulberry32(20130418);
    const V_N = 360;
    const vPos = new Float32Array(V_N * 3);
    const vCol = new Float32Array(V_N * 3);
    const vMeta = [];
    for (let i = 0; i < V_N; i++) {
      const r = 1.6 + vRng() * 5.4;
      const a = vRng() * Math.PI * 2;
      const y = (vRng() - 0.5) * 7.5;
      const isRed = vRng() > 0.48;
      vCol[i * 3] = isRed ? 0.94 : 0.3;
      vCol[i * 3 + 1] = isRed ? 0.36 : 0.64;
      vCol[i * 3 + 2] = isRed ? 0.24 : 0.96;
      vMeta.push({ r, a, y, spd: 0.6 + vRng() * 1.4 });
    }
    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute("position", new THREE.BufferAttribute(vPos, 3));
    vGeo.setAttribute("color", new THREE.BufferAttribute(vCol, 3));
    const vMat = new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending });
    const vortex = new THREE.Points(vGeo, vMat);
    scene.add(vortex);

    // ACT 2: Cross-Verification Data Prism (3 sources converging on central crystal)
    const gPrism = new THREE.Group();
    gPrism.visible = false;
    scene.add(gPrism);
    const prismCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({ color: 0x4ca6ff, emissive: 0x164a80, roughness: 0.18, metalness: 0.75, transparent: true, opacity: 0.88 })
    );
    prismCore.position.set(0, 0.35, 0);
    gPrism.add(prismCore);
    const prismWire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.22, 0)), new THREE.LineBasicMaterial({ color: 0xf0a44d, transparent: true, opacity: 0.85 }));
    prismWire.position.copy(prismCore.position);
    gPrism.add(prismWire);

    const srcSpecs = [
      { pos: [-3.65, 1.55, -0.5], title: "追铊致信《南都》", sub: "更多通信细节", hex: "#ff7e66" },
      { pos: [3.65, 1.55, -0.5], title: "天涯泄露数据", sub: "账号邮箱吻合", hex: "#6cb4f5" },
      { pos: [0, -1.05, 0.3], title: "童宇峰公开证实", sub: "邮件纲要属实", hex: "#f0a44d" },
    ];
    const srcNodes = srcSpecs.map((sp, i) => {
      const tag = makeCh5Tag(sp.title, sp.sub, sp.hex, 2.55, 0.78);
      tag.mesh.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
      gPrism.add(tag.mesh);
      const bm = new THREE.LineBasicMaterial({ color: sp.hex, transparent: true, opacity: 0.8 });
      gPrism.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...sp.pos), new THREE.Vector3(0, 0.35, 0)]), bm));
      return { tag, bm, i };
    });

    // ACT 3: Two Rationality Laser Barriers + Shattering Rumor Shards
    const gBarriers = new THREE.Group();
    gBarriers.visible = false;
    scene.add(gBarriers);
    const makeBarrier = (x, hex, title, sub) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0.25, 0);
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 3.4, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x101c2c, emissive: 0x0a1524, roughness: 0.25, metalness: 0.6, transparent: true, opacity: 0.72 })
      );
      grp.add(wall);
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.8, 3.4, 0.12)), new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.9 })));
      const tag = makeCh5Tag(title, sub, hex, 3.45, 0.96);
      tag.mesh.position.set(0, 0.1, 0.1);
      grp.add(tag.mesh);
      gBarriers.add(grp);
      return grp;
    };
    const bar1 = makeBarrier(-2.45, "#6cb4f5", "边界 ① · 无法定罪", "组织洗白 ≠ 直接罪证");
    const bar2 = makeBarrier(2.45, "#ff7e66", "边界 ② · 谣言反噬", "咖啡杯 / 指纹失实失焦");

    // ACT 4: 5 Solemn Vertical Pillars for @平安北京 5 Core Points
    const gPillars = new THREE.Group();
    gPillars.visible = false;
    scene.add(gPillars);
    const pPillars = [];
    for (let i = 0; i < 5; i++) {
      const col = i === 0 || i === 2 || i === 3 ? 0xc84b31 : 0x3a84cc;
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.65, transparent: true, opacity: 0.35 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.2, 0.42), mat);
      mesh.position.set(-1.2 + i * 1.45, -2.0, -3.4);
      gPillars.add(mesh);
      pPillars.push({ mesh, mat, i });
    }

    // ACT 5: Luminous 3D Microscopic Hair Filament Rising + Cyan Laser Scan (Teaser into Ch6!)
    const gHair = new THREE.Group();
    gHair.visible = false;
    scene.add(gHair);
    const hairCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.8, -0.5, -0.4),
      new THREE.Vector3(-1.8, 0.15, 0.2),
      new THREE.Vector3(1.6, -0.1, -0.1),
      new THREE.Vector3(4.8, 0.45, 0.3),
    ]);
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xe6c88a, emissive: 0x5c4218, roughness: 0.22, metalness: 0.72, transparent: true, opacity: 0 });
    const hairTube = new THREE.Mesh(new THREE.TubeGeometry(hairCurve, 80, 0.085, 16, false), hairMat);
    gHair.add(hairTube);
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x56d8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const laserCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 4.2, 20, 1, true), laserMat);
    laserCone.position.set(-3, 2.2, 0);
    gHair.add(laserCone);

    return function render(t) {
      updateDust(t);
      const in1 = t < ts.act2;
      const in2 = t >= ts.act2 && t < ts.act3;
      const in3 = t >= ts.act3 && t < ts.act4;
      const in4 = t >= ts.act4 && t < ts.act5;
      const in5 = t >= ts.act5;

      gPrism.visible = in2;
      gBarriers.visible = in3;
      gPillars.visible = in4;
      gHair.visible = in5;

      // Vortex animates smoothly, dims during official statement & aftermath
      const vOp = in1 ? (t < ts.quote22 ? 0.85 : 0.36) : in2 ? 0.32 : in3 ? 0.48 : 0.14;
      vMat.opacity = vOp;
      const arr = vGeo.attributes.position.array;
      for (let i = 0; i < V_N; i++) {
        const m = vMeta[i];
        const ang = m.a + t * (in1 ? 0.55 : 0.22) * m.spd;
        arr[i * 3] = Math.cos(ang) * m.r * 1.25;
        arr[i * 3 + 1] = m.y + Math.sin(t * 0.45 + m.a) * 0.35;
        arr[i * 3 + 2] = Math.sin(ang) * m.r * 1.15 - 3.2;
      }
      vGeo.attributes.position.needsUpdate = true;

      if (in1) {
        const u = clamp(t / Math.max(1, ts.act2), 0, 1);
        camera.position.set(Math.sin(u * 1.5) * 1.1, 0.8, ch5Lerp(9.8, 8.2, u));
        camera.lookAt(0, 0.3, -1.5);
      } else if (in2) {
        const u = clamp((t - ts.act2) / Math.max(1, ts.act3 - ts.act2), 0, 1);
        camera.position.set(Math.sin(u * 1.6) * 1.3, 1.0, ch5Lerp(9.6, 8.0, u));
        camera.lookAt(0, 0.3, 0);
        prismCore.rotation.y = t * 0.7;
        prismWire.rotation.y = -t * 0.5;
        srcNodes.forEach((n) => {
          const rv = ch5Smooth(ts.act2 + n.i * 3.0, ts.act2 + n.i * 3.0 + 1.0, t);
          n.tag.mat.opacity = rv;
          n.bm.opacity = rv * 0.85;
        });
      } else if (in3) {
        const b1U = ch5Smooth(ts.act3, ts.act3 + 1.1, t);
        const b2U = ch5Smooth(ts.b2 - 0.5, ts.b2 + 1.1, t);
        camera.position.set(ch5Lerp(-1.1, 0.9, b2U), 0.75, 9.2);
        camera.lookAt(0, 0.25, 0);
        bar1.position.y = ch5Lerp(-3.2, 0.25, easeInOut(b1U));
        bar2.position.y = ch5Lerp(-3.2, 0.25, easeInOut(b2U));
        bar1.rotation.y = 0.16;
        bar2.rotation.y = -0.16;
      } else if (in4) {
        const u = clamp((t - ts.act4) / Math.max(1, ts.act5 - ts.act4), 0, 1);
        camera.position.set(ch5Lerp(0.4, 1.4, u), 1.1, 9.0);
        camera.lookAt(1.0, 0.3, -2.8);
        const pTimes = [ts.p1, ts.p2, ts.p3, ts.p4, ts.p5];
        pPillars.forEach((pp) => {
          const lit = ch5Smooth(pTimes[pp.i] - 0.4, pTimes[pp.i] + 0.8, t);
          pp.mesh.position.y = ch5Lerp(-3.8, 0.1, easeInOut(lit));
          pp.mat.opacity = ch5Lerp(0.15, 0.82, lit);
          pp.mat.emissiveIntensity = ch5Lerp(0.1, 0.55, lit);
        });
      } else {
        const hairU = ch5Smooth(ts.hair - 0.5, ts.hair + 2.2, t);
        const scanU = ch5Smooth(ts.hair + 1.0, (opts.duration || 148) - 1.0, t);
        camera.position.set(ch5Lerp(0, 0.8, hairU), 0.8, ch5Lerp(9.4, 7.2, hairU));
        camera.lookAt(0, 0.15, 0);
        hairMat.opacity = hairU * 0.96;
        hairTube.rotation.x = Math.sin(t * 0.5) * 0.08;
        const pt = hairCurve.getPoint(clamp(scanU, 0, 1));
        laserCone.position.set(pt.x, pt.y + 2.1, pt.z);
        laserMat.opacity = hairU * (0.45 + 0.2 * Math.sin(t * 8));
      }
      return { scene, camera };
    };
  }

  // =========================================================================
  // SCENE 18: S21 5-Act Forensic Chasm & Objective Profiling Convergence
  // Dedicated to redesigned S21 (leaves "truth-chasm" untouched for S24).
  // Act 0 (Prologue): Wide canyon overview (Science Left vs Law Right)
  // Act 1A: Left 3D mass-spec ridge illuminated peak-by-peak
  // Act 1B: 3D borosilicate Tl reagent flask + atomic orbital (Lab access)
  // Act 1C: Contracting concentric room-radius radar + untouched outer nodes
  // Act 1D: Spring escalation crimson cluster + sleek hollow silhouette aperture
  // Act 2: Right 3D gold judicial scales + 1994.09/11 pillars + dissolving bottle
  // Act 3: Central YZ crimson legal threshold veil halting blue inference arcs
  // Act 4: Deep chasm push with moody dimmed flanks for frameless final quote
  // =========================================================================
  function buildS21BoundaryProfile(opts = {}) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x06090f, 0.026);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 130);

    const ts = Object.assign(
      {
        act1: 6.95,
        profile: 17.0,
        l1: 22.51,
        l2: 35.28,
        l3: 49.79,
        escalate: 58.0,
        thirtyYr: 62.25,
        act2: 74.44,
        septNov: 84.77,
        noPrint: 95.63,
        act3: 101.31,
        paradox: 112.62,
        quote: 115.94,
        chasm: 124.62,
      },
      opts.ts || {}
    );

    const lerp = (a, b, u) => a + (b - a) * u;
    const smoothstep = (e0, e1, x) => {
      const u = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
      return u * u * (3 - 2 * u);
    };

    // Lighting
    const ambLight = new THREE.AmbientLight(0x28374d, 1.5);
    scene.add(ambLight);
    const topKey = new THREE.DirectionalLight(0xdcebff, 1.5);
    topKey.position.set(0, 12, 8);
    scene.add(topKey);

    const lLeftNear = new THREE.PointLight(0x3a84cc, 30, 30);
    lLeftNear.position.set(-5.2, 3.4, 2.2);
    scene.add(lLeftNear);
    const lLeftFar = new THREE.PointLight(0x2868b0, 18, 26);
    lLeftFar.position.set(-4.8, 2.0, -8.5);
    scene.add(lLeftFar);

    const lRightNear = new THREE.PointLight(0xc84b31, 28, 30);
    lRightNear.position.set(5.2, 3.4, 2.2);
    scene.add(lRightNear);
    const lRightFar = new THREE.PointLight(0xe2872c, 20, 26);
    lRightFar.position.set(4.8, 2.2, -8.5);
    scene.add(lRightFar);

    const abyssGlow = new THREE.PointLight(0x9a301e, 20, 22);
    abyssGlow.position.set(0, -2.9, -2.5);
    scene.add(abyssGlow);

    const CHASM_HALF = 2.0;
    const DECK_Y = -1.18;
    const FLOOR_Y = -3.85;

    // 0. Horizon Dual-Hue Backdrop
    const horizonCanvas = document.createElement("canvas");
    horizonCanvas.width = 512;
    horizonCanvas.height = 256;
    const hCtx = horizonCanvas.getContext("2d");
    const gBlue = hCtx.createRadialGradient(150, 195, 10, 150, 195, 195);
    gBlue.addColorStop(0, "rgba(58, 132, 204, 0.30)");
    gBlue.addColorStop(0.55, "rgba(28, 72, 128, 0.10)");
    gBlue.addColorStop(1, "rgba(0, 0, 0, 0)");
    hCtx.fillStyle = gBlue;
    hCtx.fillRect(0, 0, 512, 256);
    const gCrim = hCtx.createRadialGradient(362, 195, 10, 362, 195, 195);
    gCrim.addColorStop(0, "rgba(200, 75, 49, 0.28)");
    gCrim.addColorStop(0.55, "rgba(130, 44, 28, 0.10)");
    gCrim.addColorStop(1, "rgba(0, 0, 0, 0)");
    hCtx.fillStyle = gCrim;
    hCtx.fillRect(0, 0, 512, 256);
    const horizonMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(horizonCanvas),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const horizonPlane = new THREE.Mesh(new THREE.PlaneGeometry(38, 16), horizonMat);
    horizonPlane.position.set(0, 1.5, -27);
    scene.add(horizonPlane);

    // 1. Abyss Floor + Grid + Center Fault Seam
    const abyssFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 38),
      new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.9, metalness: 0.1 })
    );
    abyssFloor.rotation.x = -Math.PI / 2;
    abyssFloor.position.set(0, FLOOR_Y, -9);
    scene.add(abyssFloor);

    const abyssGridPts = [];
    for (let i = -3; i <= 3; i++) {
      const gx = (i / 3) * (CHASM_HALF - 0.08);
      abyssGridPts.push(new THREE.Vector3(gx, FLOOR_Y + 0.015, 6), new THREE.Vector3(gx, FLOOR_Y + 0.015, -24));
    }
    for (let gz = 5; gz >= -24; gz -= 1.5) {
      abyssGridPts.push(
        new THREE.Vector3(-CHASM_HALF, FLOOR_Y + 0.015, gz),
        new THREE.Vector3(CHASM_HALF, FLOOR_Y + 0.015, gz)
      );
    }
    scene.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(abyssGridPts),
        new THREE.LineBasicMaterial({ color: 0x26384d, transparent: true, opacity: 0.55 })
      )
    );
    const faultSeamMat = new THREE.MeshBasicMaterial({ color: 0xd95036, transparent: true, opacity: 0.48, side: THREE.DoubleSide });
    const faultSeam = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 32), faultSeamMat);
    faultSeam.rotation.x = -Math.PI / 2;
    faultSeam.position.set(0, FLOOR_Y + 0.025, -9);
    scene.add(faultSeam);

    // 2. Stepped Architectural Plateaus (Left = Science, Right = Law)
    function buildPlateau(side) {
      const isLeft = side < 0;
      const g = new THREE.Group();
      const baseColor = isLeft ? 0x101c2b : 0x201316;
      const deckColor = isLeft ? 0x152538 : 0x29171a;
      const upperColor = isLeft ? 0x122030 : 0x241418;
      const accentHex = isLeft ? 0x3a84cc : 0xc84b31;
      const curbHex = isLeft ? 0x5ca6eb : 0xe06246;
      const gridHex = isLeft ? 0x2c649c : 0x943b2a;

      const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.65, metalness: 0.25 });
      const deckMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.5, metalness: 0.32 });
      const upperMat = new THREE.MeshStandardMaterial({ color: upperColor, roughness: 0.56, metalness: 0.28 });

      const subW = 12.0;
      const subH = Math.abs(FLOOR_Y - DECK_Y) - 0.14;
      const subMesh = new THREE.Mesh(new THREE.BoxGeometry(subW, subH, 34), baseMat);
      subMesh.position.set(side * (CHASM_HALF + subW / 2), FLOOR_Y + subH / 2, -9);
      g.add(subMesh);

      const deckGeo = new THREE.BoxGeometry(11.8, 0.22, 34);
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(side * (CHASM_HALF + 5.9), DECK_Y - 0.11, -9);
      g.add(deckMesh);
      const deckEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(deckGeo),
        new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.5 })
      );
      deckEdge.position.copy(deckMesh.position);
      g.add(deckEdge);

      const upperGeo = new THREE.BoxGeometry(7.6, 0.44, 32);
      const upperMesh = new THREE.Mesh(upperGeo, upperMat);
      upperMesh.position.set(side * (CHASM_HALF + 8.0), DECK_Y + 0.22, -9.5);
      g.add(upperMesh);

      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.045, 34),
        new THREE.MeshBasicMaterial({ color: curbHex, transparent: true, opacity: 0.92 })
      );
      curb.position.set(side * (CHASM_HALF + 0.03), DECK_Y + 0.02, -9);
      g.add(curb);

      // Cliff ribs
      const ribMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.45, metalness: 0.4 });
      const ribGeo = new THREE.BoxGeometry(0.16, subH + 0.08, 0.18);
      for (let rz = 4.2; rz >= -21; rz -= 2.2) {
        const rib = new THREE.Mesh(ribGeo, ribMat);
        rib.position.set(side * (CHASM_HALF + 0.06), FLOOR_Y + (subH + 0.08) / 2, rz);
        g.add(rib);
      }

      // Deck gridlines
      const gPts = [];
      for (let gx = 0.6; gx <= 10.6; gx += 1.0) {
        const xPos = side * (CHASM_HALF + gx);
        const yGrid = gx > 4.2 ? DECK_Y + 0.452 : DECK_Y + 0.012;
        gPts.push(new THREE.Vector3(xPos, yGrid, 6), new THREE.Vector3(xPos, yGrid, -23));
      }
      for (let gz = 5; gz >= -23; gz -= 1.6) {
        gPts.push(
          new THREE.Vector3(side * (CHASM_HALF + 0.1), DECK_Y + 0.012, gz),
          new THREE.Vector3(side * (CHASM_HALF + 4.15), DECK_Y + 0.012, gz)
        );
      }
      g.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(gPts),
          new THREE.LineBasicMaterial({ color: gridHex, transparent: true, opacity: 0.34 })
        )
      );
      scene.add(g);
    }
    buildPlateau(-1);
    buildPlateau(1);

    // 3. Left Plateau Hero A: 40-bar 3D Forensic Mass-Spec Ridge (Autumn-Winter -> Dec Dip -> Dense Spring Escalation)
    const rng = mulberry32(20181029);
    const dataPeaks = [];
    const peakGlowTex = makeGlowSpriteTex("#6cb4f5");
    const peakCount = 40;
    for (let i = 0; i < peakCount; i++) {
      const u = i / (peakCount - 1);
      const pz = -13.6 + u * 15.8; // Back (-13.6, autumn 94) -> Front (+2.2, spring 95)
      let baseH = 0.18 + rng() * 0.14;
      const isSpring = u > 0.72;
      const isDecDip = u >= 0.56 && u <= 0.71;
      if (u > 0.08 && u < 0.55) {
        baseH += 0.72 * Math.abs(Math.sin(i * 1.45)) + (Math.abs(u - 0.32) < 0.06 ? 1.55 * Math.exp(-Math.pow((u - 0.32) / 0.03, 2)) : 0);
      }
      if (isDecDip) {
        baseH = 0.14 + rng() * 0.08;
      }
      if (isSpring) {
        baseH += 1.42 * (0.48 + 0.52 * Math.abs(Math.sin(i * 2.2)));
      }
      const px = -2.75 - (i % 2) * 0.42;
      const barGeo = new THREE.BoxGeometry(0.11, 1.0, 0.14);
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x2f7ac4,
        emissive: 0x0d2b4f,
        roughness: 0.32,
        metalness: 0.42,
        transparent: true,
        opacity: 0.82,
      });
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(px, DECK_Y + baseH / 2, pz);
      bar.scale.set(1, baseH, 1);
      scene.add(bar);

      const capMat = new THREE.MeshBasicMaterial({ color: 0x76bfff, transparent: true, opacity: 0.75 });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.16), capMat);
      cap.position.set(px, DECK_Y + baseH + 0.015, pz);
      scene.add(cap);

      let glowSp = null;
      if (baseH > 1.1) {
        glowSp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: peakGlowTex,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glowSp.scale.set(0.45, 0.45, 1);
        glowSp.position.set(px, DECK_Y + baseH + 0.06, pz);
        scene.add(glowSp);
      }
      dataPeaks.push({ bar, barMat, cap, capMat, glowSp, baseH, u, isSpring, isDecDip });
    }

    // 4. Left Plateau Hero B — Profiling Layer 1: 3D Borosilicate Flask + Tl-81 Atomic Orbital
    const labGroup = new THREE.Group();
    labGroup.position.set(-4.55, DECK_Y, -1.65);
    scene.add(labGroup);

    const flaskPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.74, 0.0),
      new THREE.Vector2(0.78, 0.14),
      new THREE.Vector2(0.24, 1.12),
      new THREE.Vector2(0.24, 1.64),
      new THREE.Vector2(0.30, 1.72),
    ];
    const flaskGeo = new THREE.LatheGeometry(flaskPts, 32);
    const flaskGlassMat = new THREE.MeshStandardMaterial({
      color: 0x4ca4ef,
      emissive: 0x0b2540,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.0,
    });
    const flaskMesh = new THREE.Mesh(flaskGeo, flaskGlassMat);
    labGroup.add(flaskMesh);
    const flaskWireMat = new THREE.MeshBasicMaterial({
      color: 0x7bc0ff,
      wireframe: true,
      transparent: true,
      opacity: 0.0,
    });
    const flaskWire = new THREE.Mesh(flaskGeo, flaskWireMat);
    flaskWire.scale.set(1.01, 1.005, 1.01);
    labGroup.add(flaskWire);

    const liqGeo = new THREE.CylinderGeometry(0.46, 0.68, 0.48, 28);
    const liqMat = new THREE.MeshStandardMaterial({
      color: 0x44b8ff,
      emissive: 0x1a78cc,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.0,
    });
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.position.y = 0.26;
    labGroup.add(liqMesh);

    const orbitRings = [];
    const orbitTilts = [
      [0.45, 0.25, 0.1],
      [-0.55, 0.72, -0.35],
      [0.18, -0.65, 0.62],
    ];
    orbitTilts.forEach(([rx, ry, rz]) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x7ac8ff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.014, 8, 64), rMat);
      ring.position.y = 0.92;
      ring.rotation.set(rx, ry, rz);
      const eMat = new THREE.MeshBasicMaterial({ color: 0xd9f0ff, transparent: true, opacity: 0.0 });
      const electron = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eMat);
      electron.position.set(1.18, 0, 0);
      ring.add(electron);
      labGroup.add(ring);
      orbitRings.push({ ring, rMat, eMat });
    });

    // Compact centered 3D plaque helper (no wasted right-side box slack)
    function makeCompactBadge(title, sub, accentHex, w, h) {
      const c = document.createElement("canvas");
      c.width = 440;
      c.height = Math.round((440 * h) / w);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "rgba(9, 14, 22, 0.90)";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f4efe6";
      ctx.font = "bold 52px ArchiveMono, Consolas, monospace";
      ctx.fillText(title, c.width / 2, Math.round(c.height * 0.48));
      if (sub) {
        ctx.fillStyle = "#c4d1e2";
        ctx.font = "bold 28px ArchiveSans, sans-serif";
        ctx.fillText(sub, c.width / 2, Math.round(c.height * 0.80));
      }
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      return new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: THREE.DoubleSide })
      );
    }

    const tlBadge = makeCompactBadge("Tl · 81", "1994 实验室近源", "#5ca6eb", 1.38, 0.54);
    tlBadge.position.set(0, 2.48, 0);
    labGroup.add(tlBadge);

    // 5. Left Plateau Hero C — Profiling Layer 2: Contracting Concentric Room-Radius Radar
    const radiusGroup = new THREE.Group();
    radiusGroup.position.set(-4.35, DECK_Y + 0.08, -1.55);
    scene.add(radiusGroup);

    const radRings = [];
    [2.35, 1.85, 1.38, 0.92, 0.48].forEach((R, idx) => {
      const m = new THREE.MeshBasicMaterial({
        color: idx >= 3 ? 0xf0a44d : 0x5ca6eb,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.025, R, 72), m);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02 + idx * 0.025;
      radiusGroup.add(ring);
      radRings.push({ ring, mat: m, R, idx });
    });

    const targetCoreMat = new THREE.MeshBasicMaterial({ color: 0xff8c5a, transparent: true, opacity: 0.0 });
    const targetCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 24), targetCoreMat);
    targetCore.position.y = 0.28;
    radiusGroup.add(targetCore);

    const targetPulseMat = new THREE.MeshBasicMaterial({
      color: 0xff784f,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const targetPulse = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 48), targetPulseMat);
    targetPulse.rotation.x = -Math.PI / 2;
    targetPulse.position.y = 0.06;
    radiusGroup.add(targetPulse);

    // 6 Outer Bystander Nodes (untouched — zero collateral damage)
    const bystanders = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const dist = 1.65 + (i % 2) * 0.42;
      const bm = new THREE.MeshBasicMaterial({ color: 0x6b829e, transparent: true, opacity: 0.0 });
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), bm);
      node.position.set(Math.cos(ang) * dist, 0.14, Math.sin(ang) * dist);
      radiusGroup.add(node);
      bystanders.push({ node, mat: bm });
    }

    // 6. Left Plateau Hero D — Profiling Layer 3: Sleek Smoked-Glass Hollow Silhouette Aperture (NO chunky pawn!)
    const silCanvas = document.createElement("canvas");
    silCanvas.width = 512;
    silCanvas.height = 640;
    const sCtx = silCanvas.getContext("2d");
    function paintSilhouetteCanvas(crimsonMix, thirtyProg) {
      sCtx.clearRect(0, 0, 512, 640);
      // Dark architectural glass backing
      const bgGrad = sCtx.createLinearGradient(0, 0, 0, 640);
      bgGrad.addColorStop(0, "rgba(8, 13, 21, 0.88)");
      bgGrad.addColorStop(1, "rgba(10, 12, 18, 0.94)");
      sCtx.fillStyle = bgGrad;
      sCtx.fillRect(0, 0, 512, 640);

      // Subtle architectural vertical ticks
      sCtx.strokeStyle = "rgba(140, 180, 224, 0.14)";
      sCtx.lineWidth = 1;
      for (let gx = 48; gx < 512; gx += 48) {
        sCtx.beginPath();
        sCtx.moveTo(gx, 24);
        sCtx.lineTo(gx, 540);
        sCtx.stroke();
      }
      for (let gy = 48; gy < 540; gy += 48) {
        sCtx.beginPath();
        sCtx.moveTo(24, gy);
        sCtx.lineTo(488, gy);
        sCtx.stroke();
      }

      const rCol = Math.round(lerp(92, 232, crimsonMix));
      const gCol = Math.round(lerp(168, 92, crimsonMix));
      const bCol = Math.round(lerp(240, 64, crimsonMix));
      const edgeStr = `rgba(${rCol}, ${gCol}, ${bCol}, 0.92)`;
      const glowStr = `rgba(${rCol}, ${gCol}, ${bCol}, 0.22)`;

      // Converging precision rings behind the empty silhouette
      sCtx.save();
      sCtx.strokeStyle = glowStr;
      sCtx.lineWidth = 1.6;
      sCtx.setLineDash([8, 8]);
      for (const rad of [188, 146, 108]) {
        sCtx.beginPath();
        sCtx.arc(256, 266, rad, 0, Math.PI * 2);
        sCtx.stroke();
      }
      sCtx.restore();

      // Faceless Human Head-and-Shoulders Negative-Space Silhouette Path
      const drawProfilePath = () => {
        sCtx.beginPath();
        // Smooth anatomically proportioned head + neck + shoulders contour
        sCtx.moveTo(86, 520);
        sCtx.bezierCurveTo(92, 412, 138, 372, 206, 354);
        sCtx.bezierCurveTo(214, 336, 216, 314, 214, 294);
        sCtx.bezierCurveTo(186, 272, 174, 232, 178, 186);
        sCtx.bezierCurveTo(182, 126, 214, 96, 256, 96);
        sCtx.bezierCurveTo(298, 96, 330, 126, 334, 186);
        sCtx.bezierCurveTo(338, 232, 326, 272, 298, 294);
        sCtx.bezierCurveTo(296, 314, 298, 336, 306, 354);
        sCtx.bezierCurveTo(374, 372, 420, 412, 426, 520);
        sCtx.closePath();
      };

      // Pure dark void interior (faceless absence)
      drawProfilePath();
      sCtx.fillStyle = "rgba(4, 6, 10, 0.96)";
      sCtx.fill();

      // Luminous rim outline
      sCtx.save();
      sCtx.shadowColor = edgeStr;
      sCtx.shadowBlur = 18;
      drawProfilePath();
      sCtx.strokeStyle = edgeStr;
      sCtx.lineWidth = 3.2;
      sCtx.stroke();
      sCtx.restore();

      // Minimal question/void reticle inside head (no cartoonish "?")
      sCtx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, 0.42)`;
      sCtx.lineWidth = 1.4;
      sCtx.beginPath();
      sCtx.moveTo(234, 202);
      sCtx.lineTo(278, 202);
      sCtx.moveTo(256, 180);
      sCtx.lineTo(256, 224);
      sCtx.stroke();

      // Bottom 30-year silence lock bar (1994 --- 30Y --- 2024)
      sCtx.fillStyle = "rgba(182, 198, 218, 0.72)";
      sCtx.font = "bold 20px ArchiveMono, Consolas, monospace";
      sCtx.textAlign = "left";
      sCtx.fillText("1994", 36, 586);
      sCtx.textAlign = "right";
      sCtx.fillText("2024", 476, 586);
      sCtx.strokeStyle = "rgba(242, 237, 227, 0.22)";
      sCtx.lineWidth = 2;
      sCtx.beginPath();
      sCtx.moveTo(106, 579);
      sCtx.lineTo(406, 579);
      sCtx.stroke();
      if (thirtyProg > 0.01) {
        const endX = 106 + 300 * clamp(thirtyProg, 0, 1);
        sCtx.strokeStyle = "#f0785a";
        sCtx.lineWidth = 3.2;
        sCtx.beginPath();
        sCtx.moveTo(106, 579);
        sCtx.lineTo(endX, 579);
        sCtx.stroke();
        sCtx.fillStyle = "#ffb09c";
        sCtx.textAlign = "center";
        sCtx.font = "bold 19px ArchiveSans, sans-serif";
        sCtx.fillText("30 年未露破绽", 256, 614);
      }

      // Crisp corner brackets
      sCtx.strokeStyle = edgeStr;
      sCtx.lineWidth = 3;
      const B = 24;
      sCtx.beginPath();
      sCtx.moveTo(10, 10 + B); sCtx.lineTo(10, 10); sCtx.lineTo(10 + B, 10);
      sCtx.moveTo(502 - B, 10); sCtx.lineTo(502, 10); sCtx.lineTo(502, 10 + B);
      sCtx.moveTo(10, 630 - B); sCtx.lineTo(10, 630); sCtx.lineTo(10 + B, 630);
      sCtx.moveTo(502 - B, 630); sCtx.lineTo(502, 630); sCtx.lineTo(502, 630 - B);
      sCtx.stroke();
    }
    paintSilhouetteCanvas(0, 0);
    const silTex = new THREE.CanvasTexture(silCanvas);
    silTex.anisotropy = 4;
    const silMat = new THREE.MeshBasicMaterial({
      map: silTex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const silGroup = new THREE.Group();
    silGroup.position.set(-4.85, DECK_Y + 1.72, -1.65);
    silGroup.rotation.y = 0.14;
    const silPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 3.08), silMat);
    silGroup.add(silPlane);
    const silFrameMat = new THREE.LineBasicMaterial({ color: 0x6cb4f5, transparent: true, opacity: 0.0 });
    silGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.52, 3.14, 0.08)), silFrameMat));
    scene.add(silGroup);

    // 7. Right Plateau Hero: Judicial Monolith Pillars + 3D Gold Scales + 1994.09/11 Stelae + Dissolving Bottle
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x21151a,
      roughness: 0.34,
      metalness: 0.62,
      transparent: true,
      opacity: 0.9,
    });
    [
      { x: 5.9, z: -2.4, h: 2.65 },
      { x: 6.4, z: -6.4, h: 3.2 },
      { x: 5.7, z: -10.4, h: 3.5 },
      { x: 6.3, z: -14.2, h: 3.75 },
    ].forEach(({ x, z, h }, idx) => {
      const baseY = DECK_Y + 0.44;
      const pGeo = new THREE.BoxGeometry(0.54, h, 0.54);
      const pillar = new THREE.Mesh(pGeo, pillarMat);
      pillar.position.set(x, baseY + h / 2, z);
      scene.add(pillar);
      const accent = idx % 2 === 0 ? 0xc84b31 : 0xe2872c;
      const pFrame = new THREE.LineSegments(
        new THREE.EdgesGeometry(pGeo),
        new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.5 })
      );
      pFrame.position.copy(pillar.position);
      scene.add(pFrame);
    });

    // 3D Judicial Scales Sculpture
    const scalesRoot = new THREE.Group();
    scalesRoot.position.set(3.75, DECK_Y, -3.1);
    scene.add(scalesRoot);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6a852,
      emissive: 0x4f2c0c,
      roughness: 0.3,
      metalness: 0.74,
    });
    const goldWireMat = new THREE.LineBasicMaterial({ color: 0xf0b868, transparent: true, opacity: 0.82 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.24, 8), pillarMat);
    plinth.position.set(0, 0.12, 0);
    scalesRoot.add(plinth);
    scalesRoot.add(new THREE.LineSegments(new THREE.EdgesGeometry(plinth.geometry), goldWireMat).translateY(0.12));

    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.072, 2.62, 16), goldMat);
    upright.position.set(0, 1.52, 0);
    scalesRoot.add(upright);

    const scaleHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.26, 0.015, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xe2872c, transparent: true, opacity: 0.36 })
    );
    scaleHalo.position.set(0, 2.2, -0.05);
    scalesRoot.add(scaleHalo);

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 2.75, 0);
    scalesRoot.add(beamPivot);
    beamPivot.add(new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.058, 0.058), goldMat));
    const fulcrumGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), goldMat);
    fulcrumGem.position.set(0, 0.14, 0);
    beamPivot.add(fulcrumGem);

    const panGroups = [];
    for (const px of [-0.98, 0.98]) {
      const pg = new THREE.Group();
      pg.position.set(px, 0, 0);
      const cordPts = [
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.28, -0.84, 0.16),
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.28, -0.84, 0.16),
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.84, -0.26),
      ];
      pg.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cordPts), goldWireMat));
      const panRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.33, 0.018, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xf2c67d, transparent: true, opacity: 0.88 })
      );
      panRing.rotation.x = Math.PI / 2;
      panRing.position.set(0, -0.84, 0);
      pg.add(panRing);
      const panDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 24),
        new THREE.MeshBasicMaterial({ color: 0xc84b31, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
      );
      panDisc.rotation.x = -Math.PI / 2;
      panDisc.position.set(0, -0.85, 0);
      pg.add(panDisc);
      beamPivot.add(pg);
      panGroups.push(pg);
    }

    // 1994.09 vs 1994.11 Offset Timeline Stelae flanking the scales cleanly
    const stelaGroup = new THREE.Group();
    scene.add(stelaGroup);
    const stela09 = makeCompactBadge("1994.09", "进入课题组", "#e2872c", 1.28, 0.52);
    stela09.position.set(2.42, DECK_Y + 0.96, -1.62);
    stela09.rotation.y = -0.14;
    stelaGroup.add(stela09);

    const stela11 = makeCompactBadge("1994.11", "案卷含铊记录", "#d95036", 1.28, 0.52);
    stela11.position.set(5.08, DECK_Y + 1.32, -2.02);
    stela11.rotation.y = -0.22;
    stelaGroup.add(stela11);

    const stelaLinkMat = new THREE.LineDashedMaterial({
      color: 0xf0a44d,
      dashSize: 0.14,
      gapSize: 0.1,
      transparent: true,
      opacity: 0,
    });
    const stelaLink = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(3.08, DECK_Y + 0.96, -1.72),
        new THREE.Vector3(4.42, DECK_Y + 1.32, -1.92),
      ]),
      stelaLinkMat
    );
    stelaLink.computeLineDistances();
    stelaGroup.add(stelaLink);

    // Dissolving Fingerprintless Reagent Bottle (Right Chasm Edge)
    const bottleGroup = new THREE.Group();
    bottleGroup.position.set(2.75, DECK_Y + 0.35, -0.35);
    scene.add(bottleGroup);

    const bPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.42, 0.0),
      new THREE.Vector2(0.44, 0.88),
      new THREE.Vector2(0.22, 1.12),
      new THREE.Vector2(0.22, 1.44),
      new THREE.Vector2(0.26, 1.50),
    ];
    const bottleGeo = new THREE.LatheGeometry(bPts, 28);
    const bottleCoreMat = new THREE.MeshStandardMaterial({
      color: 0x3b1b18,
      emissive: 0x5c1f16,
      roughness: 0.25,
      metalness: 0.4,
      transparent: true,
      opacity: 0,
    });
    bottleGroup.add(new THREE.Mesh(bottleGeo, bottleCoreMat));
    const bottleWireMat = new THREE.MeshBasicMaterial({
      color: 0xff9a7a,
      wireframe: true,
      transparent: true,
      opacity: 0,
    });
    const bottleWire = new THREE.Mesh(bottleGeo, bottleWireMat);
    bottleWire.scale.set(1.015, 1.008, 1.015);
    bottleGroup.add(bottleWire);

    const bottleScanMat = new THREE.MeshBasicMaterial({
      color: 0xffb36b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const bottleScanRing = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.62, 48), bottleScanMat);
    bottleScanRing.rotation.x = Math.PI / 2;
    bottleGroup.add(bottleScanRing);

    // 8. Fractured Cantilever Bridges + Central Shimmering YZ Legal Threshold Veil + Halting Inference Arcs
    const bridgeDeckMat = new THREE.MeshStandardMaterial({
      color: 0x162940,
      roughness: 0.35,
      metalness: 0.5,
      transparent: true,
      opacity: 0.86,
    });
    const rightAbutMat = new THREE.MeshStandardMaterial({
      color: 0x2d181b,
      roughness: 0.4,
      metalness: 0.5,
      transparent: true,
      opacity: 0.86,
    });
    const bridgeSpecs = [
      { z: 0.4, leftLen: 1.58, rightLen: 0.65 },
      { z: -3.2, leftLen: 1.42, rightLen: 0.58 },
      { z: -7.0, leftLen: 1.22, rightLen: 0.54 },
    ];
    bridgeSpecs.forEach(({ z, leftLen, rightLen }) => {
      const lGeo = new THREE.BoxGeometry(leftLen, 0.1, 0.74);
      const lSpan = new THREE.Mesh(lGeo, bridgeDeckMat);
      lSpan.position.set(-CHASM_HALF + leftLen / 2, DECK_Y - 0.04, z);
      scene.add(lSpan);
      scene.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(lGeo),
          new THREE.LineBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.78 })
        ).translateX(lSpan.position.x).translateY(lSpan.position.y).translateZ(lSpan.position.z)
      );
      const rGeo = new THREE.BoxGeometry(rightLen, 0.1, 0.74);
      const rSpan = new THREE.Mesh(rGeo, rightAbutMat);
      rSpan.position.set(CHASM_HALF - rightLen / 2, DECK_Y - 0.04, z);
      scene.add(rSpan);
      scene.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(rGeo),
          new THREE.LineBasicMaterial({ color: 0xd9583b, transparent: true, opacity: 0.74 })
        ).translateX(rSpan.position.x).translateY(rSpan.position.y).translateZ(rSpan.position.z)
      );
    });

    // Suspended bridge shards
    const shardRng = mulberry32(19950507);
    const shards = [];
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x244a72,
      emissive: 0x0d223b,
      roughness: 0.25,
      metalness: 0.62,
      transparent: true,
      opacity: 0.82,
    });
    const shardEdgeMat = new THREE.LineBasicMaterial({ color: 0x7bc0ff, transparent: true, opacity: 0.68 });
    for (let i = 0; i < 18; i++) {
      const spec = bridgeSpecs[i % bridgeSpecs.length];
      const frac = shardRng();
      const sGeo = new THREE.BoxGeometry(0.14 - frac * 0.08, 0.025 + shardRng() * 0.03, 0.16 - frac * 0.09);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sGeo, shardMat));
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(sGeo), shardEdgeMat));
      const bx = -CHASM_HALF + spec.leftLen + 0.06 + frac * 0.44;
      const by = DECK_Y - 0.22 + (shardRng() - 0.42) * 0.42;
      const bz = spec.z + (shardRng() - 0.5) * 0.76;
      g.position.set(bx, by, bz);
      g.rotation.set(shardRng() * 2.5, shardRng() * 3.1, shardRng() * 2.5);
      scene.add(g);
      shards.push({ g, bx, by, bz, rx: g.rotation.x, ry: g.rotation.y, ph: shardRng() * 6.28, spd: 0.45 + shardRng() * 0.5 });
    }

    // Central YZ Legal Threshold Veil at x = 0
    const veilCanvas = document.createElement("canvas");
    veilCanvas.width = 256;
    veilCanvas.height = 256;
    const vCtx = veilCanvas.getContext("2d");
    const vGrad = vCtx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, "rgba(200, 75, 49, 0)");
    vGrad.addColorStop(0.22, "rgba(200, 75, 49, 0.15)");
    vGrad.addColorStop(0.56, "rgba(226, 135, 44, 0.34)");
    vGrad.addColorStop(0.78, "rgba(200, 75, 49, 0.46)");
    vGrad.addColorStop(1.0, "rgba(200, 75, 49, 0)");
    vCtx.fillStyle = vGrad;
    vCtx.fillRect(0, 0, 256, 256);
    vCtx.fillStyle = "rgba(255, 198, 145, 0.22)";
    for (let y = 44; y < 232; y += 14) vCtx.fillRect(16, y, 224, 1);
    vCtx.globalCompositeOperation = "destination-in";
    const hGrad = vCtx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0.0, "rgba(0,0,0,0)");
    hGrad.addColorStop(0.14, "rgba(0,0,0,1)");
    hGrad.addColorStop(0.86, "rgba(0,0,0,1)");
    hGrad.addColorStop(1.0, "rgba(0,0,0,0)");
    vCtx.fillStyle = hGrad;
    vCtx.fillRect(0, 0, 256, 256);

    const veilMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(veilCanvas),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const thresholdVeil = new THREE.Mesh(new THREE.PlaneGeometry(22, 5.2), veilMat);
    thresholdVeil.rotation.y = Math.PI / 2;
    thresholdVeil.position.set(0, -1.2, -4.6);
    scene.add(thresholdVeil);

    // 8 Parabolic Inference Arcs Halting at x = -0.04
    const pulseSpriteBlue = makeGlowSpriteTex("#7fc6ff");
    const arcs = [
      { z: 1.8, startX: -3.2, peakY: 0.48, endY: -0.45, offset: 0.02 },
      { z: 0.1, startX: -3.0, peakY: 0.92, endY: -0.14, offset: 0.18 },
      { z: -1.6, startX: -3.4, peakY: 0.72, endY: -0.38, offset: 0.36 },
      { z: -3.3, startX: -3.1, peakY: 1.22, endY: 0.12, offset: 0.53 },
      { z: -5.1, startX: -3.5, peakY: 0.84, endY: -0.26, offset: 0.71 },
      { z: -6.9, startX: -3.2, peakY: 1.02, endY: -0.10, offset: 0.86 },
      { z: -8.8, startX: -3.4, peakY: 0.74, endY: -0.35, offset: 0.44 },
    ].map((cfg) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(cfg.startX, DECK_Y + 0.38, cfg.z),
        new THREE.Vector3(-1.45, cfg.peakY, cfg.z + 0.1),
        new THREE.Vector3(-0.06, cfg.endY, cfg.z)
      );
      const tubeMat = new THREE.MeshBasicMaterial({ color: 0x5ca6eb, transparent: true, opacity: 0.42 });
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.015, 6, false), tubeMat));
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xc2e4ff, transparent: true, opacity: 0.95 });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), dotMat);
      const haloMat = new THREE.SpriteMaterial({
        map: pulseSpriteBlue,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(0.36, 0.36, 1);
      dot.add(halo);
      scene.add(dot);

      const rippleMat = new THREE.MeshBasicMaterial({
        color: 0xf49458,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.165, 32), rippleMat);
      ripple.rotation.y = Math.PI / 2;
      ripple.position.set(-0.02, cfg.endY, cfg.z);
      scene.add(ripple);
      return { curve, tubeMat, dot, dotMat, haloMat, ripple, rippleMat, offset: cfg.offset };
    });

    // Atmospheric Dust
    const dustRng = mulberry32(20241108);
    function makeDustField(count, xMin, xMax, colorHex) {
      const pos = new Float32Array(count * 3);
      const base = [];
      for (let i = 0; i < count; i++) {
        const x = xMin + dustRng() * (xMax - xMin);
        const y = FLOOR_Y + dustRng() * 8.0;
        const z = 4 - dustRng() * 20;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        base.push([x, y, z, dustRng() * 6.28]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.13,
        map: makeGlowSpriteTex(colorHex),
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(geo, mat);
      scene.add(pts);
      return { pts, mat, base, count };
    }
    const leftDust = makeDustField(125, -9.0, -0.3, "#78bfff");
    const rightDust = makeDustField(125, 0.3, 9.0, "#f29d63");

    // Smooth camera waypoint evaluator
    const camKeys = [
      { t: 0.0, pos: [-0.35, 2.7, 11.2], look: [0.0, -0.45, -3.2] },
      { t: ts.act1, pos: [-0.45, 2.25, 10.0], look: [-0.6, -0.4, -3.4] },
      { t: ts.act1 + 3.2, pos: [-3.4, 1.8, 6.2], look: [-3.1, -0.15, -3.6] },
      { t: ts.profile, pos: [-3.8, 1.55, 4.9], look: [-3.4, -0.05, -2.5] },
      { t: ts.l1, pos: [-4.65, 1.48, 4.15], look: [-4.45, 0.42, -1.65] },
      { t: ts.l2 - 0.8, pos: [-4.15, 1.38, 3.75], look: [-4.45, 0.44, -1.65] },
      { t: ts.l2 + 1.8, pos: [-3.75, 3.2, 2.95], look: [-4.25, -0.82, -1.55] },
      { t: ts.l3 - 1.0, pos: [-3.55, 2.85, 2.3], look: [-4.25, -0.88, -1.55] },
      { t: ts.l3 + 1.8, pos: [-4.55, 1.08, 4.15], look: [-4.52, 0.50, -1.65] },
      { t: ts.act2 - 1.2, pos: [-4.20, 0.96, 3.65], look: [-4.45, 0.52, -1.65] },
      { t: ts.act2 + 2.4, pos: [2.75, 1.52, 4.55], look: [3.65, 0.32, -2.9] },
      { t: ts.septNov, pos: [3.35, 1.38, 4.05], look: [3.75, 0.30, -2.4] },
      { t: ts.noPrint, pos: [2.35, 1.12, 3.65], look: [2.85, 0.22, -0.9] },
      { t: ts.act3 + 1.8, pos: [-0.32, 1.98, 9.2], look: [0.0, -0.42, -3.4] },
      { t: ts.quote, pos: [0.18, 1.78, 8.65], look: [0.0, -0.45, -3.6] },
      { t: opts.duration || 135.27, pos: [0.0, 1.12, 6.25], look: [0.0, -0.58, -4.8] },
    ];

    function evalCam(t) {
      if (t <= camKeys[0].t) return { pos: camKeys[0].pos, look: camKeys[0].look };
      for (let i = 0; i < camKeys.length - 1; i++) {
        const a = camKeys[i];
        const b = camKeys[i + 1];
        if (t <= b.t) {
          const u = smoothstep(a.t, b.t, t);
          return {
            pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
            look: [lerp(a.look[0], b.look[0], u), lerp(a.look[1], b.look[1], u), lerp(a.look[2], b.look[2], u)],
          };
        }
      }
      const lastK = camKeys[camKeys.length - 1];
      return { pos: lastK.pos, look: lastK.look };
    }

    let lastSilKey = "";

    return function render(t, dur) {
      const cam = evalCam(t);
      camera.position.set(cam.pos[0], cam.pos[1] + Math.sin(t * 0.35) * 0.03, cam.pos[2]);
      camera.lookAt(cam.look[0], cam.look[1], cam.look[2]);

      // Dim flanking lights during Act 4 final quote so frameless text pops with maximum contrast
      const quoteDim = smoothstep(ts.paradox, ts.quote + 1.2, t);
      lLeftNear.intensity = lerp(30, 14, quoteDim);
      lRightNear.intensity = lerp(28, 14, quoteDim);
      topKey.intensity = lerp(1.5, 0.82, quoteDim);
      abyssGlow.intensity = lerp(20, 28, quoteDim);

      // Left Mass-Spec Ridge: progressive illumination in Act 1A + crimson escalation at ts.escalate
      const ridgeScan = smoothstep(ts.act1, ts.profile, t);
      const springEsc = smoothstep(ts.escalate - 0.5, ts.escalate + 2.0, t) * (1 - smoothstep(ts.act2, ts.act2 + 2.0, t));
      for (const pk of dataPeaks) {
        const lit = smoothstep(pk.u * 0.85, pk.u * 0.85 + 0.16, ridgeScan);
        const hScale = pk.baseH * (0.35 + 0.65 * lit) * (pk.isSpring ? 1 + 0.38 * springEsc : 1);
        pk.bar.scale.y = hScale;
        pk.bar.position.y = DECK_Y + hScale / 2;
        pk.cap.position.y = DECK_Y + hScale + 0.015;
        if (pk.glowSp) pk.glowSp.position.y = DECK_Y + hScale + 0.06;

        if (pk.isSpring && springEsc > 0.05) {
          pk.barMat.color.setHex(0xd95036);
          pk.barMat.emissive.setHex(0x5c180d);
          pk.capMat.color.setHex(0xff9b7d);
          pk.capMat.opacity = 0.72 + 0.28 * springEsc;
        } else {
          pk.barMat.color.setHex(0x2f7ac4);
          pk.barMat.emissive.setHex(0x0d2b4f);
          pk.capMat.color.setHex(0x76bfff);
          pk.capMat.opacity = 0.45 + 0.55 * lit;
        }
      }

      // Layer 1: 3D Lab Flask + Tl-81 Orbital (active l1 .. l2)
      const labVis = smoothstep(ts.l1 - 0.5, ts.l1 + 1.1, t) * (1 - smoothstep(ts.l2 - 0.6, ts.l2 + 0.7, t));
      labGroup.visible = labVis > 0.005;
      if (labGroup.visible) {
        labGroup.position.y = DECK_Y + (1 - labVis) * -0.45;
        flaskGlassMat.opacity = 0.26 * labVis;
        flaskWireMat.opacity = 0.32 * labVis;
        liqMat.opacity = 0.72 * labVis;
        tlBadge.material.opacity = labVis;
        orbitRings.forEach((o, i) => {
          o.rMat.opacity = 0.68 * labVis;
          o.eMat.opacity = 0.92 * labVis;
          o.ring.rotation.z = t * (0.75 + i * 0.25) * (i % 2 === 0 ? 1 : -1);
        });
      }

      // Layer 2: Contracting Daily-Radius Radar (active l2 .. l3)
      const radVis = smoothstep(ts.l2 - 0.4, ts.l2 + 1.0, t) * (1 - smoothstep(ts.l3 - 0.6, ts.l3 + 0.7, t));
      radiusGroup.visible = radVis > 0.005;
      if (radiusGroup.visible) {
        const contract = smoothstep(ts.l2 + 1.2, ts.l2 + 8.5, t);
        radRings.forEach((rr) => {
          const s = lerp(1.0, 0.26 + rr.idx * 0.055, contract);
          rr.ring.scale.set(s, s, 1);
          rr.mat.opacity = (rr.idx >= 3 ? 0.82 : lerp(0.55, 0.22, contract)) * radVis;
        });
        targetCoreMat.opacity = (0.65 + 0.35 * Math.sin(t * 7.5)) * radVis;
        const pCycle = (t * 1.45) % 1;
        targetPulse.scale.set(1 + pCycle * 2.4, 1 + pCycle * 2.4, 1);
        targetPulseMat.opacity = (1 - pCycle) * 0.85 * radVis;
        bystanders.forEach((b) => {
          b.mat.opacity = lerp(0.75, 0.24, contract) * radVis;
        });
      }

      // Layer 3: Sleek Smoked-Glass Hollow Silhouette Aperture (active l3 .. act2)
      const silVis = smoothstep(ts.l3 - 0.4, ts.l3 + 1.2, t) * (1 - smoothstep(ts.act2 - 0.4, ts.act2 + 1.0, t));
      silGroup.visible = silVis > 0.005;
      if (silGroup.visible) {
        const crimMix = smoothstep(ts.escalate - 0.3, ts.escalate + 1.8, t);
        const thirtyP = smoothstep(ts.thirtyYr, ts.thirtyYr + 3.2, t);
        const key = `${Math.round(crimMix * 24)}_${Math.round(thirtyP * 24)}`;
        if (key !== lastSilKey) {
          lastSilKey = key;
          paintSilhouetteCanvas(crimMix, thirtyP);
          silTex.needsUpdate = true;
        }
        silMat.opacity = 0.94 * silVis;
        silFrameMat.opacity = 0.58 * silVis;
        silFrameMat.color.setHex(crimMix > 0.4 ? 0xf0785a : 0x6cb4f5);
        silGroup.position.y = DECK_Y + 1.72 + Math.sin(t * 0.8) * 0.04;
      }

      // Right Judicial Scales continuous poised oscillation
      const tilt = Math.sin(t * 0.45) * 0.052;
      beamPivot.rotation.z = tilt;
      panGroups.forEach((pg) => { pg.rotation.z = -tilt; });
      scaleHalo.rotation.z = t * 0.09;

      // 1994.09 vs 1994.11 Offset Stelae (active septNov .. noPrint)
      const stelaVis = smoothstep(ts.septNov - 0.3, ts.septNov + 0.9, t) * (1 - smoothstep(ts.noPrint - 0.3, ts.noPrint + 0.7, t));
      stelaGroup.visible = stelaVis > 0.005;
      if (stelaGroup.visible) {
        const stela11In = smoothstep(ts.septNov + 1.6, ts.septNov + 2.5, t);
        stela09.material.opacity = 0.95 * stelaVis;
        stela11.material.opacity = 0.95 * stelaVis * stela11In;
        stelaLinkMat.opacity = 0.72 * stelaVis * stela11In;
      }

      // Dissolving Fingerprintless Reagent Bottle (active noPrint .. act3)
      const botIn = smoothstep(ts.noPrint - 0.3, ts.noPrint + 0.7, t);
      const botDissolve = smoothstep(ts.noPrint + 2.8, ts.act3 + 0.4, t);
      const botVis = botIn * (1 - botDissolve);
      bottleGroup.visible = botVis > 0.005;
      if (bottleGroup.visible) {
        bottleGroup.rotation.y = t * 0.55;
        bottleCoreMat.opacity = 0.34 * botVis;
        bottleWireMat.opacity = 0.68 * botVis;
        bottleScanRing.position.y = 0.1 + ((Math.sin(t * 3.4) * 0.5 + 0.5) * 1.32);
        bottleScanMat.opacity = 0.82 * botVis;
      }

      // Fractured bridge shards
      for (const sh of shards) {
        sh.g.position.y = sh.by + Math.sin(t * sh.spd + sh.ph) * 0.06;
        sh.g.rotation.x = sh.rx + Math.sin(t * 0.35 + sh.ph) * 0.12;
        sh.g.rotation.y = sh.ry + t * 0.12;
      }

      // Parabolic Inference Arcs halting at x = 0 (boosted dramatically during Act 3 He Min boundary)
      const arcBoost = 1 + 0.55 * smoothstep(ts.act3, ts.act3 + 1.5, t) * (1 - 0.45 * quoteDim);
      for (const a of arcs) {
        const raw = (t * 0.25 + a.offset) % 1;
        const travelU = clamp(raw / 0.82, 0, 1);
        a.dot.position.copy(a.curve.getPoint(travelU));
        const fadeOut = raw < 0.82 ? Math.min(1, raw * 6) : Math.max(0, 1 - (raw - 0.82) / 0.18);
        a.tubeMat.opacity = (0.34 * arcBoost) * (1 - 0.35 * quoteDim);
        a.dotMat.opacity = Math.min(1, 0.92 * fadeOut * arcBoost);
        a.haloMat.opacity = Math.min(1, 0.84 * fadeOut * arcBoost);
        if (raw >= 0.76) {
          const rProg = (raw - 0.76) / 0.24;
          const rScale = 0.55 + rProg * 3.1;
          a.ripple.scale.set(rScale, rScale, 1);
          a.rippleMat.opacity = Math.min(1, 0.78 * (1 - rProg) * arcBoost);
        } else {
          a.rippleMat.opacity = 0;
        }
      }

      // Central Threshold Veil shimmer & emphasis during Act 3 & Act 4
      const veilBoost = smoothstep(ts.act3 - 0.5, ts.act3 + 1.5, t);
      veilMat.opacity = (0.52 + 0.28 * veilBoost + 0.08 * Math.sin(t * 0.85)) * (1 - 0.18 * quoteDim);
      faultSeamMat.opacity = 0.45 + 0.35 * quoteDim;

      // Drifting archival dust motes
      for (const field of [leftDust, rightDust]) {
        field.mat.opacity = lerp(0.54, 0.34, quoteDim);
        const arr = field.pts.geometry.attributes.position.array;
        for (let i = 0; i < field.count; i++) {
          const [bx, by, bz, ph] = field.base[i];
          arr[i * 3] = bx + Math.sin(t * 0.2 + ph) * 0.22;
          arr[i * 3 + 1] = FLOOR_Y + ((by - FLOOR_Y + t * 0.14) % 8.0);
          arr[i * 3 + 2] = bz + Math.cos(t * 0.16 + ph) * 0.18;
        }
        field.pts.geometry.attributes.position.needsUpdate = true;
      }

      return { scene, camera };
    };
  }

  const BUILDERS = {
    "guqin-stage": buildGuqinStage,
    "archive-corridor": buildArchiveCorridor,
    "dorm-114": buildDorm114,
    "usenet-globe": buildUsenetGlobe,
    "thallium-atom": buildThalliumAtom,
    "hair-laser": buildHairLaser,
    "evidence-vault": buildEvidenceVault,
    "truth-chasm": buildTruthChasm,
    "four-mirrors": buildFourMirrors,
    "suspect-profile": buildSuspectProfile,
    "lab-loophole": buildLabLoophole,
    "mees-clinic": buildMeesClinic,
    "sunwei-dossier": buildSunweiDossier,
    "ch5-s15-investigation": buildCh5S15Investigation,
    "ch5-s15b-stalemate": buildCh5S15BStalemate,
    "ch5-s16-tianya": buildCh5S16Tianya,
    "ch5-s16b-emailgate": buildCh5S16BEmailgate,
    "ch5-s17-2013storm": buildCh5S17Storm2013,
    "s21-boundary-profile": buildS21BoundaryProfile,
  };

  window.CRT3D = {
    mount(canvas, type, opts = {}) {
      if (!canvas || !window.THREE || !BUILDERS[type]) return () => {};
      const ctx2d = canvas.getContext("2d");
      const dur = opts.duration || 60;
      let lastRendered = -999;
      let drawAt = null;
      const requestRedraw = () => {
        if (drawAt && lastRendered >= 0) drawAt(lastRendered, true);
      };
      const renderFn = BUILDERS[type](opts, requestRedraw);

      drawAt = function (localTime, force) {
        const gl = getSharedRenderer();
        if (!gl) return;
        const t = clamp(localTime, 0, dur);
        if (!force && Math.abs(t - lastRendered) < 0.001) return;
        lastRendered = t;
        const { scene, camera } = renderFn(t, dur);
        gl.renderer.render(scene, camera);
        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        ctx2d.drawImage(gl.offCanvas, 0, 0, canvas.width, canvas.height);
      };

      // Redraw once local archival fonts finish loading so CanvasTextures use exact glyphs
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          if (lastRendered >= 0) drawAt(lastRendered, true);
        });
      }

      // Draw initial frame deterministically at t=0
      drawAt(0, true);
      return drawAt;
    },
  };
})();
