# JonTranscribe

**Transcrição local de áudio e vídeo para Windows.** O JonTranscribe processa transcrições no seu computador, com aceleração opcional por GPU Vulkan e tradução multilíngue.

[Read in English](README.md)

Para instruções passo a passo, consulte o [Manual do Usuário](docs/USER_GUIDE.pt-BR.md).

## Recursos

- Transcreva localmente arquivos de áudio e vídeo compatíveis com Whisper.cpp.
- Use aceleração por GPU Vulkan em hardware compatível ou processamento por CPU.
- Escolha entre os modelos Whisper.cpp Tiny, Base, Small, Medium, Large v3 e Turbo.
- Traduza entre idiomas disponíveis com o modelo M2M100 418M INT8. A tradução processa os segmentos da transcrição com texto contextual.
- Gere legendas segmentadas automaticamente usando os tempos da transcrição.
- Exporte em TXT, SRT, VTT ou JSON. TSV está disponível no motor experimental Whisper Python.
- Baixe, verifique, repare ou remova modelos e escolha onde armazená-los no gerenciador de modelos.
- Consulte trabalhos concluídos no histórico e configure idiomas de processamento, modelo, dispositivo, pasta de saída e formatos padrão.
- A interface usa inglês por padrão e também oferece Português (Brasil), Español e Français. O seletor fica na barra lateral, abaixo de AI Models; a alteração é imediata e persistente. O idioma da interface é independente dos idiomas de processamento.

## Processamento offline

Depois de baixar os modelos necessários, a transcrição e a tradução são processadas localmente. O download inicial dos modelos requer conexão com a internet. O aplicativo não envia a mídia para um serviço de transcrição.

## Requisitos de sistema

- Windows 10 ou posterior, 64 bits (x64). O instalador publicado é para Windows x64.
- O processamento por CPU requer um ambiente Windows x64 compatível.
- A aceleração Vulkan requer GPU compatível com Vulkan e driver adequado. O aplicativo verifica a disponibilidade; detectar a GPU não garante que ela será usada em cada tarefa.
- O espaço em disco e a memória necessários variam por modelo. Large v3 exige consideravelmente mais recursos que Tiny ou Base.

## Instalação

Baixe o instalador Windows x64 em [JonTranscribe GitHub Releases](https://github.com/jonathatbusiness/jontranscribe/releases). Escolha um arquivo chamado `JonTranscribe-<versão>-Windows-x64-Setup.exe`. Abra o aplicativo e baixe o modelo Whisper e, se necessário, o modelo de tradução M2M100 na seção **Modelos**. Os arquivos dos modelos não estão incluídos no instalador.

As versões também fornecem materiais de código-fonte de terceiros e checksums. Consulte [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) para avisos e textos de licenças aplicáveis.

## Desenvolvimento

Requisitos: Node.js e npm. Para empacotar, também são necessários os recursos locais de terceiros preparados para o projeto. Não é necessário baixar modelos para trabalhar na interface ou no código do aplicativo.

```sh
npm ci
npm run dev
```

Gere os arquivos da aplicação com `npm run build:app`. O comando de empacotamento Windows é `npm run package:win`; ele executa verificações de distribuição e cria os artefatos de release. Consulte `RELEASE.md` antes de empacotar. Não execute o empacotamento sem as dependências preparadas e os recursos locais necessários.

## Limitações

- O destino de pacote publicado é Windows x64; este README não declara suporte a outros sistemas operacionais.
- A aceleração por GPU depende de hardware Vulkan, drivers e do backend realmente selecionado. O processamento por CPU é uma alternativa.
- O Whisper Python experimental requer ambiente Python configurado separadamente e dependências adicionais; ele não faz parte do runtime padrão.
- Qualidade e velocidade da transcrição variam conforme modelo, idioma, gravação e hardware. A qualidade da tradução também varia por idioma e contexto.
- A configuração do FFmpeg incluída oferece suporte a mídias com faixas de áudio; isso não garante que todos os codecs, contêineres ou arquivos funcionarão.

## Resultados de testes individuais

Um teste foi realizado com AMD Ryzen 5 5600X, AMD Radeon RX 6600 8 GB e 24 GB de RAM. A mídia de entrada tinha 3 minutos e 41 segundos e 14,7 MB; português para inglês, transcrição por GPU, tradução M2M100 por CPU e exportação SRT.

| Modelo Whisper | Tempo total | Velocidade relativa |
| --- | ---: | ---: |
| Small | 36 segundos | 6,15x |
| Turbo | 53 segundos | 4,18x |
| Large v3 | 63 segundos | 3,51x |

São resultados de testes individuais, não uma garantia de desempenho. Os resultados variam conforme hardware, drivers, áudio, configurações e versões do software.

## Licenças de terceiros

O JonTranscribe usa componentes e modelos de terceiros com suas próprias licenças e avisos. O arquivo distribuído [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lista os componentes; os pacotes de release também fornecem os textos de licença aplicáveis e os materiais de código-fonte de terceiros. Este projeto não declara uma licença para o código próprio do JonTranscribe.
