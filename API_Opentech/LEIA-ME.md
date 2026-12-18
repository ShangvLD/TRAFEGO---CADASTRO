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

## O que falta para uma chamada real

- `OT_CHAVE_ACESSO` (a OpenTech informa)
- `OT_CDCLI` e `OT_CDPAS`: códigos do cadastro da Jomed na OpenTech (perguntar)
- O **login** ainda não está implementado no cliente: ele precisa liberar `sgrLogin` (usuario,
  senha, dominio) e guardar a chave só na memória. Ou a OpenTech entrega uma chave pronta.
- O número do **`cdpas`** (o nome do P.A.S. não serve; é um inteiro).
- Saber se `INT/JOMED2` é o usuário inteiro ou `dominio=INT` + `usuario=JOMED2`.
- Testar primeiro em **homologação**. Produção só com `OT_PERMITIR_PRODUCAO=true`.

## Testes

As travas foram testadas com transporte falso e `fetch` falso: 26 verificações, nenhuma chamada real.
Até aqui **nenhuma chamada foi feita à OpenTech**, só o download do WSDL.
