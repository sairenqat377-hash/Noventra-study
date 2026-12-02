import React, { useEffect, useRef } from 'react';

export const LivelyBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;

    const orbs = Array.from({ length: 7 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 140 + (i % 4) * 55,
      vx: (Math.random() - 0.5) * 0.00028,
      vy: (Math.random() - 0.5) * 0.00022,
      hue: i % 2 === 0 ? '168, 85, 247' : i % 3 === 0 ? '217, 70, 239' : '124, 58, 237',
      alpha: 0.14 + (i % 3) * 0.04,
    }));

    const stars = Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.8,
      speed: 0.00008 + Math.random() * 0.00018,
      phase: Math.random() * Math.PI * 2,
    }));

    function resize() {
      if (!canvas) return;
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect?.width || window.innerWidth));
      height = Math.max(300, Math.floor(rect?.height || window.innerHeight));
      canvas.width = width;
      canvas.height = height;
    }

    let t = 0;
    function render() {
      if (!ctx) return;
      t += 0.014;
      ctx.clearRect(0, 0, width, height);

      // Drifting luminous purple nebula orbs
      for (const orb of orbs) {
        if (!prefersReduced) {
          orb.x += orb.vx;
          orb.y += orb.vy;
          if (orb.x < -0.15) orb.x = 1.15;
          if (orb.x > 1.15) orb.x = -0.15;
          if (orb.y < -0.15) orb.y = 1.15;
          if (orb.y > 1.15) orb.y = -0.15;
        }
        const cx = orb.x * width;
        const cy = orb.y * height;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, orb.r);
        grad.addColorStop(0, `rgba(${orb.hue}, ${orb.alpha})`);
        grad.addColorStop(1, `rgba(${orb.hue}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Flowing purple aurora ribbons
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        const baseY = height * (0.34 + w * 0.16);
        for (let x = 0; x <= width; x += 28) {
          const y =
            baseY +
            Math.sin(x * 0.004 + t + w * 1.4) * (28 + w * 10) +
            Math.cos(x * 0.002 - t * 0.7) * 18;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          w === 1 ? 'rgba(216, 180, 254, 0.16)' : 'rgba(168, 85, 247, 0.14)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Twinkling stardust particles
      for (const s of stars) {
        if (!prefersReduced) {
          s.y -= s.speed;
          if (s.y < 0) s.y = 1;
        }
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + s.phase));
        ctx.fillStyle = `rgba(243, 232, 255, ${twinkle * 0.65})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        animId = requestAnimationFrame(render);
      }
    }

    resize();
    render();
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-gradient-to-br from-[#2E1065] via-[#1B0D36] to-[#0E071C]"
      aria-hidden="true"
    >
      <img
        src={`${import.meta.env.BASE_URL}src/assets/images/noventra_purple_bg_1796074582808.jpg`}
        alt=""
        referrerPolicy="no-referrer"
        className="h-full w-full scale-105 object-cover opacity-55 dark:opacity-75"
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-white/70 via-[#F5F0FF]/78 to-[#EDE9FE]/88 dark:from-[#120A21]/55 dark:via-[#140B26]/65 dark:to-[#0E071B]/80" />
    </div>
  );
};
