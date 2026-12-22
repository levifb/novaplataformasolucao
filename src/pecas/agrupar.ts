/** Junta itens seguidos pela chave. Object.groupBy ainda falta em celulares de 2023. */
export function agrupar<T>(itens: T[], chave: (item: T) => string) {
  const grupos = new Map<string, T[]>()
  for (const i of itens) grupos.set(chave(i), [...(grupos.get(chave(i)) ?? []), i])
  return [...grupos]
}
