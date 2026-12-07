require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const {
  pool, Material, IdentificacaoSerie, IdentificacaoPlaca, ItemRetirada, Retirada,
  RetiradaRepository, UsuarioRepository, EquipeRepository, MaterialRepository, Usuario,
} = require('./sistema');
const ExportadorExcel = require('./exportador-excel');

const app = express();
const usuarios = new UsuarioRepository(pool);
const retiradas = new RetiradaRepository(pool);

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'troque-este-segredo',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 8 }, // 8 horas
}));

// ---------- Proteção das rotas ----------
function exigirLogin(req, res, next) {
  if (!req.session.usuario) {
    return res.status(401).json({ erro: 'Faça login para continuar.' });
  }
  next();
}

function exigirPermissao(acao) {
  return (req, res, next) => {
    const usuario = new Usuario(req.session.usuario);
    if (!usuario.temPermissao(acao)) {
      return res.status(403).json({ erro: 'Você não tem permissão para isso.' });
    }
    next();
  };
}

// ---------- Páginas ----------
app.get('/', (req, res) => {
  res.redirect(req.session.usuario ? '/painel' : '/login.html');
});

app.get('/painel', (req, res) => {
  if (!req.session.usuario) return res.redirect('/login.html');
  res.sendFile(path.join(__dirname, 'views', 'painel.html'));
});

