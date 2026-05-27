import SceneViewer, { type SceneConfig } from "@/components/SceneViewer";

const NEW_MESH_CONFIG: SceneConfig = {
  modelUrl: "/new_mesh.ply",
  initialPosition: [0.07, 0, 3.5],
  initialPitchDeg: 0,
  initialYawDeg: 0,
  meshTransform: {
    kind: "pca",
    tiltFixXDeg: -90, // 把 PCA 算出的「最扁方向」翻成站立
    tiltFixYDeg: -10, // 補正建築物面向的水平偏角
  },
  prevHref: "/night_square",
  prevLabel: "Night Square",
  nextHref: "/square",
  nextLabel: "Square Mesh",
  title: "Entrance",
};

export default function Page() {
  return <SceneViewer config={NEW_MESH_CONFIG} />;
}
