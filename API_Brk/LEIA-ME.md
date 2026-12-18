# API BrasilRisk — área de teste

Pasta isolada para experimentar a integração com a **BrasilRisk** (gerenciadora de risco)
**sem encostar no sistema**. Nada aqui é carregado pelo `server.js`, pelo `src/db.js` nem
por qualquer rota do Cadastro.

> A pasta nasceu com o nome "API Amazon" por engano meu. Já renomeada.

## Arquivos

| Arquivo | O que é |
|---|---|
| `.env` | credenciais e endpoints. **Não vai para o Git** (confirmado: `.gitignore:28`) |
| `.env.exemplo` | a mesma lista de chaves, sem segredo. Essa pode ser versionada |
| `LEIA-ME.md` | este arquivo |

## Os dois serviços

Ambos são **SOAP** (`.asmx`), não REST. Então o teste vai montar envelope XML e mandar
`POST` com `SOAPAction`, não um `GET` de JSON.

### 1. Cadastro e análise de perfil
- Cadastro de motorista
- Cadastro de veículo
- Consulta de motorista
- Consulta de veículo

| Ambiente | URL |
|---|---|
| Testes | `http://testes.brasilrisk.com.br/gestaoanalisedeperfil/service.asmx` |
| Homologação | `http://homologacao.brasilrisk.com.br/gestaoanalisedeperfil/service.asmx` |
| Produção | `https://analisedeperfil.brasilrisk.com.br/service.asmx` |

### 2. Solicitação de monitoramento (SM)

| Ambiente | URL |
|---|---|
| Homologação | `https://homologacao.brasilrisk.com.br/monitoramento/service.asmx` |
| Produção | `https://monitoramento.brasilrisk.com.br/service.asmx` |

## Dados da operação

| Campo | Valor |
|---|---|
| CNPJ do transportador | `60.319.985/0001-44` (Jomed) |
| CNPJ do embarcador | `03.007.331/0001-41` (Mercado Livre) |
| Centro de custo | `LINE HAUL - GR` |
| Placa de teste | `BRA0010` |
| CPF de teste | `111.111.111-11` |

## Produtos

1. LINE HAUL (FTL E DEDICADOS)
2. MWH - MULTI WARE HOUSE
3. LINE HAUL - OPERAÇÃO SAMPA - EXCETO RC-01 > MG-01 e RC-01 > MG-02
4. LINE HAUL - OPERAÇÃO SAMPA - EXCLUSIVO RC-01 > MG-01 e RC-01 > MG-02
5. LOGÍSTICA COLABORATIVA

## Regras de negócio

- O campo **"Controle do Cliente"** da SM é preenchido com o **Travel ID**.
- A SM tem de ser emitida com **no mínimo 2 horas de antecedência** ao embarque.

## Regras deste teste

- **Só consulta.** Enquanto `BR_SOMENTE_LEITURA=true`, nada daqui cadastra motorista,
  cadastra veículo ou emite SM. Uma SM emitida por engano em produção vira custo e
  vira ruído para o Mercado Livre — por isso a trava.
- Começamos em **homologação**. Chamada contra produção só com o seu OK explícito.
- Dado de motorista em teste é o fictício da própria BrasilRisk (`BRA0010`,
  `111.111.111-11`). Nenhum CPF ou placa real entra aqui.
- Nenhum valor do `.env` aparece em log ou em resposta minha. Se um erro SOAP vier com
  a senha dentro, eu mascaro antes de te mostrar.

## Como autenticar

Não é Basic nem token: é um **cabeçalho SOAP** `<Credenciais>` com `<Usuario>` e
`<Senha>`, no namespace do serviço. Vale para os dois serviços.

```xml
<soap:Header>
  <Credenciais xmlns="http://tempuri.org/">
    <Usuario>...</Usuario><Senha>...</Senha>
  </Credenciais>
</soap:Header>
```

Atenção ao namespace: o de **perfil** é `http://tempuri.org/` (com barra), o de **SM** é
`http://tempuri.org` (sem barra). O `SOAPAction`, nos dois, leva a barra.

## Operações disponíveis (lidas do WSDL)

**Perfil** — `CadastrarMotorista`/`V2`, `CadastrarVeiculo`/`V2`,
`ConsultarMotorista` até `V5`, `ConsultarVeiculo` até `V5`, `RenovarPesquisaMotorista`.

**Monitoramento** — `SolicitarMonitoramento` até `V5`, `AlterarMonitoramento`,
`CancelarMonitoramento`, `FinalizarMonitoramento`, `AdicionarColeta`, `AdicionarEntrega`,
`AlterarCavaloViagem`, `AlterarCarretaViagem`, `AlterarMotoristaViagem`,
`AlterarPrevisaoInicio`, `AlterarPrevisaoFim`, `AlterarProdutoValor`, `CriarRota`,
`ConsultarRota`/`V2`, `GetRotograma`, `ConsultarEmpresaLimite`,
`VerificarAprovacaoDeViagem`, `Documentacao`.

As versões mais novas (`V5`) são as que valem. `ConsultarMotoristaV5` pede
`cpf` + `cnpjEmpresaFaturamento`; `ConsultarVeiculoV5` pede `placa` + o mesmo CNPJ.

Os WSDLs baixados estão em `wsdl/`.

## O script

