// 1. Pillar Filter Tabs
(function initFilters() {
  const buttons = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.work-grid .card');

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      buttons.forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });

      cards.forEach((card) => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.classList.toggle('is-hidden', !match);
      });
    });
  });
})();

// 2. Lightweight 3D-Projected Crazyflie Drone Trajectory Visualizer
(function initDroneVisualizer() {
  const canvas = document.getElementById('drone-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = 460;
  const H = 320;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  const TRAJECTORIES = {
    helix: {
      name: 'Descending Helix',
      duration: 7.5,
      // Smooth 2.5-turn downward spiral inside normalized [-1,1] x [-1,1] x [0,1] volume
      point(u) {
        const turns = 2.5;
        const theta = u * turns * Math.PI * 2;
        const r = 0.72;
        return {
          x: r * Math.cos(theta),
          y: r * Math.sin(theta),
          z: 0.92 - 0.82 * u,
        };
      },
      closed: false,
    },
    sine: {
      name: 'Vertical Sine Wave',
      duration: 6.5,
      // Back-and-forth vertical oscillation in the X-Z plane with slight Y depth
      point(u) {
        const phase = u * Math.PI * 2;
        const x = 0.84 * Math.sin(phase);
        const z = 0.50 + 0.36 * Math.sin(3 * phase);
        const y = 0.22 * Math.cos(phase);
        return { x, y, z };
      },
      closed: true,
    },
    lissajous: {
      name: 'Lissajous 3:2',
      duration: 7.0,
      // Classic 3:2 frequency ratio figure-knot with gentle elevation wave
      point(u) {
        const t = u * Math.PI * 2;
        return {
          x: 0.80 * Math.sin(3 * t),
          y: 0.74 * Math.sin(2 * t),
          z: 0.52 + 0.16 * Math.cos(t),
        };
      },
      closed: true,
    },
  };

  let activeKey = 'helix';
  let isPlaying = true;
  let elapsed = 0;
  let lastTs = null;

  const titleEl = document.getElementById('sim-traj-name');
  const toggleBtn = document.getElementById('sim-toggle');
  const trajBtns = document.querySelectorAll('.traj-btn');

  trajBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeKey = btn.dataset.traj;
      elapsed = 0;
      titleEl.textContent = TRAJECTORIES[activeKey].name;
      trajBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      if (!isPlaying) render();
    });
  });

  toggleBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    toggleBtn.textContent = isPlaying ? 'Pause' : 'Play';
    toggleBtn.setAttribute('aria-label', isPlaying ? 'Pause trajectory animation' : 'Play trajectory animation');
    if (isPlaying) {
      lastTs = null;
      requestAnimationFrame(tick);
    }
  });

  // Isometric-style 3D projection with subtle continuous camera angle
  function project(p, yaw) {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const rx = p.x * cosY - p.y * sinY;
    const ry = p.x * sinY + p.y * cosY;
    const rz = p.z - 0.5;

    const pitch = 0.48;
    const scale = 138;
    const sx = W * 0.5 + rx * scale;
    const sy = H * 0.53 - rz * scale * 1.08 + ry * scale * Math.sin(pitch);
    return { x: sx, y: sy, depth: ry };
  }

  function drawCage(yaw) {
    const corners = [
      { x: -1, y: -1, z: 0 }, { x: 1, y: -1, z: 0 },
      { x: 1, y: 1, z: 0 },   { x: -1, y: 1, z: 0 },
      { x: -1, y: -1, z: 1 }, { x: 1, y: -1, z: 1 },
      { x: 1, y: 1, z: 1 },   { x: -1, y: 1, z: 1 },
    ];
    const pts = corners.map((c) => project(c, yaw));

    // Floor subtle fill
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.fillStyle = '#F6F4EE';
    ctx.fill();

    // Floor grid lines
    ctx.strokeStyle = '#E8E4DA';
    ctx.lineWidth = 1;
    for (let k = -0.5; k <= 0.5; k += 0.5) {
      const a = project({ x: k, y: -1, z: 0 }, yaw);
      const b = project({ x: k, y: 1, z: 0 }, yaw);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = project({ x: -1, y: k, z: 0 }, yaw);
      const d = project({ x: 1, y: k, z: 0 }, yaw);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    // Cage edges
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    ctx.strokeStyle = '#DDD8CC';
    ctx.lineWidth = 1;
    edges.forEach(([i, j]) => {
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[j].x, pts[j].y);
      ctx.stroke();
    });

    // Subtle axis label
    const zTop = project({ x: -1.06, y: -1.06, z: 1.02 }, yaw);
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8C8980';
    ctx.fillText('Z', zTop.x - 4, zTop.y);
  }

  function drawDrone(screenPos) {
    const r = 7;
    // Tiny quadcopter X-frame
    ctx.save();
    ctx.translate(screenPos.x, screenPos.y);
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.65);
    ctx.lineTo(r, r * 0.65);
    ctx.moveTo(-r, r * 0.65);
    ctx.lineTo(r, -r * 0.65);
    ctx.stroke();

    // 4 rotors
    const rotors = [
      [-r, -r * 0.65],
      [r, r * 0.65],
      [-r, r * 0.65],
      [r, -r * 0.65],
    ];
    rotors.forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#EBF3F1';
      ctx.fill();
      ctx.strokeStyle = '#184E45';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    });

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = '#9A4D2E';
    ctx.fill();
    ctx.restore();
  }

  function render() {
    const traj = TRAJECTORIES[activeKey];
    const u = (elapsed % traj.duration) / traj.duration;
    const yaw = 0.58 + Math.sin(elapsed * 0.22) * 0.16;

    ctx.clearRect(0, 0, W, H);
    drawCage(yaw);

    // Full reference trajectory (dashed)
    const steps = 180;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = project(traj.point(i / steps), yaw);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#BDB7A8';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    // Active traced trail behind the drone
    const trailFraction = 0.34;
    const trailSteps = 64;
    for (let i = 1; i <= trailSteps; i++) {
      const f0 = (i - 1) / trailSteps;
      const f1 = i / trailSteps;
      let u0 = u - (1 - f0) * trailFraction;
      let u1 = u - (1 - f1) * trailFraction;

      if (!traj.closed) {
        if (u1 < 0) continue;
        u0 = Math.max(0, u0);
      } else {
        u0 = (u0 + 1) % 1;
        u1 = (u1 + 1) % 1;
      }

      const p0 = project(traj.point(u0), yaw);
      const p1 = project(traj.point(u1), yaw);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(24, 78, 69, ${(0.12 + 0.85 * f1).toFixed(2)})`;
      ctx.lineWidth = 1.4 + 1.4 * f1;
      ctx.stroke();
    }

    // Ground shadow dot directly underneath drone
    const current3D = traj.point(u);
    const groundProj = project({ x: current3D.x, y: current3D.y, z: 0 }, yaw);
    const droneProj = project(current3D, yaw);

    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = 'rgba(154, 77, 46, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(groundProj.x, groundProj.y);
    ctx.lineTo(droneProj.x, droneProj.y);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(groundProj.x, groundProj.y, 5.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 24, 27, 0.14)';
    ctx.fill();

    // Crazyflie marker
    drawDrone(droneProj);
  }

  function tick(ts) {
    if (!isPlaying) return;
    if (lastTs !== null) {
      elapsed += Math.min((ts - lastTs) / 1000, 0.05);
    }
    lastTs = ts;
    render();
    requestAnimationFrame(tick);
  }

  render();
  requestAnimationFrame(tick);
})();
