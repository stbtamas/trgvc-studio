import fs from 'node:fs';
import path from 'node:path';
import { buildWindowsSelfExtractingExe } from '../src/utils/windowsExeBuilder';
import type { ZipEntryInput } from '../src/utils/zipBuilder';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from '../src/utils/windowsInstallerKit';

const REPO_ROOT = process.cwd();
const OUTPUT_DIR = path.join(REPO_ROOT, 'release');
const OUTPUT_EXE = path.join(OUTPUT_DIR, WINDOWS_INSTALLER_EXE_NAME);

async function collectKitEntries(
  rootDir: string,
  currentDir: string,
  out: ZipEntryInput[]
): Promise<void> {
  const dirents = await fs.promises.readdir(currentDir, { withFileTypes: true });
  for (const dirent of dirents) {
    const absPath = path.join(currentDir, dirent.name);
    const relPosix = path.relative(rootDir, absPath).replace(/\\/g, '/');
    if (!shouldIncludeInWindowsInstallerKit(relPosix)) {
      continue;
    }
    if (dirent.isDirectory()) {
      await collectKitEntries(rootDir, absPath, out);
    } else if (dirent.isFile()) {
      const [data, stat] = await Promise.all([
        fs.promises.readFile(absPath),
        fs.promises.stat(absPath),
      ]);
      out.push({
        name: `${WINDOWS_INSTALLER_ROOT_DIR}/${relPosix}`,
        data,
        mtime: stat.mtime,
      });
    }
  }
}

async function main(): Promise<void> {
  const distIndex = path.join(REPO_ROOT, 'dist', 'index.html');
  const desktopServer = path.join(REPO_ROOT, 'dist-desktop', 'server.cjs');

  if (!fs.existsSync(distIndex) || !fs.existsSync(desktopServer)) {
    console.error(
      '[ERROR] Pre-built dist/index.html or dist-desktop/server.cjs is missing.\n' +
        '        Run `npm run build` first (or run `npm run build:setup-exe`).'
    );
    process.exit(1);
  }

  const entries: ZipEntryInput[] = [];
  await collectKitEntries(REPO_ROOT, REPO_ROOT, entries);

  const exeBuffer = buildWindowsSelfExtractingExe(entries, {
    rootFolderName: WINDOWS_INSTALLER_ROOT_DIR,
  });

  if (exeBuffer.length < 64 || exeBuffer[0] !== 0x4d || exeBuffer[1] !== 0x5a) {
    throw new Error('Generated setup.exe failed PE32+ MZ header validation.');
  }

  await fs.promises.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.promises.writeFile(OUTPUT_EXE, exeBuffer);

  const sizeMb = (exeBuffer.length / (1024 * 1024)).toFixed(2);
  console.log(
    `[OK] Built Windows native installer: ${path.relative(REPO_ROOT, OUTPUT_EXE)} (${sizeMb} MB, ${entries.length} bundled files, pre-built dist + embedded desktop server included)`
  );
}

main().catch((err) => {
  console.error('[ERROR] Failed to build setup.exe:', err);
  process.exit(1);
});
