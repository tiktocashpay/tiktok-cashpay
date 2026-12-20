-- Testes SQL representam a app instalada por omissão. O teste 111 repõe o
-- cabeçalho de browser para confirmar o bloqueio das operações financeiras.
alter database postgres set request.headers = '{"x-app-runtime":"installed"}';
