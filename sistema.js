const pool = require('./db');
const bcrypt = require('bcryptjs');

// ============================================================
// Sistema de Controle de Retirada e Devolução de Materiais
// Todas as classes em um único arquivo
// ============================================================

// ---------------- Material ----------------
class Material {
  #codigo;
  #nome;
  #unidade;
  #tipoIdentificacao;

  constructor(codigo, nome, unidade = 'UN', tipoIdentificacao = 'nenhuma') {
    const codigoLimpo = String(codigo ?? '').trim();
    const nomeLimpo = String(nome ?? '').trim();
    const unidadeLimpa = String(unidade ?? '').trim().toUpperCase();

    if (codigoLimpo === '') throw new Error('O código do material é obrigatório.');
    if (codigoLimpo.length > 30) throw new Error('O código pode ter no máximo 30 caracteres.');
    if (nomeLimpo === '') throw new Error('O nome do material é obrigatório.');
    if (nomeLimpo.length > 200) throw new Error('O nome pode ter no máximo 200 caracteres.');
    if (unidadeLimpa === '') throw new Error('A unidade de medida é obrigatória.');
    if (unidadeLimpa.length > 10) throw new Error('A unidade pode ter no máximo 10 caracteres.');
    if (!['nenhuma', 'serie', 'placa'].includes(tipoIdentificacao)) {
      throw new Error('Tipo de identificação inválido.');
    }

    this.#codigo = codigoLimpo;
    this.#nome = nomeLimpo;
    this.#unidade = unidadeLimpa;
    this.#tipoIdentificacao = tipoIdentificacao;
  }

