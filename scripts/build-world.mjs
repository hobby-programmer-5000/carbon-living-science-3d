// ============================================================================
// Carbon Living Science 3D — Zero-CDN Self-Contained HTML Bundler
// Bundles Three.js r176 + JSM PostProcessing + Carbon 3D Modules via esbuild
// into single-file 100% offline app/carbon-science-3d-world.html & index.html
// ============================================================================

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const projectRoot = path.resolve(import.meta.dirname, "..");
const workspaceRoot = path.resolve(projectRoot, "..");
const esbuildBin = path.join(
  workspaceRoot,
  "open-anato",
  "node_modules",
  ".bin",
  process.platform === "win32" ? "esbuild.cmd" : "esbuild"
);
const nodeModulesDir = path.join(workspaceRoot, "open-anato", "node_modules");

const entryFile = path.join(projectRoot, "src", "main.js");
const outJsFile = path.join(projectRoot, "src", ".bundle.min.js");
const shellFile = path.join(projectRoot, "src", "shell.html");

console.log("[1/3] Bundling Three.js r176 + PBR/GTAO/Bloom/Water shaders via esbuild...");
execFileSync(
  process.platform === "win32" ? "cmd.exe" : esbuildBin,
  process.platform === "win32"
    ? [
        "/c",
        esbuildBin,
        entryFile,
        "--bundle",
        "--minify",
        "--format=iife",
        "--target=es2020",
        `--alias:three=${path.join(nodeModulesDir, "three", "build", "three.module.js")}`,
        `--alias:three/addons=${path.join(nodeModulesDir, "three", "examples", "jsm")}`,
        `--outfile=${outJsFile}`
      ]
    : [
        entryFile,
        "--bundle",
        "--minify",
        "--format=iife",
        "--target=es2020",
        `--alias:three=${path.join(nodeModulesDir, "three", "build", "three.module.js")}`,
        `--alias:three/addons=${path.join(nodeModulesDir, "three", "examples", "jsm")}`,
        `--outfile=${outJsFile}`
      ],
  { stdio: "inherit" }
);

console.log("[2/3] Injecting minified bundle into self-contained HTML deliverables...");
const bundleCode = fs.readFileSync(outJsFile, "utf8");
// Escape any "</script" sequence safely inside JS string literals so HTML parser never terminates early!
const safeBundleCode = bundleCode.replace(/<\/script/gi, "<\\/script");
const shellHtml = fs.readFileSync(shellFile, "utf8");
const finalHtml = shellHtml.replace("/*__CARBON_BUNDLE_PLACEHOLDER__*/", () => safeBundleCode);

const appTarget = path.join(projectRoot, "app", "carbon-science-3d-world.html");
const rootTarget = path.join(projectRoot, "index.html");
fs.writeFileSync(appTarget, finalHtml, "utf8");
fs.writeFileSync(rootTarget, finalHtml, "utf8");
fs.unlinkSync(outJsFile);

const sizeBytes = Buffer.byteLength(finalHtml, "utf8");
console.log(`[3/3] Built 100% offline Three.js r176 deliverables: ${(sizeBytes / 1024).toFixed(1)} KB (${sizeBytes} bytes)`);
