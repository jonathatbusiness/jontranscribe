# Publicação de releases

## Preparação inicial

1. Execute `npm run prepare:third-party` para recuperar a revisão FFmpeg fixada no manifesto.
2. Quando precisar reconstruir FFmpeg, execute `scripts/build-ffmpeg.ps1`; a geração normal de release reutiliza os binários preparados e não compila FFmpeg.
3. Resolva todas as pendências de `third-party-manifest.json` e execute `npm run check:package`. O comando bloqueia enquanto houver materiais obrigatórios ausentes ou pendências.

## Nova versão

1. Atualize `version` em `package.json` e `package-lock.json` de forma consistente.
2. Execute `npm run package:win`.
3. Confira `JonTranscribe-VERSION-Windows-x64-Setup.exe`, `JonTranscribe-VERSION-ThirdParty-Sources.zip` e `SHA256SUMS.txt` em `release/`.
4. Publique os três artefatos na mesma página de distribuição.

## Atualização de componentes externos

Atualize explicitamente o componente e seus materiais correspondentes, registre versões/revisões e hashes comprovados no manifesto e atualize avisos e licenças. A assinatura do conteúdo invalida automaticamente o cache quando qualquer material empacotado muda. Execute `npm run check:package` antes de gerar a release.

## Distribuição pública

Disponibilize gratuitamente o instalador, o pacote de fontes de terceiros correspondente e os checksums no mesmo canal. Inclua com os binários todos os avisos e licenças que devam acompanhá-los; mantenha as fontes correspondentes acessíveis pelo período exigido. Não substitua as fontes de uma versão por revisões incompatíveis. A etapa de publicação é manual.

`npm run package:win` executa a verificação prévia, build do aplicativo, Electron Builder NSIS x64, pacote de terceiros com cache, checksums e verificação final, interrompendo em qualquer falha. O bloqueio do manifesto não representa certificação jurídica.

`npm run package:test` executa as verificações técnicas, build do aplicativo e NSIS x64 em `release-test/`, com artefato identificado como `TEST`. Ele ignora somente as pendências de redistribuição do manifesto e não gera pacote público de fontes nem checksums de release.
