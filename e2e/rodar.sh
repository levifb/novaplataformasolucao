#!/bin/sh
# Todos os testes, em partes que rodam ao mesmo tempo. Uso: sh e2e/rodar.sh
# As partes são divididas pela primeira letra do teste: letra nova precisa entrar num -k.
PY=${PY:-python}
saida=$(mktemp -d)
rodar() { nome=$1; shift; "$PY" manage.py test "$@" >"$saida/$nome" 2>&1 || touch "$saida/$nome.falhou"; }
rodar servidor &
rodar pc-1 e2e --tag pc -k test_c -k test_t -k test_s &
rodar pc-2 e2e --tag pc -k test_f -k test_p -k test_n &
rodar celular-1 e2e --tag celular -k test_c -k test_t -k test_s &
rodar celular-2 e2e --tag celular -k test_f -k test_p -k test_n &
wait
erro=0
for f in servidor pc-1 pc-2 celular-1 celular-2; do
  echo "$f: $(grep -aE '^Ran |^OK|^FAILED' "$saida/$f" | tr '\n' ' ')"
  if [ -e "$saida/$f.falhou" ]; then cat "$saida/$f"; erro=1; fi
done
rm -r "$saida"
exit $erro
