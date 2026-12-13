// Endereço do Worker do vendas (repo odisse-orcamentos). Ele confere a senha do Universo e repassa
// /u/v1/… à API de dados do Universo como ferramenta "vendas"; /kv/… é o histórico antigo (lido pela migração e pelo aviso dela).
const CONFIG = {
  workerUrl: 'https://odisse-orcamentos-api.reservaprojectbasework.workers.dev'
};
