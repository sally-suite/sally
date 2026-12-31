import fs from "fs";
import path from "path";
import child_process from "child_process";
import { fileURLToPath } from "url";
import { dirname } from "path";
import chalk from "chalk";
const __dirname = dirname(fileURLToPath(import.meta.url));

function getProjects() {
  const dirs = fs.readdirSync(path.resolve(__dirname, "../src"));
  return dirs.filter((dir) => {
    return !dir.startsWith("_") && !dir.startsWith(".");
  });
}

function runWebpack(args) {
  return new Promise((resolve, reject) => {
    console.log(chalk.blue(`webpack ${args} start`));
    child_process.exec(`webpack ${args}`, (err, stdout, stderr) => {
      if (err) {
        // Print the tail of the output to help locate the failure.
        console.log((stdout || "").split("\n").slice(-40).join("\n"));
        console.error((stderr || "").split("\n").slice(-40).join("\n"));
        reject(err);
        return;
      }
      console.log(chalk.green(`webpack ${args} complete`));
      resolve();
    });
  });
}

async function main() {
  const projects = getProjects();
  console.log(chalk.red("build start"));

  // Remove stale DLL copies left at dist root by earlier builds.
  const distRoot = path.resolve(__dirname, "../dist");
  if (fs.existsSync(distRoot)) {
    for (const f of fs.readdirSync(distRoot)) {
      if (/\.dll\.js(\.LICENSE\.txt)?$/.test(f)) {
        fs.rmSync(path.join(distRoot, f), { force: true });
      }
    }
  }

  // Remove stale DLL artifacts from the served public dir as well; the
  // fresh DLL is re-copied there by FileManagerPlugin during the entry
  // builds below.
  try {
    const pkgName = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8")).name;
    const publicAppDir = path.resolve(__dirname, "../enterprise-chat/server/public", pkgName);
    if (fs.existsSync(publicAppDir)) {
      for (const f of fs.readdirSync(publicAppDir)) {
        if (/\.dll\.js(\.LICENSE\.txt)?$/.test(f)) {
          fs.rmSync(path.join(publicAppDir, f), { force: true });
        }
      }
    }
  } catch (e) {
    // package.json or public dir missing: nothing to clean
  }

  // 1. Build the shared vendor DLL once. Entry builds reference it via
  //    DllReferencePlugin instead of bundling node_modules per entry.
  //    (dist/dll is cleaned here because output.clean breaks the
  //    LibManifestPlugin manifest emission in webpack 5.88.)
  fs.rmSync(path.resolve(__dirname, "../dist/dll"), { recursive: true, force: true });
  await runWebpack("--config webpack.dll.config.js --mode production");

  // 2. Build each entry separately so per-entry resolve.extensions
  //    (host-specific modules) keeps working as before.
  for (const project of projects) {
    await runWebpack(`--config webpack.enter.config.js --mode production --name ${project}`);
  }

  console.log(chalk.red("build end"));
}

main().catch((err) => {
  console.error(chalk.red("build failed"), err);
  process.exit(1);
});