  get codigo() { return this.#codigo; }
  get nome() { return this.#nome; }
  get unidade() { return this.#unidade; }
  get tipoIdentificacao() { return this.#tipoIdentificacao; }
}

// ---------------- Identificação (herança) ----------------
class Identificacao {
  #numero;
  #numeroGrupoEquatorial;

  constructor(numero, numeroGrupoEquatorial = null) {
    this.#numero = String(numero ?? '').trim();
    this.#numeroGrupoEquatorial = String(numeroGrupoEquatorial ?? '').trim();
  }

  get numero() { return this.#numero; }
  get numeroGrupoEquatorial() { return this.#numeroGrupoEquatorial; }
  get tipo() { throw new Error('Subclasse deve definir o tipo.'); }

  validar() {
    if (this.#numero === '') {
      throw new Error(`O número de ${this.tipo} não pode ficar vazio.`);
    }
  }
}

// Transformador, regulador ou medidor: exige número de série E número do grupo Equatorial (RN05)
class IdentificacaoSerie extends Identificacao {
  get tipo() { return 'serie'; }

  validar() {
    super.validar();
    if (this.numeroGrupoEquatorial === '') {
      throw new Error('O número do grupo Equatorial é obrigatório junto com o número de série.');
    }
  }
}

// Placa de identificação: exige só o número da placa
class IdentificacaoPlaca extends Identificacao {
  get tipo() { return 'placa'; }
}

// ---------------- Devolucao ----------------
class Devolucao {
  #quantidade;
  #data;

  constructor(quantidade, data) {
    if (!Number.isInteger(quantidade) || quantidade <= 0) {
      throw new Error('A quantidade devolvida deve ser um número inteiro maior que zero.');
    }
    if (!data) {
      throw new Error('Toda devolução precisa de uma data.');
    }
    this.#quantidade = quantidade;
    this.#data = data;
  }

  get quantidade() { return this.#quantidade; }
  get data() { return this.#data; }
}

// ---------------- ItemRetirada ----------------
class ItemRetirada {
  #material;
  #qtdSolicitada;
  #qtdExpedida;
  #qtdBaixada = null;
  #docSapSaque = null;
  #docSapDevolucao = null;
  #identificacoes;
  #devolucoes = [];

  constructor(material, qtdSolicitada, qtdExpedida, identificacoes = []) {
    if (!Number.isInteger(qtdSolicitada) || qtdSolicitada < 0) {
      throw new Error('A quantidade solicitada deve ser um número inteiro, zero ou maior.');
    }
    if (!Number.isInteger(qtdExpedida) || qtdExpedida <= 0) {
      throw new Error('A quantidade expedida deve ser maior que zero.');
    }
    this.#material = material;
    this.#qtdSolicitada = qtdSolicitada;
    this.#qtdExpedida = qtdExpedida;
    this.#identificacoes = identificacoes;
    this.#validarIdentificacoes();
  }

  #validarIdentificacoes() {
    const tipo = this.#material.tipoIdentificacao;
    if (tipo === 'nenhuma') return;

    if (this.#identificacoes.length !== this.#qtdExpedida) {
      throw new Error(
        `${this.#material.nome} exige ${this.#qtdExpedida} identificação(ões) do tipo ${tipo}, ` +
        `mas foram informadas ${this.#identificacoes.length}.`
      );
    }
    for (const id of this.#identificacoes) {
      if (id.tipo !== tipo) {
        throw new Error(`${this.#material.nome} exige identificação do tipo ${tipo}.`);
      }
      id.validar();
    }
  }

  // RN03: a soma das devoluções, em todos os dias, não pode passar do expedido
  registrarDevolucao(qtd, data) {
    const devolucao = new Devolucao(qtd, data);
    if (this.totalDevolvido() + devolucao.quantidade > this.#qtdExpedida) {
      throw new Error(
        `A soma das devoluções (${this.totalDevolvido() + devolucao.quantidade}) ` +
        `não pode ser maior que a quantidade expedida (${this.#qtdExpedida}).`
      );
    }
    this.#devolucoes.push(devolucao);
  }

  totalDevolvido() {
    return this.#devolucoes.reduce((soma, d) => soma + d.quantidade, 0);
  }

  // RN04: utilizada = expedida - total devolvido
  qtdUtilizada() {
    return this.#qtdExpedida - this.totalDevolvido();
  }

  // RN14: a baixada e os documentos SAP são digitados, podendo ser preenchidos depois
  registrarBaixa(qtd) {
    if (!Number.isInteger(qtd) || qtd < 0) {
      throw new Error('A quantidade baixada deve ser um número inteiro, zero ou maior.');
    }
    this.#qtdBaixada = qtd;
  }

  informarDocSap({ saque, devolucao }) {
    if (saque !== undefined) this.#docSapSaque = saque;
    if (devolucao !== undefined) this.#docSapDevolucao = devolucao;
  }

  get material() { return this.#material; }
  get qtdSolicitada() { return this.#qtdSolicitada; }
  get qtdExpedida() { return this.#qtdExpedida; }
  get qtdBaixada() { return this.#qtdBaixada; }
  get docSapSaque() { return this.#docSapSaque; }
  get docSapDevolucao() { return this.#docSapDevolucao; }
  get identificacoes() { return [...this.#identificacoes]; }
  get devolucoes() { return [...this.#devolucoes]; }
}

// ---------------- Retirada ----------------
class Retirada {
  #equipe;
  #data;
  #almoxarife;
  #ocorrencia;
  #pep;
  #numeroReserva;
  #linkDrive;
  #cabecalho;
  #itens = [];
  #status = 'aberta';
  #motivoCancelamento = null;

  // Os demais campos do cabeçalho (municipio, localidade, areaSetor, placaVeiculo,
  // requisicao, solicitadoPor, autorizadoPor, numeroComponente, nomeRecebedor,
  // matriculaRecebedor, nomeEntregador, ...) ficam guardados em "cabecalho".
  constructor({ equipe, data, almoxarife, ocorrencia, pep, numeroReserva, linkDrive, ...cabecalho }) {
    if (!equipe || !data || !almoxarife) {
      throw new Error('Toda retirada precisa de equipe, data e almoxarife.');
    }
    // No banco, PEP, ocorrência e reserva são obrigatórios
    if (!pep || !ocorrencia || !numeroReserva) {
      throw new Error('PEP, ocorrência e número da reserva são obrigatórios.');
    }
    // RN11: PEP e ocorrência aceitam letras, números, hífen, ponto, barra e espaço
    const formatoTexto = /^[A-Za-z0-9\-./ ]+$/;
    if (!formatoTexto.test(pep)) {
      throw new Error('A PEP aceita somente letras, números, hífen, ponto, barra e espaço.');
    }
    if (!formatoTexto.test(ocorrencia)) {
      throw new Error('A ocorrência aceita somente letras, números, hífen, ponto, barra e espaço.');
    }
    // RN11: a reserva aceita somente números
    if (!/^[0-9]+$/.test(String(numeroReserva))) {
      throw new Error('O número da reserva aceita somente números.');
    }
    this.#equipe = equipe;
    this.#data = data;
    this.#almoxarife = almoxarife;
    this.#ocorrencia = ocorrencia;
    this.#pep = pep;
    this.#numeroReserva = numeroReserva;
    this.#linkDrive = linkDrive;
    this.#cabecalho = { ...cabecalho };
  }

  #garantirAberta() {
    if (this.#status !== 'aberta') {
      throw new Error(`A retirada está ${this.#status} e não pode ser alterada.`);
    }
  }

  adicionarItem(item) {
    this.#garantirAberta();
    this.#itens.push(item);
  }

  registrarDevolucao(indiceItem, qtd, data) {
    this.#garantirAberta();
    const item = this.#itens[indiceItem];
    if (!item) throw new Error('Item não encontrado.');
    item.registrarDevolucao(qtd, data);
  }

  // RN07: fica aberta até o almoxarife encerrar as devoluções
  finalizar() {
    this.#garantirAberta();
    if (this.#itens.length === 0) {
      throw new Error('Toda retirada precisa ter pelo menos um item.');
    }
    this.#status = 'finalizada';
  }

  cancelar(motivo) {
    this.#garantirAberta();
    if (!motivo || motivo.trim() === '') {
      throw new Error('Informe o motivo do cancelamento.');
    }
    this.#status = 'cancelada';
    this.#motivoCancelamento = motivo.trim();
  }

  // RN10: o link do Drive pode ser informado ou alterado a qualquer momento
  informarLinkDrive(link) { this.#linkDrive = link; }

  get equipe() { return this.#equipe; }
  get data() { return this.#data; }
  get almoxarife() { return this.#almoxarife; }
  get ocorrencia() { return this.#ocorrencia; }
  get pep() { return this.#pep; }
  get numeroReserva() { return this.#numeroReserva; }
  get linkDrive() { return this.#linkDrive; }
  get cabecalho() { return { ...this.#cabecalho }; }
  get status() { return this.#status; }
  get motivoCancelamento() { return this.#motivoCancelamento; }
  get itens() { return [...this.#itens]; }
}

// ---------------- RetiradaRepository (acesso ao MySQL) ----------------
class RetiradaRepository {
  #pool;

  constructor(pool) {
    this.#pool = pool;
  }

  // Salva a retirada completa (cabeçalho, itens, identificações e devoluções).
  // Tudo dentro de uma transação: se algo falhar, nada fica salvo pela metade.
  async salvar(retirada) {
    if (!retirada.equipe.id || !retirada.almoxarife.id) {
      throw new Error('A equipe e o almoxarife precisam ter o id do banco.');
    }

    const conexao = await this.#pool.getConnection();
    try {
      await conexao.beginTransaction();

      // RN06: número do documento em sequência simples (maior atual + 1)
      const [[{ proximo }]] = await conexao.query(
        'SELECT COALESCE(MAX(numero_documento), 0) + 1 AS proximo FROM retiradas FOR UPDATE'
      );

      const c = retirada.cabecalho;
      const [resRetirada] = await conexao.query('INSERT INTO retiradas SET ?', {
        numero_documento: proximo,
        data_retirada: retirada.data,
        id_equipe: retirada.equipe.id,
        id_almoxarife: retirada.almoxarife.id,
        municipio: c.municipio ?? null,
        localidade: c.localidade ?? null,
        area_setor: c.areaSetor ?? null,
        data_processamento_reserva: c.dataProcessamentoReserva ?? null,
        hora_processamento_reserva: c.horaProcessamentoReserva ?? null,
        data_saque_planejada: c.dataSaquePlanejada ?? null,
        hora_saque_planejada: c.horaSaquePlanejada ?? null,
        placa_veiculo: c.placaVeiculo ?? null,
        requisicao: c.requisicao ?? null,
        data_requisicao: c.dataRequisicao ?? null,
        solicitado_por: c.solicitadoPor ?? null,
        autorizado_por: c.autorizadoPor ?? null,
        ocorrencia: retirada.ocorrencia,
        numero_componente: c.numeroComponente ?? null,
        pep: retirada.pep,
        numero_reserva: String(retirada.numeroReserva),
        data_devolucao: c.dataDevolucao ?? null,
        doc_sap_transferencia: c.docSapTransferencia ?? null,
        nome_recebedor: c.nomeRecebedor ?? null,
        matricula_recebedor: c.matriculaRecebedor ?? null,
        nome_entregador: c.nomeEntregador ?? null,
        matricula_entregador: c.matriculaEntregador ?? null,
        nome_separador: c.nomeSeparador ?? null,
        matricula_separador: c.matriculaSeparador ?? null,
        status: retirada.status,
        motivo_cancelamento: retirada.motivoCancelamento,
        link_drive: retirada.linkDrive ?? null,
        observacao: c.observacao ?? null,
      });
      const idRetirada = resRetirada.insertId;

      for (const item of retirada.itens) {
        // O material é localizado pelo código (ex.: '100001')
        const [[material]] = await conexao.query(
          'SELECT id FROM materiais WHERE codigo = ?', [item.material.codigo]
        );
        if (!material) {
          throw new Error(`Material ${item.material.codigo} não está cadastrado.`);
        }

        const [resItem] = await conexao.query('INSERT INTO itens_retirada SET ?', {
          id_retirada: idRetirada,
          id_material: material.id,
          quantidade_solicitada: item.qtdSolicitada,
          quantidade_expedida: item.qtdExpedida,
          quantidade_baixada: item.qtdBaixada,
          doc_sap_saque: item.docSapSaque,
          doc_sap_devolucao: item.docSapDevolucao,
        });
        const idItem = resItem.insertId;

        for (const ident of item.identificacoes) {
          await conexao.query('INSERT INTO identificacoes_item SET ?', {
            id_item_retirada: idItem,
            tipo: ident.tipo,
            numero: ident.numero,
            numero_grupo_equatorial: ident.numeroGrupoEquatorial || null,
          });
        }

        for (const dev of item.devolucoes) {
          await conexao.query('INSERT INTO devolucoes SET ?', {
            id_item_retirada: idItem,
            id_almoxarife: retirada.almoxarife.id,
            quantidade: dev.quantidade,
            data_devolucao: dev.data,
          });
        }
      }

      await conexao.commit();
      return { id: idRetirada, numeroDocumento: proximo };
    } catch (erro) {
      await conexao.rollback();
      throw erro;
    } finally {
      conexao.release();
    }
  }

  // Busca uma retirada pelo id e monta de volta os objetos (Retirada, ItemRetirada...)
  async buscarPorId(id) {
    const [[r]] = await this.#pool.query(
      `SELECT r.*, e.nome AS equipe_nome, u.nome AS almoxarife_nome
         FROM retiradas r
         JOIN equipes e  ON e.id = r.id_equipe
         JOIN usuarios u ON u.id = r.id_almoxarife
        WHERE r.id = ?`, [id]
    );
    if (!r) return null;

    const retirada = new Retirada({
      equipe: { id: r.id_equipe, nome: r.equipe_nome },
      data: r.data_retirada,
      almoxarife: { id: r.id_almoxarife, nome: r.almoxarife_nome },
      ocorrencia: r.ocorrencia,
      pep: r.pep,
      numeroReserva: r.numero_reserva,
      linkDrive: r.link_drive,
      municipio: r.municipio,
      localidade: r.localidade,
      areaSetor: r.area_setor,
      dataProcessamentoReserva: r.data_processamento_reserva,
      horaProcessamentoReserva: r.hora_processamento_reserva,
      dataSaquePlanejada: r.data_saque_planejada,
      horaSaquePlanejada: r.hora_saque_planejada,
      placaVeiculo: r.placa_veiculo,
      requisicao: r.requisicao,
      dataRequisicao: r.data_requisicao,
      solicitadoPor: r.solicitado_por,
      autorizadoPor: r.autorizado_por,
      numeroComponente: r.numero_componente,
      dataDevolucao: r.data_devolucao,
      docSapTransferencia: r.doc_sap_transferencia,
      nomeRecebedor: r.nome_recebedor,
      matriculaRecebedor: r.matricula_recebedor,
      nomeEntregador: r.nome_entregador,
      matriculaEntregador: r.matricula_entregador,
      nomeSeparador: r.nome_separador,
      matriculaSeparador: r.matricula_separador,
      observacao: r.observacao,
    });

    const [itens] = await this.#pool.query(
      `SELECT i.*, m.codigo, m.nome AS material_nome, m.unidade, m.tipo_identificacao
         FROM itens_retirada i
         JOIN materiais m ON m.id = i.id_material
        WHERE i.id_retirada = ?
        ORDER BY i.id`, [id]
    );

    for (const i of itens) {
      const [idents] = await this.#pool.query(
        'SELECT * FROM identificacoes_item WHERE id_item_retirada = ? ORDER BY id', [i.id]
      );
      const identificacoes = idents.map(d =>
        d.tipo === 'serie'
          ? new IdentificacaoSerie(d.numero, d.numero_grupo_equatorial)
          : new IdentificacaoPlaca(d.numero)
      );

      const material = new Material(i.codigo, i.material_nome, i.unidade, i.tipo_identificacao);
      const item = new ItemRetirada(material, i.quantidade_solicitada, i.quantidade_expedida, identificacoes);

      if (i.quantidade_baixada !== null) item.registrarBaixa(i.quantidade_baixada);
      item.informarDocSap({ saque: i.doc_sap_saque, devolucao: i.doc_sap_devolucao });

      const [devs] = await this.#pool.query(
        'SELECT * FROM devolucoes WHERE id_item_retirada = ? ORDER BY data_devolucao, id', [i.id]
      );
      for (const d of devs) item.registrarDevolucao(d.quantidade, d.data_devolucao);

      retirada.adicionarItem(item);
    }

    // O status só é aplicado depois de montar os itens, pois retirada fechada não aceita alteração
    if (r.status === 'finalizada') retirada.finalizar();
    if (r.status === 'cancelada') retirada.cancelar(r.motivo_cancelamento || 'Motivo não registrado');

    return { id: r.id, numeroDocumento: r.numero_documento, retirada };
  }

  // Lista resumida (usa a visão vw_planilha_retiradas, que substitui a planilha)
  async listar({ status } = {}) {
    const [linhas] = await this.#pool.query(
      `SELECT * FROM vw_planilha_retiradas
        ${status ? 'WHERE status = ?' : ''}
        ORDER BY numero_documento DESC`,
      status ? [status] : []
    );
    return linhas;
  }


  // RF12: pesquisa com filtros (todos opcionais)
  async pesquisar({ de, ate, idEquipe, pep, reserva, ocorrencia, material, status } = {}) {
    const condicoes = [];
    const valores = [];
    // Texto "contém" (escapa % e _ para não funcionarem como curinga)
    const contem = (texto) => `%${String(texto).trim().replace(/[\\%_]/g, '\\$&')}%`;

    if (de) { condicoes.push('r.data_retirada >= ?'); valores.push(de); }
    if (ate) { condicoes.push('r.data_retirada <= ?'); valores.push(ate); }
    if (idEquipe) { condicoes.push('r.id_equipe = ?'); valores.push(idEquipe); }
    if (pep) { condicoes.push('r.pep LIKE ?'); valores.push(contem(pep)); }
    if (reserva) { condicoes.push('r.numero_reserva LIKE ?'); valores.push(contem(reserva)); }
    if (ocorrencia) { condicoes.push('r.ocorrencia LIKE ?'); valores.push(contem(ocorrencia)); }
    if (material) {
      condicoes.push(
        `EXISTS (SELECT 1 FROM itens_retirada i
                   JOIN materiais m ON m.id = i.id_material
                  WHERE i.id_retirada = r.id AND m.codigo = ?)`
      );
      valores.push(material);
    }
    if (status) { condicoes.push('r.status = ?'); valores.push(status); }

    const [linhas] = await this.#pool.query(
      `SELECT r.numero_documento, r.data_retirada, e.nome AS equipe, r.ocorrencia, r.pep,
              r.numero_reserva, r.status, r.link_drive, u.nome AS almoxarife
         FROM retiradas r
         JOIN equipes e  ON e.id = r.id_equipe
         JOIN usuarios u ON u.id = r.id_almoxarife
         ${condicoes.length ? 'WHERE ' + condicoes.join(' AND ') : ''}
        ORDER BY r.numero_documento DESC`,
      valores
    );
    return linhas;
  }

  // ---------- Atualizações ----------

  // Carrega a retirada ou avisa que ela não existe
  async #carregar(idRetirada) {
    const achada = await this.buscarPorId(idRetirada);
    if (!achada) throw new Error(`Retirada ${idRetirada} não encontrada.`);
    return achada.retirada;
  }

  // Descobre o id do item no banco a partir da posição dele na retirada (0, 1, 2...)
  async #idDoItem(idRetirada, indiceItem) {
    const [itens] = await this.#pool.query(
      'SELECT id FROM itens_retirada WHERE id_retirada = ? ORDER BY id', [idRetirada]
    );
    if (!itens[indiceItem]) throw new Error('Item não encontrado.');
    return itens[indiceItem].id;
  }

  // Registra uma devolução (cada uma com a sua data). As regras das classes valem aqui:
  // retirada aberta e soma das devoluções não maior que a quantidade expedida (RN03).
  async registrarDevolucao(idRetirada, indiceItem, quantidade, data, idAlmoxarife) {
    const retirada = await this.#carregar(idRetirada);
    retirada.registrarDevolucao(indiceItem, quantidade, data);

    const idItem = await this.#idDoItem(idRetirada, indiceItem);
    await this.#pool.query('INSERT INTO devolucoes SET ?', {
      id_item_retirada: idItem,
      id_almoxarife: idAlmoxarife,
      quantidade,
      data_devolucao: data,
    });
  }

  // RN14: baixada e documentos SAP podem ser preenchidos depois da retirada
  async atualizarSap(idRetirada, indiceItem, { baixada, docSapSaque, docSapDevolucao }) {
    const retirada = await this.#carregar(idRetirada);
    const item = retirada.itens[indiceItem];
    if (!item) throw new Error('Item não encontrado.');

    if (baixada !== undefined) item.registrarBaixa(baixada);
    item.informarDocSap({ saque: docSapSaque, devolucao: docSapDevolucao });

    const idItem = await this.#idDoItem(idRetirada, indiceItem);
    await this.#pool.query(
      `UPDATE itens_retirada
          SET quantidade_baixada = ?, doc_sap_saque = ?, doc_sap_devolucao = ?
        WHERE id = ?`,
      [item.qtdBaixada, item.docSapSaque, item.docSapDevolucao, idItem]
    );
  }

  // RN07: o almoxarife encerra as devoluções e a retirada passa a finalizada
  async finalizar(idRetirada) {
    const retirada = await this.#carregar(idRetirada);
    retirada.finalizar();
    await this.#pool.query(
      "UPDATE retiradas SET status = 'finalizada' WHERE id = ?", [idRetirada]
    );
  }

  // RN08: retirada não é apagada, é cancelada com motivo
  async cancelar(idRetirada, motivo) {
    const retirada = await this.#carregar(idRetirada);
    retirada.cancelar(motivo);
    await this.#pool.query(
      "UPDATE retiradas SET status = 'cancelada', motivo_cancelamento = ? WHERE id = ?",
      [retirada.motivoCancelamento, idRetirada]
    );
  }

  // RN10: o link do Drive pode ser informado ou alterado a qualquer momento
  async informarLinkDrive(idRetirada, link) {
    const [[existe]] = await this.#pool.query(
      'SELECT id FROM retiradas WHERE id = ?', [idRetirada]
    );
    if (!existe) throw new Error(`Retirada ${idRetirada} não encontrada.`);
    await this.#pool.query(
      'UPDATE retiradas SET link_drive = ? WHERE id = ?', [link, idRetirada]
    );
  }

  // RN14: o documento SAP de transferência também é digitado pelo almoxarife
  async informarDocSapTransferencia(idRetirada, numero) {
    const [[existe]] = await this.#pool.query(
      'SELECT id FROM retiradas WHERE id = ?', [idRetirada]
    );
    if (!existe) throw new Error(`Retirada ${idRetirada} não encontrada.`);
    await this.#pool.query(
      'UPDATE retiradas SET doc_sap_transferencia = ? WHERE id = ?', [numero, idRetirada]
    );
  }
}


// ---------------- Usuario ----------------
class Usuario {
  #id;
  #nome;
  #email;
  #perfil;

  constructor({ id, nome, email, perfil }) {
    this.#id = id;
    this.#nome = nome;
    this.#email = email;
    this.#perfil = perfil;
  }

  get id() { return this.#id; }
  get nome() { return this.#nome; }
  get email() { return this.#email; }
  get perfil() { return this.#perfil; }

  // Perfis (seção 6 do documento): o administrador faz tudo;
  // o almoxarife faz tudo, exceto os cadastros (equipes, materiais e usuários)
  temPermissao(acao) {
    if (this.#perfil === 'administrador') return true;
    return acao !== 'cadastros';
  }

  paraJSON() {
    return { id: this.#id, nome: this.#nome, email: this.#email, perfil: this.#perfil };
  }
}

// ---------------- UsuarioRepository ----------------
class UsuarioRepository {
  #pool;

  constructor(pool) {
    this.#pool = pool;
  }

  #validar({ nome, email, perfil }) {
    const nomeLimpo = String(nome ?? '').trim();
    const emailLimpo = String(email ?? '').trim().toLowerCase();

    if (nomeLimpo === '') throw new Error('O nome é obrigatório.');
    if (nomeLimpo.length > 120) throw new Error('O nome pode ter no máximo 120 caracteres.');
    if (emailLimpo === '') throw new Error('O e-mail é obrigatório.');
    if (emailLimpo.length > 150) throw new Error('O e-mail pode ter no máximo 150 caracteres.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) throw new Error('E-mail inválido.');
    if (!['administrador', 'almoxarife'].includes(perfil)) {
      throw new Error('O perfil deve ser "administrador" ou "almoxarife".');
    }
    return { nome: nomeLimpo, email: emailLimpo, perfil };
  }

  // RNF04: a senha nunca é guardada pura, só o hash
  async #gerarHash(senha) {
    const texto = String(senha ?? '');
    if (texto.length < 6) throw new Error('A senha deve ter pelo menos 6 caracteres.');
    if (texto.length > 72) throw new Error('A senha pode ter no máximo 72 caracteres.');
    return bcrypt.hash(texto, 10);
  }

  // Troca o erro técnico de e-mail repetido por uma mensagem clara
  #traduzir(erro) {
    if (erro.code === 'ER_DUP_ENTRY') return new Error('Já existe um usuário com esse e-mail.');
    return erro;
  }

  async #buscar(id) {
    const [[linha]] = await this.#pool.query(
      'SELECT id, perfil, ativo FROM usuarios WHERE id = ?', [id]
    );
    if (!linha) throw new Error('Usuário não encontrado.');
    return linha;
  }

  // O sistema nunca pode ficar sem nenhum administrador ativo
  async #garantirOutroAdministrador(id) {
    const [[resultado]] = await this.#pool.query(
      `SELECT COUNT(*) AS total FROM usuarios
        WHERE perfil = 'administrador' AND ativo = 1 AND id <> ?`, [id]
    );
    if (resultado.total === 0) {
      throw new Error('O sistema precisa ter pelo menos um administrador ativo.');
    }
  }

  // RN09: usuários são inativados, nunca excluídos. Por isso a lista traz todos.
  async listar() {
    const [linhas] = await this.#pool.query(
      'SELECT id, nome, email, perfil, ativo FROM usuarios ORDER BY ativo DESC, nome'
    );
    return linhas;
  }

  async criar({ nome, email, senha, perfil }) {
    const dados = this.#validar({ nome, email, perfil });
    const hash = await this.#gerarHash(senha);
    try {
      const [resultado] = await this.#pool.query('INSERT INTO usuarios SET ?', {
        ...dados,
        senha_hash: hash,
      });
      return resultado.insertId;
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async atualizar(id, dados) {
    const novos = this.#validar(dados);
    const atual = await this.#buscar(id);

    // Rebaixar o último administrador ativo deixaria o sistema sem administrador
    if (atual.perfil === 'administrador' && atual.ativo && novos.perfil !== 'administrador') {
      await this.#garantirOutroAdministrador(id);
    }
    try {
      await this.#pool.query(
        'UPDATE usuarios SET nome = ?, email = ?, perfil = ? WHERE id = ?',
        [novos.nome, novos.email, novos.perfil, id]
      );
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async trocarSenha(id, senha) {
    const hash = await this.#gerarHash(senha);
    await this.#buscar(id);
    await this.#pool.query('UPDATE usuarios SET senha_hash = ? WHERE id = ?', [hash, id]);
  }

  async definirAtivo(id, ativo) {
    const atual = await this.#buscar(id);
    if (!ativo && atual.perfil === 'administrador' && atual.ativo) {
      await this.#garantirOutroAdministrador(id);
    }
    await this.#pool.query('UPDATE usuarios SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
  }

  // RF01: devolve o Usuario se o e-mail e a senha conferem; senão, null
  async autenticar(email, senha) {
    const [[linha]] = await this.#pool.query(
      'SELECT * FROM usuarios WHERE email = ? AND ativo = 1',
      [String(email ?? '').trim().toLowerCase()]
    );
    if (!linha) return null;

    const confere = await bcrypt.compare(String(senha ?? ''), linha.senha_hash).catch(() => false);
    if (!confere) return null;

    return new Usuario({
      id: linha.id, nome: linha.nome, email: linha.email, perfil: linha.perfil,
    });
  }
}

// ---------------- Equipe ----------------
class Equipe {
  #nome;
  #encarregado;

  constructor({ nome, encarregado }) {
    const nomeLimpo = String(nome ?? '').trim();
    const encarregadoLimpo = String(encarregado ?? '').trim();
    if (nomeLimpo === '') throw new Error('O nome da equipe é obrigatório.');
    if (nomeLimpo.length > 100) {
      throw new Error('O nome da equipe pode ter no máximo 100 caracteres.');
    }
    if (encarregadoLimpo === '') throw new Error('O nome do encarregado é obrigatório.');
    if (encarregadoLimpo.length > 120) {
      throw new Error('O nome do encarregado pode ter no máximo 120 caracteres.');
    }
    this.#nome = nomeLimpo;
    this.#encarregado = encarregadoLimpo;
  }

  get nome() { return this.#nome; }
  get encarregado() { return this.#encarregado; }
}

// ---------------- EquipeRepository ----------------
class EquipeRepository {
  #pool;

  constructor(pool) {
    this.#pool = pool;
  }

  // RN09: equipes com histórico são inativadas, nunca excluídas. Por isso a lista traz todas.
  async listar() {
    const [linhas] = await this.#pool.query(
      'SELECT id, nome, encarregado, ativo FROM equipes ORDER BY ativo DESC, nome'
    );
    return linhas;
  }

  async #garantirExiste(id) {
    const [[linha]] = await this.#pool.query('SELECT id FROM equipes WHERE id = ?', [id]);
    if (!linha) throw new Error('Equipe não encontrada.');
  }

  // Troca o erro técnico de nome repetido por uma mensagem clara
  #traduzir(erro) {
    if (erro.code === 'ER_DUP_ENTRY') return new Error('Já existe uma equipe com esse nome.');
    return erro;
  }

  async criar(dados) {
    const equipe = new Equipe(dados);
    try {
      const [resultado] = await this.#pool.query('INSERT INTO equipes SET ?', {
        nome: equipe.nome,
        encarregado: equipe.encarregado,
      });
      return resultado.insertId;
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async atualizar(id, dados) {
    const equipe = new Equipe(dados);
    await this.#garantirExiste(id);
    try {
      await this.#pool.query(
        'UPDATE equipes SET nome = ?, encarregado = ? WHERE id = ?',
        [equipe.nome, equipe.encarregado, id]
      );
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async definirAtivo(id, ativo) {
    await this.#garantirExiste(id);
    await this.#pool.query('UPDATE equipes SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
  }
}

// ---------------- MaterialRepository ----------------
class MaterialRepository {
  #pool;

  constructor(pool) {
    this.#pool = pool;
  }

  // RN09: materiais com histórico são inativados, nunca excluídos. Por isso a lista traz todos.
  async listar() {
    const [linhas] = await this.#pool.query(
      `SELECT id, codigo, nome, unidade, tipo_identificacao, ativo
         FROM materiais ORDER BY ativo DESC, codigo`
    );
    return linhas;
  }

  async #garantirExiste(id) {
    const [[linha]] = await this.#pool.query('SELECT id FROM materiais WHERE id = ?', [id]);
    if (!linha) throw new Error('Material não encontrado.');
  }

  // Troca o erro técnico de código repetido por uma mensagem clara
  #traduzir(erro) {
    if (erro.code === 'ER_DUP_ENTRY') return new Error('Já existe um material com esse código.');
    return erro;
  }

  #montar({ codigo, nome, unidade, tipoIdentificacao }) {
    return new Material(codigo, nome, unidade || 'UN', tipoIdentificacao || 'nenhuma');
  }

  async criar(dados) {
    const material = this.#montar(dados);
    try {
      const [resultado] = await this.#pool.query('INSERT INTO materiais SET ?', {
        codigo: material.codigo,
        nome: material.nome,
        unidade: material.unidade,
        tipo_identificacao: material.tipoIdentificacao,
      });
      return resultado.insertId;
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async atualizar(id, dados) {
    const material = this.#montar(dados);

    const [[atual]] = await this.#pool.query(
      'SELECT tipo_identificacao FROM materiais WHERE id = ?', [id]
    );
    if (!atual) throw new Error('Material não encontrado.');

    // Se o material já foi retirado, mudar o tipo de identificação bagunçaria o histórico
    if (atual.tipo_identificacao !== material.tipoIdentificacao) {
      const [[uso]] = await this.#pool.query(
        'SELECT COUNT(*) AS total FROM itens_retirada WHERE id_material = ?', [id]
      );
      if (uso.total > 0) {
        throw new Error(
          'Este material já foi retirado, então o tipo de identificação não pode mudar.'
        );
      }
    }

    try {
      await this.#pool.query(
        `UPDATE materiais
            SET codigo = ?, nome = ?, unidade = ?, tipo_identificacao = ?
          WHERE id = ?`,
        [material.codigo, material.nome, material.unidade, material.tipoIdentificacao, id]
      );
    } catch (erro) {
      throw this.#traduzir(erro);
    }
  }

  async definirAtivo(id, ativo) {
    await this.#garantirExiste(id);
    await this.#pool.query('UPDATE materiais SET ativo = ? WHERE id = ?', [ativo ? 1 : 0, id]);
  }
}

module.exports = {
  pool,
  Material,
  Identificacao,
  IdentificacaoSerie,
  IdentificacaoPlaca,
  Devolucao,
  ItemRetirada,
  Retirada,
  RetiradaRepository,
  Usuario,
  UsuarioRepository,
  Equipe,
  EquipeRepository,
  MaterialRepository,
};