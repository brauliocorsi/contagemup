import * as THREE from 'three';

/** Local canvas texture: nothing is fetched over the network. */
function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = 4;
  return texture;
}

const rand = (seed: () => number) => seed();

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Corrugated cardboard with tape. */
export function cardboardTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, ctx => {
    ctx.fillStyle = '#b98a58';
    ctx.fillRect(0, 0, 256, 256);
    const noise = seeded(7);
    for (let i = 0; i < 2600; i++) {
      const x = rand(noise) * 256;
      const y = rand(noise) * 256;
      ctx.fillStyle = noise() > 0.5 ? 'rgba(255,235,200,0.16)' : 'rgba(90,55,25,0.14)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(120,80,40,0.35)';
    ctx.lineWidth = 2;
    for (let x = 8; x < 256; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(230,215,180,0.75)';
    ctx.fillRect(0, 108, 256, 40);
    ctx.fillStyle = 'rgba(120,80,40,0.18)';
    ctx.fillRect(0, 108, 256, 4);
  });
}

/** Wooden pallet deck. */
export function woodTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 128, ctx => {
    ctx.fillStyle = '#8a6339';
    ctx.fillRect(0, 0, 256, 128);
    const noise = seeded(23);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = noise() > 0.5 ? 'rgba(255,225,180,0.12)' : 'rgba(60,35,15,0.16)';
      ctx.fillRect(rand(noise) * 256, rand(noise) * 128, 6, 1);
    }
    ctx.fillStyle = 'rgba(50,30,12,0.55)';
    for (const y of [0, 42, 84]) ctx.fillRect(0, y, 256, 4);
    for (const x of [0, 84, 170]) ctx.fillRect(x, 0, 5, 128);
  });
}

/** Polished concrete with a faint expansion joint grid. */
export function floorTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, ctx => {
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, 512, 512);
    const noise = seeded(91);
    for (let i = 0; i < 26000; i++) {
      const v = rand(noise);
      ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,45,50,0.06)';
      ctx.fillRect(rand(noise) * 512, rand(noise) * 512, 2, 2);
    }
    ctx.strokeStyle = 'rgba(60,66,72,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, 510, 510);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.strokeRect(4, 4, 504, 504);
  }, [18, 24]);
}

/** Yellow-and-black hazard stripes for the danger zebra. */
export function zebraTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, ctx => {
    ctx.fillStyle = '#1c1f22';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f2c200';
    for (let i = -64; i < 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i + 16 - 64, 64);
      ctx.lineTo(i - 64, 64);
      ctx.closePath();
      ctx.fill();
    }
  }, [6, 1]);
}

/** Painted floor marking: text only, transparent elsewhere. */
export function floorTextTexture(text: string, color = '#f2c200', bold = true): THREE.CanvasTexture {
  return canvasTexture(512, 256, ctx => {
    ctx.clearRect(0, 0, 512, 256);
    ctx.font = `${bold ? '700' : '500'} 150px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 132);
  });
}

/** Arrow painted on the floor. */
export function arrowTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 256, ctx => {
    ctx.clearRect(0, 0, 128, 256);
    ctx.fillStyle = '#f2c200';
    ctx.beginPath();
    ctx.moveTo(64, 12);
    ctx.lineTo(116, 96);
    ctx.lineTo(84, 96);
    ctx.lineTo(84, 244);
    ctx.lineTo(44, 244);
    ctx.lineTo(44, 96);
    ctx.lineTo(12, 96);
    ctx.closePath();
    ctx.fill();
  });
}

/** Crisp label for a sprite or a face plate. */
export function labelTexture(code: string, options?: { bg?: string; fg?: string; sub?: string }): THREE.CanvasTexture {
  const bg = options?.bg ?? '#f4f6f8';
  const fg = options?.fg ?? '#16202b';
  return canvasTexture(512, 256, ctx => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 246);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 150px system-ui, sans-serif';
    ctx.fillText(code, 256, options?.sub ? 104 : 128);
    if (options?.sub) {
      ctx.font = '600 56px system-ui, sans-serif';
      ctx.fillText(options.sub, 256, 196);
    }
  });
}

export function disposeTexture(texture: THREE.Texture | null | undefined) {
  texture?.dispose();
}
