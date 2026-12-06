// =============================================================================
// dbv-combinar-correspondencia — Motor de sustitución de campos {{Campo}}
// Copyright (c) 2026 David Bueno Vallejo
// Licensed under the MIT License. See LICENSE for details.
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// @spec REQ-02

use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

use regex::Regex;

fn placeholder_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        #[allow(clippy::expect_used)]
        Regex::new(r"\{\{\s*([^{}]+?)\s*\}\}").expect("regex de placeholders válido")
    })
}

/// Extrae los nombres únicos de campos `{{Campo}}` presentes en una plantilla (@spec REQ-02).
pub fn extract_fields(template: &str) -> Vec<String> {
    if template.is_empty() {
        return Vec::new();
    }
    let mut seen = HashSet::new();
    let mut fields = Vec::new();
    for cap in placeholder_regex().captures_iter(template) {
        if let Some(m) = cap.get(1) {
            let name = m.as_str().trim().to_string();
            if !name.is_empty() && seen.insert(name.clone()) {
                fields.push(name);
            }
        }
    }
    fields
}

/// Sustituye los bloques condicionales `if (...) { ... } else { ... }` y todos los `{{Campo}}` sin mutar el mapa origen (@spec REQ-02).
pub fn render_template(template: &str, values: &HashMap<String, String>) -> String {
    if template.is_empty() {
        return String::new();
    }
    let with_conditionals = evaluate_conditionals(template, values, 0);
    replace_placeholders(&with_conditionals, values)
}

fn replace_placeholders(template: &str, values: &HashMap<String, String>) -> String {
    placeholder_regex()
        .replace_all(template, |caps: &regex::Captures<'_>| {
            let key = caps.get(1).map(|m| m.as_str().trim()).unwrap_or("");
            match values.get(key) {
                Some(val) => val.clone(),
                None => caps.get(0).map(|m| m.as_str().to_string()).unwrap_or_default(),
            }
        })
        .into_owned()
}

