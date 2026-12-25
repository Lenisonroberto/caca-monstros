// Monta o site do jogo (GitHub Pages) a partir da ÚLTIMA atualização publicada na nuvem — a mesma que o programa
// de PC baixa. Confere a assinatura do pacote e o sha256 de cada arquivo antes de colocar no ar.
// Escreve a pasta "site/" e, em GITHUB_OUTPUT, mudou=true|false (false = o site já está nessa versão).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const NUVEM = 'https://hessghyzbdievxsxomll.supabase.co';
const CHAVE = 'sb_publishable_1cWaMZIdNhLuzB-T_KnehA_VkXfqBW4';
const CHAVE_PUBLICA = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA7azUKusKuw3zhJKhcUZKc81WhwbNm2uvyBlWWbTutTw=
-----END PUBLIC KEY-----`;
const SAIDA = 'site';
const SITE = process.env.URL_SITE || '';
const forcar = process.env.FORCAR === 'true';
const saida = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };

const r = await fetch(`${NUVEM}/rest/v1/jogo_versoes?select=seq,manifesto,assinatura&ativa=eq.true&order=seq.desc&limit=1`, { headers: { apikey: CHAVE } });
if (!r.ok) throw new Error(`nuvem respondeu ${r.status}`);
const [linha] = await r.json();
if (!linha) throw new Error('nenhuma versão publicada');
if (!crypto.verify(null, Buffer.from(linha.manifesto), crypto.createPublicKey(CHAVE_PUBLICA), Buffer.from(linha.assinatura, 'base64'))) throw new Error('assinatura não confere: não publico');
const m = JSON.parse(linha.manifesto);
if (m.jogo !== 'caca-monstros' || !Array.isArray(m.arquivos)) throw new Error('pacote de outro jogo');

// já está no ar? (o site guarda o número da atualização em versao-site.json)
if (SITE && !forcar) {
  try {
    const no_ar = await (await fetch(`${SITE.replace(/\/$/, '')}/versao-site.json?t=${Date.now()}`)).json();
    if (no_ar.seq === linha.seq) { console.log(`o site já está na atualização ${linha.seq} (${m.versao})`); saida('mudou', 'false'); process.exit(0); }
  } catch { /* site ainda vazio */ }
}

fs.rmSync(SAIDA, { recursive: true, force: true });
let bytes = 0;
for (const a of m.arquivos) {
  if (typeof a.c !== 'string' || a.c.split('/').some(p => !p || p === '..' || p === '.') || !/^[0-9a-f]{64}$/.test(a.h)) throw new Error(`caminho inválido: ${a.c}`);
  const resp = await fetch(`${NUVEM}/storage/v1/object/public/jogo-atualizacoes/arquivos/${a.h}`);
  if (!resp.ok) throw new Error(`não baixou ${a.c} (${resp.status})`);
  const b = Buffer.from(await resp.arrayBuffer());
  if (crypto.createHash('sha256').update(b).digest('hex') !== a.h) throw new Error(`arquivo diferente do assinado: ${a.c}`);
  const p = path.join(SAIDA, ...a.c.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, b);
  bytes += b.length;
}
fs.writeFileSync(path.join(SAIDA, 'versao-site.json'), JSON.stringify({ seq: linha.seq, versao: m.versao }));
fs.writeFileSync(path.join(SAIDA, '.nojekyll'), '');
console.log(`versão ${m.versao} (atualização ${linha.seq}): ${m.arquivos.length} arquivos, ${(bytes / 1048576).toFixed(1)} MB`);
saida('mudou', 'true');
