import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseSemver(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function computeNextReleaseVersion(baseVersion, refName, runNumber) {
  const cleanRef = String(refName || '').trim().replace(/^refs\/tags\//i, '');
  if (/^v?\d+\.\d+\.\d+/i.test(cleanRef)) {
    const parsedTag = parseSemver(cleanRef);
    if (parsedTag) {
      return `${parsedTag.major}.${parsedTag.minor}.${parsedTag.patch}`;
    }
  }
  const base = parseSemver(baseVersion) ?? { major: 2, minor: 1, patch: 0 };
  const runNum = Number.isFinite(runNumber) && runNumber > 0 ? Math.floor(runNumber) : 0;
  const nextPatch = runNum > 0 ? Math.max(base.patch + 1, runNum) : base.patch + 1;
  return `${base.major}.${base.minor}.${nextPatch}`;
}

function extractLatestChangelogSection(changelogText) {
  if (!changelogText) return '';
  const lines = changelogText.replace(/\r\n/g, '\n').split('\n');
  const startIdx = lines.findIndex((line) => /^##\s+\[?v?\d+\.\d+\.\d+\]?/.test(line.trim()));
  if (startIdx < 0) return '';
  const body = [];
  for (let i = startIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^##\s+\[?v?\d+\.\d+\.\d+\]?/.test(trimmed)) break;
    if (/^---+$/.test(trimmed)) continue;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

function readRecentCommitBullets() {
  try {
    let range = '-n 8';
    try {
      const prevTag = execSync('git describe --tags --abbrev=0 2>/dev/null', {
        cwd: ROOT_DIR,
        encoding: 'utf8',
      }).trim();
      if (prevTag) {
        range = `${prevTag}..HEAD`;
      }
    } catch {
      // No previous tags yet — list up to 8 recent commits
    }
    const raw = execSync(`git log ${range} --pretty=format:"- %s"`, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    }).trim();
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/^- Merge (pull request|branch)/i.test(line))
      .slice(0, 15)
      .join('\n');
  } catch {
    return '';
  }
}

function main() {
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  const githubRepo = (process.env.GITHUB_REPOSITORY || '').trim();
  const refName = (process.env.GITHUB_REF_NAME || process.env.GITHUB_REF || '').trim();
  const runNumber = Number(process.env.GITHUB_RUN_NUMBER || '0');

  const resolvedVersion = computeNextReleaseVersion(pkg.version || '2.1.0', refName, runNumber);
  const resolvedTag = `v${resolvedVersion}`;

  // 1. Stamp resolved version & exact GitHub repository into package.json
  pkg.version = resolvedVersion;
  if (githubRepo && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(githubRepo)) {
    pkg.repository = {
      type: 'git',
      url: `https://github.com/${githubRepo}.git`,
    };
  }
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  // 2. Stamp APP_VERSION & DEFAULT_GITHUB_REPO into src/utils/appVersion.ts
  const appVersionPath = path.join(ROOT_DIR, 'src', 'utils', 'appVersion.ts');
  if (fs.existsSync(appVersionPath)) {
    let src = fs.readFileSync(appVersionPath, 'utf8');
    src = src.replace(
      /export const APP_VERSION = '[^']+';/,
      `export const APP_VERSION = '${resolvedVersion}';`
    );
    if (githubRepo && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(githubRepo)) {
      src = src.replace(
        /export const DEFAULT_GITHUB_REPO = '[^']+';/,
        `export const DEFAULT_GITHUB_REPO = '${githubRepo}';`
      );
    }
    fs.writeFileSync(appVersionPath, src, 'utf8');
  }

  // 3. Build rich release notes combining CHANGELOG.md + recent commits
  const changelogPath = path.join(ROOT_DIR, 'CHANGELOG.md');
  const changelogMd = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : '';
  const latestHighlights = extractLatestChangelogSection(changelogMd);
  const recentCommits = readRecentCommitBullets();

  const notesParts = [
    `## TRGVC Studio ${resolvedTag}`,
    '',
    latestHighlights || '### Highlights\n- Performance improvements and stability fixes.',
  ];
  if (recentCommits) {
    notesParts.push('', '### Changes in This Build', recentCommits);
  }
  notesParts.push(
    '',
    '### Direct In-App Update',
    'Open **TRGVC Studio** and accept the automatic update prompt, or click **Updates** in the top bar / status bar to upgrade directly.',
    '',
    '### Platform Downloads & Integrity (`SHA256SUMS.txt`)',
    `- **Windows (x64):** \`TRGVC-Studio-Setup-${resolvedVersion}.exe\` — if Windows Defender SmartScreen prompts on unsigned builds, click **More info** -> **Run anyway**.`,
    `- **macOS (Apple Silicon & Intel):** \`TRGVC-Studio-${resolvedVersion}-mac-arm64.dmg\` (M1–M4) or \`TRGVC-Studio-${resolvedVersion}-mac-x64.dmg\` (Intel) — drag **TRGVC Studio** into **Applications**. On unsigned builds, right-click -> **Open** once to allow via Gatekeeper.`,
    `- **Linux (x64):** \`TRGVC-Studio-${resolvedVersion}-linux-x86_64.AppImage\` (\`chmod +x\` and run) or \`TRGVC-Studio-${resolvedVersion}-linux-amd64.deb\` (\`sudo apt install ./TRGVC-Studio-*.deb\`).`
  );

  const releaseDir = path.join(ROOT_DIR, 'release');
  fs.mkdirSync(releaseDir, { recursive: true });
  const notesPath = path.join(releaseDir, 'RELEASE_NOTES.md');
  fs.writeFileSync(notesPath, `${notesParts.join('\n')}\n`, 'utf8');

  const installerName = `TRGVC-Studio-Setup-${resolvedVersion}.exe`;
  const installerPath = `release/${installerName}`;

  // 4. Export resolved metadata to GITHUB_OUTPUT when running in GitHub Actions
  const githubOutput = process.env.GITHUB_OUTPUT;
  if (githubOutput) {
    fs.appendFileSync(
      githubOutput,
      `version=${resolvedVersion}\ntag=${resolvedTag}\nrepo=${githubRepo}\nnotes_file=release/RELEASE_NOTES.md\ninstaller_name=${installerName}\ninstaller_path=${installerPath}\n`,
      'utf8'
    );
  }

  console.log(
    `[prepare-release-build] Stamped version=${resolvedVersion} (tag=${resolvedTag}) installer=${installerName} repo=${githubRepo || 'default'}`
  );
}

main();
