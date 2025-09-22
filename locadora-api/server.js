// server.js
import express from "express";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import cors from "cors";

const app = express();
app.use(express.json());
app.use(cors());

let db;

// Inicialização do banco e criação das tabelas
(async () => {
  db = await open({
    filename: "locadora.db",
    driver: sqlite3.Database,
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS motos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT,
      km INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS alugueis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      motoId INTEGER,
      cliente TEXT,
      retirada TEXT,
      devolucaoPrevista TEXT,
      devolvidoEm TEXT,
      kmRetirada INTEGER,
      kmDevolucao INTEGER,
      semanal REAL,
      caucao REAL,
      FOREIGN KEY(motoId) REFERENCES motos(id)
    );

    CREATE TABLE IF NOT EXISTS pagamentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      aluguelId INTEGER,
      valor REAL,
      data TEXT,
      FOREIGN KEY(aluguelId) REFERENCES alugueis(id)
    );

    CREATE TABLE IF NOT EXISTS manutencoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      aluguelId INTEGER,
      descricao TEXT,
      valor REAL DEFAULT 0,
      data TEXT,
      FOREIGN KEY(aluguelId) REFERENCES alugueis(id)
    );

    CREATE TABLE IF NOT EXISTS custos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      motoId INTEGER,
      tipo TEXT,
      valor REAL,
      data TEXT,
      FOREIGN KEY(motoId) REFERENCES motos(id)
    );

    CREATE TABLE IF NOT EXISTS observacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      aluguelId INTEGER,
      texto TEXT,
      data TEXT,
      FOREIGN KEY(aluguelId) REFERENCES alugueis(id)
    );
  `);
})();

// --- Rotas Motos ---
app.get("/motos", async (req, res) => {
  const motos = await db.all("SELECT * FROM motos");
  res.json(motos);
});

app.post("/motos", async (req, res) => {
  const { nome, km } = req.body;
  const result = await db.run("INSERT INTO motos (nome, km) VALUES (?, ?)", [nome, km || 0]);
  res.json({ id: result.lastID, nome, km });
});

app.put("/motos/:id", async (req, res) => {
  const { km } = req.body;
  await db.run("UPDATE motos SET km=? WHERE id=?", [km, req.params.id]);
  res.json({ message: "Moto atualizada" });
});

app.delete("/motos/:id", async (req, res) => {
  await db.run("DELETE FROM motos WHERE id=?", [req.params.id]);
  res.json({ message: "Moto removida" });
});

// --- Rotas Custos ---
app.get("/motos/:id/custos", async (req, res) => {
  const custos = await db.all("SELECT * FROM custos WHERE motoId=?", [req.params.id]);
  res.json(custos);
});

app.post("/motos/:id/custos", async (req, res) => {
  const { tipo, valor, data } = req.body;
  const result = await db.run(
    "INSERT INTO custos (motoId, tipo, valor, data) VALUES (?,?,?,?)",
    [req.params.id, tipo, valor, data || new Date().toISOString()]
  );
  res.json({ id: result.lastID, tipo, valor, data: data || new Date().toISOString() });
});

app.put("/custos/:id", async (req, res) => {
  const { tipo, valor, data } = req.body;
  await db.run(
    "UPDATE custos SET tipo=?, valor=?, data=? WHERE id=?",
    [tipo, valor, data || new Date().toISOString(), req.params.id]
  );
  res.json({ message: "Custo atualizado" });
});

app.delete("/custos/:id", async (req, res) => {
  await db.run("DELETE FROM custos WHERE id=?", [req.params.id]);
  res.json({ message: "Custo removido" });
});

// --- Rotas Aluguéis ---
app.get("/alugueis", async (req, res) => {
  const alugueis = await db.all("SELECT * FROM alugueis");
  res.json(alugueis);
});

app.post("/alugueis", async (req, res) => {
  const { motoId, cliente, retirada, devolucaoPrevista, kmRetirada, semanal, caucao } = req.body;
  const result = await db.run(
    "INSERT INTO alugueis (motoId, cliente, retirada, devolucaoPrevista, kmRetirada, semanal, caucao) VALUES (?,?,?,?,?,?,?)",
    [motoId, cliente, retirada, devolucaoPrevista, kmRetirada, semanal, caucao]
  );
  res.json({ id: result.lastID });
});

app.put("/alugueis/:id", async (req, res) => {
  const { motoId, cliente, retirada, devolucaoPrevista, kmRetirada, semanal, caucao } = req.body;
  await db.run(
    `UPDATE alugueis 
     SET motoId=?, cliente=?, retirada=?, devolucaoPrevista=?, kmRetirada=?, semanal=?, caucao=? 
     WHERE id=?`,
    [motoId, cliente, retirada, devolucaoPrevista, kmRetirada, semanal, caucao, req.params.id]
  );
  res.json({ message: "Aluguel atualizado" });
});

app.put("/alugueis/:id/devolucao", async (req, res) => {
  const { kmDevolucao, devolvidoEm, observacao } = req.body;
  const aluguel = await db.get("SELECT * FROM alugueis WHERE id=?", [req.params.id]);
  if (!aluguel) return res.status(404).json({ error: "Aluguel não encontrado" });

  await db.run(
    "UPDATE alugueis SET devolvidoEm=?, kmDevolucao=? WHERE id=?",
    [devolvidoEm || new Date().toISOString(), kmDevolucao, req.params.id]
  );

  if (kmDevolucao) await db.run("UPDATE motos SET km=? WHERE id=?", [kmDevolucao, aluguel.motoId]);

  if (observacao && observacao.trim() !== "") {
    await db.run(
      "INSERT INTO observacoes (aluguelId, texto, data) VALUES (?,?,?)",
      [req.params.id, observacao, new Date().toISOString()]
    );
  }

  res.json({ message: "Devolução registrada" });
});

// --- Observações ---
app.get("/alugueis/:id/observacoes", async (req, res) => {
  const obs = await db.all("SELECT * FROM observacoes WHERE aluguelId=?", [req.params.id]);
  res.json(obs);
});

app.post("/alugueis/:id/observacoes", async (req, res) => {
  const { texto } = req.body;
  const data = new Date().toISOString();
  const result = await db.run(
    "INSERT INTO observacoes (aluguelId, texto, data) VALUES (?,?,?)",
    [req.params.id, texto, data]
  );
  res.json({ id: result.lastID, texto, data });
});

// --- Pagamentos ---
app.get("/alugueis/:id/pagamentos", async (req, res) => {
  const pagamentos = await db.all("SELECT * FROM pagamentos WHERE aluguelId=?", [req.params.id]);
  res.json(pagamentos);
});

app.post("/alugueis/:id/pagamentos", async (req, res) => {
  const { valor, data } = req.body;
  const result = await db.run(
    "INSERT INTO pagamentos (aluguelId, valor, data) VALUES (?,?,?)",
    [req.params.id, valor, data || new Date().toISOString()]
  );
  res.json({ id: result.lastID, valor, data });
});

// --- Manutenções ---
app.get("/alugueis/:id/manutencoes", async (req, res) => {
  const manutencoes = await db.all("SELECT * FROM manutencoes WHERE aluguelId=?", [req.params.id]);
  res.json(manutencoes);
});

app.post("/alugueis/:id/manutencoes", async (req, res) => {
  const { descricao, valor, data } = req.body;
  const result = await db.run(
    "INSERT INTO manutencoes (aluguelId, descricao, valor, data) VALUES (?,?,?,?)",
    [req.params.id, descricao, valor || 0, data || new Date().toISOString()]
  );
  res.json({ id: result.lastID, descricao, valor, data: data || new Date().toISOString() });
});

// --- Remover Aluguel ---
app.delete("/alugueis/:id", async (req, res) => {
  const { id } = req.params;
  await db.run("DELETE FROM pagamentos WHERE aluguelId=?", [id]);
  await db.run("DELETE FROM manutencoes WHERE aluguelId=?", [id]);
  await db.run("DELETE FROM observacoes WHERE aluguelId=?", [id]);
  await db.run("DELETE FROM alugueis WHERE id=?", [id]);
  res.json({ message: "Aluguel removido" });
});

// --- Start do servidor ---
app.listen(3000, () => console.log("API rodando em http://localhost:3000"));
