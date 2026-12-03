# SimLink FPV para macOS — como gerar o app

Este pacote tem o **código** do SimLink FPV. O app do Mac é gerado aqui mesmo, no seu Mac,
com um comando. (Não existe como mandar um app de Mac pronto a partir de um PC Windows.)

## O que você precisa
- Um **Mac** com **macOS 12.3 ou mais novo** (de preferência Apple Silicon: M1, M2, M3, M4).
- As **ferramentas de linha de comando da Apple**. No Terminal, rode e conclua:
  ```
  xcode-select --install
  ```
- **Python 3.10 ou mais novo** (do python.org ou do Homebrew).
- Um cabo de dados **USB-A para USB-C** (com adaptador se o seu Mac só tiver USB-C).
  Com cabo USB-C para USB-C **não funciona** — os óculos assumem o controle da porta.

## Gerar o app (Terminal, dentro desta pasta)
```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-app.txt pyinstaller==6.22.3
python packaging/build_macos.py
```
No fim, o app estará em **dist/SimLink FPV.app** (e um **dist/SimLinkFPV-1.1.0.dmg**).
Como você mesmo compilou, o app abre sem o bloqueio "desenvolvedor não identificado".

## Usar
1. Abra o **SimLink FPV**. Na primeira vez o macOS pede permissão de **Gravação de Tela**:
   permita em Ajustes do Sistema → Privacidade e Segurança → Gravação de Tela, e reabra o app.
2. Conecte os óculos (**DJI Goggles 2** ou **DJI Goggles Integra**) com o cabo USB-A → USB-C.
3. Nos óculos, abra **More → DJI Virtual Flight**.
4. No app, clique em **Iniciar transmissão**. A tela do Mac aparece nos óculos.
5. Abra o simulador (Liftoff, Uncrashed, VelociDrone…) em tela cheia, de preferência 1920 × 1080.

## Importante
- Esta versão de Mac funciona com **Goggles 2 e Goggles Integra**. (Goggles 3 só na versão de Windows.)
- É um **teste**: me diga se a imagem entrou nos óculos, o modelo dos óculos e o atraso que sentiu.
- Software livre (AGPL-3.0), não afiliado à DJI.

Dúvidas: Instagram @rubbofilms
