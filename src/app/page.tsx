"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";

export default function Home() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loadingText, setLoadingText] = useState("Loading scene...");

  // 用來儲存核心的旋轉數值 (pitch: 上下仰角, yaw: 左右平角)
  const rotation = useRef({ pitch: 0, yaw: 0 });
  
  // 用來記錄手機觸控滑動時，上一幀的手指位置
  const previousTouch = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!containerRef.current) return;

    // 1. 初始化場景
    const scene = new THREE.Scene();
    
    // 2. 初始化攝影機 (固定人眼高度)
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 1.6, 0); 

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerRef.current.appendChild(renderer.domElement);

    // 建立 3D 群組用來包裹並擺正 MAtCha 模型
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    // 3. 載入 MAtCha 點雲
    const loader = new PLYLoader();
    loader.load(
      "/scene_small.ply",
      (geometry) => {
        setLoadingText("");

        const material = new THREE.PointsMaterial({
          size: 0.05,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          sizeAttenuation: true
        });

        const pointsMesh = new THREE.Points(geometry, material);
        modelGroup.add(pointsMesh);

        // 🎯 套用你測試出最完美的建築物擺正角度
        modelGroup.rotation.x = +Math.PI / 2;
        modelGroup.rotation.y = -Math.PI / 9; 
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

    // 4. 【電腦版】監聽鍵盤 ↑ ↓ ← →
    const handleKeyDown = (event: KeyboardEvent) => {
      const speed = 0.05; 
      switch (event.key) {
        case "ArrowUp":
          rotation.current.pitch = Math.min(rotation.current.pitch + speed, Math.PI / 4); // 限制抬頭 45 度
          break;
        case "ArrowDown":
          rotation.current.pitch = Math.max(rotation.current.pitch - speed, -Math.PI / 4); // 限制低頭 45 度
          break;
        case "ArrowLeft":
          rotation.current.yaw += speed;
          break;
        case "ArrowRight":
          rotation.current.yaw -= speed;
          break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    // 5. 【手機版】精準觸控滑動控制 (解決只能左右轉的 Bug)
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        // 記錄手指放上去的第一個坐標
        previousTouch.current.x = event.touches[0].clientX;
        previousTouch.current.y = event.touches[0].clientY;
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        // 計算手指移動的物理差值 (Delta)
        const deltaX = event.touches[0].clientX - previousTouch.current.x;
        const deltaY = event.touches[0].clientY - previousTouch.current.y;

        // 將物理像素轉化為 3D 旋轉弧度 (乘上靈敏度係數 0.005)
        const sensitivity = 0.005;
        
        // 手指左右滑動 (deltaX) 帶動左右轉 (yaw)
        rotation.current.yaw += deltaX * sensitivity;
        
        // 手指上下滑動 (deltaY) 帶動上下看 (pitch)
        // 注意：加減號決定了是「跟隨手指」還是「反向模擬鏡頭」，這裡採用直覺的跟隨
        rotation.current.pitch = Math.max(
          -Math.PI / 4,
          Math.min(Math.PI / 4, rotation.current.pitch + deltaY * sensitivity)
        );

        // 更新當前坐標，留給下一訊框計算
        previousTouch.current.x = event.touches[0].clientX;
        previousTouch.current.y = event.touches[0].clientY;
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });

    // 6. 動態渲染迴圈 (極致方正的 YXZ 歐拉角鎖定)
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      // 強制設定旋轉順序為 'YXZ'：徹底閹割斜移，保證水平與垂直完全獨立聽話
      camera.rotation.order = 'YXZ';

      // 平滑緩動 (Lerp 0.1)，讓不論是按鍵盤還是手指滑動，都有優雅的絲滑感
      camera.rotation.x += (rotation.current.pitch - camera.rotation.x) * 0.1;
      camera.rotation.y += (rotation.current.yaw - camera.rotation.y) * 0.1;

      renderer.render(scene, camera);
    };
    animate();

    // 視窗自動縮放
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      cancelAnimationFrame(animationFrameId);
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, []);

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

      {/* 3D 背景畫布 (這次不需要任何前景滾動層了，全螢幕直接互動) */}
      <div ref={containerRef} className="fixed top-0 left-0 w-screen h-screen z-10" />

      {/* RWD 文青風彈窗 */}
      <div className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center md:justify-start md:items-end md:p-12 p-6">
        <div className="pointer-events-auto select-none bg-neutral-950/40 p-6 rounded-xl backdrop-blur-md border border-stone-800/40 w-full max-w-[calc(100vw-3rem)] md:max-w-md shadow-2xl">
          <p className="font-sans text-sm md:text-md tracking-[0.2em] uppercase text-stone-300 font-light leading-relaxed mb-4 md:mb-6">
            MAtCha Reconstructed Scene
          </p>
          
          {/* 電腦版提示 */}
          <p className="hidden md:block font-serif text-xs italic text-stone-500 tracking-wide leading-loose">
            使用鍵盤 <span className="not-italic text-stone-300 font-sans mx-1">↑ ↓ ← →</span> 可以移動場景
          </p>
          
          {/* 手機版提示 */}
          <p className="block md:hidden font-serif text-xs italic text-stone-400 tracking-wide leading-loose">
            滑動螢幕可以移動場景
          </p>
        </div>
      </div>
    </main>
  );
}