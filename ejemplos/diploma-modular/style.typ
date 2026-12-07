// =============================================================================
// dbv-combinar-correspondencia — Estilos separados para diploma modular Typst
// Copyright (c) 2026 David Bueno Vallejo · MIT License
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================

#let diploma-layout(
  institucion: "Universidad / Organización",
  titulo: "DIPLOMA DE APROVECHAMIENTO",
  cuerpo,
) = {
  set page(paper: "a4", flipped: true, margin: 1.8cm)
  set text(size: 13pt, lang: "es")

  rect(
    width: 100%,
    height: 100%,
    stroke: 2pt + rgb("#1d4ed8"),
    inset: 1.6cm,
    radius: 6pt,
  )[
    #align(center)[
      #text(size: 12pt, tracking: 0.14em, fill: rgb("#475569"))[#upper(institucion)]
      #v(0.8em)
      #text(size: 26pt, weight: "bold", fill: rgb("#0f172a"))[#titulo]
      #v(0.6em)
      #line(length: 45%, stroke: 1pt + rgb("#93c5fd"))
      #v(1.2em)
      #cuerpo
    ]
  ]
}
