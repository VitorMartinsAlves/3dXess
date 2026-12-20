import { cp, mkdir, access } from "node:fs/promises";
import { prepareModel } from "./prepare-model.mjs";
import { constants } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const legacySource = resolve(root, "legacy");
const publicDirectory = resolve(root, "public");
const legacyDestination = resolve(publicDirectory, "legacy");

await mkdir(publicDirectory, { recursive: true });
await access(legacySource, constants.R_OK);
await cp(legacySource, legacyDestination, { recursive: true, force: true });

console.log("Assets legados copiados para public/legacy.");


const referenceModelUrl = "https://raw.githubusercontent.com/mrabhin03/3D-Chess-Game/4b66ca40261a3deff228db0038d8e7b59d086b1a/assets/ChessGLB.glb";
const expectedGitBlobSha = "42e984af7073a5a355ecf7dd152d5921b5b29275";
const modelDirectory = resolve(legacyDestination, "game", "assets");
const modelPath = resolve(modelDirectory, "ChessGLB.glb");

try {
  const model = await prepareModel({ url: referenceModelUrl, expectedGitBlobSha, target: modelPath });
  const origin = model.cached ? "reutilizado do cache" : "preparado";
  console.log(`Modelo 3D de referência ${origin} (${(model.bytes / 1024 / 1024).toFixed(2)} MB).`);
} catch (error) {
  console.warn("Não foi possível preparar o modelo externo; o jogo usará as peças procedurais.", error);
}
