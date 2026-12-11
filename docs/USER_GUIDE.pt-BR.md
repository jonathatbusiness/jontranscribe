# Manual do Usuário do JonTranscribe

[Read this guide in English](USER_GUIDE.md)

## Índice

1. [Sobre o JonTranscribe](#1-sobre-o-jontranscribe)
2. [Requisitos de sistema](#2-requisitos-de-sistema)
3. [Instalação](#3-instalação)
4. [Gerenciamento dos modelos de IA](#4-gerenciamento-dos-modelos-de-ia)
5. [Realizando uma transcrição](#5-realizando-uma-transcrição)
6. [Realizando uma tradução](#6-realizando-uma-tradução)
7. [Formatos de exportação](#7-formatos-de-exportação)
8. [Histórico](#8-histórico)
9. [Configurações](#9-configurações)
10. [Escolhendo o modelo de transcrição](#10-escolhendo-o-modelo-de-transcrição)
11. [Solução de problemas](#11-solução-de-problemas)
12. [Perguntas frequentes](#12-perguntas-frequentes)
13. [Limitações conhecidas](#13-limitações-conhecidas)

## 1. Sobre o JonTranscribe

O JonTranscribe transcreve arquivos de áudio e vídeo compatíveis no seu computador. Você pode escolher um modelo Whisper.cpp e usar o processador ou a aceleração por GPU Vulkan quando disponível. Também pode traduzir uma transcrição com M2M100, exportar texto e legendas, consultar tarefas concluídas em **Histórico** e gerenciar o armazenamento de modelos e as preferências.

O processamento é local. Depois de baixar os modelos necessários, a transcrição e a tradução funcionam sem conexão com a internet. O aplicativo não envia sua mídia a um servidor de transcrição. É necessário estar conectado à internet para baixar o instalador e os modelos.

## 2. Requisitos de sistema

1. Use **Windows 10 ou posterior, 64 bits (x64)**. O instalador publicado é para Windows x64.
2. Use um processador x64 compatível. O processamento por CPU é suportado; não é necessário ter uma GPU dedicada.
3. Reserve memória RAM e espaço em disco para o Windows, o aplicativo, os modelos escolhidos e as mídias. A necessidade varia por modelo; Large v3 exige consideravelmente mais recursos que Tiny ou Base. O aplicativo não define valores mínimos de RAM ou disco homologados.
4. Para aceleração por GPU, use uma GPU compatível com Vulkan e um driver adequado. Abra **Configurações** e selecione **Verificar novamente** em **Hardware** para consultar os dispositivos disponíveis. Detectar uma GPU não garante que ela será usada em toda tarefa.
5. Mantenha espaço adicional em disco para baixar modelos e salvar arquivos exportados. Confira **Espaço livre** em **Armazenamento dos modelos** antes de mover ou baixar modelos grandes.

## 3. Instalação

1. Acesse [JonTranscribe GitHub Releases](https://github.com/jonathatbusiness/jontranscribe/releases) e baixe o instalador Windows x64 chamado `JonTranscribe-<versão>-Windows-x64-Setup.exe`.
2. Execute o instalador e siga as instruções. Escolha a pasta de instalação se necessário.
3. Inicie o **JonTranscribe** pelo menu Iniciar ou pelo atalho da área de trabalho.
4. Na primeira inicialização, aguarde a verificação de FFmpeg e dos motores de transcrição em **Prepare seu ambiente**. FFmpeg e pelo menos um motor de transcrição são necessários. Vulkan e Whisper Python são opcionais.
5. Se um componente necessário estiver indisponível, use **Instalar** ou **Manual**, quando oferecidos, e depois selecione **Verificar novamente**. Whisper Python é experimental e não é necessário para o fluxo padrão com Whisper.cpp.
6. Abra **Modelos de IA** e baixe o modelo de transcrição desejado. Para traduzir, baixe também o modelo M2M100. Os arquivos de modelo são baixados separadamente do instalador.

## 4. Gerenciamento dos modelos de IA

1. Selecione **Modelos de IA** na barra lateral.
2. Em **Transcrição**, localize o modelo e selecione **Baixar**. Aguarde o fim do download e da verificação de integridade. O modelo só fica disponível após ser verificado.
3. Escolha o modelo de acordo com sua necessidade: modelos menores geralmente usam menos recursos e processam mais rápido; modelos maiores tendem a reconhecer melhor, mas exigem mais memória e tempo. Os resultados dependem da gravação, do idioma e do hardware.
4. Antes de baixar, confira o tamanho exibido no cartão e os indicadores de **Qualidade** e **Velocidade**. O modelo **Small** aparece como **Recomendado** no aplicativo.
5. Se o modelo mostrar **Verificação pendente**, selecione **Verificar integridade**. Se houver indicação de arquivo corrompido, selecione **Reparar**, quando disponível.
6. Para mudar o local dos modelos, use **Armazenamento dos modelos**. Selecione **Alterar pasta**, escolha o destino e depois selecione **Transferir modelos** para mover os arquivos existentes ou **Usar sem transferir** para usar a nova pasta sem movê-los. Aguarde a transferência ou verificação terminar. Selecione **Abrir pasta** para consultar o diretório atual.
7. Para remover um modelo de transcrição baixado pelo usuário, selecione **Excluir** no cartão e confirme. Para remover o modelo de tradução, use **Excluir** em **Tradução**. Um modelo incorporado ou legado pode não ser removível por esta tela.

O cartão de tradução identifica o **M2M100 418M INT8**, o tamanho do download, a quantidade de idiomas de destino disponíveis e o processamento pela CPU. Selecione **Baixar** para instalar, **Verificar integridade** quando a verificação estiver pendente ou **Excluir** para remover.

## 5. Realizando uma transcrição

1. Selecione **Nova transcrição** na barra lateral.
2. Selecione **Selecionar arquivo** e escolha uma mídia. O seletor lista MP3, WAV, M4A, AAC, FLAC, OGG, MP4, MKV, MOV, AVI e WEBM. O arquivo escolhido aparece na tela; selecione **Trocar arquivo** para substituí-lo.
3. Em **Transcrição**, escolha um modelo instalado em **Modelo**. Um modelo com erro de integridade não pode ser selecionado.
4. Selecione **Dispositivo de processamento**. Escolha **Automático (recomendado)** para o aplicativo selecionar um dispositivo disponível ou escolha uma CPU ou GPU disponível. Se a GPU estiver indisponível, escolha CPU.
5. Selecione **Idioma do áudio**. Escolha **Detecção automática** ou o idioma conhecido. Informar o idioma pode ajudar quando a gravação é clara e falada de forma consistente nesse idioma.
6. Mantenha **Tarefa** como **Transcrever**.
7. Em **Saída**, informe **Nome do arquivo**, escolha **Pasta de destino** e selecione um ou mais **Formatos de exportação**. Não selecione TSV a menos que esteja usando o motor experimental Python; TSV não está disponível para tradução.
8. Selecione **Iniciar transcrição**. Se já existir um arquivo de saída com o mesmo nome, confira o aviso antes de autorizar a substituição.
9. Acompanhe o status e o progresso da tarefa. Durante a transcrição, a tela pode mostrar o tempo de mídia processado, o tempo decorrido, o tempo restante estimado, a velocidade, o modelo e o dispositivo. Selecione **Cancelar** para interromper quando estiver disponível; aguarde o aplicativo concluir o cancelamento.
10. Ao terminar, selecione uma opção em **Arquivo exportado** se houver mais de um resultado. Selecione **Abrir arquivo** para visualizá-lo ou **Abrir pasta** para abrir a pasta correspondente. Selecione **Nova transcrição** para iniciar outra tarefa.

## 6. Realizando uma tradução

1. Selecione **Nova transcrição** e escolha a mídia.
2. Em **Transcrição**, selecione **Idioma do áudio** ou **Detecção automática** para indicar o idioma falado.
3. Defina **Tarefa** como **Traduzir** e escolha o destino em **Traduzir para**. A origem e o destino precisam ser diferentes. Se forem iguais, escolha outro destino ou volte para **Transcrever**.
4. Abra **Modelos de IA** e baixe **M2M100 418M INT8** em **Tradução**. Depois que o modelo estiver instalado e verificado, volte para **Nova transcrição**. A tradução é processada pela CPU.
5. Escolha um modelo Whisper.cpp instalado, um dispositivo de processamento, um nome de arquivo, a pasta de destino e os formatos de exportação. TSV não está disponível para tradução. Large v3 Turbo não oferece suporte à tarefa de tradução integrada do Whisper.cpp; neste aplicativo, o fluxo M2M100 transcreve primeiro e depois faz uma etapa separada de tradução.
6. Selecione **Iniciar tradução**. Primeiro, a tarefa transcreve o áudio e agrupa os segmentos em unidades contextuais com base em finais de frase, pausas, quebras de parágrafo e tamanho. Depois, traduz essas unidades com M2M100 na CPU. Por fim, divide o texto traduzido em trechos de legenda e os alinha aproximadamente aos tempos dos segmentos originais. A tela mostra o progresso da transcrição e as unidades traduzidas durante essas etapas.
7. Quando terminar, use **Arquivo exportado**, **Abrir arquivo** ou **Abrir pasta** para acessar o resultado.

## 7. Formatos de exportação

Selecione um ou mais formatos em **Formatos de exportação**. As opções dependem do motor e da tarefa selecionados.

| Formato | Conteúdo | Quando escolher |
| --- | --- | --- |
| TXT | Texto simples da transcrição; na tradução, texto traduzido | Para ler o texto sem marcações de tempo ou formatação. |
| SRT | Legendas numeradas com tempos de início e fim | Para usar um formato de legenda amplamente aceito. |
| VTT | Legendas WebVTT com marcações de tempo | Para um reprodutor de vídeo web que aceite WebVTT. |
| JSON | Dados estruturados da transcrição e dos segmentos; na tradução, inclui também unidades traduzidas e legendas | Para guardar dados estruturados para processamento posterior. |
| TSV | Saída tabulada do motor experimental Whisper Python | Para obter a saída tabular desse motor. TSV não está disponível com Whisper.cpp nem para tradução. |

Para legendas, escolha SRT ou VTT. Escolha TXT para leitura simples ou JSON quando precisar manter os dados dos segmentos. Você pode selecionar vários formatos para a mesma tarefa. Os nomes dos arquivos de tradução incluem o código do idioma de destino.

## 8. Histórico

1. Selecione **Histórico** na barra lateral para consultar as tarefas concluídas.
2. Confira o nome do arquivo de origem, a tarefa e o idioma, o horário de conclusão, o modelo, o dispositivo, o tempo de processamento e os formatos gerados.
3. Se a tarefa gerou vários arquivos, escolha um no menu **Arquivo exportado**.
4. Selecione **Abrir arquivo** para abrir o resultado ou **Abrir pasta** para abrir a pasta. Se o arquivo tiver sido movido ou apagado, o local original pode não estar mais disponível.
5. Selecione **Remover registro** para remover uma entrada. Selecione **Limpar histórico** e confirme para remover todas as entradas. Limpar o histórico não apaga os arquivos exportados.
6. Na tela de histórico vazio, selecione **Nova transcrição** para voltar à tela de nova tarefa.

## 9. Configurações

A interface usa inglês por padrão e oferece English, Português (Brasil), Español e Français. Altere o idioma pelo seletor na barra lateral, abaixo de **AI Models**. A mudança é imediata e persistente. O idioma da interface é independente dos idiomas de processamento.

1. Selecione **Configurações** na parte inferior da barra lateral.
2. Em **Armazenamento dos modelos**, confira a pasta atual, o espaço ocupado, o espaço livre e a quantidade de modelos instalados. Selecione **Alterar pasta** e escolha **Transferir modelos** ou **Usar sem transferir**. Selecione **Abrir pasta** para acessar o local atual.
3. Em **Preferências**, defina **Idioma padrão**, **Tarefa padrão**, **Idioma de destino padrão** e **Dispositivo preferencial**. Escolha **Modelo padrão** e **Formatos padrão** para cada motor disponível. Defina **Pasta padrão de saída** com **Escolher**.
4. Em **Avançado**, habilite **Exibir motor experimental Python** somente se tiver configurado o ambiente Python. A opção disponibiliza esse motor para tarefas de transcrição compatíveis; Python não é usado para tradução.
5. Em **Hardware**, selecione **Verificar novamente** para consultar os dispositivos disponíveis. Leia o resumo do diagnóstico. Se necessário, selecione **Exibir detalhes técnicos** ou **Copiar diagnóstico**. Detectar uma GPU não confirma que ela será usada em uma tarefa específica; confira o dispositivo exibido durante o processamento.
6. Expanda **Diagnóstico avançado, dependências e logs técnicos** para consultar as dependências detectadas ou selecione **Verificar novamente**.
7. Em **Sobre**, consulte as versões do aplicativo e do Whisper.cpp. Selecione **Abrir avisos de terceiros** para ler avisos e informações de licença dos componentes distribuídos.

## 10. Escolhendo o modelo de transcrição

Os tamanhos do catálogo abaixo são os tamanhos esperados exatos no aplicativo, apresentados em MB decimal (MiB na interface). O espaço em disco ocupado pode variar um pouco conforme o sistema de arquivos.

| Modelo | Tamanho do catálogo | Diferença geral |
| --- | ---: | --- |
| Tiny | 77,7 MB (74,1 MiB) | Mais rápido e com menor consumo de recursos; o reconhecimento pode ser inferior. |
| Base | 148,0 MB (141,1 MiB) | Pequeno e rápido, com avanço em relação ao Tiny. |
| Small | 487,6 MB (464,6 MiB) | Equilíbrio entre qualidade e velocidade; aparece como Recomendado no aplicativo. |
| Medium | 1.533,8 MB (1.462,9 MiB) | Qualidade de reconhecimento esperada maior, com mais consumo de recursos. |
| Large v3 | 3.095,0 MB (2.951,3 MiB) | Prioriza a qualidade de reconhecimento e exige mais recursos. |
| Turbo | 1.624,6 MB (1.549,3 MiB) | Alta qualidade com processamento otimizado; não oferece suporte à tarefa de tradução integrada do Whisper.cpp. |

Essas são diferenças qualitativas, não requisitos mínimos de hardware nem índices de precisão garantidos. Comece pelo Small para um equilíbrio geral. Se ainda houver erros de reconhecimento, teste um modelo maior e compare os resultados; se o processamento estiver lento ou o consumo de recursos for alto, tente um modelo menor. A qualidade da gravação e o idioma também influenciam o resultado.

### Benchmark individual

Um teste foi realizado com AMD Ryzen 5 5600X, AMD Radeon RX 6600 8 GB e 24 GB de RAM. A mídia tinha 3 minutos e 41 segundos e 14,7 MB, de português para inglês, com transcrição por GPU, tradução M2M100 por CPU e exportação SRT.

| Modelo | Tempo total | Velocidade relativa |
| --- | ---: | ---: |
| Small | 36 segundos | 6,15x |
| Turbo | 53 segundos | 4,18x |
| Large v3 | 63 segundos | 3,51x |

São resultados individuais, não uma garantia universal de desempenho. Outros hardwares, drivers, mídias, configurações e versões do software podem produzir resultados diferentes.

## 11. Solução de problemas

### GPU não reconhecida

1. Confirme se a GPU e o driver oferecem suporte a Vulkan.
2. Abra **Configurações** e selecione **Verificar novamente** em **Hardware**.
3. Leia o resumo do diagnóstico e, se necessário, selecione **Exibir detalhes técnicos**.
4. Em **Nova transcrição**, selecione **Automático (recomendado)** ou um dispositivo CPU disponível. Se uma tarefa por GPU falhar e houver CPU disponível, selecione **Tentar novamente com CPU**.

### Modelo não instalado

1. Abra **Modelos de IA** e localize o cartão necessário.
2. Selecione **Baixar** e aguarde a verificação terminar.
3. Para traduzir, baixe também **M2M100 418M INT8** na seção **Tradução**.
4. Volte para **Nova transcrição** e selecione o modelo disponível.

### Falha no download

1. Confira sua conexão com a internet e o espaço livre em disco.
2. Volte para **Modelos de IA** e tente **Baixar** novamente. Se o cartão oferecer **Reparar**, use essa opção para substituir um modelo incompleto ou danificado.
3. Mantenha o aplicativo aberto durante o download. Use **Cancelar** somente se quiser interrompê-lo.

### Armazenamento insuficiente

1. Abra **Modelos de IA** e confira **Espaço livre** em **Armazenamento dos modelos**.
2. Selecione **Alterar pasta** e escolha um local com mais espaço. Use **Transferir modelos** para mover os arquivos existentes ou **Usar sem transferir** para mudar o local sem movê-los.
3. Remova modelos que não usa com **Excluir** nos cartões. Não remova um modelo necessário para uma tarefa em andamento.

### Falha na verificação de integridade

1. No cartão do modelo, selecione **Verificar integridade**, se a opção estiver disponível.
2. Se o modelo for indicado como corrompido e **Reparar** estiver disponível, selecione **Reparar** e aguarde o download e a verificação.
3. Confira o espaço livre e tente novamente. Não use um modelo cujo cartão indique erro.

### Idiomas de origem e destino iguais

1. Em **Nova transcrição**, defina **Traduzir para** com um idioma diferente de **Idioma do áudio**.
2. Se não precisar de tradução, defina **Tarefa** como **Transcrever**.

### Baixa qualidade de transcrição ou tradução

1. Confira se **Idioma do áudio** corresponde à gravação ou tente **Detecção automática**.
2. Sempre que possível, use uma gravação mais nítida e com menos ruído de fundo.
3. Teste um modelo de transcrição maior e compare os resultados. Ele pode levar mais tempo e usar mais memória.
4. Na tradução, confira se o idioma de destino está correto. A tradução automática pode interpretar mal o contexto, nomes e termos especializados.

### Cancelamento de tarefas

1. Selecione **Cancelar** durante uma tarefa, se o botão estiver disponível.
2. Aguarde o status indicar que o cancelamento terminou. Não feche o aplicativo enquanto a tarefa estiver sendo interrompida.
3. Inicie outra tarefa depois que o cancelamento terminar. Uma tarefa cancelada pode não gerar todos os arquivos solicitados.

## 12. Perguntas frequentes

### O aplicativo funciona sem internet?

Sim, depois que o aplicativo e os modelos necessários estiverem instalados. A internet é necessária para os downloads iniciais e para atualizações do aplicativo.

### Meus arquivos são enviados para servidores externos?

Não. A transcrição e a tradução são processadas localmente; o aplicativo não envia sua mídia a um servidor de transcrição. A internet é usada para baixar o instalador e os modelos.

### Preciso de uma GPU?

Não. Selecione um dispositivo CPU disponível. Uma GPU compatível com Vulkan e um driver adequado são necessários somente para a aceleração por GPU.

### Preciso baixar todos os modelos?

Não. Baixe apenas o modelo de transcrição que deseja usar. Baixe M2M100 separadamente somente se quiser traduzir.

### Qual modelo devo utilizar?

Comece pelo Small para um equilíbrio geral entre velocidade e qualidade. Tente Tiny ou Base para reduzir o consumo de recursos, ou Medium, Large v3 ou Turbo para comparar o reconhecimento se o computador comportar o uso adicional de recursos.

### Qual é a diferença entre transcrever e traduzir?

**Transcrever** converte a fala em texto no idioma falado. **Traduzir** primeiro transcreve a fala e depois traduz o texto para o idioma escolhido com M2M100.

### A tradução automática é sempre precisa?

Não. A tradução é gerada automaticamente e pode perder significado, tom, nomes ou termos específicos. Revise traduções importantes.

## 13. Limitações conhecidas

- O reconhecimento de fala pode errar, especialmente com ruído, vozes sobrepostas, sotaques, nomes incomuns ou gravações pouco nítidas.
- A tradução automática pode interpretar incorretamente o significado e o contexto. Revise as traduções antes de utilizá-las.
- Os tempos das legendas traduzidas são alinhados aproximadamente aos segmentos da transcrição; as frases traduzidas podem não se ajustar perfeitamente ao tempo da fala original.
- A compatibilidade com GPU e drivers varia. A detecção Vulkan é um diagnóstico, não uma garantia de compatibilidade ou de uso da GPU em toda tarefa. O hardware não é homologado universalmente.
- O pacote publicado é para Windows x64. O motor experimental Python exige um ambiente configurado separadamente.
- As extensões de mídia listadas não garantem a leitura de todo arquivo ou codec; a mídia de entrada precisa ter uma faixa de áudio.
