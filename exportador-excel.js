const ExcelJS = require('exceljs');

function formatarData(valor) {
  return valor ? String(valor).split('-').reverse().join('/') : '';
}

function formatarHora(valor) {
  return valor ? String(valor).slice(0, 5) : '';
}

function juntar(...partes) {
  return partes.filter(Boolean).join(' ');
}

const LINHA = { style: 'thin' };
const BORDAS = { top: LINHA, left: LINHA, bottom: LINHA, right: LINHA };
const CINZA = 'FFE5E7EB';

// Escreve um valor numa linha, mesclando da coluna inicial até a final
function bloco(ws, linha, colInicial, colFinal, valor, opcoes = {}) {
  const { negrito = false, fundo = null, alinhar = 'left', comBorda = true, tamanho = 10, cor = null } = opcoes;

  if (colFinal > colInicial) ws.mergeCells(linha, colInicial, linha, colFinal);
  for (let c = colInicial; c <= colFinal; c++) {
    const celula = ws.getCell(linha, c);
    if (comBorda) celula.border = BORDAS;
    if (fundo) celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fundo } };
  }
  const principal = ws.getCell(linha, colInicial);
  principal.value = valor ?? '';
  principal.font = { bold: negrito, size: tamanho, ...(cor ? { color: { argb: cor } } : {}) };
  principal.alignment = { vertical: 'middle', horizontal: alinhar, wrapText: true };
}

