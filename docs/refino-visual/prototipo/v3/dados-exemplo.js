/* ============================================================================
   Dados FICTÍCIOS de exemplo — rodada V3 do refino visual.
   Nomes inventados, marcados como exemplo. CPF sempre mascarado.
   Nada aqui conversa com servidor ou banco.

   Diferença para a V2: cada registro ganhou dois números que só existem para
   ORDENAR — `esperaMin` (minutos de espera) e `ts` (momento de chegada).
   Hoje o sistema já tem os dois: criado_em e a conta do prazo. Nenhum campo
   novo precisa ser gravado.
   ========================================================================== */

window.EX3 = (function () {
  // pré-análise: [blacklist, documentos, cpf/placa, pesquisa]
  // 'ok' | 'atencao' | 'impede' | 'sem'
  const s = (o) => o;

  const SOLICITACOES = [
    s({
      id: 'T-1050', modulo: 'terceiro', origem: 'forms', lida: false,
      solicitante: { nome: 'Camila Duarte (exemplo)', email: 'camila.duarte@exemplo.com.br' },
      condutor: 'Marcelo Quintino Aragão (exemplo)', cpf: '•••.311.090-••',
      placas: ['EXB7F12'], proprietario: 'Logística Serra Azul Exemplo',
      tipo: 'Completo', clientes: ['AMAZON'], docs: [4, 4],
      estado: 'restricao', pre: ['impede', 'ok', 'ok', 'sem'],
      espera: { rotulo: '34 min', previsto: '1 h 10 min', fora: false }, esperaMin: 34,
      prioridade: 'alta', assumido: null, data: '08/12 09:56', ts: 202612080956,
    }),
    s({
      id: 'T-1049', modulo: 'terceiro', origem: 'portal', lida: false,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: 'Juliana Prado Martins (exemplo)', cpf: '•••.503.718-••',
      placas: ['EXP4R56'], proprietario: 'Juliana Prado Martins',
      tipo: 'Completo', clientes: ['SHOPEE'], docs: [4, 4],
      estado: 'pendente', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '12 min', previsto: '1 h 10 min', fora: false }, esperaMin: 12,
      prioridade: 'normal', assumido: null, data: '08/12 10:18', ts: 202612081018,
    }),
    s({
      id: 'T-1048', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Ricardo Neves Bastos (exemplo)', cpf: '•••.771.302-••',
      placas: ['EXD3K88', 'EXE9L01'], proprietario: 'RNB Cargas Exemplo ME',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], docs: [4, 6],
      estado: 'aguardando-doc', pre: ['ok', 'atencao', 'ok', 'ok'],
      espera: { rotulo: '3 h 40 min', previsto: '1 h 20 min', fora: true }, esperaMin: 220,
      prioridade: 'media', assumido: 'Marina Analista (exemplo)', data: '08/12 05:30', ts: 202612080530,
    }),
    s({
      id: 'T-1047', modulo: 'terceiro', origem: 'portal', lida: true,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: '', cpf: '', placas: ['EXF2M34'], proprietario: 'Frota Rio Claro Exemplo',
      tipo: 'Veículo', clientes: ['SHOPEE'], docs: [2, 2],
      estado: 'analise', pre: ['ok', 'ok', 'ok', 'atencao'],
      espera: { rotulo: '6 h', previsto: '1 h 10 min', fora: true }, esperaMin: 360,
      prioridade: 'normal', assumido: null, data: '08/12 04:30', ts: 202612080430,
    }),
    s({
      id: 'T-1046', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Camila Duarte (exemplo)', email: 'camila.duarte@exemplo.com.br' },
      condutor: 'Anderson Vilela Rocha (exemplo)', cpf: '•••.660.142-••',
      placas: ['EXQ9T31', 'EXR2V74'], proprietario: 'Vilela Transportes Exemplo',
      tipo: 'Renovação · completo', clientes: ['MERCADO LIVRE', 'AMAZON'], docs: [5, 6],
      estado: 'analise', pre: ['ok', 'ok', 'atencao', 'ok'],
      espera: { rotulo: '2 h 15 min', previsto: '1 h 20 min', fora: true }, esperaMin: 135,
      prioridade: 'media', assumido: 'Rafael Analista (exemplo)', data: '08/12 08:02', ts: 202612080802,
    }),
    s({
      id: 'T-1045', modulo: 'terceiro', origem: 'portal', lida: false,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: '', cpf: '', placas: ['EXH8P90'], proprietario: 'Transportes Ipê Exemplo Ltda',
      tipo: 'Renovação · veículo', clientes: ['AMAZON'], docs: [1, 2],
      estado: 'doc-vencido', pre: ['ok', 'atencao', 'sem', 'impede'],
      espera: { rotulo: '1 d 2 h', previsto: '1 h 10 min', fora: true }, esperaMin: 1560,
      prioridade: 'media', assumido: null, data: '07/12 08:30', ts: 202612070830,
    }),
    s({
      id: 'A-0313', modulo: 'agregado', origem: 'forms', lida: false,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: 'Fabiana Teles Moreira (exemplo)', cpf: '•••.098.723-••',
      placas: ['EXS7W19'], proprietario: 'Fabiana Teles Moreira',
      tipo: 'Completo', clientes: ['SHOPEE', 'MERCADO LIVRE'], docs: [4, 4],
      estado: 'restricao', pre: ['ok', 'ok', 'ok', 'impede'],
      espera: { rotulo: '1 h 5 min', previsto: '1 h 10 min', fora: false }, esperaMin: 65,
      prioridade: 'alta', assumido: null, data: '08/12 09:25', ts: 202612080925,
    }),
    s({
      id: 'A-0312', modulo: 'agregado', origem: 'portal', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Lucas Ferraz Duarte (exemplo)', cpf: '•••.645.019-••',
      placas: ['EXJ1Q23'], proprietario: 'Lucas Ferraz Duarte',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'AMAZON'], docs: [3, 4],
      estado: 'aguardando-doc', pre: ['ok', 'atencao', 'ok', 'ok'],
      espera: { rotulo: '48 min', previsto: '1 h 10 min', fora: false }, esperaMin: 48,
      prioridade: 'normal', assumido: null, data: '08/12 09:10', ts: 202612080910,
    }),
    s({
      id: 'A-0310', modulo: 'agregado', origem: 'portal', lida: true,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: 'Sérgio Paiva Nogueira (exemplo)', cpf: '•••.127.455-••',
      placas: [], proprietario: 'Sérgio Paiva Nogueira',
      tipo: 'Renovação · motorista', clientes: ['MERCADO LIVRE'], docs: [2, 2],
      estado: 'analise', pre: ['ok', 'ok', 'ok', 'atencao'],
      espera: { rotulo: '9 h', previsto: '1 h', fora: true }, esperaMin: 540,
      prioridade: 'normal', assumido: 'Marina Analista (exemplo)', data: '07/12 23:40', ts: 202612072340,
    }),
    s({
      id: 'C-0209', modulo: 'candidato', origem: 'portal', lida: false,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Bruno Antunes Caldeira (exemplo)', cpf: '•••.734.861-••',
      placas: [], proprietario: '',
      tipo: 'Motorista', clientes: ['AMAZON'], docs: [2, 4],
      estado: 'aguardando-doc', pre: ['ok', 'atencao', 'ok', 'sem'],
      espera: { rotulo: '27 min', previsto: '1 h', fora: false }, esperaMin: 27,
      prioridade: 'normal', assumido: null, data: '08/12 10:03', ts: 202612081003,
    }),
    s({
      id: 'C-0207', modulo: 'candidato', origem: 'portal', lida: false,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: 'Otávio Lins Pacheco (exemplo)', cpf: '•••.418.237-••',
      placas: [], proprietario: '',
      tipo: 'Motorista', clientes: ['SHOPEE', 'AMAZON'], docs: [3, 4],
      estado: 'aguardando-doc', pre: ['sem', 'atencao', 'ok', 'sem'],
      espera: { rotulo: '1 d 3 h', previsto: '1 h', fora: true }, esperaMin: 1620,
      prioridade: 'alta', assumido: 'Marina Analista (exemplo)', data: '07/12 06:20', ts: 202612070620,
    }),
    s({
      id: 'C-0208', modulo: 'candidato', origem: 'portal', lida: true,
      solicitante: { nome: 'Camila Duarte (exemplo)', email: 'camila.duarte@exemplo.com.br' },
      condutor: 'Helena Barros Siqueira (exemplo)', cpf: '•••.226.540-••',
      placas: [], proprietario: '',
      tipo: 'Motorista', clientes: ['MERCADO LIVRE'], docs: [4, 4],
      estado: 'aprovado', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '4 h', previsto: '1 h', fora: true }, esperaMin: 240,
      prioridade: 'normal', assumido: 'Marina Analista (exemplo)', data: '06/12 14:05', ts: 202612061405,
    }),
    s({
      id: 'T-1044', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: 'Wagner Lopes Teixeira (exemplo)', cpf: '•••.884.210-••',
      placas: ['EXF2M34', 'EXL6S78'], proprietario: 'Frota Rio Claro Exemplo',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], docs: [6, 6],
      estado: 'parcial', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '3 d 4 h', previsto: '1 h 20 min', fora: true }, esperaMin: 4560,
      prioridade: 'normal', assumido: 'Rafael Analista (exemplo)', data: '05/12 10:12', ts: 202612051012,
    }),
    s({
      id: 'T-1041', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Eduardo Pires Fontana (exemplo)', cpf: '•••.219.384-••',
      placas: ['EXN6U12'], proprietario: 'Eduardo Pires Fontana',
      tipo: 'Completo', clientes: ['MERCADO LIVRE'], docs: [4, 4],
      estado: 'aprovado', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '—', previsto: '1 h 10 min', fora: false }, esperaMin: 0,
      prioridade: 'normal', assumido: 'Rafael Analista (exemplo)', data: '04/12 16:30', ts: 202612041630,
    }),
    s({
      id: 'A-0306', modulo: 'agregado', origem: 'forms', lida: true,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: 'Patrícia Souza Andrade (exemplo)', cpf: '•••.371.902-••',
      placas: ['EXT5X62'], proprietario: 'Patrícia Souza Andrade',
      tipo: 'Completo', clientes: ['SHOPEE'], docs: [4, 4],
      estado: 'reprovado', pre: ['impede', 'ok', 'ok', 'impede'],
      espera: { rotulo: '—', previsto: '1 h 10 min', fora: false }, esperaMin: 0,
      prioridade: 'normal', assumido: 'Marina Analista (exemplo)', data: '04/12 09:48', ts: 202612040948,
    }),
  ];

  // Cliente -> gerenciadora. Configurável no sistema (aba de Configurar formulário).
  const GR = {
    'MERCADO LIVRE': { sigla: 'BRK', nome: 'Brasil Risk' },
    AMAZON: { sigla: 'BRK', nome: 'Brasil Risk' },
    SHOPEE: { sigla: 'OpenTech', nome: 'OpenTech' },
  };

  const MODULOS = {
    terceiro: { rotulo: 'Terceiro', icone: 'local_shipping' },
    agregado: { rotulo: 'Agregado', icone: 'rv_hookup' },
    candidato: { rotulo: 'Candidato', icone: 'badge' },
  };

  return { SOLICITACOES, GR, MODULOS };
})();
