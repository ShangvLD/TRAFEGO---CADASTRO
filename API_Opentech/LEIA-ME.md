# API OpenTech SGR — área de teste (só consulta)

Pasta isolada para experimentar a integração com a **OpenTech** (gerenciadora de risco)
**sem encostar no sistema**. Nada aqui é carregado pelo `server.js`, pelo `src/db.js` nem
por qualquer rota do Cadastro. Mesmo molde da `API_Brk/`.

## Arquivos

| Arquivo | O que é |
|---|---|
| `wsdl/sgropentech.wsdl.xml` | o contrato completo (417 operações), baixado de produção |
| `testar.js` | linha de comando: `metodos`, `ajuda` (sem rede) e `checklist` (com rede) |
| `opentech-cliente.js` | cliente reutilizável, com as travas |
| `.env.exemplo` | as chaves do `.env`, sem segredo. Pode ser versionado |
| `.env` | **você cria.** Chave e códigos. Não vai para o Git (`.gitignore`) |

## O serviço

SOAP (`.asmx`), namespace `http://tempuri.org/`, SOAP 1.1 e 1.2. **Sempre https**: o login e a
chave vão no corpo da chamada, e o cliente recusa endereço http.

| Ambiente | Endereço |
|---|---|
| **Homologação** (padrão) | `https://wshomologa.opentechgr.com.br/sgropentechhomologacao/sgrOpentech.asmx` |
| Produção (3 operadoras, redundância) | `https://ws.opentechgr.com.br/sgropentech/sgropentech.asmx` |
| | `https://ws1.opentechgr.com.br/sgropentech/sgropentech.asmx` |
| | `https://ws2.opentechgr.com.br/sgropentech/sgropentech.asmx` |

O WSDL guardado em `wsdl/` é o de **produção**. O de homologação pode diferir (outra pasta e outra
versão); não foi baixado.

**Autenticação diferente da BRK:** não há header de credenciais. A chave vai no
**corpo de cada chamada**, no parâmetro `chaveacesso`.

**Retorno padrão** (`sgrData`): `ReturnID` (int), `ReturnDescription`, `ReturnKey`.
O significado dos códigos está no manual da OpenTech, não no WSDL.

## Como ler o "manual" sem o HTML

O link do manual (`/help/sgrOpentech.html`) redireciona para a porta 8001, que não
responde (testado de fora e da máquina da Jomed). Alternativas:

1. **Offline, pelo terminal:**
   - `node "API_Opentech/testar.js" metodos checklist` — procura operações pelo nome
   - `node "API_Opentech/testar.js" ajuda sgrCheckListConsulta` — campos de entrada e saída
2. **No navegador:** a própria página do serviço lista tudo e mostra, por método, um
   exemplo de envelope SOAP:
   - lista: `http://ws.opentechgr.com.br/sgropentech/sgropentech.asmx`
   - um método: acrescentar `?op=sgrCheckListConsulta`
3. O próprio WSDL traz uma **descrição por operação**, e `ajuda <metodo>` a imprime. Para
   `sgrCheckListConsulta` ela documenta o retorno: `CodChecklist`, `NrPlaca`, `Situacao`
   (Agendado, Expirado, Aprovado, Reprovado, Sem agenda), `DataInclusao`, `DataInicio`,
   `DataConclusao` e `DataExpiracao` (a validade; "Conforme A.E." não tem data, vale até a
   autorização de embarque terminar).
4. O que o WSDL **não** diz: o formato em que esses campos chegam dentro de `ReturnDescription` /
   `ReturnKey`, e o que são `cdcli` e `cdpas`. (A descrição de `sgrCheckListStatusVeiculos` fala em
   "código do cliente", o que indica `cdcli`; `cdpas` não é explicado.) Pedir o PDF.

## Travas (o pedido: não usufruir demais e sermos bloqueados)

1. **Lista fechada de operações.** Só `sgrCheckListConsulta` pode sair
   (`OPERACOES_PERMITIDAS` em `opentech-cliente.js`). `sgrGerarAEv12` e todas as outras
   são recusadas antes de existir rede. Liberar mais uma é editar essa lista, com revisão.
