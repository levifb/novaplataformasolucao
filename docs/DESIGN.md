# Design

## De onde vem

O logo do curso é um infinito verde com letras brancas pesadas, e as cores do curso são azul e verde. A interface sai daí.

A tela de entrada desenha essa curva grande, pela equação da lemniscata (`x = cos t / (1 + sen² t)`, `y = sen t · x`). São dois laços e dois perfis: trocar de "Sou aluno" para "Quero assinar" faz a faixa verde correr pela curva azul até o outro laço, sempre no mesmo sentido. O laço escolhido fica cheio de verde, e as palavras seguem a montagem do logo: "Sou" pequeno em cima de "aluno" grande, como CURSO em cima de SOLUÇÃO. No celular a folha branca sobe da borda de baixo. É o único gesto chamativo. No resto da plataforma, a pessoa quer achar a aula e entrar.

## Cores

| Nome | Valor | Uso |
|---|---|---|
| noite | `#0F2B4C` | cabeçalho, tela de entrada, títulos |
| azul | `#1456A0` | destaque da próxima aula, datas, links, foco |
| azul vivo | `#1D66B8` | o infinito da tela de entrada |
| verde | `#16B055` | o do logo; item ativo e o botão do Meet |
| verde fundo | `#0F7B3B` | botões (contraste 5,4 com branco) |
| névoa | `#EBF1F8` | fundo de áreas secundárias |
| branco | `#FFFFFF` | fundo |

As cores do curso são azul e verde, e as duas aparecem em toda página: o azul estrutura, o verde marca o que está ativo e o que se aperta.

Texto branco não vai sobre o verde do logo: o contraste é 2,8. Ali o texto é `#06182C`.

## Letra

Open Sans ExtraBold nos títulos e no infinito, porque é praticamente a letra do logo. Fira Sans no resto: lê bem em tamanho pequeno e tem algarismos que alinham em coluna. Fira Sans Condensed só em datas e no calendário, onde falta espaço. As fontes ficam no próprio site.

## Movimento

Uma coisa se mexe quando vai de um lugar a outro, ou em resposta ao dedo.

- O marcador de nível, de mês e de página desliza até a opção escolhida. No calendário, ele acompanha o arraste.
- Formulários curtos e detalhes do dia sobem num painel, que fecha puxando para baixo.
- Botões cedem um pouco ao serem pressionados. Passar o mouse muda a cor, não o tamanho.
- Entre páginas, o marcador do menu desliza e o título da aula viaja até o lugar novo (View Transitions). O resto troca na hora: se a página inteira entrasse na animação, os cliques se perderiam por meio segundo.
- Molas (`linear()`) só em deslocamento. Cor e opacidade usam transição comum, de 150 ms.
- Com "reduzir movimento" ligado no sistema, nada desliza.

Enquanto uma página carrega, a curva do logo corre em azul, mas só se a resposta passar de meio segundo.

## O que denuncia IA

Lista montada a partir das fontes no fim da página. Nenhum item prova nada sozinho; o problema é usar por reflexo.

### Aparência

- gradiente roxo, índigo ou azul, e texto com gradiente
- fundo quase preto com brilho neon
- fundo creme com título em serifa e detalhe terracota
- Inter, Geist, Space Grotesk ou Manrope sem motivo
- serifa itálica em uma palavra do título
- letra monoespaçada em texto comum
- tudo com o mesmo raio, a mesma sombra e o mesmo espaço
- vidro fosco e sombra enorme e difusa
- barra colorida na lateral esquerda de um bloco
- ícone dentro de quadradinho arredondado com fundo da mesma cor
- emoji no lugar de ícone; brilhinhos
- bolinha verde piscando sem indicar estado
- cinza claro sobre branco

### Estrutura

- selo, título centralizado enorme, subtítulo e dois botões
- três cartões iguais em fila
- cartão dentro de cartão
- rótulo em maiúsculas espaçadas em cima de cada título
- 01, 02, 03 em coisas que não são sequência
- trio de números redondos ("10 mil alunos")
- etiqueta em tudo
- itens separados por pontinho no meio da linha

### Texto

- "não é só X, é Y"
- promessa vaga que caberia em qualquer site
- travessão a cada frase
- trios de adjetivos
- dado, depoimento ou número inventado
- botão "Enviar" ou "Saiba mais" que não diz o que faz
- seta no fim de todo link

### Comportamento

- tudo surge de baixo com fade ao rolar
- cartão que cresce ao passar o mouse
- `transition: all`
- botão que não faz nada
- só o caso feliz: sem tela vazia, sem erro, sem espera

### Da plataforma antiga, que também sai

Papel quadriculado no fundo, quadradinho verde no fim dos títulos, títulos em serifa, etiquetas em monoespaçada maiúscula, borda verde na lateral dos comentários e emoji no botão de PDF.

## Fontes

- [60+ Signs of AI Slop in UI Design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design), Supercharge
- [Spot the Slop](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c), Kosta Canatselis
- [7 Signs a UI Has Been Vibe Coded](https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui), Fountain Institute
- [AI Slop Web Design](https://www.925studios.co/blog/ai-slop-web-design-guide), 925 Studios
- catálogo da skill `kill-ai-slop`
- [Springs em CSS](https://joshwcomeau.com/animation/linear-timing-function), Josh Comeau
- [Transições de tela](https://developer.chrome.com/docs/web-platform/view-transitions), Chrome