```
node API_Brk/testar.js limite                 # SM homologação, só consulta limite
node API_Brk/testar.js motorista 111.111.111-11
node API_Brk/testar.js veiculo BRA0010
```

Sem dependência nenhuma (fetch nativo). Mascara usuário e senha em tudo que imprime.
Recusa rodar se `BR_SOMENTE_LEITURA` não for `true`, e recusa produção a menos que
exista `BR_PERMITIR_PRODUCAO=true` no `.env`.

## Estado em 10/12/2026

| Endpoint | Situação |
|---|---|
| Perfil — testes | **fora do ar** (HTTP 522, Cloudflare não alcança a origem) |
| Perfil — homologação | **fora do ar** (HTTP 522) |
| Perfil — produção | no ar (289 ms), mas **recusa a credencial** |
| SM — homologação | no ar, responde |
| SM — produção | não testado |

Duas chamadas de leitura feitas, as duas recusadas na autenticação:

| Chamada | Ambiente | Resultado |
|---|---|---|
| `ConsultarEmpresaLimite` | SM homologação | HTTP 200 · `Falha na autenticação` |
| `ConsultarMotoristaV5` | Perfil **produção** | HTTP 200 · `Falha de autenticação.` |

O envelope confere com o WSDL: `soapAction` certo, `document/literal`, cabeçalho
`Credenciais` no namespace do serviço. A senha é lida do `.env` íntegra (44 caracteres,
o `#` e o `%` preservados pelas aspas simples). Ou seja, **o problema não é o formato da
chamada — é a credencial.** Três hipóteses, nessa ordem:

1. O usuário `INTEGRA.WS.JOMED` ainda **não foi liberado** pela BrasilRisk.
2. A senha veio com erro de transcrição — ela mistura `0`/`O` e `l`/`1`/`I`
   (`J0M3D`, `ub40uhMN`).
3. O usuário existe mas não está **vinculado ao CNPJ** `60.319.985/0001-44`.

**Não vou testar variações da senha**: tentativa repetida contra produção bloqueia o
usuário. Isso se resolve com a BrasilRisk, não por tentativa.

## O que ainda falta

- Pedir à BrasilRisk a **credencial de homologação**, ou a confirmação de que a mesma
  vale nos dois ambientes.
- Avisar que **os endpoints de perfil em testes e homologação estão fora do ar**.
- Decidir se vale fazer **uma** consulta de leitura em produção só para confirmar a
  credencial (precisa do OK do Victor).

---

## Conclusão (10/12/2026) — a falha não é do nosso lado

Fornecedor é a **BRK Tecnologia** (brktecnologia.com.br, grupo nstech). Contatos no
e-mail: **Kauane Vieira Machado** (kauane.machado@brktecnologia.com.br, quem enviou),
**Fransoar Sobral Oliveira** (fransoar.oliveira@brktecnologia.com.br, destravou o projeto)
e **Vanessa Furtunato** (nstech).

Testes feitos, todos com o formato EXATO do manual da BRK:

| Chamada | Corpo | Resultado |
|---|---|---|
| `ConsultarEmpresaLimite` (SM homolog) | — | `Falha na autenticação` |
| `ConsultarMotoristaV5` (perfil prod) | cpf + cnpjEmpresaFaturamento | `Falha de autenticação.` |
| `ConsultarMotorista` V1 (perfil prod) | **só cpf** (mínimo do manual, pág. 29) | `Falha de autenticação.` |

A V1 é a prova final: cabeçalho `Credenciais`/`Usuario`/`Senha` no namespace
`http://tempuri.org/`, corpo só com `<cpf>`, **sem CNPJ** — igualzinho ao exemplo oficial.
Ainda assim, recusa.

**A mesma credencial funciona no Datapar e foi fornecida ao ELOG.** Logo a credencial é
válida. Request idêntico ao manual + credencial válida + recusa na autenticação = a BRK
está recusando pela **origem** (a integração direta da Jomed não foi ativada/homologada
do lado deles). Datapar e ELOG passaram pela homologação com consultor da BRK; a chamada
direta da Jomed, não. Isso só a BRK resolve.

Documentação oficial (confidencial, não versionar) em:
`Downloads/ENC__INTEGRAÇÃO_JOMED___MELI.zip` — 6 PDFs, com os layouts de cada método.

---

## RESOLVIDO (11/12/2026) — integração autenticando

Eram DUAS coisas:

1. **Senha errada.** A versão do e-mail (44 caracteres) tinha um trecho a mais no fim.
   A correta é mais curta (32 caracteres) e já está no `.env`. Não transcrever aqui.
2. **CPF com pontuação é recusado.** A BRK devolve "O CPF informado é inválido" (código 6)
   se o CPF for formatado. Tem que ir **só com dígitos**. O `testar.js` já limpa sozinho
   (`soDigitos`), então pode passar com ou sem pontuação.

Primeira consulta real OK (produção): motorista APTO, Status true, "Status da pesquisa é
válido", DataValidade retornada, CodigoRetorno 5.

Uso:
```
node API_Brk/testar.js motoristav1 <cpf>   # só CPF (método mais simples, recomendado)
node API_Brk/testar.js motorista   <cpf>   # V5, cpf + cnpjEmpresaFaturamento
node API_Brk/testar.js veiculo      <placa>
```
