"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

/** 描述如何把載入的 mesh 擺正 */
export type MeshTransform =
  | {
      kind: "manual";
      rotationXDeg?: number;
      rotationYDeg?: number;
      rotationZDeg?: number;
    }
  | {
      kind: "pca";
      /** PCA 對齊後沿 X 軸補正角度（例：-90 把躺平的建築立起來） */
      tiltFixXDeg?: number;
      /** PCA 對齊後沿 Y 軸補正角度 */
      tiltFixYDeg?: number;
    };

export type SceneConfig = {
  /** PLY 檔路徑 */
  modelUrl: string;
  /** 相機初始位置 (x, y, z) */
  initialPosition: [number, number, number];
  /** 相機初始上下視角（度） */
  initialPitchDeg: number;
  /** 相機初始左右視角（度） */
  initialYawDeg: number;
  /** Mesh 擺正方式 */
  meshTransform: MeshTransform;
  /** 目前場景的顯示名稱（顯示在左右箭頭之間） */
  title: string;
  /** 「上一個 mesh」箭頭指向的 URL */
  prevHref: string;
  /** 「上一個 mesh」的無障礙標籤 */
  prevLabel: string;
  /** 「下一個 mesh」箭頭指向的 URL */
  nextHref: string;
  /** 「下一個 mesh」的無障礙標籤 */
  nextLabel: string;
};

/* -------------------------------------------------------------------------- */
/* 互動參數                                                                   */
/* -------------------------------------------------------------------------- */

const PITCH_LIMIT = Math.PI / 4; // 上下視角上限 ±45°
const KEY_ROTATE_SPEED = 0.05;   // 鍵盤每次按下的旋轉量（弧度）
const TOUCH_SENSITIVITY = 0.005; // 觸控滑動 → 旋轉的靈敏度
const ROTATION_LERP = 0.1;       // 緩動係數（越大越快、越小越滑順）

/* -------------------------------------------------------------------------- */
/* PCA 自動對齊：把點雲最扁的方向轉到世界 Y 軸                                  */
/* -------------------------------------------------------------------------- */

/** Jacobi 法求 3x3 對稱矩陣的特徵值與特徵向量 */
function jacobiEigen3(M: number[][]) {
  const a = M.map((r) => r.slice());
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let iter = 0; iter < 50; iter++) {
    let p = 0;
    let q = 1;
    let max = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > max) { p = 0; q = 2; max = Math.abs(a[0][2]); }
    if (Math.abs(a[1][2]) > max) { p = 1; q = 2; max = Math.abs(a[1][2]); }
    if (max < 1e-10) break;

    const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
    const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
    const c = 1 / Math.sqrt(t * t + 1);
    const s = t * c;
    const apq = a[p][q];

    a[p][p] -= t * apq;
    a[q][q] += t * apq;
    a[p][q] = a[q][p] = 0;

    for (let i = 0; i < 3; i++) {
      if (i !== p && i !== q) {
        const aip = a[i][p];
        const aiq = a[i][q];
        a[i][p] = a[p][i] = c * aip - s * aiq;
        a[i][q] = a[q][i] = s * aip + c * aiq;
      }
      const vip = v[i][p];
      const viq = v[i][q];
      v[i][p] = c * vip - s * viq;
      v[i][q] = s * vip + c * viq;
    }
  }

  return { values: [a[0][0], a[1][1], a[2][2]], vectors: v };
}

