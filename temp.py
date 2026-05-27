# import os
# import numpy as np
# from plyfile import PlyData, PlyElement

# def downsample_matcha_ply(input_path, output_path, step=15):
#     print("⏳ 1. 正在讀取 MAtCha 1.5GB 原始點雲...")
#     if not os.path.exists(input_path):
#         print(f"❌ 找不到檔案：{input_path}")
#         return

#     plydata = PlyData.read(input_path)
#     vertex = plydata['vertex']
#     total_points = len(vertex)
#     print(f"📦 原始場景中共包含 {total_points:,} 個點。")

#     print(f"⚡ 2. 正在進行下採樣 (每 {step} 個點取 1 個點)...")
#     # 利用 Slice [::step] 快速抽樣，完全不吃記憶體
#     sampled_x = np.asarray(vertex['x'])[::step]
#     sampled_y = np.asarray(vertex['y'])[::step]
#     sampled_z = np.asarray(vertex['z'])[::step]
#     sampled_r = np.asarray(vertex['red'])[::step]
#     sampled_g = np.asarray(vertex['green'])[::step]
#     sampled_b = np.asarray(vertex['blue'])[::step]

#     new_total = len(sampled_x)
#     print(f"🎯 抽樣完成！新點數：{new_total:,} 個點 (約原本的 {new_total/total_points*100:.1f}%)")

#     # 3. 重新建立符合格式的結構化陣列 (x/y/z 從 double 轉 float 以節省空間)
#     vertex_properties = [
#         ('x', 'f4'), ('y', 'f4'), ('z', 'f4'),
#         ('red', 'u1'), ('green', 'u1'), ('blue', 'u1')
#     ]

#     new_vertices = np.empty(new_total, dtype=vertex_properties)
#     new_vertices['x'] = sampled_x
#     new_vertices['y'] = sampled_y
#     new_vertices['z'] = sampled_z
#     new_vertices['red'] = sampled_r
#     new_vertices['green'] = sampled_g
#     new_vertices['blue'] = sampled_b

#     # 4. 寫出二進位 PLY
#     print("💾 3. 正在寫出瘦身後的 scene_small.ply...")
#     el = PlyElement.describe(new_vertices, 'vertex')
#     PlyData([el], text=False).write(output_path)

#     print(f"🎉 成功！新檔案大小：{os.path.getsize(output_path) / (1024*1024):.2f} MB")

# if __name__ == "__main__":
#     # 將輸出命名為 scene_small.ply 以防覆蓋原檔
#     downsample_matcha_ply("/Users/wangxingyuan/Desktop/merged_tetra_mesh.ply", "./public/new_mesh.ply", step=15)