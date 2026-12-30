import { cp, lstat, readdir, readlink, rename, rm } from "node:fs/promises";
import path from "node:path";

const roots = [path.resolve(".next/node_modules"), path.resolve(".next/standalone/.next/node_modules")];

async function materialize(dir) {
  let entries = [];
  try {
    entries = await readdir(dir);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return;
    throw error;
  }

  for (const name of entries) {
    const full = path.join(dir, name);
    const stat = await lstat(full);
    if (stat.isSymbolicLink()) {
      const target = path.resolve(path.dirname(full), await readlink(full));
      const staged = `${full}.materialized`;
      await rm(staged, { recursive: true, force: true });
      await cp(target, staged, { recursive: true, dereference: true });
      await rm(full, { recursive: true, force: true });
      await rename(staged, full);
      continue;
    }
    if (stat.isDirectory()) await materialize(full);
  }
}

async function assertMaterialized(dir) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`Symlink remains after materialize: ${full}`);
    }
    if (entry.isDirectory()) await assertMaterialized(full);
  }
}

for (const root of roots) {
  await materialize(root);
  await assertMaterialized(root);
}

console.log("materialize: copied Next hashed package links into real directories");