2. **Homologação por padrão; produção só com autorização.** `OT_AMBIENTE` vale `homologacao`
   se faltar ou vier com valor estranho. Produção exige `OT_AMBIENTE=producao` **e**
   `OT_PERMITIR_PRODUCAO=true`. Homologação não pede autorização.
3. **https obrigatório.** Endereço http é recusado antes de qualquer envio.
4. **Ritmo.** Intervalo mínimo de 2 s entre chamadas e teto de 10 por minuto.
   Estourou → devolve a última resposta guardada e avisa, em vez de insistir.
5. **Memória curta.** Mesma placa dentro de 10 min vem da memória, sem rede.
6. **Redundância só para falha de rede.** Se o 1º endereço não responde, tenta o 2º e o 3º.
   Resposta da OpenTech, mesmo de erro, não troca de endereço.
7. **A chave nunca sai.** Tirada de qualquer texto impresso ou devolvido, inclusive de
   mensagem de erro de rede.

## Estado da validação (28/12/2026)

Com as credenciais de integração criadas pela OpenTech em **homologação**
(chamado Vinicius Maia, 28/12), a integração foi validada de ponta a ponta:

- **Login** (`sgrLogin`): **OK**. `HTTP 200`, `ReturnID=0`, `ReturnDescription=OK`,
  chave de 36 caracteres (GUID) recebida. `sgrLogin` está implementado no cliente e
  guarda a chave só na memória do processo.
- **Consulta de checklist** (`sgrCheckListConsulta`): **OK**. `HTTP 200`, `ReturnID=0`.
  O resultado vem num **`ReturnDataset`** (DataSet ADO.NET / diffgram), **não** no `ReturnKey`.
  A linha `<CheckList>` traz `CodChecklist`, `NrPlaca`, `Situacao` (ex.: *Aprovado*),
  `DataInclusao`, `DataInicio`, `DataConclusao` e `DataExpiracao` (a validade, formato
  `dd/mm/aaaa hh:mm:ss`). O cliente foi corrigido para extrair esse bloco
  (`extrairChecklist`); sem a linha `CheckList`, a placa não tem checklist. Placas reais
  da frota em homologação: 1 de 5 tinha checkllist seedado (AAB0G38, Aprovado) — o resto
  volta `OK` vazio, pois **homologação não tem o checklist real da frota**.
- Credenciais confirmadas: `usuario=INT/JOMED2`, `senha=Abc@1234567`, **`dominio` vazio**
  (o `INT/JOMED2` inteiro é o usuário, não `dominio=INT`+`usuario=JOMED2`).
- Códigos: `OT_CDCLI=2024519` (código do cliente), **`OT_CDPAS=64976`** (o P.A.S.).
- Travas (limite de ritmo) funcionando: 3ª consulta seguida é barrada pelo cliente.

### ⚠️ Bloqueio aberto: Cloudflare intermitente

O endereço fica atrás do **Cloudflare**, que aplica um **desafio de bot INTERMITENTE**:
só ~1 em cada 4 chamadas passa (`HTTP 200`); as outras voltam `HTTP 403` com página do
Cloudflare. Vale para o `fetch` nativo do Node (undici) **e** para o curl — é fingerprint
de TLS/cliente, não resolve com header. Paliativo no cliente: `transporteReal` re-tenta a
mesma chamada até `OT_CF_TENTATIVAS` vezes. **Não é base confiável para produção.**
O certo é pedir à OpenTech que **isente o endpoint do desafio de bot / libere o IP do
servidor da Jomed** para chamadas servidor-a-servidor. Até lá, a inclusão no portal fica
em risco (uma função serverless pode não ter curl e pode falhar mais que no desktop).

## Produção

Só com `OT_AMBIENTE=producao` **e** `OT_PERMITIR_PRODUCAO=true`. Os 3 endereços de
produção têm o mesmo Cloudflare — confirmar a isenção vale para produção também.

## Testes

As travas foram testadas com transporte falso e `fetch` falso: 26 verificações.
A validação real acima foi feita **em homologação**, respeitando as travas.
