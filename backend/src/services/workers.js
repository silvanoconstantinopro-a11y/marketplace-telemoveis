/* Tarefas em segundo plano "à la carte".
   Em vez de consultar a base de dados a cada segundo (o que impediria o Neon de adormecer e gastaria as horas
   de computação gratuitas), cada tarefa é agendada só quando há trabalho a fazer:
     - pagamento simulado criado  -> confirma ao fim de PAYMENT_SIMULATION_SECONDS;
     - checkout criado            -> liberta a reserva quando expirar;
     - arranque + varredura lenta -> apanham o que ficou pendente se o servidor reiniciou. */
const config = require('../config');

const timers = new Map(); // chave -> { t, at }
/** Agenda fn para daqui a ms. Se já houver um agendamento mais cedo para a mesma chave, mantém-no (evita atrasos). */
function agendar(chave, ms, fn) {
  const at = Date.now() + Math.max(0, ms);
  const cur = timers.get(chave);
  if (cur && cur.at <= at) return;
  if (cur) clearTimeout(cur.t);
  const t = setTimeout(async () => {
    timers.delete(chave);
    try { await fn(); } catch (e) { console.error(`[${chave}]`, e.message); }
  }, Math.max(0, ms));
  if (t.unref) t.unref();
  timers.set(chave, { t, at });
}

/** Confirma pagamentos simulados em atraso; repete de segundo a segundo enquanto houver pendentes. */
function agendarSimulados(ms = 0) {
  agendar('pagamentos-simulados', ms, async () => {
    const restantes = await require('./payments').processarSimulados();
    if (restantes > 0) agendarSimulados(1000);
  });
}

/** Liberta reservas expiradas e agenda a próxima verificação para o momento exacto da próxima expiração. */
function agendarExpiracao(ms = 0) {
  agendar('expirar-reservas', ms, async () => {
    const { proximaEmMs } = await require('./orders').expirarReservas();
    if (proximaEmMs != null) agendarExpiracao(proximaEmMs);
  });
}

let sweepTimer;
function iniciar() {
  agendarSimulados(0);
  agendarExpiracao(0);
  if (config.sweepSeconds > 0) {
    sweepTimer = setInterval(() => { agendarSimulados(0); agendarExpiracao(0); }, config.sweepSeconds * 1000);
    if (sweepTimer.unref) sweepTimer.unref();
  }
}
function parar() {
  clearInterval(sweepTimer);
  for (const { t } of timers.values()) clearTimeout(t);
  timers.clear();
}

module.exports = { agendarSimulados, agendarExpiracao, iniciar, parar };
