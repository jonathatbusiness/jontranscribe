param(
  [string]$MsysRoot,
  [string]$OutputPath = '.local/ffmpeg-custom',
  [int]$Jobs = [Environment]::ProcessorCount
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not $MsysRoot) { $MsysRoot = Join-Path $root '.local/msys2' }
$source = Join-Path $root '.local/third-party/sources/ffmpeg'
$localRoot = (Resolve-Path (Join-Path $root '.local')).Path
$prefix = [IO.Path]::GetFullPath((Join-Path $root $OutputPath))
if (-not $prefix.StartsWith($localRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'OutputPath deve permanecer dentro de .local.' }
$build = Join-Path $root '.local/third-party/build/ffmpeg-f808c539ae'
$logs = Join-Path $root '.local/third-party/build-logs/ffmpeg-f808c539ae'
$bash = Join-Path $MsysRoot 'usr/bin/bash.exe'

if (-not (Test-Path $bash)) { throw "MSYS2 bash não encontrado: $bash" }
foreach ($tool in @('mingw64/bin/gcc.exe','usr/bin/make.exe','usr/bin/nasm.exe','mingw64/bin/objdump.exe','usr/bin/cmp.exe','usr/bin/pacman.exe')) {
  if (-not (Test-Path (Join-Path $MsysRoot $tool))) { throw "Ferramenta MSYS2 ausente: $tool. Instale os pacotes oficiais GCC MinGW-w64, make, NASM, diffutils e pacman." }
}
if (-not (Test-Path (Join-Path $source '.git'))) { throw "Fonte FFmpeg ausente: $source. Execute npm run prepare:third-party." }
if ((git -C $source rev-parse HEAD).Trim() -ne 'f808c539ae0d367d5f5a484d06741108ae4ab51f') { throw 'A revisão do checkout FFmpeg não corresponde à revisão fixada.' }
if (Test-Path $prefix) { throw "A saída $prefix já existe. Preserve-a e escolha um destino vazio antes de compilar." }
if ($Jobs -lt 1) { throw 'Jobs deve ser maior que zero.' }

New-Item -ItemType Directory -Force -Path $build,$logs | Out-Null
$config = @(
  "export PATH=/mingw64/bin:/usr/bin:/bin:`$PATH",
  "cd '$($source.Replace('\','/'))'",
  "mkdir -p '$($build.Replace('\','/'))'",
  "cd '$($build.Replace('\','/'))'",
  "'$($source.Replace('\','/'))/configure' --arch=x86_64 --target-os=mingw32 --enable-shared --disable-static --disable-autodetect --disable-debug --disable-doc --disable-ffplay --disable-avdevice --disable-network --disable-hwaccels --prefix='$($prefix.Replace('\','/'))' --extra-ldflags='-static-libgcc -static'"
) -join ' && '
$compile = "export PATH=/mingw64/bin:/usr/bin:/bin:`$PATH && cd '$($build.Replace('\','/'))' && make -j$Jobs && make install"
$env:PATH = "$MsysRoot\mingw64\bin;$MsysRoot\usr\bin;$env:PATH"
@("Source revision: $(git -C $source rev-parse HEAD)","GCC: $(& (Join-Path $MsysRoot 'mingw64/bin/gcc.exe') --version | Select-Object -First 1)","Make: $(& (Join-Path $MsysRoot 'usr/bin/make.exe') --version | Select-Object -First 1)","NASM: $(& (Join-Path $MsysRoot 'usr/bin/nasm.exe') --version | Select-Object -First 1)","Jobs: $Jobs") | Set-Content -Encoding utf8 (Join-Path $logs 'toolchain.txt')

Push-Location $root
try {
  & $bash -lc $config 2>&1 | Tee-Object (Join-Path $logs 'configure.log')
  if ($LASTEXITCODE -ne 0) { throw "FFmpeg configure falhou (código $LASTEXITCODE). Consulte $logs." }
  & $bash -lc $compile 2>&1 | Tee-Object (Join-Path $logs 'build-install.log')
  if ($LASTEXITCODE -ne 0) { throw "FFmpeg build/install falhou (código $LASTEXITCODE). Consulte $logs." }
} finally { Pop-Location }

$ffmpeg = Join-Path $prefix 'bin/ffmpeg.exe'
$ffprobe = Join-Path $prefix 'bin/ffprobe.exe'
if (-not (Test-Path $ffmpeg) -or -not (Test-Path $ffprobe)) { throw 'Instalação não produziu ffmpeg.exe e ffprobe.exe.' }
foreach ($generated in @('include','lib','share')) {
  $generatedPath = Join-Path $prefix $generated
  if (Test-Path $generatedPath) { Remove-Item -LiteralPath $generatedPath -Recurse -Force }
}
Copy-Item (Join-Path $MsysRoot 'mingw64/bin/libwinpthread-1.dll') (Join-Path $prefix 'bin/libwinpthread-1.dll')
Copy-Item (Join-Path $MsysRoot 'mingw64/share/licenses/winpthreads/COPYING') (Join-Path $prefix 'LICENSE-winpthreads.txt')
Copy-Item (Join-Path $source 'COPYING.LGPLv2.1') (Join-Path $prefix 'LICENSE.txt')
Get-ChildItem (Join-Path $prefix 'bin') -Filter '*.lib' -File | Remove-Item -Force
& $ffmpeg -version | Set-Content -Encoding utf8 (Join-Path $logs 'version.txt')
& $ffmpeg -buildconf | Set-Content -Encoding utf8 (Join-Path $logs 'buildconf.txt')
& $ffmpeg -L | Set-Content -Encoding utf8 (Join-Path $logs 'license.txt')
foreach ($option in @('-version','-buildconf','-L','-demuxers','-decoders','-encoders','-protocols','-filters')) {
  $name = $option.TrimStart('-')
  & $ffmpeg $option 2>&1 | Set-Content -Encoding utf8 (Join-Path $logs "$name.txt")
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg $option falhou (código $LASTEXITCODE)." }
}
& $ffprobe -version 2>&1 | Set-Content -Encoding utf8 (Join-Path $logs 'ffprobe-version.txt')
if ($LASTEXITCODE -ne 0) { throw 'ffprobe -version falhou.' }
if (-not (Select-String -Path (Join-Path $logs 'license.txt') -Pattern 'GNU Lesser General Public License' -Quiet)) { throw 'A licença efetiva do FFmpeg não foi confirmada como LGPL.' }
$expectedImports = @('kernel32.dll','msvcrt.dll','shell32.dll','bcrypt.dll','avcodec-63.dll','avfilter-12.dll','avformat-63.dll','avutil-61.dll','swresample-7.dll','swscale-10.dll','libwinpthread-1.dll')
$objdump = Join-Path $MsysRoot 'mingw64/bin/objdump.exe'
foreach ($file in Get-ChildItem (Join-Path $prefix 'bin') -File | Where-Object Extension -in @('.exe','.dll')) {
  $imports = @(& $objdump -p $file.FullName | Select-String 'DLL Name:' | ForEach-Object { ($_.Line -split ':',2)[1].Trim().ToLowerInvariant() })
  if ($LASTEXITCODE -ne 0) { throw "Falha ao inspecionar imports PE: $($file.Name)." }
  $unexpected = @($imports | Where-Object { $_ -notin $expectedImports })
  if ($unexpected.Count) { throw "$($file.Name) importa DLLs não registradas: $($unexpected -join ', ')." }
}
$validation = Join-Path $logs 'validation'
New-Item -ItemType Directory -Force -Path $validation | Out-Null
$pcm = Join-Path $validation 'input.pcm'
[IO.File]::WriteAllBytes($pcm, [byte[]]::new(8000))
& $ffmpeg -v error -nostdin -f s16le -ar 16000 -ac 1 -i $pcm -c:a pcm_s16le -y (Join-Path $validation 'converted.wav') 2>&1 | Set-Content -Encoding utf8 (Join-Path $validation 'convert.log')
if ($LASTEXITCODE -ne 0) { throw 'Conversão de teste para WAV PCM falhou.' }
& $ffprobe -v error -select_streams a:0 -show_entries 'stream=codec_type:format=duration' -of json (Join-Path $validation 'converted.wav') | Set-Content -Encoding utf8 (Join-Path $validation 'probe.json')
if ($LASTEXITCODE -ne 0) { throw 'Validação FFprobe do WAV de teste falhou.' }
$pipe = Start-Process -FilePath $ffmpeg -ArgumentList @('-v error','-nostdin','-f s16le','-ar 16000','-ac 1','-i',"`"$pcm`"",'-f s16le','-acodec pcm_s16le','pipe:1') -RedirectStandardOutput (Join-Path $validation 'stdout.pcm') -RedirectStandardError (Join-Path $validation 'pipe.log') -NoNewWindow -Wait -PassThru
if ($pipe.ExitCode -ne 0 -or (Get-Item (Join-Path $validation 'stdout.pcm')).Length -eq 0) { throw 'Saída PCM s16le por stdout falhou.' }
$pacman = Join-Path $MsysRoot 'usr/bin/pacman.exe'
& $pacman -Q mingw-w64-x86_64-gcc mingw-w64-x86_64-winpthreads make nasm diffutils | Set-Content -Encoding utf8 (Join-Path $logs 'packages.txt')
$buildMaterials = Join-Path $root '.local/third-party/build-configs'
New-Item -ItemType Directory -Force -Path $buildMaterials | Out-Null
Copy-Item (Join-Path $logs 'buildconf.txt') (Join-Path $buildMaterials 'ffmpeg-custom-buildconf.txt')
Copy-Item (Join-Path $logs 'toolchain.txt') (Join-Path $buildMaterials 'ffmpeg-custom-toolchain.txt')
Get-Content (Join-Path $logs 'packages.txt') | Add-Content -Encoding utf8 (Join-Path $buildMaterials 'ffmpeg-custom-toolchain.txt')
$files = Get-ChildItem (Join-Path $prefix 'bin') -File
$files | ForEach-Object { '{0}  {1}' -f (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant(), $_.Name } | Set-Content -Encoding ascii (Join-Path $prefix 'SHA256SUMS.txt')
$files | Measure-Object Length -Sum | Select-Object Count,Sum | Format-List | Out-File (Join-Path $logs 'size.txt')
Write-Host "Build concluído em $prefix. Logs: $logs"
