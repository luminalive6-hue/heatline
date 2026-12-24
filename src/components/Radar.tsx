import { useEffect, useRef } from 'react';
import type { RadarEntity, RadarPath } from '../game/types';

interface RadarProps {
  paths: RadarPath[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: RadarEntity[];
}

export function Radar({
  paths,
  playerX,
  playerZ,
  playerYaw,
  entities,
}: RadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 186;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Tactical Intervention style alpine highway minimap showing ~±420m around player
    // so both split forks, red truss bridge, drawbridge, and civilian traffic read clearly!
    const halfRange = 420;
    const scale = size / (halfRange * 2);
    const cx = size / 2;
    const cy = size / 2;
    const toX = (x: number) => cx + (x - playerX) * scale;
    const toY = (z: number) => cy + (z - playerZ) * scale;

    ctx.clearRect(0, 0, size, size);
    // Subtle pine valley backdrop gradient
    const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.72);
    bg.addColorStop(0, 'rgba(20, 29, 25, 0.92)');
    bg.addColorStop(1, 'rgba(11, 16, 18, 0.94)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();

    // Subtle elevation/distance contour rings
    ctx.strokeStyle = 'rgba(134, 165, 146, 0.11)';
    ctx.lineWidth = 1;
    for (const r of [140, 280]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw main highway, distinct split forks, drawbridge, red truss bridge, and ramps
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const order: RadarPath['kind'][] = ['fork', 'main', 'bridge', 'truss', 'ramp'];
    for (const kind of order) {
      for (const p of paths) {
        if (p.kind !== kind || p.points.length < 2) continue;

        ctx.beginPath();
        ctx.moveTo(toX(p.points[0].x), toY(p.points[0].z));
        for (let i = 1; i < p.points.length; i++) {
          ctx.lineTo(toX(p.points[i].x), toY(p.points[i].z));
        }

        if (kind === 'main') {
          // Outer dark casing + crisp light highway fill
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.78)';
          ctx.lineWidth = Math.max(5.5, p.width * scale);
        } else if (kind === 'fork') {
          // Clearly distinct amber-slate secret backroad fork
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
          ctx.lineWidth = Math.max(3.6, p.width * scale);
        } else if (kind === 'bridge') {
          ctx.strokeStyle = 'rgba(14, 165, 233, 0.9)';
          ctx.lineWidth = Math.max(6.2, p.width * scale);
        } else if (kind === 'truss') {
          ctx.strokeStyle = 'rgba(220, 68, 55, 0.92)';
          ctx.lineWidth = Math.max(6.4, p.width * scale);
        } else {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.95)';
          ctx.lineWidth = Math.max(3.2, p.width * scale * 0.9);
        }
        ctx.stroke();
      }
    }

    // Draw civilian traffic dots lightly so they never clutter combat vehicles
    for (const e of entities) {
      if (e.kind !== 'civilian') continue;
      const ex = toX(e.x);
      const ey = toY(e.z);
      if (ex < -6 || ex > size + 6 || ey < -6 || ey > size + 6) continue;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Combat vehicles & clamped Pine Ridge Lodge Helipad beacon
    for (const e of entities) {
      if (e.kind === 'civilian') continue;
      let ex = toX(e.x);
      let ey = toY(e.z);

      if (e.kind === 'heli') {
        const margin = 12;
        const dx = ex - cx;
        const dy = ey - cy;
        const maxOff = size / 2 - margin;
        if (Math.abs(dx) > maxOff || Math.abs(dy) > maxOff) {
          const factor = maxOff / Math.max(Math.abs(dx), Math.abs(dy));
          ex = cx + dx * factor;
          ey = cy + dy * factor;
        }
        ctx.fillStyle = 'rgba(13, 20, 18, 0.92)';
        ctx.beginPath();
        ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', ex, ey + 0.5);
        continue;
      }

      if (ex < -10 || ex > size + 10 || ey < -10 || ey > size + 10) continue;

      if (e.kind === 'vip') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff7ed';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (e.kind === 'pickup_repair') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ecfdf5';
        ctx.font = 'bold 8px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', ex, ey + 0.5);
      } else if (e.kind === 'pickup_cash') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 7.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', ex, ey + 0.5);
      } else if (e.kind === 'pickup_boost') {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.92)';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0f9ff';
        ctx.font = 'bold 7.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('»', ex, ey);
      } else if (e.kind === 'boulder') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (e.kind === 'oil_drum') {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.rect(ex - 3.2, ey - 3.2, 6.4, 6.4);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (e.kind === 'car_cop' || e.kind === 'ally') {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(-e.yaw);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-2.4, -3.6, 4.8, 7.2);
        ctx.restore();
      } else if (e.kind === 'car_robber' || e.kind === 'enemy') {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(-e.yaw);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-2.4, -3.6, 4.8, 7.2);
        ctx.restore();
      }
    }

    // Player cone + triangle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 18, -Math.PI / 2 - 0.48, -Math.PI / 2 + 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.6, 3.6);
    ctx.lineTo(-3.6, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 10);

    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }, [paths, playerX, playerZ, playerYaw, entities]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 186, height: 186 }}
      className="block rounded-md shadow-lg"
      aria-label="Alpine Highway Minimap"
    />
  );
}