/** PCA 自動對齊並把 bounding box 中心移到原點 */
function autoAlignMesh(
  geometry: THREE.BufferGeometry,
  modelGroup: THREE.Group,
  tiltFixXDeg: number,
  tiltFixYDeg: number
) {
  const pos = geometry.attributes.position;
  const N = pos.count;
  const step = Math.max(1, Math.floor(N / 50000)); // 取樣上限 5 萬點

  // 質心
  let cx = 0, cy = 0, cz = 0, cnt = 0;
  for (let i = 0; i < N; i += step) {
    cx += pos.getX(i);
    cy += pos.getY(i);
    cz += pos.getZ(i);
    cnt++;
  }
  cx /= cnt; cy /= cnt; cz /= cnt;

  // 共變異矩陣
  let cxx = 0, cyy = 0, czz = 0, cxy = 0, cxz = 0, cyz = 0;
  for (let i = 0; i < N; i += step) {
    const x = pos.getX(i) - cx;
    const y = pos.getY(i) - cy;
    const z = pos.getZ(i) - cz;
    cxx += x * x; cyy += y * y; czz += z * z;
    cxy += x * y; cxz += x * z; cyz += y * z;
  }
  const cov = [
    [cxx / cnt, cxy / cnt, cxz / cnt],
    [cxy / cnt, cyy / cnt, cyz / cnt],
    [cxz / cnt, cyz / cnt, czz / cnt],
  ];

  const { values, vectors } = jacobiEigen3(cov);
  const idx = [0, 1, 2].sort((a, b) => values[b] - values[a]);
  const upAxis = new THREE.Vector3(
    vectors[0][idx[2]],
    vectors[1][idx[2]],
    vectors[2][idx[2]]
  ).normalize();

  // 若多數點落在 upAxis 正向（代表它指向地板），翻過來才是真正的「上」
  let above = 0;
  for (let i = 0; i < N; i += step) {
    const dot =
      (pos.getX(i) - cx) * upAxis.x +
      (pos.getY(i) - cy) * upAxis.y +
      (pos.getZ(i) - cz) * upAxis.z;
    if (dot > 0) above++;
  }
  if (above > cnt / 2) upAxis.multiplyScalar(-1);

  modelGroup.quaternion.setFromUnitVectors(upAxis, new THREE.Vector3(0, 1, 0));
  modelGroup.rotateX((tiltFixXDeg * Math.PI) / 180);
  modelGroup.rotateY((tiltFixYDeg * Math.PI) / 180);

  modelGroup.position.set(0, 0, 0);
  modelGroup.updateMatrixWorld(true);
  const center = new THREE.Box3().setFromObject(modelGroup).getCenter(new THREE.Vector3());
  modelGroup.position.sub(center);
}

