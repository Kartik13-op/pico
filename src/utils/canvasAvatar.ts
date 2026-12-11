import { AvatarProfile } from '@/src/types/pico';
import { getThemeForAvatar } from '@/src/utils/avatarStore';

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  roundFactor = 0.22,
) {
  const n = points.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];

    const startX = curr[0] - v1x * roundFactor;
    const startY = curr[1] - v1y * roundFactor;
    const endX = curr[0] + v2x * roundFactor;
    const endY = curr[1] + v2y * roundFactor;

    if (i === 0) ctx.moveTo(startX, startY);
    else ctx.lineTo(startX, startY);

    ctx.quadraticCurveTo(curr[0], curr[1], endX, endY);
  }
  ctx.closePath();
}

export function drawAvatarShapePath(
  ctx: CanvasRenderingContext2D,
  shape: AvatarProfile['shape'],
  r: number,
) {
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  } else if (shape === 'square') {
    ctx.beginPath();
    ctx.roundRect(-r * 0.94, -r * 0.94, r * 1.88, r * 1.88, r * 0.42);
  } else if (shape === 'triangle') {
    const pts: Array<[number, number]> = [
      [0, -r * 1.12],
      [r * 1.05, r * 0.86],
      [-r * 1.05, r * 0.86],
    ];
    drawPolygonPath(ctx, pts, 0.22);
  } else if (shape === 'hexagon') {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      pts.push([Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06]);
    }
    drawPolygonPath(ctx, pts, 0.16);
  } else {
    // 5-point cozy rounded Star
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r * 1.24 : r * 0.62;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    drawPolygonPath(ctx, pts, 0.14);
  }
}

export interface CanvasAvatarOptions {
  x: number;
  y: number;
  radius: number;
  avatar: AvatarProfile;
  seat?: number;
  scaleX?: number;
  scaleY?: number;
  happy?: boolean;
  lookAngle?: number;
  gunAngle?: number;
  nowMs?: number;
  teamRingColor?: string;
}

export function drawCanvasAvatar(ctx: CanvasRenderingContext2D, opts: CanvasAvatarOptions) {
  const {
    x,
    y,
    radius,
    avatar,
    seat = 0,
    scaleX = 1,
    scaleY = 1,
    happy = false,
    lookAngle,
    gunAngle,
    nowMs = 0,
    teamRingColor,
  } = opts;
  const theme = getThemeForAvatar(avatar, seat);
  const shape = avatar.isBot ? 'star' : avatar.shape;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  // Bot star animated gradient glow aura
  if (avatar.isBot) {
    const pulse = 1 + Math.sin(nowMs * 0.005 + seat) * 0.09;
    const glowR = radius * 1.75 * pulse;
    const grad = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, glowR);
    grad.addColorStop(0, theme.solid);
    grad.addColorStop(0.55, `${theme.solid}88`);
    grad.addColorStop(1, `${theme.solid}00`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional handheld blaster gun rendered behind/beside body
  if (typeof gunAngle === 'number') {
    ctx.save();
    ctx.rotate(gunAngle);
    ctx.fillStyle = '#3C3733';
    ctx.strokeStyle = '#2B2825';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(radius * 0.45, -radius * 0.24, radius * 0.95, radius * 0.48, radius * 0.16);
    ctx.fill();
    ctx.stroke();

    // Blaster muzzle tip accent
    ctx.fillStyle = theme.solid;
    ctx.beginPath();
    ctx.roundRect(radius * 1.15, -radius * 0.2, radius * 0.28, radius * 0.4, radius * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Soft ground drop shadow
  ctx.save();
  ctx.translate(0, Math.max(2.5, radius * 0.15));
  ctx.fillStyle = 'rgba(43, 40, 37, 0.15)';
  drawAvatarShapePath(ctx, shape, radius);
  ctx.fill();
  ctx.restore();

  // Main Avatar Body
  ctx.fillStyle = theme.solid;
  ctx.strokeStyle = '#2B2825';
  ctx.lineWidth = Math.max(2, radius * 0.11);
  drawAvatarShapePath(ctx, shape, radius);
  ctx.fill();
  ctx.stroke();

  if (teamRingColor) {
    ctx.strokeStyle = teamRingColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft highlight sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.arc(-radius * 0.28, -radius * 0.34, radius * 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Cute Eyes & Cozy Smile (shifted slightly down inside triangles so face stays centered)
  const faceY = shape === 'triangle' ? radius * 0.16 : 0;
  const lookX = typeof lookAngle === 'number' ? Math.cos(lookAngle) * radius * 0.08 : 0;
  const lookY = typeof lookAngle === 'number' ? Math.sin(lookAngle) * radius * 0.06 : 0;
  const eyeSpan = radius * 0.31;
  const eyeY = faceY - radius * 0.12 + lookY;
  const eyeR = Math.max(1.8, radius * 0.12);

  if (happy) {
    ctx.strokeStyle = '#2B2825';
    ctx.lineWidth = Math.max(1.8, radius * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-eyeSpan + lookX, eyeY + eyeR * 0.3, eyeR * 1.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeSpan + lookX, eyeY + eyeR * 0.3, eyeR * 1.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#2B2825';
    ctx.beginPath();
    ctx.arc(-eyeSpan + lookX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.arc(eyeSpan + lookX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-eyeSpan + lookX - eyeR * 0.28, eyeY - eyeR * 0.28, eyeR * 0.35, 0, Math.PI * 2);
    ctx.arc(eyeSpan + lookX - eyeR * 0.28, eyeY - eyeR * 0.28, eyeR * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cheeks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.arc(-radius * 0.44 + lookX, faceY + radius * 0.12 + lookY, radius * 0.1, 0, Math.PI * 2);
  ctx.arc(radius * 0.44 + lookX, faceY + radius * 0.12 + lookY, radius * 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Cozy Smile
  ctx.strokeStyle = '#2B2825';
  ctx.lineWidth = Math.max(1.8, radius * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(lookX, faceY + radius * 0.12 + lookY, radius * 0.23, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();

  ctx.restore();
}
