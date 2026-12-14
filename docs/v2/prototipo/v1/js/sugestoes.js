/* ============================================================================
   Sugestões de melhoria (S1…) e etiquetas numeradas do protótipo ([1.1]…).

   origem: "pedido" = você pediu · "achado" = encontrado na leitura do código.
   esforco: P (até 1 dia) · M (2 a 5 dias) · G (mais de 1 semana).
   producao: o que a sugestão exige mexer em produção (banco, rota, env).
   ========================================================================== */

window.SUGESTOES = [
  // ---- Casca -------------------------------------------------------------
  { id: 'S1', origem: 'pedido', titulo: 'Menu lateral agrupado e recolhível', rota: 'entrada', etiquetas: ['1.1'],
    oque: 'Troca a navegação do topo por um menu lateral com seções (Solicitações, Análise, Controle de pesquisa, Treinamentos, Relatórios, Administração). Recolhido mostra só ícones; no celular vira gaveta. Contadores de novas e pendentes. Relatórios e Blacklist saem do menu da conta e ganham lugar no menu.',
    ganho: 'Tudo a um clique, sem caçar no menu da conta; o contador mostra que chegou coisa nova.', esforco: 'M', risco: 'Baixo: só desenho. A regra de quem vê o quê continua em src/menu.js, que ganha o campo "grupo".', producao: 'Não: muda views e public/js/app.js.' },
  { id: 'S2', origem: 'achado', titulo: 'Busca global no topo', rota: 'analise', etiquetas: ['1.2'],
    oque: 'Um campo único que acha solicitação por número, motorista, placa, proprietário ou dígitos do CPF, de qualquer tela. Atalho "/".',
    ganho: 'Hoje a tela do Terceiro não tem busca nenhuma: achar um motorista é rolar a lista.', esforco: 'P', risco: 'Baixo.', producao: 'Rota de busca nova (somente leitura).' },
  { id: 'S19', origem: 'achado', titulo: 'Modo escuro', rota: 'analise', etiquetas: ['1.3'],
    oque: 'Mesmos tokens do dashboard no escuro, com as mesmas cores de significado. Preferência guardada no navegador.',
    ganho: 'Conforto para quem passa o turno na tela; mesma linguagem do dashboard.', esforco: 'P', risco: 'Baixo, se feito só com tokens.', producao: 'Não.' },
  { id: 'S21', origem: 'achado', titulo: 'Atalhos de teclado', rota: 'analise', etiquetas: ['1.4'],
    oque: '"/" busca, J/K anda na grade, Enter abre, A assume, F abre filtros, [ recolhe o menu, Esc fecha, ? lista os atalhos.',
    ganho: 'Analista que processa dezenas por dia não tira a mão do teclado.', esforco: 'P', risco: 'Baixo: não age dentro de campos de texto.', producao: 'Não.' },

  // ---- Chegada -----------------------------------------------------------
  { id: 'S3', origem: 'pedido', titulo: 'Caixa de entrada com fila "pegar primeiro"', rota: 'entrada', etiquetas: ['2.1'],
    oque: 'Tela de chegada: o que entrou pelo Forms ou pelo Portal, ordenado por urgência (prioridade, fora do prazo, bloqueio), com o motivo da ordem escrito. Separa "ninguém assumiu" de "em andamento".',
    ganho: 'O analista bate o olho e sabe por onde começar.', esforco: 'M', risco: 'Baixo: a ordem é sugestão, a lista completa continua na Análise.', producao: 'Leitura das mesmas tabelas; sem migração.' },
  { id: 'S4', origem: 'pedido', titulo: 'Pré-análise automática em semáforo', rota: 'entrada', etiquetas: ['2.2', '3.5'],
    oque: 'Quatro sinais, sempre na mesma ordem e com ícone + texto (cor nunca sozinha): Blacklist, Documentos (faltando/vencido), CPF/placa (divergente/duplicado) e Pesquisa (vigente/vencendo/vencida). Aparece na entrada, na grade e no detalhe.',
    ganho: 'O que hoje se descobre abrindo o modal e lendo texto aparece antes do clique.', esforco: 'G', risco: 'Médio: depende de S31 (dados estruturados do Forms) e S32 (validade preenchida) para ser completo; sem eles, o sinal mostra "sem dado" em cinza e não finge certeza.', producao: 'Cálculo no servidor; depende de S31/S32.' },
  { id: 'S5', origem: 'pedido', titulo: 'Tempo de espera e prazo visíveis', rota: 'entrada', etiquetas: ['2.3'],
    oque: 'Mostra há quanto tempo a solicitação espera e se passou da previsão que o fluxo.js já calcula (60 min + 10 por placa; Shopee/Amazon até 24 h).',
    ganho: 'A previsão já existe no código e não aparece para quem decide.', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S6', origem: 'achado', titulo: 'Aviso de chegada em vez de recarregar a cada 20 s', rota: 'entrada', etiquetas: ['2.4'],
    oque: 'Hoje a lista do Terceiro se redesenha sozinha a cada 20 s. Proposta: checar a cada 20 s, mas só avisar ("2 novas, mostrar") e atualizar o contador do menu, sem mexer na posição de quem está lendo.',
    ganho: 'Não perde o lugar nem a linha selecionada; ainda assim ninguém deixa de ver o que chegou.', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S7', origem: 'achado', titulo: 'Botão "Pegar a próxima"', rota: 'entrada', etiquetas: ['2.5'],
    oque: 'Assume a solicitação livre mais urgente e abre a análise dela, usando a regra de "um responsável ativo por cadastro" que já existe (tabela atendimentos).',
    ganho: 'Evita dois analistas pegarem a mesma; tira a decisão "qual pego?" do caminho.', esforco: 'P', risco: 'Baixo: usa a trava existente.', producao: 'Não.' },
  { id: 'S31', origem: 'achado', titulo: 'Gravar CPF e placa do Forms em campos próprios', rota: 'entrada', etiquetas: ['2.6'],
    oque: 'Solicitação que chega pelo Forms grava tudo num texto ("Rótulo: valor | …") e não cria condutor, veículo nem documento. Proposta: no webhook, ler CPF, placas e documento do proprietário e gravar nas tabelas estruturadas (como o Portal faz), sem mudar o que o Power Automate envia.',
    ganho: 'Base de quase tudo: blacklist pelo documento, duplicidade, validade da pesquisa, busca por placa.', esforco: 'M', risco: 'Médio: mexe no webhook em produção. Fazer em modo "também grava", sem deixar de gravar o texto.', producao: 'Sim: webhook (server.js) e solicitacoes.js.' },
  { id: 'S33', origem: 'achado', titulo: 'Blacklist também por CPF do condutor e placa', rota: 'entrada', etiquetas: ['2.7'],
    oque: 'Hoje a blacklist compara só o CPF/CNPJ do proprietário, e o Forms quase nunca o traz. Proposta: permitir item de blacklist por CPF do condutor e por placa.',
    ganho: 'O bloqueio passa a funcionar de verdade para o que chega pelo Forms.', esforco: 'M', risco: 'Médio: decisão de negócio (quem pode bloquear o quê).', producao: 'Sim: coluna "tipo" na blacklist (migração).' },

  // ---- Análise -----------------------------------------------------------
  { id: 'S8', origem: 'achado', titulo: 'KPIs da análise corretos e úteis', rota: 'analise', etiquetas: ['3.1'],
    oque: 'BUG em produção: os KPIs do Terceiro chamam situacaoDe sem "assumido" (solicitacoes.js:487), então Pendentes = Total e Aprovadas/Reprovadas/Parciais = 0. O registrarRdo tem a mesma omissão (solicitacoes.js:509). Proposta: corrigir e trocar a faixa por Pendentes, Em análise, Aprovadas e Reprovadas no período, Tempo médio e Mais antiga parada.',
    ganho: 'Número em que dá para confiar.', esforco: 'P', risco: 'Baixo: correção pontual com teste.', producao: 'Sim: correção em src/solicitacoes.js.' },
  { id: 'S9', origem: 'pedido', titulo: 'Grade maior, largura total, ordenação e densidade', rota: 'analise', etiquetas: ['3.2'],
    oque: 'Fim do limite de 1180px; corpo de 14px (era 0.92rem com apoio de 10,5 a 12,5px); linhas altas; cabeçalho fixo; ordenar clicando no título; modo confortável/compacto; colunas que somem quando o detalhe abre.',
    ganho: 'Em 1920px a tela atual desperdiça cerca de 740px e ainda rola na horizontal.', esforco: 'M', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S10', origem: 'pedido', titulo: 'Gaveta de filtros padrão V2 e filtros salvos', rota: 'analise', etiquetas: ['3.3'],
    oque: 'Filtros em gaveta: busca no topo; PRINCIPAIS (intervalo de datas com atalhos, motorista, placa, proprietário); depois Situação, Módulo, Cliente, Origem, Pré-análise. Chips com contagem. Os filtros ativos ficam visíveis acima da grade. "Salvar filtro" guarda combinações frequentes.',
    ganho: 'A tela do Terceiro não tem filtro nenhum hoje.', esforco: 'M', risco: 'Baixo.', producao: 'Não (filtros salvos ficam no navegador).' },
  { id: 'S11', origem: 'pedido', titulo: 'Lista e detalhe lado a lado', rota: 'analise', etiquetas: ['3.4'],
    oque: 'Substitui o modal de 620px (tudo numa coluna com rolagem longa) por um detalhe à direita da lista, com cabeçalho e ações fixos. Em telas menores o detalhe desce para baixo da lista.',
    ganho: 'Analisa a próxima sem fechar e reabrir janela; vê a lista e o caso ao mesmo tempo.', esforco: 'M', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S12', origem: 'pedido', titulo: 'Checklist visual de documentos com o anexo ao lado', rota: 'analise', etiquetas: ['3.6'],
    oque: 'Cada documento exigido com estado (recebido, faltando, vencido, divergente), validade e o anexo aberto ao lado, sem baixar.',
    ganho: 'Confere documento sem trocar de aba.', esforco: 'M', risco: 'Baixo: usa os links que o storage já gera.', producao: 'Não.' },
  { id: 'S13', origem: 'achado', titulo: 'Comparar formulário x documento anexado', rota: 'analise', etiquetas: ['3.7'],
    oque: 'Abaixo do anexo, o que o formulário diz e o que está no documento, lado a lado, com a diferença em destaque. Primeira fase manual (o analista marca "confere/não confere"); leitura automática fica para depois.',
    ganho: 'Erro de digitação de CPF vira reprovação na gerenciadora; pegar antes economiza um ciclo.', esforco: 'G', risco: 'Médio: leitura automática de documento é projeto à parte.', producao: 'Sim (fase 1): campo de conferência por documento.' },
  { id: 'S14', origem: 'achado', titulo: 'Detectar CPF/placa duplicados e solicitação já em aberto', rota: 'analise', etiquetas: ['3.8'],
    oque: 'Avisa quando o mesmo CPF ou placa já está em outra solicitação aberta, ou quando o mesmo CPF aparece com outro nome. Hoje o Portal faz upsert silencioso e o Forms não confere nada.',
    ganho: 'Evita pesquisa paga em dobro e cadastro conflitante.', esforco: 'M', risco: 'Baixo: só avisa, não bloqueia.', producao: 'Depende de S31 para o Forms.' },
  { id: 'S15', origem: 'achado', titulo: 'Motivo obrigatório em toda reprovação', rota: 'analise', etiquetas: ['3.9'],
    oque: 'Hoje só o RDO exige motivo; reprovar cliente usa prompt() do navegador e diz "opcional". Proposta: janela própria com motivo obrigatório (lista de motivos frequentes + texto).',
    ganho: 'Quem enviou sabe o que corrigir; relatório de motivos passa a existir.', esforco: 'P', risco: 'Baixo. Validar também no servidor.', producao: 'Sim: validação nas rotas de decisão.' },
  { id: 'S16', origem: 'achado', titulo: 'Pedir correção ao solicitante', rota: 'analise', etiquetas: ['3.10'],
    oque: 'Ação nova: marca os documentos/campos a corrigir com uma mensagem; a solicitação fica "aguardando correção" e o solicitante vê o pedido em Minhas solicitações (e recebe aviso). Não muda a regra de aprovação: é uma pausa antes dela.',
    ganho: 'Hoje o único caminho é reprovar ou resolver por fora (e-mail, telefone).', esforco: 'M', risco: 'Médio: estado novo no fluxo (fora das situações atuais), precisa de sua decisão.', producao: 'Sim: coluna/estado novo e aviso.' },
  { id: 'S17', origem: 'achado', titulo: 'Histórico de quem fez o quê e quando', rota: 'analise', etiquetas: ['3.11'],
    oque: 'Linha do tempo com cada evento (chegada, assumir, RDO, decisão por cliente, desfazer, correção). Hoje decisoes, revisado_* e rdo_* são sobrescritos e "Refazer pesquisa" apaga o anterior.',
    ganho: 'Auditoria: dá para responder "quem aprovou e quando" mesmo depois de refazer.', esforco: 'M', risco: 'Baixo: tabela só de inclusão.', producao: 'Sim: tabela de eventos (migração).' },
  { id: 'S18', origem: 'achado', titulo: 'Mostrar o motivo do bloqueio e a observação no detalhe', rota: 'analise', etiquetas: ['3.12'],
    oque: 'BUG: a solicitação bloqueada pela blacklist via Forms grava "BLOQUEADO — Blacklist Jomed…" em observacao, mas o painel do Terceiro não mostra esse campo, e o chip da lista diverge do chip do modal.',
    ganho: 'O analista sabe por que está bloqueada sem abrir o banco.', esforco: 'P', risco: 'Baixo.', producao: 'Sim: correção em views/responsavel.html.' },
  { id: 'S20', origem: 'pedido', titulo: 'Imprimir e exportar a análise', rota: 'analise', etiquetas: ['3.13'],
    oque: 'Versão de impressão do detalhe (dados, documentos, linha do tempo, decisão) e exportação da grade filtrada em CSV.',
    ganho: 'Anexar a análise num chamado ou num e-mail à gerenciadora.', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S22', origem: 'achado', titulo: 'Ações em lote', rota: 'analise', etiquetas: ['3.14'],
    oque: 'Selecionar várias linhas para assumir, exportar ou baixar documentos (o ZIP já existe). Aprovar em lote só aparece quando todas já passaram pelo RDO, respeitando a trava.',
    ganho: 'Menos cliques em dia de muita entrada.', esforco: 'M', risco: 'Médio para aprovar em lote; baixo para o resto.', producao: 'Não para assumir/exportar.' },
  { id: 'S23', origem: 'achado', titulo: 'Desfazer no "RDO aprovado"', rota: 'analise', etiquetas: ['3.15'],
    oque: 'Hoje o "Sim" do RDO grava no primeiro clique, sem confirmação. Proposta: grava e mostra "Desfazer" por alguns segundos (o reprovar já tem confirmação, com motivo e anexo).',
    ganho: 'Engano no clique tem conserto imediato, sem "Refazer pesquisa".', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S32', origem: 'achado', titulo: 'Preencher a validade dos documentos no envio', rota: 'analise', etiquetas: ['3.16'],
    oque: 'A coluna documentos.validade existe, mas nenhuma tela a envia. Pedir a validade (só nos tipos com tem_validade) no upload e na conferência.',
    ganho: 'Sem ela não há aviso de CRLV, ANTT ou certificado vencendo.', esforco: 'P', risco: 'Baixo: coluna já existe.', producao: 'Front e rota de upload; sem migração.' },
  { id: 'S35', origem: 'achado', titulo: 'Filtro de situação pela situação real', rota: 'analise', etiquetas: ['3.17'],
    oque: 'BUG: no painel genérico o filtro de status usa a coluna legada (pendente/aprovado/reprovado) e não separa "Aguardando RDO" de "Em andamento".',
    ganho: 'Filtrar "quem espera RDO" passa a funcionar.', esforco: 'P', risco: 'Baixo.', producao: 'Sim: modulo-painel.html.' },
  { id: 'S34', origem: 'achado', titulo: 'Fechar a rota de decisão sem trava do RDO', rota: 'analise', etiquetas: [],
    oque: 'BUG de segurança: /api/solicitacoes/:id/decisao e a equivalente do módulo decidem sem checar o RDO. A tela não as usa, mas estão expostas.',
    ganho: 'A regra "RDO antes da decisão" passa a valer em todas as portas.', esforco: 'P', risco: 'Baixo: conferir antes se o Power Automate não chama essa rota.', producao: 'Sim: server.js.' },

  // ---- Treinamentos ------------------------------------------------------
  { id: 'S24', origem: 'pedido', titulo: 'Página Treinamentos e certificados', rota: 'treinamentos', etiquetas: ['4.1'],
    oque: 'Catálogo (nome, validade padrão, obrigatório para quem), registro por pessoa, KPIs (vigentes, vencendo em 30/15/7, vencidos, sem certificado), grade com filtros, visão por pessoa e por treinamento, exportação.',
    ganho: 'Hoje o certificado só é visto dentro de cada solicitação, nunca "quem está vencendo".', esforco: 'G', risco: 'Médio: escopo de pessoas (D1) a decidir.', producao: 'Sim: tabela de catálogo + pessoas internas (migração).' },
  { id: 'S25', origem: 'pedido', titulo: 'Certificado = documento (sem segundo cadastro)', rota: 'treinamentos', etiquetas: ['4.2'],
    oque: 'Os CERT_* e o MOPP já são tipos de documento com tem_validade. O registro de certificado É a linha em documentos (tipo, validade, condutor_id); o catálogo só acrescenta validade padrão e "obrigatório para quem". Interno (não motorista) precisa de uma tabela de pessoas.',
    ganho: 'Um lugar só: o que chega na solicitação já aparece no controle.', esforco: 'M', risco: 'Médio: documentos sem validade (hoje quase todos) aparecem como "sem validade" até S32.', producao: 'Sim: depende de S32.' },
  { id: 'S26', origem: 'pedido', titulo: 'Lançamento manual e importação por CSV', rota: 'treinamentos', etiquetas: ['4.3'],
    oque: 'Lançar um certificado (pessoa, treinamento, data, validade calculada, anexo) e importar uma planilha com prévia linha a linha antes de gravar.',
    ganho: 'Carga inicial dos certificados que hoje estão em planilha.', esforco: 'M', risco: 'Baixo: prévia antes de gravar.', producao: 'Sim: rota de importação.' },
  { id: 'S27', origem: 'achado', titulo: 'Avisos automáticos de vencimento', rota: 'treinamentos', etiquetas: ['4.4', '5.4'],
    oque: 'Resumo diário (e-mail ou Teams via Power Automate, que já está na casa) do que vence em 30, 15 e 7 dias: pesquisa, certificado e documento.',
    ganho: 'Ninguém precisa lembrar de abrir a tela.', esforco: 'M', risco: 'Baixo.', producao: 'Sim: rota de leitura para o Power Automate.' },

  // ---- Pesquisa ----------------------------------------------------------
  { id: 'S28', origem: 'pedido', titulo: 'Página Controle de pesquisa (validade)', rota: 'pesquisa', etiquetas: ['5.1'],
    oque: 'Por motorista, veículo e carreta: última pesquisa, data, validade, situação (vigente, vence em X dias, vencida, sem pesquisa, em renovação), cliente, KPIs, grade e filtros.',
    ganho: 'Hoje não existe validade de pesquisa no sistema; vencimento é descoberto pela gerenciadora.', esforco: 'G', risco: 'Médio: regra de validade (D2) a decidir.', producao: 'Sim: tabela de pesquisas (migração).' },
  { id: 'S29', origem: 'pedido', titulo: 'Pesquisa preparada para robôs e APIs', rota: 'pesquisa', etiquetas: ['5.2'],
    oque: 'Cada valor guarda origem (manual, formulário, robô, API), quem atualizou, quando, o valor lido e o histórico. Robô que lê valor diferente do gravado NÃO sobrescreve: fica "aguardando confirmação".',
    ganho: 'Quando os robôs chegarem, o modelo já está pronto e ninguém perde dado manual.', esforco: 'M', risco: 'Baixo agora (só modelo); robô e integração ficam fora.', producao: 'Sim: colunas de origem + tabela de histórico.' },
  { id: 'S30', origem: 'pedido', titulo: 'Abrir renovação a partir do vencimento', rota: 'pesquisa', etiquetas: ['5.3'],
    oque: 'Botão na linha vencida/vencendo que abre a solicitação de renovação pelo fluxo que já existe (tipo_pesquisa = renovacao, alvo motorista/veículo/carreta).',
    ganho: 'Da lista de vencimentos à solicitação em um clique.', esforco: 'P', risco: 'Baixo: usa o fluxo de renovação existente.', producao: 'Não.' },

  // ---- Solicitante e base ------------------------------------------------
  { id: 'S38', origem: 'achado', titulo: 'Minhas solicitações com "o que falta"', rota: 'minhas', etiquetas: ['6.1'],
    oque: 'Para quem enviou: em que etapa está, o que falta (a função "falta" do fluxo.js já existe) e os pedidos de correção (S16) com botão para responder.',
    ganho: 'Menos "e aí, saiu?" por telefone.', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S36', origem: 'achado', titulo: 'Fontes e ícones servidos pelo próprio sistema', rota: 'sugestoes', etiquetas: [],
    oque: 'Todas as views carregam Inter e Material Symbols de fonts.googleapis.com. Hospedar em public/fonts, como o dashboard já faz.',
    ganho: 'Tela não quebra se o CDN cair ou for bloqueado na rede da empresa.', esforco: 'P', risco: 'Baixo.', producao: 'Não.' },
  { id: 'S37', origem: 'achado', titulo: 'README e CLAUDE.md atualizados', rota: 'sugestoes', etiquetas: [],
    oque: 'O README fala de 2 perfis, solicitante.html e Forms embutido; docs/CLAUDE.md está vazio. Escrever CLAUDE.md na raiz com regras da frente, padrão visual, aviso do banco de produção e "procure o que já existe".',
    ganho: 'Quem chega (pessoa ou agente) não repete erro nem altera o banco sem querer.', esforco: 'P', risco: 'Nenhum.', producao: 'Não.' },
];

// Etiqueta → sugestão. O texto aparece ao passar o mouse.
window.ETIQUETAS = (function () {
  const m = {};
  window.SUGESTOES.forEach((s) => s.etiquetas.forEach((e) => { m[e] = { s: s.id, txt: s.titulo }; }));
  return m;
})();
