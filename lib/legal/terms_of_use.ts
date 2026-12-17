/**
 * Fonte central dos Termos de Uso da Lúmen 3D.
 *
 * COMO ANEXAR O TEXTO FINAL DOS TERMOS:
 * 1. Atualize `TERMS_OF_USE_VERSION` (ex.: 'v1.0').
 * 2. Preencha `TERMS_OF_USE_UPDATED_AT` com a data de vigência em pt-BR
 *    (ex.: '17/12/2026').
 * 3. Adicione as cláusulas em `TERMS_OF_USE_SECTIONS` no formato abaixo:
 *
 *    export const TERMS_OF_USE_SECTIONS: TermsOfUseSection[] = [
 *      {
 *        id: 'aceitacao',
 *        title: 'Aceitação dos Termos',
 *        paragraphs: [
 *          'Primeiro parágrafo da cláusula...',
 *          'Segundo parágrafo da cláusula...',
 *        ],
 *      },
 *      {
 *        id: 'pedidos-e-producao',
 *        title: 'Pedidos e Produção 3D',
 *        paragraphs: [
 *          'Descrição das regras de pronta entrega e sob encomenda...',
 *        ],
 *      },
 *    ]
 *
 * Tanto a tela de Cadastro quanto a página de Perfil consomem este arquivo
 * automaticamente pelo componente `Terms_Of_Use_Modal`.
 */

import { legalIdentity } from '@/lib/legal/legal_identity'

export interface TermsOfUseSection {
  id: string
  title: string
  paragraphs: string[]
}

export const TERMS_OF_USE_VERSION = 'v1.0'

export const TERMS_OF_USE_UPDATED_AT: string | null = '17/12/2026'

