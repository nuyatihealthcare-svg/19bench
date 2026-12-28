export type AtlasRenderTheme = 'pbr' | 'biorender' | 'sketch' | 'art' | 'xray';

export interface RenderThemeMeta {
  id: AtlasRenderTheme;
  label: string;
  bgCss: string;
  bgHex: string;
  exposure: number;
  wireOverlay: boolean;
  xrayMode: boolean;
  hint: string;
}

export const ATLAS_RENDER_THEMES: RenderThemeMeta[] = [
  {
    id: 'pbr',
    label: 'PBR Atlas',
    bgCss: 'radial-gradient(ellipse at 50% 44%, rgba(14, 116, 144, 0.24) 0%, rgba(7, 20, 32, 0.96) 58%, rgba(4, 11, 18, 1) 100%)',
    bgHex: '#06111c',
    exposure: 1.22,
    wireOverlay: false,
    xrayMode: false,
    hint: 'Natural studio HDRI PBR lighting & textures',
  },
  {
    id: 'biorender',
    label: 'BioRender',
    bgCss: 'radial-gradient(ellipse at 50% 42%, #f8fafc 0%, #e2e8f0 70%, #cbd5e1 100%)',
    bgHex: '#eef2f6',
    exposure: 1.05,
    wireOverlay: false,
    xrayMode: false,
    hint: 'Clean publication figure backdrop for journals & slides',
  },
  {
    id: 'sketch',
    label: 'Sketch',
    bgCss: 'radial-gradient(ellipse at 50% 45%, #faf6ec 0%, #efe7d6 75%, #e2d6be 100%)',
    bgHex: '#f4ede0',
    exposure: 0.95,
    wireOverlay: true,
    xrayMode: false,
    hint: 'Drafting parchment with anatomical ink contour lines',
  },
  {
    id: 'art',
    label: 'Art View',
    bgCss: 'radial-gradient(ellipse at 50% 38%, rgba(245, 166, 35, 0.16) 0%, rgba(11, 42, 48, 0.92) 48%, rgba(5, 8, 16, 1) 100%)',
    bgHex: '#070b14',
    exposure: 1.38,
    wireOverlay: false,
    xrayMode: false,
    hint: 'Editorial amber & phosphor-teal gallery lighting',
  },
  {
    id: 'xray',
    label: 'Bio X-Ray',
    bgCss: 'radial-gradient(ellipse at 50% 44%, rgba(6, 182, 212, 0.22) 0%, rgba(2, 16, 28, 0.98) 60%, #01060c 100%)',
    bgHex: '#020c16',
    exposure: 1.32,
    wireOverlay: false,
    xrayMode: true,
    hint: 'Radiographic fluoroscopy highlighting bones & deep organs',
  },
];

export function downloadArtistGLBSpec() {
  const spec = `# 19Bench Module 3 — Multi-Organ Animal 3D Atlas .GLB Spec

## Required Format & Compression
- Format: **glTF 2.0 binary (\`.glb\`)**
- Compression: **Meshopt** (\`gltfpack -i input.glb -o output.glb -cc -kn\`)
- Target size: **2 MB – 6 MB per species** (browser loads in <1.5s, cached in memory)
- Orientation: **+Y Up**, head facing **+X** or **+Z**, centered at origin, feet at \`y = 0\`
- Textures: Embedded PBR (\`baseColor\`, \`normal\`, \`metallicRoughness\`, 1K–2K max)
- License: **Commercial-safe** (\`CC0\`, \`CC BY 4.0\`, \`CC BY-SA 4.0\`, or commercial web-embed buyout)

## Deterministic Node Naming Contract
Name each anatomical mesh/collection in Blender using these exact prefixes so 19Bench automatically enables **per-organ layer toggles, skin-only peeling, raycasted amber highlighting, and UniProt protein loading**:

### Outer & Structural Layers
- \`tissue_skin\` — translucent outer body envelope (auto-controlled by Peel / X-Ray slider)
- \`tissue_muscle\` — striated musculature layer
- \`bone_skeleton\` — skull, spine, vertebrae, ribcage, pelvis
- \`bone_femur\` — long bones / marrow reference

### Internal Organs (Individually Pickable)
- \`organ_brain\` — cerebrum, cerebellum, olfactory bulbs / optic tectum
- \`organ_heart\` — heart chambers / pericardium
- \`organ_lung\` — bilateral lungs (or gills / swim bladder for zebrafish)
- \`organ_liver\` — hepatic lobes
- \`organ_stomach\` — stomach / proventriculus / intestinal bulb
- \`organ_spleen\` — spleen
- \`organ_kidney\` — bilateral kidneys (head & body kidney for zebrafish)
- \`organ_pancreas\` — pancreas
- \`organ_bladder\` — urinary bladder
- \`organ_intestine\` / \`organ_cecum\` — GI tract (enlarged cecum for rabbit / guinea pig)
- \`organ_testis\` / \`organ_ovary\` — reproductive organs (optional)

### Vasculature & Nerves (Optional High-Detail Layer)
- \`vessel_aorta\` — dorsal aorta / carotid / major arteries (crimson PBR)
- \`vessel_vein\` — vena cava / major veins (steel-blue PBR)
- \`nerve_spinal\` — spinal cord & peripheral nerve trunks (amber-gold PBR)

## Verification Inside 19Bench
1. Open **Module 3 → Multi-Species 3D Atlas**
2. Click **View → Import Named-Layer .GLB**
3. Confirm all \`organ_*\`, \`bone_*\`, and \`tissue_*\` nodes appear automatically in the **Organ Layers Checklist**
4. Test **BioRender**, **Sketch**, **Art View**, **Bio X-Ray**, **Sagittal Slice**, and **Export PNG Figure**
`;

  const blob = new Blob([spec], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '19bench_glb_artist_spec.md';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
