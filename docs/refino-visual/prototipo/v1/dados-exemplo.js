/* ============================================================================
   Dados FICTÍCIOS de exemplo — protótipo de refino visual, rodada V1.

   Nenhum dado real do Portal entra aqui. Os nomes são inventados e marcados
   como exemplo; o CPF aparece sempre mascarado, como manda a regra do projeto.
   Nada aqui conversa com o servidor nem com o banco: é uma tela estática.
   ========================================================================== */

window.EXEMPLO = {
  id: 'T-1048',
  modulo: 'Terceiro',
  tipoPesquisa: 'Completo',
  origem: 'Microsoft Forms',
  criadoEm: '05/12/2026 às 09:14',
  solicitante: { nome: 'Camila Duarte (exemplo)', email: 'camila.duarte@exemplo.com.br' },
  clientes: ['MERCADO LIVRE', 'SHOPEE', 'AMAZON'],
  situacao: { rotulo: 'Em análise', tom: 'warn', falta: ['CNH do condutor', 'CRLV da carreta'] },
  prioridade: 'URGENTE',
  espera: { rotulo: '3 h 40 min', previsto: '1 h 20 min', fora: true },

  // Os 18 campos do texto legado "Rótulo: valor | ...", na ordem em que o
  // formulário os entrega hoje (src/cadastros.js, montarDetalhesLegado).
  campos: [
    ['Condutor', 'Ricardo Neves Bastos (exemplo)'],
    ['CPF', '•••.771.302-••'],
    ['EMAIL', 'ricardo.bastos@exemplo.com.br'],
    ['Contato MOT', '(47) 98869-0000'],
    ['CNH', '04512300099'],
    ['Categoria CNH', 'E'],
    ['Validade CNH', '12/03/2027'],
    ['Proprietário', 'Transportes Exemplo Ltda'],
    ['Doc Proprietário', '12.345.678/0001-90'],
    ['Contato Prop', '(11) 96304-0000'],
    ['PIS Proprietário', ''],
    ['TAG', 'SEM PARAR'],
    ['Placa Cavalo', 'EXD3K88'],
    ['Placa Carreta', 'EXE9L01'],
    ['Rastreador', 'SASCAR'],
    ['Rastreador ID', 'SC-884521'],
    ['Prioridade', 'URGENTE'],
    ['OBS', 'Carrega na segunda cedo. Proprietário já cadastrado em outra placa.'],
  ],

  documentos: [
    { nome: 'CNH do condutor', escopo: 'Condutor', estado: 'faltando', obrigatorio: true },
    { nome: 'Comprovante de residência', escopo: 'Condutor', estado: 'recebido', arquivo: 'residencia.pdf', tamanho: '240 KB' },
    { nome: 'CRLV do cavalo', escopo: 'Veículo', estado: 'recebido', arquivo: 'crlv-cavalo.pdf', tamanho: '512 KB' },
    { nome: 'CRLV da carreta', escopo: 'Carreta', estado: 'faltando', obrigatorio: true },
    { nome: 'Contrato social', escopo: 'Proprietário', estado: 'vencido', arquivo: 'contrato.pdf', tamanho: '1,2 MB', detalhe: 'Vencido em 10/11/2026' },
    { nome: 'ANTT (RNTRC)', escopo: 'Proprietário', estado: 'recebido', arquivo: 'antt.pdf', tamanho: '180 KB' },
  ],

  rdo: { estado: 'aprovado', por: 'Rafael Analista (exemplo)', em: '05/12/2026 às 10:02' },

  decisoes: [
    { cliente: 'MERCADO LIVRE', estado: 'aprovado', por: 'Rafael Analista (exemplo)', em: '05/12/2026 às 10:40' },
    { cliente: 'SHOPEE', estado: 'pendente' },
    { cliente: 'AMAZON', estado: 'pendente' },
  ],

  gerenciadoras: [
    { sigla: 'BRK', nome: 'Brasil Risk', clientes: ['MERCADO LIVRE'], estado: 'vigente', validade: '14/11/2027', detalhe: 'vence em 10 dias' },
    { sigla: 'OpenTech', nome: 'OpenTech', clientes: ['SHOPEE', 'AMAZON'], estado: 'sem_dado', validade: '', detalhe: 'API a ligar' },
  ],

  atendimento: { responsavel: 'Marina Analista (exemplo)', desde: '05/12/2026 às 09:50', colaboradores: ['Rafael Analista'] },

  historico: [
    ['05/12/2026 às 09:14', 'Chegou pelo Microsoft Forms'],
    ['05/12/2026 às 09:50', 'Marina Analista assumiu o atendimento'],
    ['05/12/2026 às 10:02', 'RDO aprovado por Rafael Analista'],
    ['05/12/2026 às 10:40', 'Mercado Livre aprovado por Rafael Analista'],
  ],
};
