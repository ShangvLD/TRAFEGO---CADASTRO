/* ============================================================================
   Dados FICTÍCIOS de exemplo — rodada V2 do refino visual.
   Nomes inventados, marcados como exemplo. CPF sempre mascarado.
   Nada aqui conversa com servidor ou banco.
   ========================================================================== */

window.EX2 = (function () {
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
      espera: { rotulo: '34 min', previsto: '1 h 10 min', fora: false },
      prioridade: 'alta', assumido: null, data: '08/12 09:56',
    }),
    s({
      id: 'T-1048', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Ricardo Neves Bastos (exemplo)', cpf: '•••.771.302-••',
      placas: ['EXD3K88', 'EXE9L01'], proprietario: 'RNB Cargas Exemplo ME',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], docs: [4, 6],
      estado: 'aguardando-doc', pre: ['ok', 'atencao', 'ok', 'ok'],
      espera: { rotulo: '3 h 40 min', previsto: '1 h 20 min', fora: true },
      prioridade: 'media', assumido: 'Marina Analista (exemplo)', data: '08/12 05:30',
    }),
    s({
      id: 'T-1047', modulo: 'terceiro', origem: 'portal', lida: true,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: '', cpf: '', placas: ['EXF2M34'], proprietario: 'Frota Rio Claro Exemplo',
      tipo: 'Veículo', clientes: ['SHOPEE'], docs: [2, 2],
      estado: 'analise', pre: ['ok', 'ok', 'ok', 'atencao'],
      espera: { rotulo: '6 h', previsto: '1 h 10 min', fora: true },
      prioridade: 'normal', assumido: null, data: '08/12 04:30',
    }),
    s({
      id: 'T-1045', modulo: 'terceiro', origem: 'portal', lida: false,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: '', cpf: '', placas: ['EXH8P90'], proprietario: 'Transportes Ipê Exemplo Ltda',
      tipo: 'Renovação · veículo', clientes: ['AMAZON'], docs: [1, 2],
      estado: 'doc-vencido', pre: ['ok', 'atencao', 'sem', 'impede'],
      espera: { rotulo: '1 d 2 h', previsto: '1 h 10 min', fora: true },
      prioridade: 'media', assumido: null, data: '07/12 08:30',
    }),
    s({
      id: 'A-0312', modulo: 'agregado', origem: 'portal', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Lucas Ferraz Duarte (exemplo)', cpf: '•••.645.019-••',
      placas: ['EXJ1Q23'], proprietario: 'Lucas Ferraz Duarte',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'AMAZON'], docs: [3, 4],
      estado: 'aguardando-doc', pre: ['ok', 'atencao', 'ok', 'ok'],
      espera: { rotulo: '48 min', previsto: '1 h 10 min', fora: false },
      prioridade: 'normal', assumido: null, data: '08/12 09:10',
    }),
    s({
      id: 'A-0310', modulo: 'agregado', origem: 'portal', lida: true,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: 'Sérgio Paiva Nogueira (exemplo)', cpf: '•••.127.455-••',
      placas: [], proprietario: 'Sérgio Paiva Nogueira',
      tipo: 'Renovação · motorista', clientes: ['MERCADO LIVRE'], docs: [2, 2],
      estado: 'analise', pre: ['ok', 'ok', 'ok', 'atencao'],
      espera: { rotulo: '9 h', previsto: '1 h', fora: true },
      prioridade: 'normal', assumido: 'Marina Analista (exemplo)', data: '07/12 23:40',
    }),
    s({
      id: 'C-0207', modulo: 'candidato', origem: 'portal', lida: false,
      solicitante: { nome: 'Diego Tráfego (exemplo)', email: 'diego.trafego@exemplo.com.br' },
      condutor: 'Otávio Lins Pacheco (exemplo)', cpf: '•••.418.237-••',
      placas: [], proprietario: '',
      tipo: 'Motorista', clientes: ['SHOPEE', 'AMAZON'], docs: [3, 4],
      estado: 'aguardando-doc', pre: ['sem', 'atencao', 'ok', 'sem'],
      espera: { rotulo: '1 d 3 h', previsto: '1 h', fora: true },
      prioridade: 'alta', assumido: 'Marina Analista (exemplo)', data: '07/12 06:20',
    }),
    s({
      id: 'C-0208', modulo: 'candidato', origem: 'portal', lida: true,
      solicitante: { nome: 'Camila Duarte (exemplo)', email: 'camila.duarte@exemplo.com.br' },
      condutor: 'Helena Barros Siqueira (exemplo)', cpf: '•••.226.540-••',
      placas: [], proprietario: '',
      tipo: 'Motorista', clientes: ['MERCADO LIVRE'], docs: [4, 4],
      estado: 'aprovado', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '4 h', previsto: '1 h', fora: true },
      prioridade: 'normal', assumido: 'Marina Analista (exemplo)', data: '06/12 14:05',
    }),
    s({
      id: 'T-1044', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Carla Operações (exemplo)', email: 'carla.operacoes@exemplo.com.br' },
      condutor: 'Wagner Lopes Teixeira (exemplo)', cpf: '•••.884.210-••',
      placas: ['EXF2M34', 'EXL6S78'], proprietario: 'Frota Rio Claro Exemplo',
      tipo: 'Completo', clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'], docs: [6, 6],
      estado: 'parcial', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '3 d 4 h', previsto: '1 h 20 min', fora: true },
      prioridade: 'normal', assumido: 'Rafael Analista (exemplo)', data: '05/12 10:12',
    }),
    s({
      id: 'T-1041', modulo: 'terceiro', origem: 'forms', lida: true,
      solicitante: { nome: 'Pedro Planejamento (exemplo)', email: 'pedro.planejamento@exemplo.com.br' },
      condutor: 'Eduardo Pires Fontana (exemplo)', cpf: '•••.219.384-••',
      placas: ['EXN6U12'], proprietario: 'Eduardo Pires Fontana',
      tipo: 'Completo', clientes: ['MERCADO LIVRE'], docs: [4, 4],
      estado: 'aprovado', pre: ['ok', 'ok', 'ok', 'ok'],
      espera: { rotulo: '—', previsto: '1 h 10 min', fora: false },
      prioridade: 'normal', assumido: 'Rafael Analista (exemplo)', data: '04/12 16:30',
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
