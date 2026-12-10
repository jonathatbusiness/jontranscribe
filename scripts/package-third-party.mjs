import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  access,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { accessSync } from "node:fs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const manifest = JSON.parse(
  await readFile(path.join(root, "third-party-manifest.json"), "utf8"),
);
const blocked = manifest.components.filter((c) => c.pending?.length);
if (blocked.length)
  throw new Error(
    `Pacote de terceiros bloqueado por pendências: ${blocked.map((c) => `${c.id}: ${c.pending.join("; ")}`).join(" | ")}`,
  );

const materials = new Set([
  "third-party-manifest.json",
  "THIRD_PARTY_NOTICES.md",
]);
for (const c of manifest.components) {
  for (const item of [
    ...(c.requiredLicenses ?? []),
    ...(c.requiredNotices ?? []),
    ...(c.requiredSources ?? []),
    ...(c.requiredBuildMaterials ?? []),
  ])
    materials.add(item);
}
const files = [];
async function walk(rel) {
  const full = path.join(root, rel);
  const info = await stat(full);
  if (info.isFile()) {
    files.push(rel.replaceAll("\\", "/"));
    return;
  }
  for (const item of await readdir(full)) {
    if (item === ".git") continue;
    await walk(path.join(rel, item));
  }
}
for (const rel of [...materials]) {
  try {
    await access(path.join(root, rel));
    await walk(rel);
  } catch {
    throw new Error(`Material obrigatório ausente: ${rel}`);
  }
}
const digest = createHash("sha256");
for (const rel of files.sort()) {
  digest.update(rel);
  digest.update("\0");
  for await (const chunk of createReadStream(path.join(root, rel)))
    digest.update(chunk);
}
const signature = digest.digest("hex");
const cache = path.join(root, ".local/third-party/cache");
const cacheZip = path.join(cache, `${signature}.zip`);
const cacheMetadata = path.join(cache, `${signature}.json`);
async function hashFile(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
await mkdir(cache, { recursive: true });
const release = path.join(root, "release");
await mkdir(release, { recursive: true });
const output = path.join(
  release,
  `JonTranscribe-${app.version}-ThirdParty-Sources.zip`,
);
function powershellPath() {
  if (process.platform !== "win32")
    throw new Error(
      "A gera��o do ZIP de fontes requer PowerShell nativo do Windows.",
    );
  const systemRoot = process.env.SystemRoot || process.env.SYSTEMROOT;
  if (!systemRoot)
    throw new Error(
      "SystemRoot indispon�vel; n�o � poss�vel localizar o PowerShell nativo.",
    );
  const executable = path.join(
    systemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  try {
    accessSync(executable);
  } catch {
    throw new Error(`PowerShell nativo n�o encontrado: ${executable}`);
  }
  return executable;
}
const powershell = powershellPath();
const zipScript = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Path]::GetFullPath($args[0])
$base = [System.IO.Path]::GetFullPath($args[1])
$expected = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($rel in [System.IO.File]::ReadAllLines($args[3])) {
  $entry = $rel.TrimEnd([char]13).Replace('/', '\')
  [void]$expected.Add($entry.Replace('\', '/'))
}
if ($args[2] -eq 'create') {
  if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
  $archive = [System.IO.Compression.ZipFile]::Open($zip, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($rel in $expected) {
      $source = Join-Path $base ($rel.Replace('/', '\'))
      $longSource = if ($source.StartsWith('\\')) { '\\?\UNC\' + $source.Substring(2) } else { '\\?\' + $source }
      $entryNameBytes = [System.Text.Encoding]::UTF8.GetByteCount($rel)
      if ($entryNameBytes -gt 65535) { throw ('ZIP entry name exceeds the format limit (' + $entryNameBytes + ' bytes): ' + $rel) }
      $entry = $archive.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
      $input = [System.IO.File]::OpenRead($longSource)
      $output = $entry.Open()
      try { $input.CopyTo($output) } finally { $output.Dispose(); $input.Dispose() }
    }
  } finally { $archive.Dispose() }
}
$archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
try {
  $actual = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
  foreach ($entry in $archive.Entries) { [void]$actual.Add($entry.FullName.Replace('\', '/')) }
  $missing = @($expected | Where-Object { -not $actual.Contains($_) })
  $extra = @($actual | Where-Object { -not $expected.Contains($_) })
  if ($missing.Count -or $extra.Count) { throw "ZIP structure mismatch. Missing: $($missing -join ', '); extra: $($extra -join ', ')" }
  foreach ($entry in $archive.Entries) {
    $stream = $entry.Open()
    try { $buffer = [byte[]]::new(65536); while ($stream.Read($buffer, 0, $buffer.Length) -gt 0) {} } finally { $stream.Dispose() }
  }
} finally { $archive.Dispose() }
`;
function invokeZip(operation, zip, base, listing, scriptPath) {
  const result = spawnSync(
    powershell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-File",
      scriptPath,
      zip,
      base,
      operation,
      listing,
    ],
    { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.status !== 0)
    throw new Error(
      `PowerShell ZIP ${operation} failed (${result.status}): ${result.error?.message || result.stderr || result.stdout}`,
    );
}
async function assertZipContents(zip) {
  const listing = path.join(cache, `${signature}.expected.txt`);
  const scriptPath = path.join(cache, `${signature}.zip.ps1`);
  await writeFile(listing, files.join("\n"), "utf8");
  await writeFile(scriptPath, zipScript, "utf8");
  try {
    invokeZip("verify", zip, root, listing, scriptPath);
  } finally {
    await Promise.all([
      rm(listing, { force: true }),
      rm(scriptPath, { force: true }),
    ]);
  }
}
let cacheValid = false;
try {
  const metadata = JSON.parse(await readFile(cacheMetadata, "utf8"));
  cacheValid =
    metadata.signature === signature &&
    metadata.zipSha256 === (await hashFile(cacheZip));
} catch {
  /* cache ausente ou inválido será recriado */
}
if (!cacheValid) {
  const staging = path.join(
    root,
    `.local/third-party/temp/package-${process.pid}`,
  );
  const temporaryZip = path.join(cache, `${signature}.${process.pid}.tmp.zip`);
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  for (const rel of files) {
    const destination = path.join(staging, rel);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, rel), destination);
  }
  const listing = path.join(staging, ".package-files.txt");
  const scriptPath = path.join(staging, ".package-zip.ps1");
  await writeFile(listing, "\uFEFF" + files.join("\n"), "utf8");
  await writeFile(scriptPath, zipScript, "utf8");
  try {
    invokeZip("create", temporaryZip, staging, listing, scriptPath);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  await assertZipContents(temporaryZip);
  await copyFile(temporaryZip, cacheZip);
  await rm(temporaryZip, { force: true });
  await writeFile(
    cacheMetadata,
    `${JSON.stringify({ signature, zipSha256: await hashFile(cacheZip) }, null, 2)}\n`,
    "utf8",
  );
}
await copyFile(cacheZip, output);
await assertZipContents(output);
const metadata = JSON.parse(await readFile(cacheMetadata, "utf8"));
if ((await hashFile(output)) !== metadata.zipSha256)
  throw new Error("Integridade SHA-256 do ZIP diverge do cache validado.");
const forbiddenRoots = new Set(["src", "electron", "node_modules", ".git"]);

const allowedLicenses = new Set([
  "node_modules/electron/dist/LICENSE",
  "node_modules/electron/dist/LICENSES.chromium.html",
]);

for (const entry of files) {
  const normalized = entry.replace(/^\.\//, "").replaceAll("\\", "/");
  const top = normalized.split("/")[0];

  if (forbiddenRoots.has(top) && !allowedLicenses.has(normalized)) {
    throw new Error(`Forbidden ZIP entry: ${entry}`);
  }
}