/// Evalúa bloques `if ({{Campo}} >= 5) { ... } else { ... }` (el `else` y los paréntesis son opcionales).
fn evaluate_conditionals(input: &str, values: &HashMap<String, String>, depth: usize) -> String {
    if depth > 8 || !input.contains('{') {
        return input.to_string();
    }
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut out = String::with_capacity(len);
    let mut i = 0usize;

    while i < len {
        if let Some((end_idx, rendered_branch)) = try_parse_if_block(input, i, values, depth) {
            out.push_str(&rendered_branch);
            i = end_idx;
            continue;
        }
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn is_word_boundary_before(input: &str, idx: usize) -> bool {
    if idx == 0 {
        return true;
    }
    input[..idx]
        .chars()
        .next_back()
        .is_none_or(|c| !c.is_alphanumeric() && c != '_')
}

fn skip_ws_and_nbsp(input: &str, mut idx: usize) -> usize {
    loop {
        while idx < input.len() {
            let ch = input[idx..].chars().next().unwrap_or('\0');
            if ch.is_whitespace() || ch == '\u{00a0}' {
                idx += ch.len_utf8();
            } else {
                break;
            }
        }
        if input[idx..].starts_with("&nbsp;") {
            idx += 6;
            continue;
        }
        break;
    }
    idx
}

/// Encuentra la llave de cierre `}` correspondiente a `open_idx`, ignorando `{{...}}` y respetando anidación.
fn find_matching_brace(input: &str, open_idx: usize) -> Option<usize> {
    let bytes = input.as_bytes();
    if bytes.get(open_idx) != Some(&b'{') || bytes.get(open_idx + 1) == Some(&b'{') {
        return None;
    }
    let mut i = open_idx + 1;
    let mut depth = 1usize;
    while i < bytes.len() {
        if bytes[i] == b'{' && bytes.get(i + 1) == Some(&b'{') {
            if let Some(rel_end) = input[i + 2..].find("}}") {
                i = i + 2 + rel_end + 2;
                continue;
            }
        }
        if bytes[i] == b'{' {
            depth += 1;
        } else if bytes[i] == b'}' {
            depth -= 1;
            if depth == 0 {
                return Some(i);
            }
        }
        i += 1;
    }
    None
}

fn try_parse_if_block(
    input: &str,
    start: usize,
    values: &HashMap<String, String>,
    depth: usize,
) -> Option<(usize, String)> {
    if !is_word_boundary_before(input, start) {
        return None;
    }
    let bytes = input.as_bytes();
    if bytes.get(start..start + 2).is_none_or(|b| !b.eq_ignore_ascii_case(b"if")) {
        return None;
    }
    let after_if = input[start + 2..].chars().next()?;
    if after_if.is_alphanumeric() || after_if == '_' {
        return None;
    }

    let mut pos = skip_ws_and_nbsp(input, start + 2);
    let cond_raw: &str;

    if bytes.get(pos) == Some(&b'(') {
        let mut p = pos + 1;
        let mut pdepth = 1usize;
        let mut close_paren = None;
        while p < bytes.len() {
            if bytes[p] == b'(' {
                pdepth += 1;
            } else if bytes[p] == b')' {
                pdepth -= 1;
                if pdepth == 0 {
                    close_paren = Some(p);
                    break;
                }
            }
            p += 1;
        }
        let cp = close_paren?;
        cond_raw = &input[pos + 1..cp];
        pos = skip_ws_and_nbsp(input, cp + 1);
    } else {
        // Sin paréntesis: avanza hasta la primera llave `{` que NO sea `{{`
        let mut scan = pos;
        let mut found_brace = None;
        while scan < bytes.len() {
            if bytes[scan] == b'{' && bytes.get(scan + 1) == Some(&b'{') {
                if let Some(rel_end) = input[scan + 2..].find("}}") {
                    scan = scan + 2 + rel_end + 2;
                    continue;
                }
            }
            if bytes[scan] == b'{' {
                found_brace = Some(scan);
                break;
            }
            if bytes[scan] == b'\n' {
                return None;
            }
            scan += 1;
        }
        let fb = found_brace?;
        cond_raw = &input[pos..fb];
        pos = fb;
    }

    let then_close = find_matching_brace(input, pos)?;
    let then_body = &input[pos + 1..then_close];
    let mut next_pos = then_close + 1;

    let mut else_body: Option<&str> = None;
    let after_then = skip_ws_and_nbsp(input, next_pos);
    if bytes
        .get(after_then..after_then + 4)
        .is_some_and(|b| b.eq_ignore_ascii_case(b"else"))
        && input[after_then + 4..]
            .chars()
            .next()
            .is_some_and(|c| !c.is_alphanumeric() && c != '_')
    {
        let else_brace = skip_ws_and_nbsp(input, after_then + 4);
        if let Some(else_close) = find_matching_brace(input, else_brace) {
            else_body = Some(&input[else_brace + 1..else_close]);
            next_pos = else_close + 1;
        }
    }

    let cond_ok = evaluate_condition(cond_raw, values)?;
    let chosen = if cond_ok {
        then_body.trim()
    } else {
        else_body.map(str::trim).unwrap_or("")
    };
    let evaluated = evaluate_conditionals(chosen, values, depth + 1);
    Some((next_pos, evaluated))
}

fn decode_condition_html(raw: &str) -> String {
    // Quita solo etiquetas HTML reales (<span...>, </b>) sin tocar operadores <, <=, >, >=.
    let mut no_tags = String::with_capacity(raw.len());
    let chars: Vec<char> = raw.chars().collect();
    let mut i = 0usize;
    while i < chars.len() {
        if chars[i] == '<'
            && chars
                .get(i + 1)
                .is_some_and(|c| c.is_ascii_alphabetic() || *c == '/')
        {
            if let Some(rel_end) = chars[i + 1..].iter().position(|c| *c == '>') {
                i = i + 1 + rel_end + 1;
                continue;
            }
        }
        no_tags.push(chars[i]);
        i += 1;
    }
    no_tags
        .replace("&gt;", ">")
        .replace("&lt;", "<")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ")
        .replace('\u{00a0}', " ")
}

fn unquote(s: &str) -> &str {
    let t = s.trim();
    if t.len() >= 2
        && ((t.starts_with('"') && t.ends_with('"')) || (t.starts_with('\'') && t.ends_with('\'')))
    {
        &t[1..t.len() - 1]
    } else {
        t
    }
}

fn parse_number(s: &str) -> Option<f64> {
    let cleaned = s.trim().replace(',', ".");
    if cleaned.is_empty() {
        return None;
    }
    cleaned.parse::<f64>().ok()
}

fn evaluate_condition(raw_cond: &str, values: &HashMap<String, String>) -> Option<bool> {
    let decoded = decode_condition_html(raw_cond);
    let expr = decoded.trim();
    if expr.is_empty() {
        return None;
    }

    // Operadores ordenados de mayor a menor longitud para evitar colisiones (>= antes que >).
    let operators = [">=", "<=", "!=", "<>", "==", ">", "<", "="];
    for op in operators {
        if let Some(pos) = expr.find(op) {
            let lhs_resolved = replace_placeholders(expr[..pos].trim(), values);
            let rhs_resolved = replace_placeholders(expr[pos + op.len()..].trim(), values);
            let lhs = unquote(&lhs_resolved);
            let rhs = unquote(&rhs_resolved);
            return Some(compare_values(lhs, op, rhs));
        }
    }

    // Operadores textuales `contiene` / `contains`
    let lower = expr.to_lowercase();
    for word_op in [" contiene ", " contains "] {
        if let Some(pos) = lower.find(word_op) {
            let lhs_resolved = replace_placeholders(expr[..pos].trim(), values);
            let rhs_resolved = replace_placeholders(expr[pos + word_op.len()..].trim(), values);
            let lhs = unquote(&lhs_resolved).to_lowercase();
            let rhs = unquote(&rhs_resolved).to_lowercase();
            return Some(!rhs.is_empty() && lhs.contains(&rhs));
        }
    }

    None
}

fn compare_values(lhs: &str, op: &str, rhs: &str) -> bool {
    if let (Some(a), Some(b)) = (parse_number(lhs), parse_number(rhs)) {
        return match op {
            ">=" => a >= b - 1e-9,
            "<=" => a <= b + 1e-9,
            ">" => a > b + 1e-9,
            "<" => a < b - 1e-9,
            "==" | "=" => (a - b).abs() < 1e-9,
            "!=" | "<>" => (a - b).abs() >= 1e-9,
            _ => false,
        };
    }
    let a = lhs.trim().to_lowercase();
    let b = rhs.trim().to_lowercase();
    match op {
        "==" | "=" => a == b,
        "!=" | "<>" => a != b,
        ">=" => a >= b,
        "<=" => a <= b,
        ">" => a > b,
        "<" => a < b,
        _ => false,
    }
}

/// Devuelve los campos `{{Campo}}` usados en la plantilla que no existen en `headers` (@spec REQ-02).
pub fn find_missing_fields(template: &str, headers: &[String]) -> Vec<String> {
    let header_set: HashSet<&str> = headers.iter().map(String::as_str).collect();
    let missing: Vec<String> = extract_fields(template)
        .into_iter()
        .filter(|field| !header_set.contains(field.as_str()))
        .collect();
    missing
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @spec REQ-02
    #[test]
    fn renders_subject_and_body_with_fields() {
        let mut row = HashMap::new();
        row.insert("Nombre".to_string(), "Pepito".to_string());
        row.insert("Nota".to_string(), "8,7".to_string());

        let tpl = "Estimado <b>{{Nombre}}</b>, tu nota es {{ Nota }} y adjuntamos el detalle.";
        let out = render_template(tpl, &row);
        assert_eq!(out, "Estimado <b>Pepito</b>, tu nota es 8,7 y adjuntamos el detalle.");
    }

    /// @spec REQ-02
    #[test]
    fn detects_missing_fields_against_headers() {
        let headers = vec!["Nombre".to_string(), "Nota".to_string()];
        let missing = find_missing_fields("Hola {{Nombre}}, tu grupo {{Grupo}} tiene {{Nota}}", &headers);
        assert_eq!(missing, vec!["Grupo"]);
    }

    /// @spec REQ-02
    #[test]
    fn renders_conditional_if_else_numeric_and_spanish_comma() {
        let tpl = "if ({{nota}}>=5) { Enhorabuena {{nombre}} por haber aprobado } else { Ánimo {{nombre}}, todavía puedes sacar bien el curso }";

        let mut pass_row = HashMap::new();
        pass_row.insert("nombre".to_string(), "Lucía".to_string());
        pass_row.insert("nota".to_string(), "7,5".to_string());
        assert_eq!(
            render_template(tpl, &pass_row),
            "Enhorabuena Lucía por haber aprobado"
        );

        let mut fail_row = HashMap::new();
        fail_row.insert("nombre".to_string(), "Julio".to_string());
        fail_row.insert("nota".to_string(), "1.875".to_string());
        assert_eq!(
            render_template(tpl, &fail_row),
            "Ánimo Julio, todavía puedes sacar bien el curso"
        );
    }

    /// @spec REQ-02
    #[test]
    fn renders_conditional_from_wysiwyg_html_entities_and_optional_else() {
        let tpl = "<p>Hola {{nombre}}. if ({{nota}} &gt;= {{minimo}}) { <b>¡Aprobado!</b> }</p>";
        let mut row = HashMap::new();
        row.insert("nombre".to_string(), "Ana".to_string());
        row.insert("nota".to_string(), "6".to_string());
        row.insert("minimo".to_string(), "5".to_string());
        assert_eq!(render_template(tpl, &row), "<p>Hola Ana. <b>¡Aprobado!</b></p>");

        row.insert("nota".to_string(), "4".to_string());
        assert_eq!(render_template(tpl, &row), "<p>Hola Ana. </p>");
    }

    /// @spec REQ-02
    #[test]
    fn renders_conditional_text_equality_and_contains() {
        let tpl = "if ({{Grupo}} == \"A\") { Aula 101 } else { Aula 202 } · if ({{Obs}} contiene Beca) { Con beca }";
        let mut row = HashMap::new();
        row.insert("Grupo".to_string(), "a".to_string());
        row.insert("Obs".to_string(), "Alumno con beca MEC".to_string());
        assert_eq!(render_template(tpl, &row), "Aula 101 · Con beca");
    }
}
