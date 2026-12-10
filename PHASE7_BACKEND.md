# FASE 7A — Contrato preliminar dos binários Whisper.cpp

## Origem e compilação

- Código-fonte oficial: [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp), tag estável `v1.9.6`, commit `96ec4d9823e9d0211944172da35f9f29134af990`. As duas distribuições usam exatamente essa revisão.
- Windows x64, configuração `Release`, gerador `Visual Studio 17 2022`, plataforma `x64`; CMake `3.31.6-msvc6`, MSVC `19.44.35229.0`, Windows SDK `10.0.26100.0`.
- Ambas: `GGML_NATIVE=OFF`, `GGML_BACKEND_DL=ON`, `GGML_CPU_ALL_VARIANTS=ON`, `WHISPER_BUILD_TESTS=OFF`, `WHISPER_BUILD_EXAMPLES=ON`.
- CPU: `GGML_VULKAN=OFF`. Vulkan: `GGML_VULKAN=ON`, Vulkan SDK oficial LunarG `1.4.363.1` usado na compilação e como origem do utilitário de diagnóstico local da FASE 7C. Nenhuma distribuição foi configurada com CUDA ou ROCm.
- Comandos de configuração, a partir da raiz do projeto, usando o CMake do Visual Studio:

  ```powershell
  cmake -S .local/whisper-cpp/source -B .local/whisper-cpp/build-cpu -G "Visual Studio 17 2022" -A x64 -DGGML_NATIVE=OFF -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON -DGGML_VULKAN=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON
  cmake -S .local/whisper-cpp/source -B .local/whisper-cpp/build-vulkan -G "Visual Studio 17 2022" -A x64 -DGGML_NATIVE=OFF -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON -DGGML_VULKAN=ON -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON
  cmake --build .local/whisper-cpp/build-cpu --config Release --target whisper-cli -j 1
  cmake --build .local/whisper-cpp/build-vulkan --config Release --target whisper-cli -j 1
  ```

## Artefatos e requisitos de execução

| Pacote | Executável | DLL exclusiva |
| --- | --- | --- |
| CPU | `.local/whisper-cpp/bin/cpu/whisper-cli.exe` | Nenhuma DLL Vulkan |
| Vulkan | `.local/whisper-cpp/bin/vulkan/whisper-cli.exe` | `ggml-vulkan.dll` |

Cada diretório contém `ggml.dll`, `ggml-base.dll`, `whisper.dll`, as nove variantes `ggml-cpu-*.dll` (`x64`, `sse42`, `sandybridge`, `haswell`, `alderlake`, `skylakex`, `cannonlake`, `cascadelake`, `icelake`) e as DLLs redistribuíveis `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` e `vcomp140.dll`. Os arquivos foram copiados do build Release e do redistribuível x64 do Visual Studio `14.44.35112`. `LICENSE-whisper-ggml.txt` acompanha cada pacote.

