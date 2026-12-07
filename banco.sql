DROP DATABASE IF EXISTS controle_retirada;

CREATE DATABASE controle_retirada
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE controle_retirada;

-- 1. USUARIOS
CREATE TABLE usuarios (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome        VARCHAR(120) NOT NULL,
  email       VARCHAR(150) NOT NULL,
  senha_hash  VARCHAR(255) NOT NULL,
  perfil      ENUM('administrador', 'almoxarife') NOT NULL,
  ativo       TINYINT(1) NOT NULL DEFAULT 1,
  criado_em   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB;

-- 2. EQUIPES
CREATE TABLE equipes (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome         VARCHAR(100) NOT NULL,
  encarregado  VARCHAR(120) NOT NULL,
  ativo        TINYINT(1) NOT NULL DEFAULT 1,
  criado_em    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_equipes_nome (nome)
) ENGINE=InnoDB;

-- 3. MATERIAIS
CREATE TABLE materiais (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo              VARCHAR(30) NOT NULL,
  nome                VARCHAR(200) NOT NULL,
  unidade             VARCHAR(10) NOT NULL DEFAULT 'UN',
  tipo_identificacao  ENUM('nenhuma', 'serie', 'placa') NOT NULL DEFAULT 'nenhuma',
  ativo               TINYINT(1) NOT NULL DEFAULT 1,
  criado_em           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_materiais_codigo (codigo)
) ENGINE=InnoDB;

-- 4. RETIRADAS
CREATE TABLE retiradas (
  id                           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  numero_documento             INT UNSIGNED NOT NULL,
  data_retirada                DATE NOT NULL,
  id_equipe                    INT UNSIGNED NOT NULL,
  id_almoxarife                INT UNSIGNED NOT NULL,
  contratada                   VARCHAR(60) NOT NULL DEFAULT 'OMP SUL',
  municipio                    VARCHAR(100) NULL,
  localidade                   VARCHAR(150) NULL,
  area_setor                   VARCHAR(100) NULL,
  data_processamento_reserva   DATE NULL,
  hora_processamento_reserva   TIME NULL,
  data_saque_planejada         DATE NULL,
  hora_saque_planejada         TIME NULL,
  placa_veiculo                VARCHAR(10) NULL,
  requisicao                   VARCHAR(30) NULL,
  data_requisicao              DATE NULL,
  solicitado_por               VARCHAR(120) NULL,
  autorizado_por               VARCHAR(120) NULL,
  ocorrencia                   VARCHAR(40) NOT NULL,
  numero_componente            VARCHAR(40) NULL,
  pep                          VARCHAR(40) NOT NULL,
  numero_reserva               VARCHAR(20) NOT NULL,
  data_devolucao               DATE NULL,
  doc_sap_transferencia        VARCHAR(30) NULL,
  nome_recebedor               VARCHAR(120) NULL,
  matricula_recebedor          VARCHAR(20) NULL,
  nome_entregador              VARCHAR(120) NULL,
  matricula_entregador         VARCHAR(20) NULL,
  nome_separador               VARCHAR(120) NULL,
  matricula_separador          VARCHAR(20) NULL,
  status                       ENUM('aberta', 'finalizada', 'cancelada') NOT NULL DEFAULT 'aberta',
  motivo_cancelamento          VARCHAR(255) NULL,
  link_drive                   VARCHAR(500) NULL,
  observacao                   TEXT NULL,
  criado_em                    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_retiradas_numero_documento (numero_documento),
  KEY idx_retiradas_data (data_retirada),
  KEY idx_retiradas_equipe (id_equipe),
  KEY idx_retiradas_pep (pep),
  KEY idx_retiradas_ocorrencia (ocorrencia),
  KEY idx_retiradas_reserva (numero_reserva),
  KEY idx_retiradas_status (status),
  CONSTRAINT fk_retiradas_equipe
    FOREIGN KEY (id_equipe) REFERENCES equipes (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_retiradas_almoxarife
    FOREIGN KEY (id_almoxarife) REFERENCES usuarios (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_retiradas_pep
    CHECK (pep REGEXP '^[A-Za-z0-9 ./-]+$'),
  CONSTRAINT ck_retiradas_ocorrencia
    CHECK (ocorrencia REGEXP '^[A-Za-z0-9 ./-]+$'),
  CONSTRAINT ck_retiradas_reserva
    CHECK (numero_reserva REGEXP '^[0-9]+$')
) ENGINE=InnoDB;

-- 5. ITENS_RETIRADA
CREATE TABLE itens_retirada (
  id                     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_retirada            INT UNSIGNED NOT NULL,
  id_material            INT UNSIGNED NOT NULL,
  quantidade_solicitada  DECIMAL(12,3) NOT NULL DEFAULT 0,
  quantidade_expedida    DECIMAL(12,3) NOT NULL,
  quantidade_baixada     DECIMAL(12,3) NULL,
  doc_sap_saque          VARCHAR(30) NULL,
  doc_sap_devolucao      VARCHAR(30) NULL,
  PRIMARY KEY (id),
  KEY idx_itens_retirada (id_retirada),
  KEY idx_itens_material (id_material),
  CONSTRAINT fk_itens_retirada
    FOREIGN KEY (id_retirada) REFERENCES retiradas (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_itens_material
    FOREIGN KEY (id_material) REFERENCES materiais (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_itens_solicitada CHECK (quantidade_solicitada >= 0),
  CONSTRAINT ck_itens_expedida   CHECK (quantidade_expedida > 0),
  CONSTRAINT ck_itens_baixada    CHECK (quantidade_baixada IS NULL OR quantidade_baixada >= 0)
) ENGINE=InnoDB;

-- 6. IDENTIFICACOES_ITEM
CREATE TABLE identificacoes_item (
  id                        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_item_retirada          INT UNSIGNED NOT NULL,
  tipo                      ENUM('serie', 'placa') NOT NULL,
  numero                    VARCHAR(50) NOT NULL,
  numero_grupo_equatorial   VARCHAR(50) NULL,
  PRIMARY KEY (id),
  KEY idx_ident_item (id_item_retirada),
  KEY idx_ident_numero (numero),
  CONSTRAINT fk_ident_item
    FOREIGN KEY (id_item_retirada) REFERENCES itens_retirada (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 7. DEVOLUCOES
CREATE TABLE devolucoes (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_item_retirada  INT UNSIGNED NOT NULL,
  id_almoxarife     INT UNSIGNED NOT NULL,
  quantidade        DECIMAL(12,3) NOT NULL,
  data_devolucao    DATE NOT NULL,
  criado_em         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_devolucoes_item (id_item_retirada),
  KEY idx_devolucoes_data (data_devolucao),
  CONSTRAINT fk_devolucoes_item
    FOREIGN KEY (id_item_retirada) REFERENCES itens_retirada (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_devolucoes_almoxarife
    FOREIGN KEY (id_almoxarife) REFERENCES usuarios (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_devolucoes_quantidade CHECK (quantidade > 0)
) ENGINE=InnoDB;

-- REGRAS DE NEGÓCIO NO BANCO (gatilhos)
DELIMITER $$

-- RN03: a soma das devoluções de um item não pode passar da quantidade expedida.
CREATE TRIGGER trg_devolucoes_bi
BEFORE INSERT ON devolucoes
FOR EACH ROW
BEGIN
  DECLARE v_expedida DECIMAL(12,3);
  DECLARE v_devolvido DECIMAL(12,3);

  SELECT quantidade_expedida INTO v_expedida
    FROM itens_retirada WHERE id = NEW.id_item_retirada;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_devolvido
    FROM devolucoes WHERE id_item_retirada = NEW.id_item_retirada;

  IF v_devolvido + NEW.quantidade > v_expedida THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A soma das devolucoes nao pode ser maior que a quantidade expedida.';
  END IF;
END$$

CREATE TRIGGER trg_devolucoes_bu
BEFORE UPDATE ON devolucoes
FOR EACH ROW
BEGIN
  DECLARE v_expedida DECIMAL(12,3);
  DECLARE v_devolvido DECIMAL(12,3);

  SELECT quantidade_expedida INTO v_expedida
    FROM itens_retirada WHERE id = NEW.id_item_retirada;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_devolvido
    FROM devolucoes
   WHERE id_item_retirada = NEW.id_item_retirada AND id <> OLD.id;

  IF v_devolvido + NEW.quantidade > v_expedida THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A soma das devolucoes nao pode ser maior que a quantidade expedida.';
  END IF;
END$$

-- Impede reduzir a quantidade expedida abaixo do que já foi devolvido.
CREATE TRIGGER trg_itens_retirada_bu
BEFORE UPDATE ON itens_retirada
FOR EACH ROW
BEGIN
  DECLARE v_devolvido DECIMAL(12,3);

  SELECT COALESCE(SUM(quantidade), 0) INTO v_devolvido
    FROM devolucoes WHERE id_item_retirada = OLD.id;

  IF NEW.quantidade_expedida < v_devolvido THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A quantidade expedida nao pode ser menor que o total ja devolvido.';
  END IF;
END$$

-- RN08: retiradas não são apagadas (use o status cancelada com motivo).
CREATE TRIGGER trg_retiradas_bd
BEFORE DELETE ON retiradas
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Retiradas nao podem ser apagadas; cancele informando o motivo.';
END$$

DELIMITER ;

-- VISÕES
CREATE VIEW vw_itens_retirada AS
SELECT
  i.id,
  i.id_retirada,
  m.codigo,
  m.nome            AS material,
  m.unidade,
  i.quantidade_solicitada,
  i.quantidade_expedida,
  i.quantidade_baixada,
  COALESCE(SUM(d.quantidade), 0)                         AS quantidade_devolvida,
  i.quantidade_expedida - COALESCE(SUM(d.quantidade), 0) AS quantidade_utilizada,
  i.doc_sap_saque,
  i.doc_sap_devolucao
FROM itens_retirada i
JOIN materiais m        ON m.id = i.id_material
LEFT JOIN devolucoes d  ON d.id_item_retirada = i.id
GROUP BY i.id, m.codigo, m.nome, m.unidade;

CREATE VIEW vw_planilha_retiradas AS
SELECT
  r.numero_documento,
  r.data_retirada,
  e.nome          AS equipe,
  r.ocorrencia,
  r.pep,
  r.numero_reserva,
  r.status,
  r.link_drive,
  u.nome          AS almoxarife
FROM retiradas r
JOIN equipes e   ON e.id = r.id_equipe
JOIN usuarios u  ON u.id = r.id_almoxarife;

CREATE VIEW vw_retiradas_abertas AS
SELECT * FROM vw_planilha_retiradas WHERE status = 'aberta';

-- DADOS DE TESTE
INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES
  ('Administrador', 'admin@exemplo.com',      'TROCAR_PELO_HASH', 'administrador'),
  ('Almoxarife',    'almoxarife@exemplo.com', 'TROCAR_PELO_HASH', 'almoxarife');

INSERT INTO equipes (nome, encarregado) VALUES
  ('Equipe 01', 'Encarregado Um'),
  ('Equipe 02', 'Encarregado Dois');

INSERT INTO materiais (codigo, nome, unidade, tipo_identificacao) VALUES
  ('100001', 'Poste de concreto',         'UN', 'nenhuma'),
  ('100002', 'Cruzeta',                   'UN', 'nenhuma'),
  ('100003', 'Isolador',                  'UN', 'nenhuma'),
  ('100004', 'Transformador',             'UN', 'serie'),
  ('100005', 'Placa de identificação',    'UN', 'placa');

INSERT INTO retiradas
  (numero_documento, data_retirada, id_equipe, id_almoxarife, ocorrencia, pep, numero_reserva,
   nome_recebedor, matricula_recebedor, nome_entregador, matricula_entregador,
   nome_separador, matricula_separador)
VALUES
  (1, '2026-11-17', 1, 2, 'OCC 2026-10/000000', 'RS-2602304EME2.2.0000', '123456',
   'Encarregado Um', '0001', 'Entregador Teste', '0002', 'Separador Teste', '0003');

INSERT INTO itens_retirada
  (id_retirada, id_material, quantidade_solicitada, quantidade_expedida) VALUES
  (1, 1, 2, 2),
  (1, 2, 4, 4),
  (1, 4, 1, 1);

INSERT INTO identificacoes_item (id_item_retirada, tipo, numero, numero_grupo_equatorial) VALUES
  (3, 'serie', 'SERIE-TESTE-001', 'GRUPO-TESTE-001');

INSERT INTO devolucoes (id_item_retirada, id_almoxarife, quantidade, data_devolucao) VALUES
  (2, 2, 1, '2026-11-18');