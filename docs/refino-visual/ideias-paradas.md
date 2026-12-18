# Ideias levantadas e paradas de propósito

Coisas decididas como "boa ideia, mas não agora". Ficam aqui para não se perderem
e para não voltarem como novidade daqui a três meses.

---

## 1. Transcrever CRLV e CNH automaticamente do PDF anexado
**Levantada em:** 08/12/2026 · **Situação:** parada, a retomar depois da casca

**A ideia:** em vez de digitar os dados, a pessoa anexa o PDF do CRLV do cavalo e da
CNH digital, e os campos do formulário se preenchem sozinhos.

**O que já se sabe (levantamento feito, nada construído):**

- **O que decide se funciona é a camada de texto do PDF.** CRLV-e e CNH digital baixados
  do app Carteira Digital de Trânsito são PDFs gerados digitalmente: o texto está lá e a
  leitura é precisa. Foto, print ou scan do documento não tem texto nenhum — só com OCR,
  que é outra ordem de complexidade e precisão, e que não recomendo aqui.
- **Primeiro passo quando retomar:** medir, não construir. Uma página estática e offline
  onde se arrastam 5–10 PDFs reais e ela responde, por arquivo, se tem texto e quais
  campos leu. Roda no navegador de quem testa, não grava nem envia nada. O resultado
  que interessa é o placar ("8 de 10 leram a placa"), não os documentos.
- **Onde funciona:** no formulário do portal. O upload de hoje já roda no navegador
  (`public/js/upload.js` pega o arquivo e manda direto ao storage com URL assinada), então
  dá para ler o texto ali mesmo, sem o documento passar pelo servidor nem por terceiro.
- **Onde NÃO funciona:** no Microsoft Forms. Aquela tela não é nossa; o anexo chega pelo
  webhook com a solicitação já criada. Lá a transcrição só poderia rodar no servidor,
  depois do fato — não pouparia digitação de ninguém, só mostraria ao analista o que o
  documento diz.
- **O sistema já sabe qual documento é qual:** os códigos `CNH` e `CRLV_CAVALO` são
  canônicos (`src/tipos-documento.js`), então não é preciso adivinhar o tipo pelo conteúdo.
- **Ganho provável maior que parar de digitar:** a conferência. CPF da CNH × CPF digitado,
  placa do CRLV × placa digitada, CNH vencida, nome do proprietário divergente — avisos na
  hora do envio, em vez de o analista descobrir horas depois. Reaproveitando os validadores
  que já existem em `src/validacao.js`: valor extraído que não passa no validador não entra
  no campo, vira aviso.
- **Como seria:** `pdf.js` servido localmente (sem CDN nova), carregado só na página do
  formulário e só ao anexar o primeiro PDF. Nenhuma dependência nova no servidor. Campo
  preenchido vem marcado "veio do PDF", com desfazer, e a pessoa confirma antes de enviar.
- **A parte frágil, assumida:** a extração é por rótulo e o layout do CRLV-e muda de tempos
  em tempos. Administrável (rótulos alternativos, validação estrita de formato), mas é
  manutenção recorrente, não "faz uma vez e esquece".

**Por que parou:** é frente separada do refino visual — mexe no formulário, não na
aparência. Retomar quando a casca estiver fechada.
