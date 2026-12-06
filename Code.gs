// Backend do agendamento (Google Apps Script ligado a uma planilha)
// Mantenha estes dados iguais aos do CFG no index.html
const SERVICOS = { corte:{min:30,preco:10}, barba:{min:30,preco:6}, combo:{min:60,preco:15} };
const BARBEIROS = ["Willy"];
const SEMANA = ["18:00","22:00"], FIM_DE_SEMANA = ["08:00","18:00"];
const FECHADOS = [], DIAS_ADIANTE = 14, MAX_POR_TELEFONE = 3;
const FUSO = "America/Recife";
const COLS = ["id","data","hora","barbeiro","servico","min","preco","nome","tel","status"];

function doPost(e) {
  try { return saida(rotear(JSON.parse(e.postData.contents))); }
  catch (err) { return saida({ erro: err.message }); }
}
function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function toMin(h) { return +h.slice(0,2)*60 + +h.slice(3); }
function cruza(a,b,c,d) { return a<d && c<b; }

function aba() {
  const id = PropertiesService.getScriptProperties().getProperty("PLANILHA_ID");
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Planilha não configurada. Defina PLANILHA_ID nas propriedades do script.");
  let s = ss.getSheetByName("Agenda");
  if (!s) {
    s = ss.insertSheet("Agenda");
    s.getRange(1,1,s.getMaxRows(),COLS.length).setNumberFormat("@");
    s.appendRow(COLS);
  }
  return s;
}
function configurarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Abra este projeto pelo menu Extensões > Apps Script da planilha.");
  PropertiesService.getScriptProperties().setProperty("PLANILHA_ID", ss.getId());
  aba();
  return ss.getUrl();
}
function todos() {
  return aba().getDataRange().getDisplayValues().slice(1)
    .map(l => Object.fromEntries(COLS.map((c,i) => [c, l[i]])));
}
function exigirSenha(senha) {
  const certa = PropertiesService.getScriptProperties().getProperty("SENHA");
  if (!certa) throw new Error("Senha do painel não configurada. Defina SENHA nas propriedades do script deste projeto.");
  if (senha !== certa) { Utilities.sleep(1500); throw new Error("Senha incorreta."); }
}

function rotear(d) {
  if (d.acao === "ocupados") {
    // público: nunca devolve nome nem telefone
    return { itens: todos().filter(x => x.data === d.data && x.status !== "cancelado")
      .map(x => ({ hora:x.hora, barbeiro:x.barbeiro, min:Number(x.min) })) };
  }
  if (d.acao === "listar") { exigirSenha(d.senha); return { itens: todos().filter(x => x.data === d.data) }; }
  if (d.acao !== "agendar" && d.acao !== "status") throw new Error("Ação inválida.");
  if (d.acao === "status") exigirSenha(d.senha);
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const r = d.acao === "agendar" ? agendar(d) : mudarStatus(d);
    SpreadsheetApp.flush();
    return r;
  } finally { trava.releaseLock(); }
}

function agendar(d) {
  const s = Object.prototype.hasOwnProperty.call(SERVICOS, d.servico) && SERVICOS[d.servico];
  const nome = String(d.nome || "").trim().slice(0,60);
  const tel = String(d.tel || "").replace(/\D/g,"");
  if (!s || nome.length < 2 || !/^\d{10,11}$/.test(tel)) throw new Error("Confira os dados informados.");
  if (d.barbeiro && BARBEIROS.indexOf(d.barbeiro) < 0) throw new Error("Barbeiro inválido.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data) || !/^([01]\d|2[0-3]):(00|30)$/.test(d.hora)) throw new Error("Data ou horário inválido.");
  const agora = new Date();
  const hoje = Utilities.formatDate(agora, FUSO, "yyyy-MM-dd");
  const limite = Utilities.formatDate(new Date(agora.getTime() + (DIAS_ADIANTE-1)*864e5), FUSO, "yyyy-MM-dd");
  const dia = new Date(d.data + "T12:00:00Z");
  const ini = toMin(d.hora), fim = ini + s.min;
  if (isNaN(dia) || dia.toISOString().slice(0,10) !== d.data || d.data < hoje || d.data > limite || FECHADOS.indexOf(dia.getUTCDay()) >= 0) throw new Error("Dia indisponível.");
  const exp = [0,6].indexOf(dia.getUTCDay()) >= 0 ? FIM_DE_SEMANA : SEMANA;
  if (ini < toMin(exp[0]) || fim > toMin(exp[1])) throw new Error("Horário fora do expediente.");
  if (d.data === hoje && d.hora <= Utilities.formatDate(agora, FUSO, "HH:mm")) throw new Error("Esse horário já passou.");
  const lista = todos();
  if (lista.filter(x => x.tel === tel && x.status === "marcado" && x.data >= hoje).length >= MAX_POR_TELEFONE) throw new Error("Este telefone já tem o máximo de horários marcados.");
  const livre = (d.barbeiro ? [d.barbeiro] : BARBEIROS).find(b => !lista.some(x =>
    x.data === d.data && x.barbeiro === b && x.status !== "cancelado" && cruza(ini,fim,toMin(x.hora),toMin(x.hora)+Number(x.min))));
  if (!livre) throw new Error("Esse horário acabou de ser ocupado. Escolha outro.");
  const item = { id:Utilities.getUuid(), data:d.data, hora:d.hora, barbeiro:livre, servico:d.servico, min:s.min, preco:s.preco,
    nome:/^[=+\-@]/.test(nome) ? "'" + nome : nome, tel:tel, status:"marcado" };
  const sh = aba(), n = sh.getLastRow() + 1;
  if (n > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
  sh.getRange(n,1,1,COLS.length).setNumberFormat("@").setValues([COLS.map(c => String(item[c]))]);
  return { item: item };
}
function mudarStatus(d) {
  if (["concluido","cancelado"].indexOf(d.status) < 0) throw new Error("Status inválido.");
  const i = todos().findIndex(x => x.id === d.id);
  if (i < 0) throw new Error("Agendamento não encontrado.");
  aba().getRange(i+2, COLS.indexOf("status")+1).setValue(d.status);
  return {};
}
