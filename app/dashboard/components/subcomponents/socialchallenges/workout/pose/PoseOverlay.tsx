"use client";
import { useEffect, useRef } from "react";
import type { Landmark } from "./analyzers/angles";

const CONNECTIONS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
  [11, 12],
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 29],
  [27, 31],
  [29, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [28, 32],
  [30, 32],
];

export function PoseOverlay({
  landmarks,
  width,
  height,
  mirrored = false,
  accent = "#10b981",
}: {
  landmarks: Landmark[] | null;
  width: number;
  height: number;
  mirrored?: boolean;
  accent?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (!landmarks || landmarks.length < 29) return;

    const px = (x: number) => (mirrored ? (1 - x) * width : x * width);
    const py = (y: number) => y * height;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.85;
    for (const [a, b] of CONNECTIONS) {
      if (a >= landmarks.length || b >= landmarks.length) continue;
      ctx.beginPath();
      ctx.moveTo(px(landmarks[a][0]), py(landmarks[a][1]));
      ctx.lineTo(px(landmarks[b][0]), py(landmarks[b][1]));
      ctx.stroke();
    }

    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < 29; i++) {
      ctx.beginPath();
      ctx.arc(px(landmarks[i][0]), py(landmarks[i][1]), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
      if (idx >= landmarks.length) continue;
      ctx.beginPath();
      ctx.arc(px(landmarks[idx][0]), py(landmarks[idx][1]), 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [landmarks, width, height, mirrored, accent]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
