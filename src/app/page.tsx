"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export default function Home() {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [loadingText, setLoadingText] = useState("正在讀取空間記憶...");

  // 儲存鍵盤帶來的「乾淨的」上下、左右旋轉角度（弧度）
  const rotationOffset = useRef({ pitch: 0, yaw: 0 });

  useEffect(() => {
    if (!containerRef.current || !scrollRef.current) return;

    // 1. 初始化場景
    const scene = new THREE.Scene();
    
    // 2. 初始化攝影機（完全不要給它任何初始旋轉，保持 0,0,0 預設狀態）
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 1.6, 0); 

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerRef.current.appendChild(renderer.domElement);

    // ✨【核心解法】建立一個空的 3D 群組（當作導正模型的紙箱）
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
        
        // 1. 先把模型放進群組（紙箱）裡
        modelGroup.add(pointsMesh);

        // 2. ✨ 只對群組進行旋轉修正！把你測試出最完美的水平角度套在群組上
        // 這樣在群組內部，建築物就已經被徹底擺正了，外面的人看它就是正的
        modelGroup.rotation.x = +Math.PI / 2;
        modelGroup.rotation.y = -Math.PI / 9; 

        initScroll();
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

    // 4. 手機版控制：網頁滑動
    let ctx: any;
    const scrollProgress = { value: 0 };
    
    const initScroll = () => {
      ctx = gsap.context(() => {
        gsap.to(scrollProgress, {
          value: 1,
          scrollTrigger: {
            trigger: scrollRef.current,
            start: "top top",
            end: "bottom bottom",
            scrub: 1,
          },
        });
      }, scrollRef);
    };

    // 5. 電腦版控制：只改變純粹的 pitch (上下) 和 yaw (左右) 數值
    const handleKeyDown = (event: KeyboardEvent) => {
      const speed = 0.05; 
      
      switch (event.key) {
        case "ArrowUp":    // 抬頭
          rotationOffset.current.pitch = Math.min(rotationOffset.current.pitch + speed, Math.PI / 4); // 限制抬頭最大 45 度
          break;
        case "ArrowDown":  // 低頭
          rotationOffset.current.pitch = Math.max(rotationOffset.current.pitch - speed, -Math.PI / 4); // 限制低頭最大 45 度
          break;
        case "ArrowLeft":  // 左轉
          rotationOffset.current.yaw += speed;
          break;
        case "ArrowRight": // 右轉
          rotationOffset.current.yaw -= speed;
          break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    // 6. 動態渲染迴圈 (拋棄四元數，用最標準的歐拉角順序)
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      // 手機版滑動帶來的基礎左右旋轉
      const mobileYaw = scrollProgress.value * Math.PI * 2;

      // 最終攝影機該有的標準角度
      const targetPitch = rotationOffset.current.pitch;           // 純上下
      const targetYaw = mobileYaw + rotationOffset.current.yaw;    // 純左右

      // ✨【關鍵】強制設定旋轉順序為 'YXZ'
      // 這代表 Three.js 會「先固定住 Y 軸（絕對世界垂直軸）做左右轉，接著才在局部做上下轉」
      // 這能徹底物理閹割掉任何斜向位移或亂轉的可能！
      camera.rotation.order = 'YXZ';

      // 平滑緩動套用
      camera.rotation.x += (targetPitch - camera.rotation.x) * 0.1;
      camera.rotation.y += (targetYaw - camera.rotation.y) * 0.1;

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
      cancelAnimationFrame(animationFrameId);
      if (ctx) ctx.revert();
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, []);

  return (
    <main className="relative min-h-screen bg-neutral-950 text-stone-200 overflow-x-hidden selection:bg-stone-800">
      {loadingText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950">
          <p className="text-sm tracking-[0.2em] font-serif italic text-stone-400 animate-pulse">
            {loadingText}
          </p>
        </div>
      )}

      <div ref={containerRef} className="fixed top-0 left-0 w-screen h-screen z-10" />

      <div ref={scrollRef} className="relative z-20 h-[400vh] pointer-events-none">
        {/* 【外層包裹容器】
          設定為固定定位、滿版，並在手機版預設使用 flex + items-end + justify-center 
          這能確保在手機上，這個 Modal 會自動乖乖在正下方水平置中。
        */}
        <div className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center md:justify-start md:items-end md:p-12 p-6">
          
          {/* 【Modal 本體】
            - 手機版 (預設): w-full (滿寬), max-w-[calc(100vw-3rem)] (扣除兩邊間距), bottom 無需設定因為被外層 flex 控制。
            - 電腦版 (md:): max-w-md (限制最大寬度)。
          */}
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
      </div>
    </main>
  );
}