// ---------- API: login (RF01) ----------
app.post('/api/login', async (req, res) => {
  try {
    const { email, senha } = req.body;
    const usuario = await usuarios.autenticar(email, senha);
    if (!usuario) {
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }
    req.session.regenerate((erro) => {
      if (erro) return res.status(500).json({ erro: 'Erro ao iniciar a sessão.' });
      req.session.usuario = usuario.paraJSON();
      res.json(req.session.usuario);
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro interno no servidor.' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', exigirLogin, (req, res) => {
  res.json(req.session.usuario);
});

// ---------- API: lista de retiradas ----------
app.get('/api/retiradas', exigirLogin, async (req, res) => {
  try {
    const { status } = req.query;
    if (status && !['aberta', 'finalizada', 'cancelada'].includes(status)) {
      return res.status(400).json({ erro: 'Status inválido.' });
    }
    res.json(await retiradas.listar({ status }));
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar as retiradas.' });
  }
});

// ---------- Página e API: nova retirada ----------
app.get('/nova-retirada', (req, res) => {
  if (!req.session.usuario) return res.redirect('/login.html');
  res.sendFile(path.join(__dirname, 'views', 'nova-retirada.html'));
});

app.get('/api/equipes', exigirLogin, async (req, res) => {
  try {
    const [linhas] = await pool.query('SELECT id, nome FROM equipes WHERE ativo = 1 ORDER BY nome');
    res.json(linhas);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar as equipes.' });
  }
});

app.get('/api/materiais', exigirLogin, async (req, res) => {
  try {
    const [linhas] = await pool.query(
      'SELECT codigo, nome, unidade, tipo_identificacao FROM materiais WHERE ativo = 1 ORDER BY codigo'
    );
    res.json(linhas);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar os materiais.' });
  }
});

// RF05 e RF06: registrar uma retirada com seus itens
app.post('/api/retiradas', exigirLogin, async (req, res) => {
  let retirada;

  // 1) Monta os objetos: as regras de negócio das classes validam tudo aqui
  try {
    const { idEquipe, itens, ...resto } = req.body;
    if (!idEquipe) throw new Error('Escolha a equipe.');
    if (!Array.isArray(itens) || itens.length === 0) {
      throw new Error('Adicione pelo menos um item.');
    }

    const [[equipe]] = await pool.query(
      'SELECT id, nome FROM equipes WHERE id = ? AND ativo = 1', [idEquipe]
    );
    if (!equipe) throw new Error('Equipe não encontrada.');

    // Campo vazio vira null (datas vazias não podem ir ao banco como texto)
    const dados = Object.fromEntries(
      Object.entries(resto).map(([chave, valor]) => [chave, valor === '' ? null : valor])
    );

    retirada = new Retirada({ ...dados, equipe, almoxarife: req.session.usuario });

    for (const i of itens) {
      const [[m]] = await pool.query(
        `SELECT codigo, nome, unidade, tipo_identificacao
           FROM materiais WHERE codigo = ? AND ativo = 1`, [i.codigo]
      );
      if (!m) throw new Error('Material não encontrado.');

      const material = new Material(m.codigo, m.nome, m.unidade, m.tipo_identificacao);
      const identificacoes = (i.identificacoes || []).map(d =>
        m.tipo_identificacao === 'serie'
          ? new IdentificacaoSerie(d.numero, d.grupo)
          : new IdentificacaoPlaca(d.numero)
      );
      retirada.adicionarItem(
        new ItemRetirada(material, Number(i.qtdSolicitada), Number(i.qtdExpedida), identificacoes)
      );
    }
  } catch (erro) {
    return res.status(400).json({ erro: erro.message });
  }

  // 2) Grava no banco
  try {
    const salva = await retiradas.salvar(retirada);
    res.status(201).json(salva);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao salvar a retirada.' });
  }
});

// ---------- Página e API: detalhe da retirada ----------
// O número do documento aparece na URL (ex.: /retirada/3). Aqui ele vira o id do banco.
app.param('numero', async (req, res, next, valor) => {
  try {
    if (!req.session.usuario) {
      return res.status(401).json({ erro: 'Faça login para continuar.' });
    }
    const [[linha]] = await pool.query(
      'SELECT id FROM retiradas WHERE numero_documento = ?', [valor]
    );
    if (!linha) return res.status(404).json({ erro: 'Retirada não encontrada.' });
    req.idRetirada = linha.id;
    next();
  } catch (erro) {
    next(erro);
  }
});

// Erros de regra de negócio (mensagem clara) viram 400; erros do banco viram 500
function responderErro(res, erro) {
  if (erro.code || erro.sqlMessage) {
    console.error(erro);
    return res.status(500).json({ erro: 'Erro interno ao salvar.' });
  }
  res.status(400).json({ erro: erro.message });
}

// As classes usam atributos privados, então montamos um objeto simples para enviar ao navegador
function retiradaParaJSON(achada) {
  const r = achada.retirada;
  return {
    id: achada.id,
    numeroDocumento: achada.numeroDocumento,
    data: r.data,
    equipe: r.equipe.nome,
    almoxarife: r.almoxarife.nome,
    ocorrencia: r.ocorrencia,
    pep: r.pep,
    numeroReserva: r.numeroReserva,
    status: r.status,
    motivoCancelamento: r.motivoCancelamento,
    linkDrive: r.linkDrive,
    cabecalho: r.cabecalho,
    itens: r.itens.map(i => ({
      codigo: i.material.codigo,
      nome: i.material.nome,
      unidade: i.material.unidade,
      qtdSolicitada: i.qtdSolicitada,
      qtdExpedida: i.qtdExpedida,
      qtdBaixada: i.qtdBaixada,
      docSapSaque: i.docSapSaque,
      docSapDevolucao: i.docSapDevolucao,
      totalDevolvido: i.totalDevolvido(),
      qtdUtilizada: i.qtdUtilizada(),
      identificacoes: i.identificacoes.map(d => ({
        tipo: d.tipo, numero: d.numero, grupo: d.numeroGrupoEquatorial,
      })),
      devolucoes: i.devolucoes.map(d => ({ quantidade: d.quantidade, data: d.data })),
    })),
  };
}

app.get('/retirada/:doc', (req, res) => {
  if (!req.session.usuario) return res.redirect('/login.html');
  res.sendFile(path.join(__dirname, 'views', 'retirada.html'));
});

app.get('/retirada/:doc/documento', (req, res) => {
  if (!req.session.usuario) return res.redirect('/login.html');
  res.sendFile(path.join(__dirname, 'views', 'documento.html'));
});

app.get('/api/retiradas/:numero', exigirLogin, async (req, res) => {
  try {
    const achada = await retiradas.buscarPorId(req.idRetirada);
    res.json(retiradaParaJSON(achada));
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar a retirada.' });
  }
});

// RF07: registrar uma devolução (cada uma com a sua data)
app.post('/api/retiradas/:numero/devolucoes', exigirLogin, async (req, res) => {
  try {
    const { indiceItem, quantidade, data } = req.body ?? {};
    await retiradas.registrarDevolucao(
      req.idRetirada, Number(indiceItem), Number(quantidade), data, req.session.usuario.id
    );
    res.status(201).json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN07: encerrar as devoluções
app.post('/api/retiradas/:numero/finalizar', exigirLogin, async (req, res) => {
  try {
    await retiradas.finalizar(req.idRetirada);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN08: cancelar com motivo
app.post('/api/retiradas/:numero/cancelar', exigirLogin, async (req, res) => {
  try {
    const { motivo } = req.body ?? {};
    await retiradas.cancelar(req.idRetirada, motivo);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RF11 e RN10: o link do Drive pode ser informado ou alterado a qualquer momento
app.put('/api/retiradas/:numero/link-drive', exigirLogin, async (req, res) => {
  try {
    const { link } = req.body ?? {};
    await retiradas.informarLinkDrive(req.idRetirada, link || null);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RF10: baixar o documento da retirada em Excel
app.get('/api/retiradas/:numero/excel', exigirLogin, async (req, res) => {
  try {
    const achada = await retiradas.buscarPorId(req.idRetirada);
    const arquivo = await new ExportadorExcel().documentoRetirada(retiradaParaJSON(achada));
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="retirada-${achada.numeroDocumento}.xlsx"`
    );
    res.send(Buffer.from(arquivo));
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao gerar a planilha.' });
  }
});

// ---------- Página e API: lista de retiradas com filtros ----------
app.get('/retiradas', (req, res) => {
  if (!req.session.usuario) return res.redirect('/login.html');
  res.sendFile(path.join(__dirname, 'views', 'lista.html'));
});

// Valida e limpa os filtros que vêm do navegador
function filtrosDaConsulta(consulta) {
  const filtros = {};
  for (const campo of ['de', 'ate']) {
    if (consulta[campo]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(consulta[campo])) throw new Error('Data inválida.');
      filtros[campo] = consulta[campo];
    }
  }
  if (consulta.idEquipe) {
    if (!/^\d+$/.test(consulta.idEquipe)) throw new Error('Equipe inválida.');
    filtros.idEquipe = Number(consulta.idEquipe);
  }
  if (consulta.status) {
    if (!['aberta', 'finalizada', 'cancelada'].includes(consulta.status)) {
      throw new Error('Status inválido.');
    }
    filtros.status = consulta.status;
  }
  for (const campo of ['pep', 'reserva', 'ocorrencia', 'material']) {
    if (consulta[campo] && String(consulta[campo]).trim()) {
      filtros[campo] = String(consulta[campo]).trim();
    }
  }
  return filtros;
}

// RF12: consultar retiradas com filtros
app.get('/api/pesquisa-retiradas', exigirLogin, async (req, res) => {
  let filtros;
  try {
    filtros = filtrosDaConsulta(req.query);
  } catch (erro) {
    return res.status(400).json({ erro: erro.message });
  }
  try {
    res.json(await retiradas.pesquisar(filtros));
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao pesquisar as retiradas.' });
  }
});

// RF10: exportar a lista em Excel, respeitando os filtros aplicados
app.get('/api/pesquisa-retiradas/excel', exigirLogin, async (req, res) => {
  let filtros;
  try {
    filtros = filtrosDaConsulta(req.query);
  } catch (erro) {
    return res.status(400).json({ erro: erro.message });
  }
  try {
    const linhas = await retiradas.pesquisar(filtros);
    const arquivo = await new ExportadorExcel().listaRetiradas(linhas);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="retiradas.xlsx"');
    res.send(Buffer.from(arquivo));
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao gerar a planilha.' });
  }
});

// RN14: baixada e documentos SAP de um item (podem ser preenchidos depois da retirada)
app.put('/api/retiradas/:numero/itens/:indice/sap', exigirLogin, async (req, res) => {
  try {
    const { baixada, docSapSaque, docSapDevolucao } = req.body ?? {};
    for (const doc of [docSapSaque, docSapDevolucao]) {
      if (doc && String(doc).length > 30) {
        throw new Error('O número do documento SAP pode ter no máximo 30 caracteres.');
      }
    }
    const dados = {
      docSapSaque: docSapSaque || null,
      docSapDevolucao: docSapDevolucao || null,
    };
    // Campo vazio = não mexe na quantidade baixada
    if (baixada !== undefined && baixada !== null && baixada !== '') {
      dados.baixada = Number(baixada);
    }
    await retiradas.atualizarSap(req.idRetirada, Number(req.params.indice), dados);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN14: documento SAP de transferência (fica no cabeçalho da retirada)
app.put('/api/retiradas/:numero/doc-sap-transferencia', exigirLogin, async (req, res) => {
  try {
    const { numero } = req.body ?? {};
    if (numero && String(numero).length > 30) {
      throw new Error('O número do documento SAP pode ter no máximo 30 caracteres.');
    }
    await retiradas.informarDocSapTransferencia(req.idRetirada, numero || null);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// ---------- Cadastros (somente administrador) ----------
const repoEquipes = new EquipeRepository(pool);

// Entrega a página só para o administrador; o almoxarife volta ao painel
function paginaDeCadastro(arquivo) {
  return (req, res) => {
    if (!req.session.usuario) return res.redirect('/login.html');
    if (!new Usuario(req.session.usuario).temPermissao('cadastros')) {
      return res.redirect('/painel');
    }
    res.sendFile(path.join(__dirname, 'views', arquivo));
  };
}

function lerId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Identificador inválido.');
  return id;
}

const soAdmin = [exigirLogin, exigirPermissao('cadastros')];

app.get('/cadastros/equipes', paginaDeCadastro('cadastro-equipes.html'));

app.get('/api/cadastros/equipes', ...soAdmin, async (req, res) => {
  try {
    res.json(await repoEquipes.listar());
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar as equipes.' });
  }
});

app.post('/api/cadastros/equipes', ...soAdmin, async (req, res) => {
  try {
    const id = await repoEquipes.criar(req.body ?? {});
    res.status(201).json({ id });
  } catch (erro) {
    responderErro(res, erro);
  }
});

app.put('/api/cadastros/equipes/:id', ...soAdmin, async (req, res) => {
  try {
    await repoEquipes.atualizar(lerId(req), req.body ?? {});
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN09: inativar em vez de excluir
app.put('/api/cadastros/equipes/:id/ativo', ...soAdmin, async (req, res) => {
  try {
    await repoEquipes.definirAtivo(lerId(req), Boolean(req.body?.ativo));
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// ---------- Cadastro de materiais (somente administrador) ----------
const repoMateriais = new MaterialRepository(pool);

app.get('/cadastros/materiais', paginaDeCadastro('cadastro-materiais.html'));

app.get('/api/cadastros/materiais', ...soAdmin, async (req, res) => {
  try {
    res.json(await repoMateriais.listar());
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar os materiais.' });
  }
});

app.post('/api/cadastros/materiais', ...soAdmin, async (req, res) => {
  try {
    const id = await repoMateriais.criar(req.body ?? {});
    res.status(201).json({ id });
  } catch (erro) {
    responderErro(res, erro);
  }
});

app.put('/api/cadastros/materiais/:id', ...soAdmin, async (req, res) => {
  try {
    await repoMateriais.atualizar(lerId(req), req.body ?? {});
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN09: inativar em vez de excluir
app.put('/api/cadastros/materiais/:id/ativo', ...soAdmin, async (req, res) => {
  try {
    await repoMateriais.definirAtivo(lerId(req), Boolean(req.body?.ativo));
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// ---------- Cadastro de usuários (somente administrador) ----------
app.get('/cadastros/usuarios', paginaDeCadastro('cadastro-usuarios.html'));

app.get('/api/cadastros/usuarios', ...soAdmin, async (req, res) => {
  try {
    res.json(await usuarios.listar());
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: 'Erro ao buscar os usuários.' });
  }
});

app.post('/api/cadastros/usuarios', ...soAdmin, async (req, res) => {
  try {
    const id = await usuarios.criar(req.body ?? {});
    res.status(201).json({ id });
  } catch (erro) {
    responderErro(res, erro);
  }
});

app.put('/api/cadastros/usuarios/:id', ...soAdmin, async (req, res) => {
  try {
    const id = lerId(req);
    const dados = req.body ?? {};
    const sou = id === req.session.usuario.id;

    if (sou && dados.perfil !== 'administrador') {
      throw new Error('Você não pode alterar o seu próprio perfil.');
    }
    await usuarios.atualizar(id, dados);

    // Se o administrador editou a si mesmo, atualiza o nome e o e-mail da sessão
    if (sou) {
      req.session.usuario = {
        ...req.session.usuario,
        nome: String(dados.nome).trim(),
        email: String(dados.email).trim().toLowerCase(),
      };
    }
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

app.put('/api/cadastros/usuarios/:id/senha', ...soAdmin, async (req, res) => {
  try {
    await usuarios.trocarSenha(lerId(req), req.body?.senha);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// RN09: inativar em vez de excluir
app.put('/api/cadastros/usuarios/:id/ativo', ...soAdmin, async (req, res) => {
  try {
    const id = lerId(req);
    const ativo = Boolean(req.body?.ativo);
    if (!ativo && id === req.session.usuario.id) {
      throw new Error('Você não pode inativar o seu próprio usuário.');
    }
    await usuarios.definirAtivo(id, ativo);
    res.json({ ok: true });
  } catch (erro) {
    responderErro(res, erro);
  }
});

// ---------- Arquivos públicos (login, estilos e scripts) ----------
app.use(express.static(path.join(__dirname, 'public')));

const PORTA = 3000;
app.listen(PORTA, () => {
  console.log(`Servidor rodando em http://localhost:${PORTA}`);
});