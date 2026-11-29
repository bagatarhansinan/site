import { wgslVitePlugin } from "@vgpu/wgsl/loader-vite";

export default { base: "./", plugins: [wgslVitePlugin()] };
