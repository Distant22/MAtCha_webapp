import SceneViewer, { type SceneConfig } from "@/components/SceneViewer";

const OLD_MESH_CONFIG: SceneConfig = {
  modelUrl: "/scene_small_2.ply",
  initialPosition: [1, 3, -8], // 站在原點、眼睛高度 1.6
  initialPitchDeg: 40,
  initialYawDeg: -80,
  meshTransform: {
    kind: "manual",
    rotationXDeg: 55,  // +Math.PI / 2
    rotationYDeg: -80, // -Math.PI / 9
  },
  prevHref: "/",
  prevLabel: "Entrance",
  nextHref: "/night_square",
  nextLabel: "Night Square",
  title: "Square Mesh",
};

export default function Page() {
  return <SceneViewer config={OLD_MESH_CONFIG} />;
}
