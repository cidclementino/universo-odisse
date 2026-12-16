// Teste dos canais (Perfil › Canais): o @ que vira endereço, e adicionar e remover no odisse.json.
// Rodar: node --no-warnings worker/testes/canais.test.mjs
import { REDES, lerEndereco, usuarioDe, reconhecer, montar, chaveDe } from '../../assets/canais-enderecos.js';
import { aplicar, mudancas } from '../marca.js';

const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const falha = (fn, trecho, msg) => { try { fn(); } catch (e) { return ok(e.message.includes(trecho), `${msg} (${e.message})`); } throw new Error('FALHOU (não deu erro): ' + msg); };
const url = (r, v) => lerEndereco(r, v).url;

for (const k of Object.keys(REDES)) {
  const u = montar(k, 'odisse-x');
  ok(url(k, '@odisse-x') === u && url(k, u) === u && usuarioDe(k, u) === 'odisse-x' && reconhecer(u) === k, `${k}: @ → ${u} → @`);
}
ok(url('instagram', 'https://instagram.com/odisse.estudio?igsh=abc') === 'https://www.instagram.com/odisse.estudio/', 'link com rastreio vira o endereço limpo');
ok(url('pinterest', 'https://br.pinterest.com/odisse/pastas/') === 'https://www.pinterest.com/odisse/', 'Pinterest brasileiro');
ok(url('substack', 'odisse.substack.com') === 'https://odisse.substack.com/', 'Substack sem https');
ok(usuarioDe('instagram', 'https://www.instagram.com/odisse.estudio/') === 'odisse.estudio' && usuarioDe('youtube', 'https://www.youtube.com/@odisseestudio') === 'odisseestudio', 'endereços de hoje viram @');
const canal = 'https://www.youtube.com/channel/UC123';
ok(url('youtube', canal) === canal + '' && usuarioDe('youtube', canal) === '', 'canal sem @ fica com o link inteiro');
ok(url('linkedin', 'https://www.linkedin.com/in/fulano/') === 'https://www.linkedin.com/in/fulano/', 'perfil pessoal do LinkedIn não vira empresa');
ok(lerEndereco('instagram', 'https://www.tiktok.com/@a').erro.includes('TikTok') && lerEndereco('instagram', 'https://exemplo.com/a').erro, 'link de outra rede recusado');
ok(lerEndereco('x', 'a b').erro && lerEndereco('x', '@').erro, 'usuário inválido ou vazio recusado');
ok(reconhecer('https://www.netflix.com/a') === '' && reconhecer('odisse.estudio') === '', 'netflix.com não é o X; um usuário com ponto não é link');
ok(url('', 'odisse.com.br') === 'https://odisse.com.br/' && url('', 'http://a.com/b') === 'https://a.com/b' && lerEndereco('', 'odisse').erro, 'endereço comum');
ok(chaveDe('Are.na') === 'are-na' && chaveDe(' São João 2 ') === 'sao-joao-2' && chaveDe('123') === '', 'nome → chave');

const d = { nome: 'Odisse', nome_completo: 'Odisse', descricao: 'x', fundadores: ['a'], contato: { email: 'a@b.co', telefone: '+55 83 99999-9999' },
  endereco: { logradouro: 'a', bairro: 'b', cidade: 'c', uf: 'PB', cep: '58' }, redes: { instagram: 'https://www.instagram.com/a/', substack: 'https://a.substack.com/' },
  sites: { institucional: 'https://a.com/' }, nucleos: [{ id: 'elaia', nome: 'Elaia', sigla: 'EL', redes: ['substack'] }] };
const com = (f) => { const x = structuredClone(d); f(x); return x; };
const base = aplicar(d, d);
const r1 = aplicar(base, com((x) => { x.redes.pinterest = 'https://www.pinterest.com/a/'; x.redes['are-na'] = 'https://are.na/a'; x.sites.radar = 'https://radar.a.com/'; x.nomes_canais = { 'are-na': 'Are.na', radar: 'Radar' }; }));
ok(Object.keys(r1.redes).join() === 'instagram,substack,pinterest,are-na' && r1.sites.radar && r1.nomes_canais['are-na'] === 'Are.na' && !('pinterest' in r1.nomes_canais), 'canais novos entram, com o nome dos que são livres');
ok(mudancas(base, r1).join() === 'redes,sites', 'a mensagem diz o que mudou');
ok(Object.keys(aplicar(r1, d).redes).length === 4, 'chave ausente não apaga nada');
const r2 = aplicar(r1, r1, undefined, ['redes.are-na', 'sites.radar', 'redes.nada', 'nucleos.0']);
ok(!('are-na' in r2.redes) && !('radar' in r2.sites) && Object.keys(r2.nomes_canais).length === 0 && r2.redes.pinterest, 'remover tira o canal e o nome dele');
falha(() => aplicar(d, d, undefined, ['sites.institucional']), 'não pode sair', 'site do sistema não sai');
falha(() => aplicar(d, d, undefined, ['redes.substack']), 'não pode sair', 'rede de um núcleo não sai');
falha(() => aplicar(d, com((x) => { x.redes.ruim = 'javascript:alert(1)'; })), 'https://', 'endereço sem https recusado');
falha(() => aplicar(d, com((x) => { x.redes['Ruim!'] = 'https://a.com/'; })), 'identificação', 'chave inválida recusada');
falha(() => aplicar(d, com((x) => { x.redes.vazio = ''; })), 'falta o endereço', 'canal novo sem endereço recusado');
console.log('\ntudo certo');
