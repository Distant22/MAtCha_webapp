import SceneViewer, { type SceneConfig } from "@/components/SceneViewer";

const CLASSIC_MESH_CONFIG: SceneConfig = {
  modelUrl: "/scene_small.ply",
  initialPosition: [0, 1.6, 0], // 站在原點、眼睛高度 1.6
  initialPitchDeg: 0,
  initialYawDeg: 0,
  meshTransform: {
    kind: "manual",
    rotationXDeg: 90,  // +Math.PI / 2
    rotationYDeg: -20, // -Math.PI / 9
  },
  prevHref: "/square",
  prevLabel: "Square Mesh",
  nextHref: "/",
  nextLabel: "Entrance",
  title: "Night Square",
};

export default function Page() {
  return <SceneViewer config={CLASSIC_MESH_CONFIG} />;
}