/** 把指定的擺正方式套用到 modelGroup 上 */
function applyMeshTransform(
  geometry: THREE.BufferGeometry,
  modelGroup: THREE.Group,
  transform: MeshTransform
) {
  if (transform.kind === "pca") {
    autoAlignMesh(
      geometry,
      modelGroup,
      transform.tiltFixXDeg ?? 0,
      transform.tiltFixYDeg ?? 0
    );
    return;
  }

  // manual：直接套用使用者指定的歐拉角
  modelGroup.rotation.x = ((transform.rotationXDeg ?? 0) * Math.PI) / 180;
  modelGroup.rotation.y = ((transform.rotationYDeg ?? 0) * Math.PI) / 180;
  modelGroup.rotation.z = ((transform.rotationZDeg ?? 0) * Math.PI) / 180;
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function SceneViewer({ config }: { config: SceneConfig }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loadingText, setLoadingText] = useState("Loading scene...");

  // lerp 目標的相機角度（鍵盤 / 觸控都只更新這裡，由動畫迴圈緩動帶過去）
  const rotation = useRef({
    pitch: (config.initialPitchDeg * Math.PI) / 180,
    yaw: (config.initialYawDeg * Math.PI) / 180,
  });
  const previousTouch = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 切換場景時要重置 lerp 目標角度
    rotation.current.pitch = (config.initialPitchDeg * Math.PI) / 180;
    rotation.current.yaw = (config.initialYawDeg * Math.PI) / 180;

    // ---- 場景 / 相機 / Renderer ------------------------------------------
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.rotation.order = "YXZ"; // 鎖定旋轉順序：水平 / 垂直完全獨立
    camera.position.set(...config.initialPosition);
    camera.rotation.x = rotation.current.pitch;
    camera.rotation.y = rotation.current.yaw;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // ---- 載入點雲 --------------------------------------------------------
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    setLoadingText("Loading scene...");

    new PLYLoader().load(
      config.modelUrl,
      (geometry) => {
        const material = new THREE.PointsMaterial({
          size: 0.05,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          sizeAttenuation: true,
        });
        modelGroup.add(new THREE.Points(geometry, material));
        applyMeshTransform(geometry, modelGroup, config.meshTransform);
        setLoadingText("");
      },
      (xhr) => {
        if (xhr.total > 0) {
          setLoadingText(`Loading ... ${Math.round((xhr.loaded / xhr.total) * 100)}%`);
        }
      },
      (err) => {
        console.error(err);
        setLoadingText("❌ 讀取失敗");
      }
    );

    // ---- 鍵盤控制（桌機） -------------------------------------------------
    const handleKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowUp":
          rotation.current.pitch = Math.min(rotation.current.pitch + KEY_ROTATE_SPEED, PITCH_LIMIT);
          break;
        case "ArrowDown":
          rotation.current.pitch = Math.max(rotation.current.pitch - KEY_ROTATE_SPEED, -PITCH_LIMIT);
          break;
        case "ArrowLeft":
          rotation.current.yaw += KEY_ROTATE_SPEED;
          break;
        case "ArrowRight":
          rotation.current.yaw -= KEY_ROTATE_SPEED;
          break;
      }
    };

    // ---- 觸控控制（手機） -------------------------------------------------
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      previousTouch.current.x = event.touches[0].clientX;
      previousTouch.current.y = event.touches[0].clientY;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - previousTouch.current.x;
      const dy = event.touches[0].clientY - previousTouch.current.y;

      rotation.current.yaw += dx * TOUCH_SENSITIVITY;
      rotation.current.pitch = Math.max(
        -PITCH_LIMIT,
        Math.min(PITCH_LIMIT, rotation.current.pitch + dy * TOUCH_SENSITIVITY)
      );

      previousTouch.current.x = event.touches[0].clientX;
      previousTouch.current.y = event.touches[0].clientY;
    };

    // ---- 視窗縮放 ---------------------------------------------------------
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("resize", handleResize);

    // ---- 渲染迴圈 ---------------------------------------------------------
    let animationFrameId = 0;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      camera.rotation.x += (rotation.current.pitch - camera.rotation.x) * ROTATION_LERP;
      camera.rotation.y += (rotation.current.yaw - camera.rotation.y) * ROTATION_LERP;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [config]);

  return (
    <main className="relative min-h-screen bg-neutral-950 text-stone-200 overflow-hidden selection:bg-stone-800 touch-none">
      {/* 載入畫面 */}
      {loadingText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950">
          <p className="text-sm tracking-[0.2em] font-serif italic text-stone-400 animate-pulse">
            {loadingText}
          </p>
        </div>
      )}

      {/* 3D 畫布 */}
      <div ref={containerRef} className="fixed top-0 left-0 w-screen h-screen z-10" />

      {/* 左上：上一個 / 場景名稱 / 下一個 */}
      <nav
        aria-label="切換場景"
        className="fixed top-6 left-6 z-40 flex items-center gap-2 sm:gap-3 pointer-events-auto select-none bg-neutral-950/40 px-3 sm:px-4 py-2 sm:py-3 rounded-xl backdrop-blur-md border border-stone-800/40"
      >
        <Link
          href={config.prevHref}
          prefetch={false}
          aria-label={`上一個：${config.prevLabel}`}
          className="group flex items-center justify-center w-8 h-8 rounded-lg text-stone-300 hover:bg-stone-100/5 hover:text-stone-100 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <span className="font-sans text-xs tracking-[0.2em] uppercase text-stone-200 font-light px-1 min-w-0">
          {config.title}
        </span>
        <Link
          href={config.nextHref}
          prefetch={false}
          aria-label={`下一個：${config.nextLabel}`}
          className="group flex items-center justify-center w-8 h-8 rounded-lg text-stone-300 hover:bg-stone-100/5 hover:text-stone-100 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-5 h-5 group-hover:translate-x-0.5 transition-transform"
          >
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      </nav>

      {/* RWD 文青風彈窗 */}
      <div className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center md:justify-start md:items-end md:p-12 p-6">
        <div className="pointer-events-auto select-none bg-neutral-950/40 p-6 rounded-xl backdrop-blur-md border border-stone-800/40 w-full max-w-[calc(100vw-3rem)] md:max-w-md shadow-2xl">
          <p className="font-sans text-sm md:text-md tracking-[0.2em] uppercase text-stone-300 font-light leading-relaxed mb-4 md:mb-6">
            MAtCha Result
          </p>
          <p className="hidden md:block font-serif text-xs italic text-stone-500 tracking-wide leading-loose">
            Use the <span className="not-italic text-stone-300 font-sans mx-1">↑ ↓ ← →</span> keys to look around the scene
          </p>
          <p className="block md:hidden font-serif text-xs italic text-stone-400 tracking-wide leading-loose">
            Swipe the screen to look around the scene
          </p>
        </div>
      </div>
    </main>
  );
}
