import { Link, useRouteError } from 'react-router'
import { useTitulo } from '../pecas/basicas.tsx'
import { Folha } from './Conta.tsx'

export function NaoEncontrada() {
  useTitulo('Página não encontrada')
  return (
    <div className="largura pagina estreita">
      <h1>Página não encontrada</h1>
      <p className="intro">O endereço está errado, o conteúdo foi apagado ou ele é de outro nível.</p>
      <p className="intro"><Link className="botao" to="/">Ir para o início</Link></p>
    </div>
  )
}

/** Também cobre quem estava com a página aberta quando saiu uma versão nova. */
export function Quebrou() {
  useTitulo('Recarregue a página')
  console.error(useRouteError())
  return (
    <Folha>
      <h1>A página não abriu</h1>
      <p>Recarregue para tentar de novo.</p>
      <p><button type="button" className="botao" onClick={() => location.reload()}>Recarregar</button></p>
    </Folha>
  )
}