export const TERMS_OF_USE_SECTIONS: TermsOfUseSection[] = [
  {
    id: 'identificacao-e-objeto',
    title: 'Identificação do Fornecedor, Objeto e Aceitação',
    paragraphs: [
      `A plataforma digital Lúmen 3D é uma loja própria de comércio eletrônico voltada à comercialização de peças decorativas, colecionáveis, acessórios de todos os tipos, utilitários e protótipos fabricados por meio de impressão 3D (manufatura aditiva), operada sob responsabilidade de ${legalIdentity.entityName}, ${legalIdentity.documentLabel} ${legalIdentity.document}, com endereço físico de atendimento e remessa em ${legalIdentity.address}, e-mail oficial ${legalIdentity.email} e canal oficial de atendimento via WhatsApp ${legalIdentity.whatsapp}.`,
      'A Lúmen 3D atua exclusivamente como loja própria, não operando como intermediadora ou marketplace de vendedores terceiros.',
      'Estes Termos de Uso regulam o acesso, o cadastro, a navegação, as compras realizadas pelo catálogo online ou por links de venda assistida, a publicação de avaliações e o relacionamento com os usuários da plataforma. Ao criar uma conta ou concluir um pedido, o usuário declara ter lido, compreendido e concordado integralmente com as disposições aqui previstas.',
    ],
  },
  {
    id: 'elegibilidade-cadastro-seguranca',
    title: 'Elegibilidade, Cadastro e Segurança da Conta',
    paragraphs: [
      'O cadastro e a realização de compras na plataforma destinam-se a pessoas físicas com idade igual ou superior a 18 (dezoito) anos e plena capacidade civil, ou a menores devidamente representados ou assistidos por seus pais ou responsáveis legais, nos termos dos artigos 3º a 5º do Código Civil brasileiro e da legislação aplicável à proteção de crianças e adolescentes.',
      'O usuário compromete-se a fornecer informações verdadeiras, completas, exatas e atualizadas no momento do cadastro e da finalização de pedidos, sendo o único responsável pela veracidade dos dados informados, bem como pela guarda, confidencialidade e uso de sua senha de acesso.',
      'Como medida técnica de segurança, prevenção a fraudes e proteção contra alterações não autorizadas em caso de comprometimento de sessão, os dados sensíveis do perfil (nome completo, endereço de e-mail, CPF, número de telefone/WhatsApp e data de nascimento) permitem preenchimento direto único após o cadastro. Uma vez registrados, eventuais alterações desses campos exigirão solicitação expressa na área "Minha Conta" e validação mediante código temporário de autorização enviado ao e-mail verificado do titular. O nome de exibição (username), a foto de perfil e o livro de endereços permanecem editáveis livremente pelo usuário.',
      'A Lúmen 3D poderá suspender preventivamente ou encerrar contas em que se identifiquem indícios concretos de fraude, fornecimento de dados falsos, uso abusivo da plataforma, tentativas de invasão ou violação destes Termos, preservando-se integralmente os direitos do consumidor relativos a pedidos regulares já confirmados.',
    ],
  },
  {
    id: 'caracteristicas-impressao-3d-cuidados',
    title: 'Características da Impressão 3D, Conservação e Limitações de Uso',
    paragraphs: [
      'Os produtos comercializados pela Lúmen 3D são produzidos por processos de manufatura aditiva (como impressão 3D FDM em filamentos PLA ou PETG e impressão em resina de alta definição), conforme especificado em cada oferta. Em razão da natureza desse processo produtivo, as peças podem apresentar características inerentes à tecnologia — como sutis linhas de deposição de camadas, pequenas marcas discretas de acabamento ou remoção de suportes, mínimas tolerâncias dimensionais milimétricas e leves variações de tonalidade conforme lote de matéria-prima ou calibração de cor da tela do dispositivo do comprador. Tais características naturais não configuram defeito, desde que preservados o acabamento padrão anunciado, a integridade estrutural e a finalidade descrita na oferta.',
      'Cuidados obrigatórios de conservação: polímeros termoplásticos (como PLA e PETG) e resinas são sensíveis a altas temperaturas. As peças não devem ser expostas de forma prolongada ao sol intenso, ao interior de veículos fechados sob calor, a fontes térmicas, água quente ou máquinas lava-louças, sob pena de deformação permanente. A higienização deve ser feita exclusivamente com pano macio seco ou levemente umedecido com água e sabão neutro, evitando-se álcool, acetona, solventes ou produtos abrasivos.',
      'Limitações de segurança e finalidade: salvo indicação técnica expressa na descrição do anúncio, as peças comercializadas pela Lúmen 3D possuem finalidade decorativa, colecionável, organizacional ou de prototipagem visual. Elas NÃO são indicadas para contato direto com alimentos ou bebidas, uso médico, odontológico, automotivo estrutural ou aplicações submetidas a carga mecânica crítica.',
      'Aviso de segurança infantil: miniaturas, figuras colecionáveis e peças decorativas impressas em 3D NÃO são brinquedos certificados pelo INMETRO e podem conter partes pequenas, frágeis ou pontiagudas que oferecem risco de engasgo ou ferimento, devendo ser mantidas fora do alcance de crianças pequenas.',
    ],
  },
  {
    id: 'modalidades-compra-venda-assistida',
    title: 'Modalidades de Oferta: Pronta Entrega, Sob Encomenda e Venda Assistida',
    paragraphs: [
      'Cada oferta publicada no catálogo identifica claramente sua modalidade de atendimento: (a) "Pronta Entrega", referente a unidades físicas já produzidas e disponíveis em estoque; ou (b) "Sob Encomenda", referente a modelos do catálogo fabricados individualmente após a confirmação do pagamento, com previsão estimada de produção informada em dias úteis na página do produto.',
      'Para itens de Pronta Entrega, o sistema realiza controle de disponibilidade e reserva temporária durante o fechamento do pedido, ocorrendo a baixa definitiva do estoque somente após a confirmação integral do pagamento. Caso o pagamento não seja concluído dentro do prazo de validade da cobrança, o pedido poderá ser cancelado automaticamente e a reserva liberada.',
      'A Lúmen 3D também oferece a modalidade de "Venda Assistida" para pedidos combinados pelos canais oficiais de atendimento (WhatsApp, Instagram ou atendimento direto), abrangendo itens do catálogo ou projetos personalizados sob medida. Nesses casos, a equipe gera um link privado, pessoal e versionado de checkout dentro da própria plataforma, no qual o cliente revisa itens, especificações, valores, frete e prazos antes de efetuar o pagamento. Caso qualquer condição comercial seja ajustada antes do pagamento, a versão anterior do link é invalidada para evitar divergências.',
      'No momento da finalização do pedido, o sistema grava um retrato histórico (snapshot) dos títulos, variantes, preços unitários e endereço de entrega selecionados. Alterações posteriores no catálogo não modificam pedidos já concluídos.',
    ],
  },
  {
    id: 'precos-pagamentos-parcelamento',
    title: 'Preços, Pagamentos, Parcelamento e Confirmação Financeira',
    paragraphs: [
      'Todos os preços são exibidos em Reais (BRL) e discriminam de forma clara, antes da confirmação final, o subtotal dos itens, o custo de envio (ou a gratuidade regional aplicável) e o valor total comercial do pedido.',
      'Os pagamentos são processados exclusivamente em ambiente seguro pelo intermediador financeiro Mercado Pago (Checkout Transparente), nas modalidades PIX e Cartão de Crédito. A Lúmen 3D não coleta, não acessa e não armazena números completos de cartões de crédito, códigos de segurança (CVV) ou senhas bancárias.',
      'Nas compras por Cartão de Crédito, o comprador pode optar pelas condições de parcelamento efetivamente disponibilizadas pelo Mercado Pago e pela operadora do cartão no momento da transação. Eventuais juros ou encargos de parcelamento são exibidos de forma transparente antes da confirmação da compra e são de responsabilidade exclusiva do comprador. A Lúmen 3D não opera com sinal parcial nem pagamento posterior à entrega.',
      'A separação de itens de Pronta Entrega e a entrada de itens Sob Encomenda na fila de produção ocorrem exclusivamente após a confirmação eletrônica integral do pagamento pelo provedor financeiro. Comprovantes isolados ou capturas de tela não substituem a confirmação do gateway; havendo divergência ou demora na compensação, a equipe realizará conciliação transparente junto ao provedor, sem gerar cobrança duplicada.',
      'Em observância ao princípio da boa-fé objetiva, na hipótese excepcional de erro técnico evidente e grosseiro de precificação (valor manifestamente irrisório e desproporcional ao custo e ao padrão de mercado), a Lúmen 3D poderá cancelar o pedido antes do envio, comunicando imediatamente o consumidor e providenciando a restituição integral de quaisquer valores eventualmente pagos.',
    ],
  },
  {
    id: 'entrega-frete-recebimento',
    title: 'Prazos, Frete Grátis Regional, Envio Nacional e Recebimento',
    paragraphs: [
      'A Lúmen 3D oferece "Entrega Local / Regional Gratuita" (R$ 0,00) para endereços elegíveis localizados em Itapetininga/SP e nos seguintes municípios da região: Alambari, Angatuba, Buri, Campina do Monte Alegre, Capão Bonito, Capela do Alto, Guareí, Pilar do Sul, São Miguel Arcanjo, Sarapuí e Tatuí, conforme validação do CEP e do endereço de entrega no checkout. Mesmo nessa região, o comprador mantém a opção de escolher serviços pagos de transportadoras caso prefira.',
      'Para as demais localidades do Brasil, o frete é calculado no checkout por meio da integração com o Melhor Envio (Correios e transportadoras parceiras), considerando peso, dimensões da embalagem e CEP de destino. Após a postagem, o código de rastreamento fica disponível na área "Meus Pedidos".',
      'Contagem dos prazos: para pedidos com itens de Pronta Entrega, o prazo informado refere-se ao despacho e transporte após a confirmação do pagamento. Para pedidos Sob Encomenda (ou pedidos mistos contendo itens prontos e sob encomenda), o prazo total corresponde à soma do prazo estimado de produção (em dias úteis, contado a partir do dia útil seguinte à confirmação do pagamento) com o prazo de entrega da modalidade selecionada.',
      'O comprador é responsável pelo preenchimento correto e completo do endereço de entrega e por assegurar a presença de pessoa apta para o recebimento. Caso a encomenda retorne à Lúmen 3D em decorrência de endereço incorreto/incompleto informado pelo cliente ou por ausência nas tentativas de entrega da transportadora, o cliente poderá optar pelo reenvio mediante pagamento de novo frete ou pelo cancelamento com restituição do valor correspondente aos produtos.',
      'Recomenda-se que o cliente confira as condições externas da embalagem no ato do recebimento. Em caso de embalagem violada, amassada ou peça avariada no transporte, recomenda-se registrar fotos ou vídeo do pacote e da peça e acionar imediatamente o atendimento oficial para solução célere.',
    ],
  },
  {
    id: 'arrependimento-trocas-garantia',
    title: 'Direito de Arrependimento (7 Dias), Garantia Legal, Trocas e Reembolsos',
    paragraphs: [
      'Direito de Arrependimento (Art. 49 do Código de Defesa do Consumidor): nas compras realizadas à distância, o consumidor tem o prazo de 7 (sete) dias corridos, contados a partir da data do recebimento do produto, para desistir da compra sem necessidade de justificativa. Exercido o arrependimento dentro do prazo legal, a Lúmen 3D providenciará a logística reversa sem custo ao consumidor e a restituição integral de todos os valores pagos, incluindo o frete.',
      'Pedidos personalizados sob medida: caso o cliente tenha contratado peça exclusiva produzida sob especificações individuais (tais como nomes, medidas exclusivas ou modelos personalizados fornecidos especificamente para aquele pedido), o cancelamento com reembolso integral é sempre garantido antes do início da fabricação; após o início da produção ou entrega sem defeito, eventuais solicitações de desistência serão analisadas de boa-fé e em estrita conformidade com o Código de Defesa do Consumidor, preservado em qualquer cenário o direito integral à troca, reimpressão ou reembolso em caso de defeito, avaria ou desconformidade com o combinado.',
      'Garantia Legal por Vício ou Defeito (Arts. 18 e 26 do CDC): todos os produtos contam com garantia legal de 90 (noventa) dias contra defeitos de fabricação ou avarias decorrentes do transporte. Constatado defeito dentro do prazo legal, a Lúmen 3D providenciará o reparo ou a substituição/reimpressão da peça sem custos no prazo legal de até 30 (trinta) dias, assegurando-se ao consumidor, caso não sanado o vício, a escolha entre a substituição por outro produto equivalente, a restituição imediata da quantia paga ou o abatimento proporcional do preço.',
      'A garantia legal não cobre danos decorrentes de mau uso, quedas, impactos após o recebimento, modificações/pinturas feitas por terceiros, exposição a calor extremo ou contato com produtos químicos abrasivos.',
      'Processamento de reembolsos: os estornos de compras pagas via PIX serão efetuados preferencialmente para a mesma titularidade/conta de origem em prazo informado no atendimento após a confirmação do cancelamento ou devolução. Para compras pagas via Cartão de Crédito, o estorno é solicitado imediatamente junto ao Mercado Pago após a confirmação, observando-se o ciclo de faturamento da administradora do cartão do comprador para visualização do crédito em fatura.',
    ],
  },
  {
    id: 'avaliacoes-e-moderacao',
    title: 'Avaliações Verificadas e Regras de Moderação',
    paragraphs: [
      'A publicação de avaliações de produtos na plataforma é restrita a compradores autenticados cujos pedidos constem como pagos e efetivamente entregues, garantindo a autenticidade dos depoimentos exibidos na vitrine.',
      'Ao enviar uma avaliação, o usuário declara que o relato corresponde à sua experiência genuína e autoriza a Lúmen 3D a exibir publicamente a nota atribuída, o comentário, a data, o produto avaliado, seu username de exibição, sua foto de perfil (se cadastrada) e a indicação genérica de cidade/UF — nunca sendo expostos publicamente nome civil completo, CPF, e-mail, telefone ou endereço residencial.',
      'A Lúmen 3D não remove nem oculta avaliações legítimas em razão de nota baixa ou crítica construtiva. Entretanto, com o objetivo de manter um ambiente seguro e respeitoso, a plataforma reserva-se o direito de ocultar ou remover — mediante registro interno auditável de motivo — avaliações que contenham: (a) linguagem ofensiva, calúnia, difamação, ameaças ou discurso de ódio; (b) spam, propaganda de terceiros ou links suspeitos; (c) divulgação indevida de dados pessoais próprios ou de terceiros; (d) conteúdo manifestamente desconexo do produto ou avaliações criadas em caráter de teste.',
    ],
  },
  {
    id: 'propriedade-intelectual-personalizados',
    title: 'Propriedade Intelectual e Pedidos Sob Medida',
    paragraphs: [
      'Todos os elementos da plataforma Lúmen 3D — incluindo nome comercial, logotipo, mascote, identidade visual, layout, textos, fotografias próprias e código-fonte — são protegidos pela legislação brasileira de direitos autorais e propriedade industrial (Leis nº 9.610/1998 e nº 9.279/1996), sendo proibida sua cópia, reprodução ou exploração comercial sem autorização prévia e escrita.',
      'Nos pedidos personalizados ou orçamentos sob medida em que o cliente envie arquivos digitais 3D, desenhos, marcas, logotipos ou referências específicas para impressão, o cliente declara e garante ser o titular dos respectivos direitos ou possuir licença/autorização válida para a reprodução solicitada, assumindo integral responsabilidade civil e penal por eventuais reclamações de terceiros decorrentes do material fornecido.',
      'A Lúmen 3D reserva-se o direito de recusar qualquer orçamento ou pedido personalizado cujo objeto apresente indícios de violação de direitos autorais ou marcários de terceiros, conteúdo ilícito, peças vinculadas a armas de fogo ou itens que contrariem normas legais e de segurança.',
    ],
  },
  {
    id: 'privacidade-lgpd-marco-civil',
    title: 'Privacidade, Proteção de Dados (LGPD) e Registros de Acesso',
    paragraphs: [
      'O tratamento de dados pessoais realizado pela Lúmen 3D observa a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD) e o Marco Civil da Internet (Lei nº 12.965/2014). Os dados cadastrais e transacionais são utilizados exclusivamente para viabilizar a autenticação da conta, processar e entregar pedidos, calcular fretes, emitir comunicações transacionais e códigos de segurança, prevenir fraudes, cumprir obrigações legais e fiscais e gerar estatísticas internas agregadas ou anonimizadas.',
      'Para o funcionamento da operação, determinados dados estritamente necessários são compartilhados com operadores essenciais, sob padrões de segurança compatíveis: Supabase (autenticação, banco de dados e armazenamento), Mercado Pago (processamento de pagamentos), Melhor Envio, Correios e transportadoras parceiras (cotação, emissão de etiquetas e entrega) e Resend (envio de e-mails transacionais). A Lúmen 3D jamais comercializa ou cede bancos de dados pessoais de clientes a terceiros para fins publicitários.',
      'O titular de dados pode exercer a qualquer momento os direitos previstos no art. 18 da LGPD — incluindo confirmação de tratamento, acesso, correção de dados, portabilidade e solicitação de exclusão/anonimização de conta — pelos canais oficiais de atendimento. A exclusão da conta implicará a remoção ou anonimização irreversível dos dados pessoais editáveis, preservando-se apenas os registros estritamente necessários ao cumprimento de obrigações legais, fiscais, contábeis, defesa em processos e guarda obrigatória de registros de acesso pelo prazo mínimo de 6 (seis) meses previsto no art. 15 do Marco Civil da Internet.',
      'A plataforma utiliza cookies estritamente necessários à manutenção da sessão autenticada e armazenamento local do navegador (localStorage) para preservar itens do carrinho e opções de frete selecionadas, conforme detalhado na Política de Privacidade e Cookies.',
    ],
  },
  {
    id: 'disponibilidade-e-responsabilidade',
    title: 'Disponibilidade do Sistema e Limitação de Responsabilidade',
    paragraphs: [
      'A Lúmen 3D emprega boas práticas técnicas de segurança e estabilidade para manter a plataforma disponível, mas não pode garantir funcionamento ininterrupto em hipóteses de manutenção técnica programada ou indisponibilidade temporária de serviços essenciais de terceiros (provedores de nuvem, intermediadores de pagamento, APIs de transporte ou operadoras de internet).',
      'Não haverá responsabilização por atrasos ou impossibilidades decorrentes exclusivamente de caso fortuito ou força maior (tais como paralisações de transportadoras, interdições de vias ou eventos climáticos severos), comprometendo-se a Lúmen 3D a manter comunicação transparente com o comprador e prestar suporte ativo até a regularização ou solução alternativa.',
      'Nenhuma disposição contida nestes Termos de Uso poderá ser interpretada de modo a excluir, restringir ou afastar direitos irrenunciáveis assegurados ao consumidor pelo Código de Defesa do Consumidor e demais normas de ordem pública vigentes no Brasil.',
    ],
  },
  {
    id: 'atualizacoes-atendimento-foro',
    title: 'Atualizações dos Termos, Canais de Atendimento e Foro',
    paragraphs: [
      'Estes Termos de Uso poderão ser atualizados periodicamente para refletir melhorias na plataforma, ajustes operacionais ou alterações legislativas, sempre com indicação visível da versão e da data da última atualização. Pedidos já concluídos continuam regidos pela versão vigente na data da respectiva compra.',
      `Para dúvidas, solicitações de cancelamento, trocas, devoluções, reclamações ou exercício de direitos relativos à proteção de dados (LGPD), o usuário pode entrar em contato pelos canais oficiais: e-mail ${legalIdentity.email} ou WhatsApp ${legalIdentity.whatsapp}, recebendo atendimento registrado e resposta em prazo razoável.`,
      'Estes Termos são regidos pelas leis da República Federativa do Brasil. Em relações de consumo, fica assegurado ao consumidor o direito de demandar no foro de seu domicílio, nos termos do art. 101, inciso I, do Código de Defesa do Consumidor. Para eventuais controvérsias não caracterizadas como relação de consumo, elege-se o Foro da Comarca de Itapetininga, Estado de São Paulo.',
    ],
  },
]