O titular desenvolve o JonTranscribe individualmente em computador pessoal, sem vínculo corporativo com o projeto. O `vswhere` identificou Visual Studio Community 2022 17.14.46 completo em `H:\Program Files\Microsoft Visual Studio\2022\Community`. Os hashes SHA-256 das quatro DLLs distribuídas coincidem com os arquivos inalterados do REDIST VC143 14.44.35112 dessa instalação. A [lista oficial de redistribuição do Visual Studio 2022](https://learn.microsoft.com/visualstudio/releases/2022/redistribution) contempla `VC\Redist`, sujeita aos termos da licença Community.

- Ambos os executáveis foram confirmados como PE x64. O pacote CPU abre `--help` sem Vulkan.
- CPU mínima: x64 com SSE2, exigência básica do código x64 gerado pelo MSVC. AVX e AVX2 **não são obrigatórios**: há uma variante `ggml-cpu-x64.dll` básica, e as variantes otimizadas são selecionadas conforme as instruções disponíveis. AVX, AVX2, BMI2 e AVX-512 são usados somente nas variantes correspondentes. Essa portabilidade ainda precisa de teste em uma máquina sem AVX/AVX2.
- Vulkan: Windows x64 com `vulkan-1.dll` e driver/dispositivo que satisfaçam os recursos exigidos pelo backend. O loader e o driver Vulkan são componentes do sistema; o SDK completo não integra o pacote distribuível. A detecção local por `vulkaninfo` mostrou `AMD Radeon RX 6600`, API Vulkan `1.4.315`. Isso comprova disponibilidade do runtime/dispositivo, **não** execução de inferência no Whisper.cpp. NVIDIA e Intel não foram homologadas.

## Diagnóstico Vulkan local (FASE 7C)

- Origem: `Bin/vulkaninfoSDK.exe` do Vulkan SDK LunarG `1.4.363.1` já instalado em `.local/whisper-cpp/tooling/VulkanSDK/1.4.363.1/`. Cópia em `.local/whisper-cpp/tools/vulkaninfo/vulkaninfoSDK.exe`; SHA-256 da origem e da cópia: `16e4289c44a2095a6361f68bd0189c116f7fb5cd7152193fea2abc517fc7b27`. O utilitário pertence ao projeto [KhronosGroup/Vulkan-Tools](https://github.com/KhronosGroup/Vulkan-Tools).
- Licença: Apache 2.0 do Vulkan-Tools, copiada em `tools/vulkaninfo/LICENSE-Vulkan-Tools.txt`; aviso de licenças fornecido pelo SDK copiado em `tools/vulkaninfo/LICENSE-SDK.txt`. O executável não foi recompilado.
- Revisões [Vulkan-Tools](https://github.com/KhronosGroup/Vulkan-Tools/tree/vulkan-sdk-1.4.363.0) e [Vulkan-Headers](https://github.com/KhronosGroup/Vulkan-Headers/tree/vulkan-sdk-1.4.363.0): o CMake do Vulkaninfo vincula `Vulkan::Headers`. O `vulkan_core.h` do SDK instalado declara `VK_HEADER_VERSION 363`, compatível com essas revisões, e os metadados do executável indicam 1.4.363.1. Os textos integrais Apache-2.0 e MIT para Vulkan-Headers, com copyright Khronos 2015–2026, acompanham `LICENSE-Vulkan-Tools.txt` e `LICENSE-SDK.txt`. O executável não foi recompilado nem substituído.
- Dependências: a tabela de imports PE (`link /dump /dependents`) lista somente `KERNEL32.dll`, `USER32.dll` e `GDI32.dll`, fornecidas pelo Windows. Para consultar GPUs, ainda são necessários `vulkan-1.dll` e um driver Vulkan funcional no sistema. Nenhuma DLL adicional do SDK precisou ser copiada segundo essa inspeção e o teste local.
- O Main executa o caminho absoluto local com `--text`, timeout de 10 segundos, `shell: false` e `windowsHide: true`. O argumento foi confirmado no executável copiado. Em desenvolvimento, a raiz é `.local/whisper-cpp`; em aplicativo empacotado, a resolução aponta para `process.resourcesPath/whisper-cpp`. A inclusão dos recursos no instalador permanece para a fase de empacotamento.
- Validação local: o executável copiado retornou código `0`, `AMD Radeon RX 6600` e `storageBuffer16BitAccess = true` com `PATH` vazio e `VULKAN_SDK` ausente. A execução em Windows sem o SDK instalado ainda depende de homologação manual.
- Modelo compartilhado: `.local/whisper-cpp/models/ggml-small.bin`, multilíngue, `487601967` bytes; SHA-256 `1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b`, igual ao [publicado pelo mantenedor](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-small.bin).

## Interface de linha de comando

Parâmetros confirmados por uma consulta a `whisper-cli.exe --help` da compilação `v1.9.6`: idioma `-l pt`/`--language pt`, tradução para inglês `-tr`/`--translate`, seleção de dispositivo `-dev N`/`--device N`, CPU `-ng`/`--no-gpu`, threads `-t N`, progresso `-pp`/`--print-progress`. Saídas: TXT `-otxt`, SRT `-osrt`, VTT `-ovtt`, JSON `-oj`, JSON detalhado `-ojf`, CSV `-ocsv`, LRC `-olrc`, script de palavras `-owts`; prefixo `-of`/`--output-file`.

Comandos preparados, **ainda não validados com mídia**:

```powershell
.local/whisper-cpp/bin/vulkan/whisper-cli.exe -m .local/whisper-cpp/models/ggml-small.bin -f .local/whisper-cpp/tests/teste.wav -l pt -t 6 -dev 0 -pp -otxt -osrt -oj -of .local/whisper-cpp/tests/resultado-gpu
.local/whisper-cpp/bin/cpu/whisper-cli.exe -m .local/whisper-cpp/models/ggml-small.bin -f .local/whisper-cpp/tests/teste.wav -l pt -t 6 -ng -pp -otxt -osrt -oj -of .local/whisper-cpp/tests/resultado-cpu
```

O código-fonte desta revisão formata o progresso solicitado por `-pp` no **stderr** como `whisper_print_progress_callback: progress =   5%` (passos padrão de 5%). O formato ainda não foi observado em execução com mídia, portanto a integração deve confirmar esse evento antes de usá-lo.

## Resultados e limites da FASE 7A

- Compilação CPU Release x64: concluída, código de saída `0`; compilação Vulkan Release x64: concluída, código de saída `0`.
- Benchmark Whisper Python CPU, Whisper.cpp CPU e Whisper.cpp Vulkan: **pendente**. Não havia mídia local autorizada com fala em português. Duração, tempo de processamento, fator de tempo real e ganhos não foram medidos.
- Inicialização efetiva do backend Vulkan, seleção da RX 6600 no Whisper.cpp, carga do modelo em inferência, transcrição em português e exportações TXT/SRT: **pendentes de mídia autorizada**.
- O contrato para a integração futura prevê Whisper.cpp como backend preferencial e Whisper Python como alternativa não obrigatória quando Whisper.cpp estiver funcional; nenhuma integração Electron foi realizada nesta fase.

## Licenças

- Whisper.cpp e ggml: [MIT](https://github.com/ggml-org/whisper.cpp/blob/v1.9.6/LICENSE); cópia integral em cada diretório de binários.
- Modelo `ggml-small.bin`: licença MIT indicada no [repositório do modelo](https://huggingface.co/ggerganov/whisper.cpp).
- DLLs MSVC/OpenMP redistribuídas: sujeitas aos [termos de redistribuição da Microsoft](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files). Os componentes `vulkan-1.dll` e driver não foram copiados; são fornecidos pela instalação Vulkan do sistema.