class ExportadorExcel {
  // Recebe os dados da retirada no mesmo formato enviado ao navegador
  async documentoRetirada(r) {
    const c = r.cabecalho;
    const datasDevolucao = r.itens.flatMap(i => i.devolucoes.map(d => d.data)).sort();
    const dataDevolucao = c.dataDevolucao || datasDevolucao[datasDevolucao.length - 1] || null;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Controle de Retirada de Materiais';
    const ws = wb.addWorksheet(`Retirada ${r.numeroDocumento}`, {
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    // Colunas da tabela de itens (a ficha do cabeçalho usa as mesmas colunas)
    const larguras = [12, 14, 40, 6, 11, 11, 10, 11, 16, 18, 14, 16, 18];
    ws.columns = larguras.map(width => ({ width }));

    let linha = 1;
    bloco(ws, linha++, 1, 13, 'DOCUMENTO DE RETIRADA E DEVOLUÇÃO DE MATERIAIS',
      { negrito: true, tamanho: 14, alinhar: 'center', comBorda: false });
    bloco(ws, linha++, 1, 13, `Nº ${r.numeroDocumento}`,
      { negrito: true, tamanho: 12, alinhar: 'center', comBorda: false });

    if (r.status === 'cancelada') {
      bloco(ws, linha++, 1, 13, `RETIRADA CANCELADA: ${r.motivoCancelamento ?? ''}`,
        { negrito: true, alinhar: 'center', cor: 'FFB42318' });
    }
    linha++; // linha em branco

    // Ficha do cabeçalho: dois pares "rótulo / valor" por linha
    const ficha = [
      ['Contratada', 'OMP SUL', 'Processamento da reserva',
        juntar(formatarData(c.dataProcessamentoReserva), formatarHora(c.horaProcessamentoReserva))],
      ['Município', c.municipio, 'Localidade / povoado', c.localidade],
      ['Área / setor', c.areaSetor, 'Saque planejado',
        juntar(formatarData(c.dataSaquePlanejada), formatarHora(c.horaSaquePlanejada))],
      ['Depósito / equipe de campo', r.equipe, 'Placa do veículo', c.placaVeiculo],
      ['Requisição', c.requisicao, 'Data da requisição', formatarData(c.dataRequisicao)],
      ['Solicitado por', c.solicitadoPor, 'Autorizado por', c.autorizadoPor],
      ['Ocorrência (NR)', r.ocorrencia, 'Número do componente', c.numeroComponente],
      ['PEP da obra', r.pep, 'Data da devolução', formatarData(dataDevolucao)],
    ];
    for (const [rotulo1, valor1, rotulo2, valor2] of ficha) {
      bloco(ws, linha, 1, 2, rotulo1, { negrito: true, fundo: CINZA });
      bloco(ws, linha, 3, 4, valor1);
      bloco(ws, linha, 5, 8, rotulo2, { negrito: true, fundo: CINZA });
      bloco(ws, linha, 9, 13, valor2);
      linha++;
    }
    linha++; // linha em branco

    // Tabela de itens
    const titulos = [
      'Reserva', 'Código', 'Texto breve do material', 'UN', 'Solicitada', 'Expedida', 'Baixada',
      'Devolvida', 'Nº de série', 'Grupo Equatorial', 'Nº da placa', 'Doc. SAP saque', 'Doc. SAP devolução',
    ];
    titulos.forEach((titulo, i) => {
      bloco(ws, linha, i + 1, i + 1, titulo, { negrito: true, fundo: CINZA, alinhar: 'center' });
    });
    linha++;

    for (const i of r.itens) {
      const series = i.identificacoes.filter(d => d.tipo === 'serie');
      const placas = i.identificacoes.filter(d => d.tipo === 'placa');
      const valores = [
        r.numeroReserva, i.codigo, i.nome, i.unidade,
        i.qtdSolicitada, i.qtdExpedida, i.qtdBaixada, i.totalDevolvido,
        series.map(d => d.numero).join('\n'),
        series.map(d => d.grupo).join('\n'),
        placas.map(d => d.numero).join('\n'),
        i.docSapSaque, i.docSapDevolucao,
      ];
      valores.forEach((valor, col) => {
        bloco(ws, linha, col + 1, col + 1, valor, { alinhar: col >= 4 && col <= 7 ? 'center' : 'left' });
      });
      ws.getRow(linha).height = 16 * Math.max(1, series.length, placas.length);
      linha++;
    }
    linha++; // linha em branco

    // Observação, termo de responsabilidade e recebedor
    bloco(ws, linha++, 1, 13, `Observação: ${c.observacao ?? ''}`, { comBorda: false });
    linha++;

    bloco(ws, linha, 1, 13, 'TERMO DE RESPONSABILIDADE', { negrito: true, fundo: CINZA });
    linha++;
    bloco(ws, linha, 1, 13,
      'A sobra entre a quantidade expedida e a quantidade aplicada deve ser devolvida ao almoxarifado. ' +
      'Caso contrário, será descontado o valor dos materiais, acrescido de multa de 20%.');
    ws.getRow(linha).height = 32;
    linha++;
    bloco(ws, linha++, 1, 13,
      `Recebedor: ${c.nomeRecebedor ?? ''}     Data: ${formatarData(r.data)}     ` +
      'Declaro estar de acordo com o termo acima.');
    bloco(ws, linha++, 1, 13, `Doc. SAP de transferência: ${c.docSapTransferencia ?? ''}`);
    linha++;

    // Assinaturas: três blocos lado a lado
    const assinaturas = [
      [1, 4, 'Recebedor', c.nomeRecebedor, c.matriculaRecebedor],
      [5, 8, 'Entregador', c.nomeEntregador, c.matriculaEntregador],
      [9, 13, 'Separador', c.nomeSeparador, c.matriculaSeparador],
    ];
    ws.getRow(linha).height = 36;
    for (const [ini, fim, papel, nome, matricula] of assinaturas) {
      bloco(ws, linha, ini, fim, '', { comBorda: false });
      for (let col = ini; col <= fim; col++) ws.getCell(linha, col).border = { bottom: LINHA };
      bloco(ws, linha + 1, ini, fim, papel, { negrito: true, comBorda: false });
      bloco(ws, linha + 2, ini, fim, `Nome: ${nome ?? ''}`, { comBorda: false });
      bloco(ws, linha + 3, ini, fim, `MAT: ${matricula ?? ''}`, { comBorda: false });
    }

    return wb.xlsx.writeBuffer();
  }
  
  // RF10: a lista de retiradas (uma linha por retirada), no lugar da planilha de controle
  async listaRetiradas(linhas) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Controle de Retirada de Materiais';
    const ws = wb.addWorksheet('Retiradas');

    ws.columns = [
      { header: 'Nº do documento', width: 16 },
      { header: 'Data da retirada', width: 16 },
      { header: 'Equipe', width: 20 },
      { header: 'Ocorrência', width: 22 },
      { header: 'PEP', width: 26 },
      { header: 'Reserva', width: 14 },
      { header: 'Status', width: 13 },
      { header: 'Almoxarife', width: 20 },
      { header: 'Link do Drive', width: 45 },
    ];

    const cabecalho = ws.getRow(1);
    cabecalho.font = { bold: true };
    cabecalho.eachCell(celula => {
      celula.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CINZA } };
      celula.border = BORDAS;
    });

    const nomesStatus = { aberta: 'Aberta', finalizada: 'Finalizada', cancelada: 'Cancelada' };
    for (const l of linhas) {
      // Data como data de verdade, para o Excel conseguir ordenar e filtrar
      const [ano, mes, dia] = String(l.data_retirada).split('-').map(Number);
      const linha = ws.addRow([
        l.numero_documento,
        new Date(Date.UTC(ano, mes - 1, dia)),
        l.equipe,
        l.ocorrencia,
        l.pep,
        l.numero_reserva,
        nomesStatus[l.status] ?? l.status,
        l.almoxarife,
        l.link_drive ? { text: l.link_drive, hyperlink: l.link_drive } : '',
      ]);
      linha.getCell(2).numFmt = 'dd/mm/yyyy';
      if (l.link_drive) {
        linha.getCell(9).font = { color: { argb: 'FF1F5F99' }, underline: true };
      }
    }

    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: 'A1', to: 'I1' };

    return wb.xlsx.writeBuffer();
  }
}

module.exports = ExportadorExcel;