# Avisos de componentes de terceiros

Os textos de licença distribuídos permanecem junto aos recursos do aplicativo. O pacote de fontes de terceiros inclui as fontes e os materiais de build indicados no manifesto.

| Componente | Versão/origem | Licença e situação |
| --- | --- | --- |
| Electron | Versão definida em `package-lock.json` | MIT; Electron Builder distribui `LICENSE.electron.txt` e `LICENSES.chromium.html`. |
| Whisper.cpp e ggml | v1.9.6, commit `96ec4d9823e9d0211944172da35f9f29134af990` | MIT; `LICENSE-whisper-ggml.txt` acompanha CPU/Vulkan. Fonte: https://github.com/ggml-org/whisper.cpp |
| Vulkan-Tools / vulkaninfo | LunarG Vulkan SDK 1.4.363.1 Windows x64; `vulkaninfoSDK.exe` preservado | `LICENSE-Vulkan-Tools.txt` contém Apache-2.0 integral; `LICENSE-SDK.txt` preserva o aviso LunarG. O CMake de Vulkan-Tools na revisão `vulkan-sdk-1.4.363.0` vincula explicitamente `Vulkan::Headers`; o SDK instalado contém headers 1.4.363. `LICENSE-Vulkan-Headers-Apache-2.0.txt` e `LICENSE-Vulkan-Headers-MIT.txt` contêm os textos integrais e o copyright 2015–2026 The Khronos Group Inc. da revisão correspondente. |
| Microsoft Visual C++ / OpenMP runtime | Visual Studio Community 2022 17.14.46; REDIST VC143 14.44.35112, quatro DLLs x64 | O titular desenvolve individualmente em computador pessoal, sem vínculo corporativo com o aplicativo. Os hashes SHA-256 de `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` e `vcomp140.dll` coincidem com os arquivos inalterados do REDIST x64 do Community instalado. A [lista oficial REDIST 2022](https://learn.microsoft.com/visualstudio/releases/2022/redistribution) permite sua redistribuição sob os termos da licença Community aplicável. |
| FFmpeg / FFprobe | FFmpeg 9.1, commit `f808c539ae0d367d5f5a484d06741108ae4ab51f`; build MinGW-w64 x64 | LGPL-2.1-or-later, sem GPL/nonfree; `LICENSE.txt` acompanha a distribuição. Configuração e toolchain exatas estão em `.local/third-party/build-configs/`. |
| MinGW-w64 winpthreads | MSYS2 `mingw-w64-x86_64-winpthreads` 14.0.0.r777.g38da246f8-2 | MIT e avisos BSD-3-Clause aplicáveis às partes derivadas de Lockless Inc.; o arquivo integral `LICENSE-winpthreads.txt` acompanha `libwinpthread-1.dll`, dependência direta de `avutil-61.dll`. |
| OpenAI Whisper | Dependência Python opcional, não incluída | MIT, conforme a distribuição upstream. |
| CTranslate2 e dependências nativas | CTranslate2 4.9.2; ruy; cpu_features; `jontranslate.exe` ligado estaticamente | CTranslate2 sob MIT; ruy e cpu_features sob Apache-2.0. Os textos integrais acompanham o executável em `translation/bin/LICENSE-*.txt`. O executável foi recompilado com MSVC do Visual Studio Community 2022, reutilizando as bibliotecas estáticas existentes e CRT estático. |
| SentencePiece | SentencePiece 0.2.1, ligado estaticamente ao `jontranslate.exe` | Apache-2.0; texto integral em `translation/bin/LICENSE-SentencePiece.txt`. |
| M2M100 418M INT8 | `mydubber-org/m2m100-418M-ct2-int8`, revisão fixada no manifesto; derivado sem treinamento de `facebook/m2m100_418M` | MIT. O instalador não inclui os pesos; o download iniciado pelo usuário salva também o arquivo `LICENSE` do repositório ao lado do modelo. |

## Evidências de redistribuição

### Whisper.cpp e GGML

Os executáveis CPU e Vulkan para Windows x64 são da revisão `v1.9.6`, commit `96ec4d9823e9d0211944172da35f9f29134af990`, do repositório oficial [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp). Cada distribuição acompanha o texto MIT em `LICENSE-whisper-ggml.txt`. Os hashes dos executáveis, bibliotecas e avisos distribuídos estão registrados no manifesto.

### Vulkan-Tools, Vulkan-Headers e LunarG SDK

O `vulkaninfoSDK.exe` x64, versão 1.4.363.1, é redistribuído inalterado a partir do LunarG Vulkan SDK 1.4.363.1. Seu SHA-256 é `16e4289c44a2095a6361f68bd0189c116f7fb5cd7152193fea2abdc517fc7b27`. A origem e as revisões Vulkan-Tools e Vulkan-Headers `vulkan-sdk-1.4.363.0` estão registradas no manifesto; os headers do SDK indicam `VK_HEADER_VERSION 363`. A tabela de imports do executável lista `KERNEL32.dll`, `USER32.dll` e `GDI32.dll`, fornecidas pelo Windows. O executável não foi recompilado. Os avisos LunarG, Apache-2.0 do Vulkan-Tools e textos MIT e Apache-2.0 de Vulkan-Headers acompanham o executável.

### Runtime Microsoft Visual C++ e OpenMP

As quatro DLLs x64 `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` e `vcomp140.dll` são arquivos inalterados do REDIST VC143 14.44.35112 do Visual Studio Community 2022 17.14.46. Seus hashes SHA-256 coincidem com os arquivos de REDIST; os hashes individuais estão no manifesto. O desenvolvimento é individual, em computador pessoal e sem vínculo corporativo com o JonTranscribe. A redistribuição está sujeita aos termos da licença Visual Studio Community e à [lista oficial de redistribuíveis do Visual Studio 2022](https://learn.microsoft.com/visualstudio/releases/2022/redistribution).

## FFmpeg próprio

O build reutiliza o código-fonte upstream fixado em `f808c539ae0d367d5f5a484d06741108ae4ab51f`. O script `scripts/build-ffmpeg.ps1` registra a configuração reportada por `ffmpeg -buildconf`, as versões da toolchain e hashes SHA-256. Não usa receitas nem patches de FFmpeg-Builds.

A configuração desabilita autodetecção, rede, dispositivos, aceleração por hardware e ffplay; mantém os decodificadores, demuxers, filtros e demais componentes nativos por padrão. Não habilita GPL, nonfree nem bibliotecas externas de codec. A lista completa está em `ffmpeg-custom-buildconf.txt`, incluído nos materiais de build do pacote de fontes de terceiros; as versões da toolchain estão em `ffmpeg-custom-toolchain.txt`.

Foram validados arquivos curtos com faixa de áudio nos formatos MP3, WAV, M4A, AAC, FLAC, OGG, MP4, MKV, MOV, AVI e WEBM. Cada amostra passou por FFprobe e conversão para WAV PCM s16le mono 16 kHz. Também foi validada saída PCM s16le por stdout para o protocolo pipe usado pelo Whisper Python. A validação de contêineres cobriu faixa de áudio, sem afirmar compatibilidade de faixas de vídeo.

As importações PE dos executáveis e DLLs foram inspecionadas. Além das DLLs FFmpeg internas, os imports observados são DLLs do Windows e `libwinpthread-1.dll`; esta última está distribuída com seu aviso MIT. Os binários novos ocupam 31.092.831 bytes (29,65 MiB), contra 162.174.976 bytes (154,68 MiB) na distribuição anterior: redução de 80,8%.

Conforme https://ffmpeg.org/legal.html, a release deve oferecer o código-fonte exato e a configuração de build junto dos binários. O pipeline prepara esses materiais no pacote de fontes separado. Os binários, licenças e hashes da distribuição estão nos recursos locais indicados pelo manifesto e acompanham os artefatos apropriados da release.

## Situação da distribuição

As pendências obrigatórias registradas para Microsoft e Vulkan foram resolvidas com as evidências e licenças acima. As revisões Vulkan-Tools e Vulkan-Headers `vulkan-sdk-1.4.363.0` correspondem à versão de headers 1.4.363 do SDK 1.4.363.1; o executável do SDK permaneceu inalterado. O manifesto registra os hashes e materiais incluídos na verificação de integridade.
