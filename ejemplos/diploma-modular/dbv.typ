// =============================================================================
// dbv-combinar-correspondencia — Helper reutilizable para plantillas Typst externas
// Copyright (c) 2026 David Bueno Vallejo · MIT License
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// Modo dual (@spec REQ-15):
// - Editando fuera de la app (VS Code / Tinymist sin --input data=...):
//   muestra marcadores visuales [Nombre] para diseñar con comodidad.
// - Compilando un lote real desde DBV Combinar Correspondencia (--input data=...):
//   si falta una columna en el Excel, llama a panic() para evitar PDFs rotos.

#let __dbv_has_data = "data" in sys.inputs
#let row = if __dbv_has_data { json(bytes(sys.inputs.data)) } else { (:) }

#let campo(k) = if __dbv_has_data {
  if k in row { row.at(k) } else { panic("Missing column in data: " + k) }
} else {
  "[" + k + "]"
}
